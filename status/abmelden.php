<?php
declare(strict_types=1);
require __DIR__ . '/_kern.php';

sitzungStarten();
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST' && formPruefen()) {
    $_SESSION = [];
    $p = session_get_cookie_params();
    setcookie(session_name(), '', [
        'expires' => time() - 3600, 'path' => $p['path'], 'secure' => $p['secure'],
        'httponly' => true, 'samesite' => 'Strict',
    ]);
    session_destroy();
    weiter('anmelden.php');
}
weiter('./');
