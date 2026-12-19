<?php
/* Gemeinsamer Kern der Statusseite: Einstellungen, Datenbank, Anmeldung.
 *
 * Die Zugangsdaten stehen NICHT im Repo (das ist öffentlich), sondern in
 * einer Datei außerhalb des Webordners, die einrichten.php einmalig anlegt.
 * Der Deploy (mirror --delete) fasst sie nicht an: Sie liegt entweder
 * neben dem Ordner scarnet.de/ oder in scarnet.de/geheim/, das der
 * Workflow ausdrücklich auslässt.
 *
 * Dateien mit _ am Anfang sind nur zum Einbinden; die .htaccess sperrt sie.
 */

declare(strict_types=1);

if (basename($_SERVER['SCRIPT_FILENAME'] ?? '') === basename(__FILE__)) {
    http_response_code(404);
    exit;
}

date_default_timezone_set('Europe/Berlin');

/* SHA-256 des Einrichtcodes. Den Code selbst kennt nur Maik. Ohne ihn
 * lässt sich einrichten.php nicht benutzen, auch nicht in den Minuten
 * zwischen Hochladen und Einrichten. */
const EINRICHTCODE_SHA256 = 'c20a12395dae2c21c87d79059d947142b165c8cfbf5489360722d9ed5d9b7d5e';

const SCHEMA_STAND   = 2;      // 2: Besucherzähler (19.12.2026)
const STILL_NACH_S   = 300;      // so lange ohne Meldung gilt das Homelab als stumm
const HALTEN_TAGE    = 35;       // Messpunkte älter als das werden gelöscht
const SITZUNG_TAGE   = 7;        // so lange bleibt man angemeldet
const SPERRE_VERSUCHE = 10;      // Fehlversuche (alle zusammen) …
const SPERRE_MINUTEN  = 15;      // … in diesem Zeitraum sperren die Anmeldung

/** Mögliche Orte der geheimen Einstellungen, der erste vorhandene gilt. */
function geheimOrte(): array
{
    $orte = [];
    $env = getenv('STATUS_GEHEIM');
    if ($env) {
        $orte[] = rtrim($env, '/');
    }
    $orte[] = dirname(__DIR__, 2) . '/geheim';   // neben scarnet.de/
    $orte[] = dirname(__DIR__) . '/geheim';      // scarnet.de/geheim (vom Deploy ausgelassen)
    return $orte;
}

function geheimOrdner(): ?string
{
    foreach (geheimOrte() as $ort) {
        if (is_file($ort . '/status.php')) {
            return $ort;
        }
    }
    return null;
}

function einstellungen(): ?array
{
    static $e = false;
    if ($e === false) {
        $ordner = geheimOrdner();
        $e = $ordner ? (require $ordner . '/status.php') : null;
        if (!is_array($e)) {
            $e = null;
        }
    }
    return $e;
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        $e = einstellungen();
        if (!$e) {
            throw new RuntimeException('Statusseite ist noch nicht eingerichtet.');
        }
        $pdo = verbinden($e['db']);
    }
    return $pdo;
}

function verbinden(array $d): PDO
{
    $dsn = sprintf('mysql:host=%s;dbname=%s;charset=utf8mb4', $d['host'], $d['name']);
    if (!empty($d['port'])) {
        $dsn .= ';port=' . (int)$d['port'];
    }
    return new PDO($dsn, $d['benutzer'], $d['passwort'], [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
        PDO::ATTR_TIMEOUT            => 5,
    ]);
}

