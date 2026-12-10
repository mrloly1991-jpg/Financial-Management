<?php
// Helper bersama untuk session, autentikasi, input JSON, dan respons API.
$isHttps = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
session_set_cookie_params([
    'lifetime' => 0,
    'path' => '/',
    'secure' => $isHttps,
    'httponly' => true,
    'samesite' => 'Lax',
]);
if (session_status() !== PHP_SESSION_ACTIVE) session_start();
require_once __DIR__ . '/koneksi.php';

function json_input(): array {
    $raw = file_get_contents('php://input');
    if ($raw === '' || $raw === false) return [];
    $data = json_decode($raw, true);
    if (!is_array($data)) api_error(400, 'Format JSON tidak valid.');
    return $data;
}
function api_error(int $status, string $message): void {
    http_response_code($status);
    echo json_encode(['status' => 'error', 'message' => $message]);
    exit;
}
function api_success(array $data = []): void {
    echo json_encode(['status' => 'success'] + $data);
    exit;
}
function require_user_id(): int {
    $id = (int)($_SESSION['user_id'] ?? 0);
    if ($id <= 0 || empty($_SESSION['user'])) api_error(401, 'Sesi berakhir. Silakan masuk kembali.');
    return $id;
}
function require_method(array $allowed): void {
    if (!in_array($_SERVER['REQUEST_METHOD'], $allowed, true)) {
        header('Allow: ' . implode(', ', $allowed));
        api_error(405, 'Metode permintaan tidak diizinkan.');
    }
}
