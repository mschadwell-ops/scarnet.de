<?php
/* Einmalige Einrichtung. Fragt Einrichtcode, Datenbank-Zugang und das
 * eigene Login ab, legt die Tabellen an und schreibt die geheimen
 * Einstellungen außerhalb des Webordners. Danach ist diese Seite tot:
 * Sobald die Einstellungen existieren, verweigert sie jede Eingabe.
 *
 * Den Meldeschlüssel für das Homelab zeigt sie genau einmal an.
 */
declare(strict_types=1);
require __DIR__ . '/_kern.php';

keinZwischenspeicher();

if (einstellungen()) {
    http_response_code(404);
    seitenKopf('Status');
    echo '<main class="wrap schmal"><h1>Schon eingerichtet</h1><p class="lede">Weiter zur <a href="./">Anmeldung</a>.</p></main>';
    seitenFuss();
    exit;
}

$fehler = [];
$fertig = null;
$w = fn(string $k, string $vorgabe = '') => h((string)($_POST[$k] ?? $vorgabe));

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    $code = trim((string)($_POST['code'] ?? ''));
    if (!hash_equals(EINRICHTCODE_SHA256, hash('sha256', $code))) {
        sleep(2);
        $fehler[] = 'Der Einrichtcode stimmt nicht.';
    }
    $db = [
        'host'     => trim((string)($_POST['db_host'] ?? '')),
        'port'     => (int)($_POST['db_port'] ?? 0) ?: null,
        'name'     => trim((string)($_POST['db_name'] ?? '')),
        'benutzer' => trim((string)($_POST['db_benutzer'] ?? '')),
        'passwort' => (string)($_POST['db_passwort'] ?? ''),
    ];
    $name = trim((string)($_POST['name'] ?? ''));
    $pw1  = (string)($_POST['passwort'] ?? '');
    $pw2  = (string)($_POST['passwort2'] ?? '');
    if (!preg_match('/^[A-Za-z0-9._-]{3,60}$/', $name)) {
        $fehler[] = 'Der Name braucht 3 bis 60 Zeichen: Buchstaben, Ziffern, Punkt, Strich.';
    }
    if (mb_strlen($pw1) < 12) {
        $fehler[] = 'Das Passwort braucht mindestens 12 Zeichen.';
    } elseif ($pw1 !== $pw2) {
        $fehler[] = 'Die beiden Passwörter sind nicht gleich.';
    }

    if (!$fehler) {
        try {
            $pdo = verbinden($db);
        } catch (Throwable $t) {
            $fehler[] = 'Keine Verbindung zur Datenbank: ' . $t->getMessage();
        }
    }

    if (!$fehler) {
        /* Ort für die geheimen Einstellungen: der erste, der sich anlegen lässt. */
        $ziel = null;
        foreach (geheimOrte() as $ort) {
            if ((is_dir($ort) || @mkdir($ort, 0700, true)) && is_writable($ort)) {
                $ziel = $ort;
                break;
            }
        }
        if (!$ziel) {
            $fehler[] = 'Kein beschreibbarer Ort für die Einstellungen gefunden (geprüft: ' . implode(', ', geheimOrte()) . ').';
        }
    }

    if (!$fehler) {
        try {
            schemaAnlegen($pdo);
            $pdo->prepare('INSERT INTO benutzer (name, hash, erstellt) VALUES (?, ?, ?)')
                ->execute([$name, password_hash($pw1, PASSWORD_DEFAULT), time()]);

            $token = bin2hex(random_bytes(24));
            $inhalt = "<?php\n// Geheime Einstellungen der Statusseite, angelegt von einrichten.php am "
                . date('d.m.Y H:i') . ".\n// Nicht ins Repo. Löschen setzt die Einrichtung zurück.\nreturn "
                . var_export([
                    'db'           => $db,
                    'token_sha256' => hash('sha256', $token),
                ], true) . ";\n";
            file_put_contents($ziel . '/.htaccess', "Require all denied\n");
            $datei = $ziel . '/status.php';
            if (file_put_contents($datei, $inhalt, LOCK_EX) === false) {
                throw new RuntimeException('Konnte ' . $datei . ' nicht schreiben.');
            }
            @chmod($datei, 0600);
            $fertig = ['token' => $token, 'ort' => $ziel];
        } catch (Throwable $t) {
            $fehler[] = 'Einrichtung fehlgeschlagen: ' . $t->getMessage();
        }
    }
}

seitenKopf('Einrichten');
?>
<main class="wrap schmal">
<?php if ($fertig): ?>
  <h1>Eingerichtet</h1>
  <p class="lede">Tabellen angelegt, Login gespeichert.</p>
  <div class="karte" style="display:grid;gap:12px">
    <p><strong>Meldeschlüssel für das Homelab</strong> — wird nur jetzt angezeigt. Er gehört in
      <code>/etc/status-melden.conf</code> auf der Uptime-Kuma-VM.</p>
    <p class="geheimnis"><?= h($fertig['token']) ?></p>
    <p class="hinweis">Einstellungen liegen in <code><?= h($fertig['ort']) ?></code>.</p>
    <p><a href="anmelden.php">Weiter zur Anmeldung</a></p>
  </div>
<?php else: ?>
  <h1>Status einrichten</h1>
  <p class="lede">Einmalig. Danach ist diese Seite gesperrt.</p>
  <form class="karte" method="post" action="einrichten.php" autocomplete="off">
    <?php foreach ($fehler as $f): ?><p class="fehler" role="alert"><?= h($f) ?></p><?php endforeach; ?>
    <label>Einrichtcode
      <input type="text" name="code" required spellcheck="false" value="<?= $w('code') ?>">
    </label>
    <fieldset>
      <legend>Datenbank bei United Domains</legend>
      <label>Server <input type="text" name="db_host" required value="<?= $w('db_host') ?>" spellcheck="false"></label>
      <label>Port (leer lassen für 3306) <input type="text" name="db_port" inputmode="numeric" value="<?= $w('db_port') ?>"></label>
      <label>Datenbankname <input type="text" name="db_name" required value="<?= $w('db_name') ?>" spellcheck="false"></label>
      <label>Benutzer <input type="text" name="db_benutzer" required value="<?= $w('db_benutzer') ?>" spellcheck="false"></label>
      <label>Passwort <input type="password" name="db_passwort" required autocomplete="new-password"></label>
    </fieldset>
    <fieldset>
      <legend>Dein Login für die Statusseite</legend>
      <label>Name <input type="text" name="name" required autocomplete="username" autocapitalize="none" value="<?= $w('name', 'maik') ?>"></label>
      <label>Passwort (mindestens 12 Zeichen) <input type="password" name="passwort" required minlength="12" autocomplete="new-password"></label>
      <label>Passwort wiederholen <input type="password" name="passwort2" required minlength="12" autocomplete="new-password"></label>
    </fieldset>
    <button type="submit">Einrichten</button>
  </form>
<?php endif; ?>
</main>
<?php seitenFuss();
