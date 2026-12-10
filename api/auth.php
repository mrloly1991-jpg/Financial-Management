<?php
require_once __DIR__ . '/bootstrap.php';
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    if (!empty($_SESSION['user'])) api_success(['user' => $_SESSION['user']]);
    echo json_encode(['status' => 'guest', 'user' => null]);
    exit;
}
require_method(['POST']);
$input = json_input();
$action = $input['action'] ?? '';

if ($action === 'register') {
    $nama = trim((string)($input['nama'] ?? ''));
    $email = strtolower(trim((string)($input['email'] ?? '')));
    $password = (string)($input['password'] ?? '');
    if ($nama === '' || (function_exists('mb_strlen') ? mb_strlen($nama) : strlen($nama)) > 100) api_error(400, 'Nama wajib diisi dan maksimal 100 karakter.');
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 150) api_error(400, 'Alamat email tidak valid.');
    if (strlen($password) < 8) api_error(400, 'Kata sandi minimal 8 karakter.');

    $check = $pdo->prepare('SELECT user_id FROM users WHERE email = ? LIMIT 1');
    $check->execute([$email]);
    if ($check->fetch()) api_error(409, 'Email tersebut sudah terdaftar. Silakan masuk.');

    try {
        // Role selalu ditetapkan server. Client tidak dapat memilih privilege.
        $insert = $pdo->prepare("INSERT INTO users (nama, email, password_hash, role) VALUES (?, ?, ?, 'user')");
        $insert->execute([$nama, $email, password_hash($password, PASSWORD_DEFAULT)]);
    } catch (PDOException $e) {
        if ($e->getCode() === '23000') api_error(409, 'Email tersebut sudah terdaftar.');
        error_log('Registration failed: ' . $e->getMessage());
        api_error(500, 'Registrasi gagal diproses.');
    }
    $userId = (int)$pdo->lastInsertId();
    session_regenerate_id(true);
    $_SESSION['user_id'] = $userId;
    $_SESSION['user'] = ['user_id' => $userId, 'nama' => $nama, 'email' => $email, 'role' => 'user'];
    api_success(['message' => 'Registrasi berhasil.', 'user' => $_SESSION['user']]);
}

if ($action === 'login') {
    $email = strtolower(trim((string)($input['email'] ?? '')));
    $password = (string)($input['password'] ?? '');
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || $password === '') api_error(400, 'Email dan kata sandi wajib diisi.');
    $stmt = $pdo->prepare('SELECT user_id, nama, email, password_hash FROM users WHERE email = ? LIMIT 1');
    $stmt->execute([$email]);
    $user = $stmt->fetch();
    if (!$user || !password_verify($password, $user['password_hash'])) api_error(401, 'Email atau kata sandi salah.');
    if (password_needs_rehash($user['password_hash'], PASSWORD_DEFAULT)) {
        $rehash = $pdo->prepare('UPDATE users SET password_hash = ? WHERE user_id = ?');
        $rehash->execute([password_hash($password, PASSWORD_DEFAULT), $user['user_id']]);
    }
    session_regenerate_id(true);
    $_SESSION['user_id'] = (int)$user['user_id'];
    $_SESSION['user'] = ['user_id' => (int)$user['user_id'], 'nama' => $user['nama'], 'email' => $user['email'], 'role' => 'user'];
    api_success(['message' => 'Login berhasil.', 'user' => $_SESSION['user']]);
}

if ($action === 'logout') {
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'] ?? '', $params['secure'], $params['httponly']);
    }
    session_destroy();
    api_success(['message' => 'Berhasil keluar.']);
}
api_error(400, 'Aksi autentikasi tidak dikenal.');
