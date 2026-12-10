<?php
require_once __DIR__ . '/bootstrap.php';
require_method(['GET', 'POST']);
$userId = require_user_id();

function owned_goal(PDO $pdo, int $goalId, int $userId): array {
    $stmt = $pdo->prepare('SELECT * FROM saving_goals WHERE goal_id = ? AND user_id = ? LIMIT 1');
    $stmt->execute([$goalId, $userId]);
    $goal = $stmt->fetch();
    if (!$goal) api_error(404, 'Target tabungan tidak ditemukan.');
    return $goal;
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $sql = "SELECT g.goal_id AS id, g.nama_barang AS item_name, g.harga_barang AS target_amount,
                   g.uang_awal + COALESCE((SELECT SUM(t.nominal) FROM saving_logs sl JOIN transactions t ON t.transaction_id = sl.transaction_id WHERE sl.goal_id = g.goal_id AND t.user_id = g.user_id), 0) AS current_amount,
                   GREATEST(DATEDIFF(g.tanggal_target, CURDATE()) - COALESCE((SELECT SUM(r.hari_terlewat) FROM goal_recalculations r WHERE r.goal_id = g.goal_id), 0), 0) AS remaining_days,
                   GREATEST(DATEDIFF(g.tanggal_target_awal, CURDATE()), 0) AS total_days,
                   COALESCE((SELECT SUM(r.hari_terlewat) FROM goal_recalculations r WHERE r.goal_id = g.goal_id), 0) AS missed_days,
                   g.tanggal_target AS target_date,
                   g.tenggat_nilai, g.tenggat_satuan, g.status
            FROM saving_goals g WHERE g.user_id = ? ORDER BY g.goal_id DESC";
    $stmt = $pdo->prepare($sql);
    $stmt->execute([$userId]);
    $rows = $stmt->fetchAll();
    foreach ($rows as &$row) {
        $row['unit_label'] = $row['tenggat_nilai'] . ' ' . ucfirst($row['tenggat_satuan']);
        unset($row['tenggat_nilai'], $row['tenggat_satuan']);
    }
    api_success(['data' => $rows]);
}

