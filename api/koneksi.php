<?php
// Koneksi database dan kebijakan respons API. Semua endpoint berjalan same-origin.
header('Content-Type: application/json; charset=UTF-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$host = 'sql210.infinityfree.com';
$db   = $db = 'if0_43711761_db_financialmanagement';
$user = 'if0_43711761';
$pass = 'ZakyHasibuan'; // Sesuaikan jika MySQL XAMPP menggunakan password.

try {
    $pdo = new PDO("mysql:host={$host};dbname={$db};charset=utf8mb4", $user, $pass, [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ]);
} catch (PDOException $e) {
    error_log('Financial Management DB connection failed: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => 'Database tidak dapat dihubungkan. Pastikan MySQL aktif dan konfigurasi api/koneksi.php benar.']);
    exit;
}
