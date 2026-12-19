<?php
/* Nimmt die Meldung aus dem Homelab entgegen (homelab/status-melden.py,
 * läuft jede Minute auf der Uptime-Kuma-VM). Das Homelab ruft hier an,
 * nicht umgekehrt — zu Hause muss dafür kein Port offen sein.
 *
 * POST, JSON, Kopfzeile X-Status-Token. Gespeichert werden nur Name, Typ,
 * Zustand, Antwortzeit, Zertifikatstage und Verfügbarkeit der Dienste;
 * Adressen und Hostnamen schickt das Skript gar nicht erst mit.
 */

declare(strict_types=1);
require __DIR__ . '/_kern.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');

function antwort(int $code, array $daten): never
{
    http_response_code($code);
    echo json_encode($daten, JSON_UNESCAPED_UNICODE);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    antwort(405, ['fehler' => 'nur POST']);
}
$e = einstellungen();
if (!$e || empty($e['token_sha256'])) {
    antwort(503, ['fehler' => 'nicht eingerichtet']);
}

/* Eigene Kopfzeile statt Authorization: Manche Apache-/PHP-Kombinationen
 * auf geteiltem Webspace reichen Authorization nicht an PHP durch. */
$token = (string)($_SERVER['HTTP_X_STATUS_TOKEN'] ?? '');
if ($token === '' && preg_match('/^Bearer\s+(\S+)$/', (string)($_SERVER['HTTP_AUTHORIZATION'] ?? ''), $m)) {
    $token = $m[1];
}
if ($token === '' || !hash_equals($e['token_sha256'], hash('sha256', $token))) {
    usleep(500000);
    antwort(403, ['fehler' => 'falscher Schlüssel']);
}

$roh = file_get_contents('php://input', false, null, 0, 256 * 1024);
$daten = json_decode((string)$roh, true);
if (!is_array($daten) || !isset($daten['monitore']) || !is_array($daten['monitore'])) {
    antwort(400, ['fehler' => 'kein gültiges JSON']);
}

$jetzt = time();
$pdo = db();

$hole   = $pdo->prepare('SELECT id, status FROM monitore WHERE schluessel = ?');
$neu    = $pdo->prepare('INSERT INTO monitore (schluessel, name, typ, status, ms, zert_tage, uptime_1d, uptime_30d, seit, zuletzt)
                         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
/* seit zuerst: MySQL wertet SET von links nach rechts aus, status ist danach schon neu. */
$pflege = $pdo->prepare('UPDATE monitore SET seit = IF(status = ?, seit, ?), name = ?, typ = ?, status = ?, ms = ?,
                         zert_tage = ?, uptime_1d = ?, uptime_30d = ?, zuletzt = ? WHERE id = ?');
$mess   = $pdo->prepare('INSERT IGNORE INTO messungen (monitor_id, zeit, status, ms) VALUES (?, ?, ?, ?)');
$auf    = $pdo->prepare('INSERT INTO stoerungen (monitor_id, von) VALUES (?, ?)');
$zu     = $pdo->prepare('UPDATE stoerungen SET bis = ? WHERE monitor_id = ? AND bis IS NULL');
$offen  = $pdo->prepare('SELECT COUNT(*) FROM stoerungen WHERE monitor_id = ? AND bis IS NULL');

function zahlOderNull($w, bool $ganz = true)
{
    if ($w === null || $w === '' || !is_numeric($w)) {
        return null;
    }
    return $ganz ? (int)round((float)$w) : max(0.0, min(1.0, (float)$w));
}

$anzahl = 0;
$pdo->beginTransaction();
try {
    foreach (array_slice($daten['monitore'], 0, 200) as $m) {
        if (!is_array($m) || !isset($m['name'], $m['status'])) {
            continue;
        }
        $schluessel = mb_substr((string)($m['id'] ?? $m['name']), 0, 64);
        $name   = mb_substr(trim((string)$m['name']), 0, 150);
        $typ    = mb_substr((string)($m['typ'] ?? ''), 0, 40);
        $status = (int)$m['status'];
        if ($name === '' || $status < 0 || $status > 3) {
            continue;
        }
        $ms   = zahlOderNull($m['ms'] ?? null);
        $zert = zahlOderNull($m['zertTage'] ?? null);
        $u1   = zahlOderNull($m['uptime1d'] ?? null, false);
        $u30  = zahlOderNull($m['uptime30d'] ?? null, false);

        $hole->execute([$schluessel]);
        $alt = $hole->fetch();
        if ($alt) {
            $id = (int)$alt['id'];
            $pflege->execute([$status, $jetzt, $name, $typ, $status, $ms, $zert, $u1, $u30, $jetzt, $id]);
        } else {
            $neu->execute([$schluessel, $name, $typ, $status, $ms, $zert, $u1, $u30, $jetzt, $jetzt]);
            $id = (int)$pdo->lastInsertId();
        }
        $mess->execute([$id, $jetzt, $status, $ms]);

        $offen->execute([$id]);
        $istOffen = (int)$offen->fetchColumn() > 0;
        if ($status === 0 && !$istOffen) {
            $auf->execute([$id, $jetzt]);
        } elseif ($status === 1 && $istOffen) {
            $zu->execute([$jetzt, $id]);
        }
        $anzahl++;
    }
    wertSetzen('letzte_meldung', (string)$jetzt, $pdo);
    $pdo->commit();
} catch (Throwable $t) {
    $pdo->rollBack();
    error_log('status/melden: ' . $t->getMessage());
    antwort(500, ['fehler' => 'Datenbank']);
}

/* Ab und zu aufräumen, statt einen Cronjob zu brauchen. */
if (random_int(1, 60) === 1) {
    $grenze = $jetzt - HALTEN_TAGE * 86400;
    $pdo->prepare('DELETE FROM messungen WHERE zeit < ? LIMIT 50000')->execute([$grenze]);
    $pdo->prepare('DELETE FROM stoerungen WHERE bis IS NOT NULL AND bis < ?')->execute([$jetzt - 180 * 86400]);
    $pdo->prepare('DELETE FROM monitore WHERE zuletzt < ?')->execute([$grenze]);
}

antwort(200, ['ok' => true, 'monitore' => $anzahl]);