$input = json_input();
$action = $input['action'] ?? 'create';
if ($action === 'create') {
    $name = trim((string)($input['nama_barang'] ?? ''));
    $price = filter_var($input['harga_barang'] ?? null, FILTER_VALIDATE_FLOAT);
    $initial = filter_var($input['uang_awal'] ?? 0, FILTER_VALIDATE_FLOAT);
    $value = filter_var($input['tenggat_nilai'] ?? null, FILTER_VALIDATE_INT);
    $unit = (string)($input['tenggat_satuan'] ?? 'hari');
    if ($name === '' || mb_strlen($name) > 150) api_error(400, 'Nama target wajib diisi dan maksimal 150 karakter.');
    if ($price === false || $price <= 0 || $initial === false || $initial < 0) api_error(400, 'Nominal target atau tabungan awal tidak valid.');
    if (!$value || $value < 1 || $value > 3650 || !in_array($unit, ['hari', 'minggu', 'bulan'], true)) api_error(400, 'Tenggat target tidak valid.');
    $days = $unit === 'minggu' ? $value * 7 : ($unit === 'bulan' ? $value * 30 : $value);
    $targetDate = (new DateTimeImmutable('today'))->modify('+' . $days . ' days')->format('Y-m-d');
    $mode = in_array($input['mode_penyesuaian'] ?? 'tambah_nominal', ['tambah_nominal', 'mundur_tanggal'], true) ? ($input['mode_penyesuaian'] ?? 'tambah_nominal') : 'tambah_nominal';
    $status = $initial >= $price ? 'completed' : 'active';
    $stmt = $pdo->prepare('INSERT INTO saving_goals (user_id, nama_barang, harga_barang, uang_awal, tenggat_nilai, tenggat_satuan, tanggal_target_awal, tanggal_target, mode_penyesuaian, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    $stmt->execute([$userId, $name, $price, $initial, $value, $unit, $targetDate, $targetDate, $mode, $status]);
    api_success(['goal_id' => (int)$pdo->lastInsertId()]);
}

$goalId = filter_var($input['goal_id'] ?? null, FILTER_VALIDATE_INT);
if (!$goalId) api_error(400, 'ID target tidak valid.');
$goal = owned_goal($pdo, $goalId, $userId);

if ($action === 'deposit') {
    $amount = filter_var($input['nominal'] ?? null, FILTER_VALIDATE_FLOAT);
    if ($amount === false || $amount <= 0) api_error(400, 'Nominal setoran harus lebih besar dari nol.');
    $pdo->beginTransaction();
    try {
        $stmtTx = $pdo->prepare("INSERT INTO transactions (user_id, tanggal, judul, jenis, kategori_503020, nominal, catatan) VALUES (?, CURDATE(), ?, 'pengeluaran', 'savings', ?, 'Setoran tabungan target barang')");
        $stmtTx->execute([$userId, 'Setoran Tabungan: ' . $goal['nama_barang'], $amount]);
        $txId = (int)$pdo->lastInsertId();
        $stmtLog = $pdo->prepare('INSERT INTO saving_logs (goal_id, transaction_id) VALUES (?, ?)');
        $stmtLog->execute([$goalId, $txId]);
        $total = (float)$goal['uang_awal'] + (float)$amount;
        $sum = $pdo->prepare('SELECT COALESCE(SUM(t.nominal),0) AS total FROM saving_logs sl JOIN transactions t ON t.transaction_id = sl.transaction_id WHERE sl.goal_id = ?');
        $sum->execute([$goalId]);
        $total = (float)$goal['uang_awal'] + (float)$sum->fetch()['total'];
        if ($total >= (float)$goal['harga_barang']) {
            $pdo->prepare("UPDATE saving_goals SET status = 'completed' WHERE goal_id = ? AND user_id = ?")->execute([$goalId, $userId]);
        }
        $pdo->commit();
        api_success(['transaction_id' => $txId]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        error_log('Goal deposit failed: ' . $e->getMessage());
        api_error(500, 'Setoran belum dapat disimpan.');
    }
}
if ($action === 'recalculate') {
    $missed = filter_var($input['hari_terlewat'] ?? 1, FILTER_VALIDATE_INT);
    $daily = filter_var($input['setoran_harian_baru'] ?? null, FILTER_VALIDATE_FLOAT);
    $newDate = (string)($input['tanggal_target_baru'] ?? '');
    $dateObj = DateTime::createFromFormat('!Y-m-d', $newDate);
    if ($missed === false || $missed < 1 || $missed > 3650 || $daily === false || $daily < 0 || !$dateObj || $dateObj->format('Y-m-d') !== $newDate) api_error(400, 'Data penyesuaian target tidak valid.');
    $pdo->beginTransaction();
    try {
        $pdo->prepare('INSERT INTO goal_recalculations (goal_id, tanggal_hitung, hari_terlewat, setoran_harian_baru, tanggal_target_baru) VALUES (?, CURDATE(), ?, ?, ?)')->execute([$goalId, $missed, $daily, $newDate]);
        $pdo->prepare('UPDATE saving_goals SET tanggal_target = ? WHERE goal_id = ? AND user_id = ?')->execute([$newDate, $goalId, $userId]);
        $pdo->commit();
        api_success();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        error_log('Goal recalculation failed: ' . $e->getMessage());
        api_error(500, 'Penyesuaian target gagal disimpan.');
    }
}
if ($action === 'delete') {
    $stmt = $pdo->prepare('DELETE FROM saving_goals WHERE goal_id = ? AND user_id = ?');
    $stmt->execute([$goalId, $userId]);
    api_success();
}
api_error(400, 'Aksi target tidak dikenal.');