function schemaAnlegen(PDO $pdo): void
{
    $opt = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
    $pdo->exec("CREATE TABLE IF NOT EXISTS monitore (
        id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        schluessel VARCHAR(64)  NOT NULL UNIQUE,
        name       VARCHAR(150) NOT NULL,
        typ        VARCHAR(40)  NOT NULL DEFAULT '',
        status     TINYINT      NOT NULL DEFAULT 2,
        ms         INT          NULL,
        zert_tage  INT          NULL,
        uptime_1d  DECIMAL(7,6) NULL,
        uptime_30d DECIMAL(7,6) NULL,
        seit       INT UNSIGNED NOT NULL DEFAULT 0,
        zuletzt    INT UNSIGNED NOT NULL DEFAULT 0
    ) $opt");
    $pdo->exec("CREATE TABLE IF NOT EXISTS messungen (
        monitor_id INT UNSIGNED NOT NULL,
        zeit       INT UNSIGNED NOT NULL,
        status     TINYINT      NOT NULL,
        ms         INT          NULL,
        PRIMARY KEY (monitor_id, zeit),
        KEY zeit (zeit)
    ) $opt");
    $pdo->exec("CREATE TABLE IF NOT EXISTS stoerungen (
        id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        monitor_id INT UNSIGNED NOT NULL,
        von        INT UNSIGNED NOT NULL,
        bis        INT UNSIGNED NULL,
        KEY monitor (monitor_id, bis),
        KEY von (von)
    ) $opt");
    $pdo->exec("CREATE TABLE IF NOT EXISTS werte (
        name VARCHAR(40)  NOT NULL PRIMARY KEY,
        wert VARCHAR(255) NOT NULL
    ) $opt");
    $pdo->exec("CREATE TABLE IF NOT EXISTS benutzer (
        id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        name             VARCHAR(60)  NOT NULL UNIQUE,
        hash             VARCHAR(255) NOT NULL,
        erstellt         INT UNSIGNED NOT NULL,
        letzte_anmeldung INT UNSIGNED NULL
    ) $opt");
    $pdo->exec("CREATE TABLE IF NOT EXISTS fehlversuche (
        zeit INT UNSIGNED NOT NULL,
        KEY zeit (zeit)
    ) $opt");
    /* Besucherzähler: nur Tageszahlen je Seite. Die Kennungen (Prüfsumme
     * aus IP und Browser mit einem täglich neuen Zufallsschlüssel) gelten
     * nur für den laufenden Tag und werden beim Tageswechsel gelöscht. */
    $pdo->exec("CREATE TABLE IF NOT EXISTS besuche (
        tag      DATE         NOT NULL,
        seite    VARCHAR(20)  NOT NULL,
        aufrufe  INT UNSIGNED NOT NULL DEFAULT 0,
        besucher INT UNSIGNED NOT NULL DEFAULT 0,
        PRIMARY KEY (tag, seite)
    ) $opt");
    $pdo->exec("CREATE TABLE IF NOT EXISTS besuch_kennungen (
        seite   VARCHAR(20) NOT NULL,
        kennung BINARY(16)  NOT NULL,
        PRIMARY KEY (seite, kennung)
    ) $opt");
    wertSetzen('schema', (string)SCHEMA_STAND, $pdo);
}

/** Legt fehlende Tabellen nach, wenn der Code neuer ist als die Datenbank. */
function schemaPruefen(): void
{
    if ((int)(wert('schema') ?? 0) < SCHEMA_STAND) {
        schemaAnlegen(db());
    }
}

function wert(string $name, ?PDO $pdo = null): ?string
{
    $st = ($pdo ?? db())->prepare('SELECT wert FROM werte WHERE name = ?');
    $st->execute([$name]);
    $w = $st->fetchColumn();
    return $w === false ? null : (string)$w;
}

