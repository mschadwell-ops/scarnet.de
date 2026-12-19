<?php
declare(strict_types=1);
require __DIR__ . '/_kern.php';

if (!einstellungen()) {
    weiter('einrichten.php');
}
if (angemeldet()) {
    weiter('./');
}

$fehler = '';
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    if (!formPruefen()) {
        $fehler = 'Das Formular war abgelaufen. Bitte noch einmal.';
    } elseif (gesperrt()) {
        $fehler = 'Zu viele Fehlversuche. Die Anmeldung ist für ' . SPERRE_MINUTEN . ' Minuten gesperrt.';
    } else {
        $name = trim((string)($_POST['name'] ?? ''));
        $pw   = (string)($_POST['passwort'] ?? '');
        $st = db()->prepare('SELECT id, hash FROM benutzer WHERE name = ?');
        $st->execute([$name]);
        $b = $st->fetch();
        /* Auch ohne passenden Namen einmal rechnen, damit die Antwortzeit
         * nicht verrät, ob es den Namen gibt. */
        $hash = $b['hash'] ?? '$2y$10$abcdefghijklmnopqrstuuJ8i0x7mNnVQh0B0Tj2tU3QwV0cZ7r6';
        if (password_verify($pw, $hash) && $b) {
            session_regenerate_id(true);
            $_SESSION = ['benutzer' => (int)$b['id']];
            if (password_needs_rehash($b['hash'], PASSWORD_DEFAULT)) {
                db()->prepare('UPDATE benutzer SET hash = ? WHERE id = ?')
                    ->execute([password_hash($pw, PASSWORD_DEFAULT), $b['id']]);
            }
            db()->prepare('UPDATE benutzer SET letzte_anmeldung = ? WHERE id = ?')->execute([time(), $b['id']]);
            weiter('./');
        }
        db()->prepare('INSERT INTO fehlversuche (zeit) VALUES (?)')->execute([time()]);
        sleep(1);
        $fehler = 'Name oder Passwort stimmt nicht.';
    }
}

seitenKopf('Anmelden');
?>
<main class="wrap schmal">
  <h1>Status</h1>
  <p class="lede">Der Zustand des Homelabs. Nur für angemeldete Besucher.</p>
  <form class="karte" method="post" action="anmelden.php">
    <?php if ($fehler): ?><p class="fehler" role="alert"><?= h($fehler) ?></p><?php endif; ?>
    <input type="hidden" name="form" value="<?= h(formSchluessel()) ?>">
    <label>Name
      <input type="text" name="name" autocomplete="username" autocapitalize="none" spellcheck="false" required autofocus>
    </label>
    <label>Passwort
      <input type="password" name="passwort" autocomplete="current-password" required>
    </label>
    <button type="submit">Anmelden</button>
    <p class="hinweis">Nach der Anmeldung setzt die Seite ein Sitzungs-Cookie, das nur
      dafür da ist, angemeldet zu bleiben (höchstens <?= SITZUNG_TAGE ?> Tage).</p>
  </form>
</main>
<?php seitenFuss();
