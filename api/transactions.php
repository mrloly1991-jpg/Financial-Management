<?php
require_once __DIR__ . '/bootstrap.php';
require_method(['GET', 'POST']);
$userId = require_user_id();

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $stmt = $pdo->prepare("SELECT transaction_id AS id, tanggal AS transaction_date, judul AS title, CASE jenis WHEN 'pemasukan' THEN 'income' ELSE 'expense' END AS type, kategori_503020 AS category_rule, nominal AS amount, catatan AS notes FROM transactions WHERE user_id = ? ORDER BY tanggal DESC, transaction_id DESC");
    $stmt->execute([$userId]);
    api_success(['data' => $stmt->fetchAll()]);
}

$input = json_input();
$action = $input['action'] ?? 'save';
if ($action === 'delete') {
    $id = filter_var($input['transaction_id'] ?? null, FILTER_VALIDATE_INT);
    if (!$id) api_error(400, 'ID transaksi tidak valid.');
    $stmt = $pdo->prepare('DELETE FROM transactions WHERE transaction_id = ? AND user_id = ?');
    $stmt->execute([$id, $userId]);
    if (!$stmt->rowCount()) api_error(404, 'Transaksi tidak ditemukan.');
    api_success();
}

$date = (string)($input['tanggal'] ?? '');
$title = trim((string)($input['judul'] ?? ''));
$type = (string)($input['jenis'] ?? '');
$category = $input['kategori_503020'] ?? null;
$amount = filter_var($input['nominal'] ?? null, FILTER_VALIDATE_FLOAT);
$notes = trim((string)($input['catatan'] ?? ''));
$dateObj = DateTime::createFromFormat('!Y-m-d', $date);
if (!$dateObj || $dateObj->format('Y-m-d') !== $date) api_error(400, 'Tanggal transaksi tidak valid.');
if ($title === '' || (function_exists('mb_strlen') ? mb_strlen($title) : strlen($title)) > 150) api_error(400, 'Judul transaksi wajib diisi dan maksimal 150 karakter.');
if (!in_array($type, ['pemasukan', 'pengeluaran'], true)) api_error(400, 'Jenis transaksi tidak valid.');
if ($amount === false || $amount <= 0) api_error(400, 'Nominal harus lebih besar dari nol.');
if ($type === 'pemasukan') $category = null;
elseif (!in_array($category, ['needs', 'wants', 'savings'], true)) api_error(400, 'Kategori pengeluaran tidak valid.');

$id = filter_var($input['transaction_id'] ?? null, FILTER_VALIDATE_INT);
if ($id) {
    $stmt = $pdo->prepare('UPDATE transactions SET tanggal = ?, judul = ?, jenis = ?, kategori_503020 = ?, nominal = ?, catatan = ? WHERE transaction_id = ? AND user_id = ?');
    $stmt->execute([$date, $title, $type, $category, $amount, $notes ?: null, $id, $userId]);
    if (!$stmt->rowCount()) {
        $exists = $pdo->prepare('SELECT transaction_id FROM transactions WHERE transaction_id = ? AND user_id = ?');
        $exists->execute([$id, $userId]);
        if (!$exists->fetch()) api_error(404, 'Transaksi tidak ditemukan.');
    }
    api_success(['transaction_id' => $id]);
}
$stmt = $pdo->prepare('INSERT INTO transactions (user_id, tanggal, judul, jenis, kategori_503020, nominal, catatan) VALUES (?, ?, ?, ?, ?, ?, ?)');
$stmt->execute([$userId, $date, $title, $type, $category, $amount, $notes ?: null]);
api_success(['transaction_id' => (int)$pdo->lastInsertId()]);