function wertSetzen(string $name, string $wert, ?PDO $pdo = null): void
{
    ($pdo ?? db())->prepare('INSERT INTO werte (name, wert) VALUES (?, ?)
        ON DUPLICATE KEY UPDATE wert = VALUES(wert)')->execute([$name, $wert]);
}

/* ---------------- Anmeldung ---------------- */

function sitzungStarten(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    /* Eigener Ablageort, damit nicht die Aufräumregeln des geteilten
     * Webspace (oft 24 Minuten) die Anmeldung beenden. */
    $ordner = geheimOrdner();
    if ($ordner) {
        $pfad = $ordner . '/sitzungen';
        if (!is_dir($pfad)) {
            @mkdir($pfad, 0700, true);
        }
        if (is_dir($pfad) && is_writable($pfad)) {
            session_save_path($pfad);
        }
    }
    $dauer = SITZUNG_TAGE * 86400;
    ini_set('session.gc_maxlifetime', (string)$dauer);
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    session_name('scarnet_status');
    session_set_cookie_params([
        'lifetime' => $dauer,
        'path'     => '/status/',
        'secure'   => istHttps(),
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
    session_start();
}

function istHttps(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https')
        || (($_SERVER['SERVER_PORT'] ?? '') === '443');
}

function angemeldet(): ?array
{
    sitzungStarten();
    $id = $_SESSION['benutzer'] ?? null;
    if (!$id) {
        return null;
    }
    $st = db()->prepare('SELECT id, name FROM benutzer WHERE id = ?');
    $st->execute([$id]);
    $b = $st->fetch();
    return $b ?: null;
}

function anmeldungPflicht(): array
{
    if (!einstellungen()) {
        weiter('einrichten.php');
    }
    $b = angemeldet();
    if (!$b) {
        weiter('anmelden.php');
    }
    return $b;
}

function formSchluessel(): string
{
    sitzungStarten();
    if (empty($_SESSION['form'])) {
        $_SESSION['form'] = bin2hex(random_bytes(16));
    }
    return $_SESSION['form'];
}

function formPruefen(): bool
{
    sitzungStarten();
    $gesendet = (string)($_POST['form'] ?? '');
    return !empty($_SESSION['form']) && hash_equals($_SESSION['form'], $gesendet);
}

function gesperrt(): bool
{
    $grenze = time() - SPERRE_MINUTEN * 60;
    db()->prepare('DELETE FROM fehlversuche WHERE zeit < ?')->execute([$grenze]);
    $n = (int)db()->query('SELECT COUNT(*) FROM fehlversuche')->fetchColumn();
    return $n >= SPERRE_VERSUCHE;
}

/* ---------------- Ausgabe ---------------- */

function h(?string $s): string
{
    return htmlspecialchars((string)$s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function weiter(string $ziel): never
{
    header('Location: ' . $ziel, true, 303);
    exit;
}

function keinZwischenspeicher(): void
{
    header('Cache-Control: no-store, max-age=0');
    header('X-Robots-Tag: noindex, nofollow');
    header('X-Frame-Options: DENY');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: same-origin');
    header("Content-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; form-action 'self'");
}

function vorSoLangem(int $sekunden): string
{
    if ($sekunden < 90) {
        return $sekunden . ' Sekunden';
    }
    $m = intdiv($sekunden, 60);
    if ($m < 90) {
        return $m . ' Minuten';
    }
    $s = intdiv($m, 60);
    if ($s < 48) {
        return $s . ' Stunden';
    }
    return intdiv($s, 24) . ' Tagen';
}

/** Dauer kurz. $nachSeit: Dativ für „seit 3 Tagen“, sonst „3 Tage“. */
function dauer(int $sekunden, bool $nachSeit = false): string
{
    if ($sekunden < 60) {
        return $sekunden . ' s';
    }
    $m = intdiv($sekunden, 60);
    if ($m < 60) {
        return $m . ' min';
    }
    $s = intdiv($m, 60);
    $rest = $m % 60;
    if ($s < 48) {
        return $s . ' h' . ($rest ? ' ' . $rest . ' min' : '');
    }
    $t = intdiv($s, 24);
    $h = $s % 24;
    return $t . ($nachSeit ? ' Tagen' : ' Tage') . ($h ? ' ' . $h . ' h' : '');
}

function prozent(?float $anteil): string
{
    if ($anteil === null) {
        return '–';
    }
    $p = $anteil * 100;
    $stellen = $p >= 99.995 ? 0 : 2;
    return number_format($p, $stellen, ',', '.') . ' %';
}

/** Kopf mit Menü — wie auf den anderen Seiten, Reiter „Status“ hervorgehoben. */
function seitenKopf(string $titel, string $zusatz = ''): void
{
    keinZwischenspeicher();
    header('Content-Type: text/html; charset=utf-8');
    echo '<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>' . h($titel) . ' — scaRnet</title>
<link rel="icon" type="image/png" href="/favicon.png">
<link rel="preload" href="/schriften/space-grotesk.woff2" as="font" type="font/woff2" crossorigin>
' . $zusatz . '
<style>
' . file_get_contents(__DIR__ . '/_stil.css') . '
</style>
</head>
<body>
<nav class="nav">
  <span class="mark">Menü</span>
  <div class="tabs">
    <a href="/">Start</a>
    <a href="/rauchfrei.html">Rauchfrei</a>
    <a href="/feuerwehr/">Feuerwehr</a>
    <a href="/status/" aria-current="page">Status</a>
  </div>
</nav>
';
}

function seitenFuss(bool $abmelden = false): void
{
    echo '<footer class="fuss">';
    if ($abmelden) {
        echo '<form method="post" action="abmelden.php"><input type="hidden" name="form" value="' . h(formSchluessel()) . '"><button type="submit" class="leise">Abmelden</button></form>';
    }
    echo '<nav class="rechtsfuss"><a href="/impressum.html">Impressum</a><a href="/datenschutz.html">Datenschutz</a></nav></footer>
<script src="/status/menue.js"></script>
</body>
</html>';
}
