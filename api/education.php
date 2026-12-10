<?php
require_once __DIR__ . '/bootstrap.php';
require_method(['GET', 'POST']);

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $modules = $pdo->query('SELECT * FROM education_modules ORDER BY module_id ASC')->fetchAll();
    $triggers = $pdo->query('SELECT * FROM contextual_triggers ORDER BY trigger_id ASC')->fetchAll();
    $cases = $pdo->query('SELECT * FROM case_studies ORDER BY case_id ASC')->fetchAll();
    $stmtOpt = $pdo->prepare('SELECT * FROM case_options WHERE case_id = ?');
    foreach ($cases as &$case) {
        $stmtOpt->execute([$case['case_id']]);
        $case['options'] = $stmtOpt->fetchAll();
    }
    $questions = $pdo->query('SELECT question_id, module_id, pertanyaan, penjelasan FROM quiz_questions ORDER BY question_id ASC')->fetchAll();
    // Jangan kirim kolom is_correct ke browser; penilaian akhir dilakukan di server.
    $stmtQuiz = $pdo->prepare('SELECT option_id, question_id, teks_opsi FROM quiz_options WHERE question_id = ?');
    foreach ($questions as &$question) {
        $stmtQuiz->execute([$question['question_id']]);
        $question['options'] = $stmtQuiz->fetchAll();
    }
    api_success(['modules' => $modules, 'triggers' => $triggers, 'cases' => $cases, 'questions' => $questions]);
}

$userId = require_user_id();
$input = json_input();
$action = $input['action'] ?? '';
if ($action === 'save_simulation') {
    $income = filter_var($input['pemasukan'] ?? null, FILTER_VALIDATE_FLOAT);
    $needs = filter_var($input['pct_needs'] ?? null, FILTER_VALIDATE_INT);
    $wants = filter_var($input['pct_wants'] ?? null, FILTER_VALIDATE_INT);
    $savings = filter_var($input['pct_savings'] ?? null, FILTER_VALIDATE_INT);
    if ($income === false || $income < 0 || $needs === false || $wants === false || $savings === false || min($needs, $wants, $savings) < 0 || max($needs, $wants, $savings) > 100 || $needs + $wants + $savings !== 100) api_error(400, 'Komposisi simulasi harus valid dan berjumlah 100%.');
    $stmt = $pdo->prepare('INSERT INTO budget_simulations (user_id, pemasukan, pct_needs, pct_wants, pct_savings) VALUES (?, ?, ?, ?, ?)');
    $stmt->execute([$userId, $income, $needs, $wants, $savings]);
    api_success(['simulation_id' => (int)$pdo->lastInsertId()]);
}
if ($action === 'save_case_response') {
    $caseId = filter_var($input['case_id'] ?? null, FILTER_VALIDATE_INT);
    $optionId = filter_var($input['option_id'] ?? null, FILTER_VALIDATE_INT);
    if (!$caseId || !$optionId) api_error(400, 'Pilihan studi kasus tidak valid.');
    $valid = $pdo->prepare('SELECT option_id FROM case_options WHERE option_id = ? AND case_id = ?');
    $valid->execute([$optionId, $caseId]);
    if (!$valid->fetch()) api_error(400, 'Opsi tidak sesuai dengan studi kasus.');
    $stmt = $pdo->prepare('INSERT INTO user_case_responses (user_id, case_id, option_id) VALUES (?, ?, ?)');
    $stmt->execute([$userId, $caseId, $optionId]);
    api_success(['response_id' => (int)$pdo->lastInsertId()]);
}
if ($action === 'save_quiz_attempt') {
    $moduleId = filter_var($input['module_id'] ?? 1, FILTER_VALIDATE_INT);
    $total = filter_var($input['jumlah_soal'] ?? null, FILTER_VALIDATE_INT);
    $answers = $input['answers'] ?? [];
    if (!$moduleId || $total === false || $total < 1 || !is_array($answers) || count($answers) !== $total) api_error(400, 'Semua soal harus dijawab sebelum hasil disimpan.');

    // Nilai benar dan skor dihitung ulang di server; nilai dari browser tidak dipercaya.
    $verifiedAnswers = [];
    $seenQuestions = [];
    $correctCount = 0;
    $verify = $pdo->prepare('SELECT qo.is_correct FROM quiz_options qo JOIN quiz_questions qq ON qq.question_id = qo.question_id WHERE qo.option_id = ? AND qq.question_id = ?');
    foreach ($answers as $answer) {
        $questionId = filter_var($answer['question_id'] ?? null, FILTER_VALIDATE_INT);
        $optionId = filter_var($answer['option_id'] ?? null, FILTER_VALIDATE_INT);
        if (!$questionId || !$optionId || isset($seenQuestions[$questionId])) api_error(400, 'Daftar jawaban kuis tidak valid.');
        $verify->execute([$optionId, $questionId]);
        $option = $verify->fetch();
        if (!$option) api_error(400, 'Opsi jawaban tidak sesuai dengan soal.');
        if ((int)$option['is_correct'] === 1) $correctCount++;
        $seenQuestions[$questionId] = true;
        $verifiedAnswers[] = [$questionId, $optionId];
    }
    $verifiedScore = round(($correctCount / count($verifiedAnswers)) * 100, 2);

    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare('INSERT INTO quiz_attempts (user_id, module_id, jumlah_soal, jumlah_benar, skor) VALUES (?, ?, ?, ?, ?)');
        $stmt->execute([$userId, $moduleId, count($verifiedAnswers), $correctCount, $verifiedScore]);
        $attemptId = (int)$pdo->lastInsertId();
        $stmtAns = $pdo->prepare('INSERT INTO quiz_answers (attempt_id, question_id, option_id) VALUES (?, ?, ?)');
        foreach ($verifiedAnswers as [$questionId, $optionId]) $stmtAns->execute([$attemptId, $questionId, $optionId]);
        $pdo->commit();
        api_success(['attempt_id' => $attemptId, 'jumlah_benar' => $correctCount, 'skor' => $verifiedScore]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        error_log('Quiz attempt failed: ' . $e->getMessage());
        api_error(500, 'Hasil kuis gagal disimpan.');
    }
}
api_error(400, 'Aksi edukasi tidak dikenal.');
