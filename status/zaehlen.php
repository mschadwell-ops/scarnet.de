<?php
/* Besucherzähler ohne Cookies und ohne gespeicherte IP.
 *
 * Eingebunden als unsichtbares Bild auf Start, Rauchfrei und Feuerwehr:
 *   <img src="/status/zaehlen.php?s=start" alt="" width="1" height="1" ...>
 *
 * Pro Seite und Tag werden zwei Zahlen hochgezählt: Aufrufe und Besucher.
 * Ob ein Aufruf ein neuer Besucher ist, entscheidet eine Prüfsumme aus
 * IP-Adresse, Browserkennung und einem Zufallsschlüssel, der jeden Tag neu
 * erzeugt wird. Beim Tageswechsel werden Schlüssel und alle Prüfsummen
 * gelöscht; danach lässt sich niemand mehr zuordnen. Die IP selbst wird
 * nie gespeichert. Gleiches Verfahren wie bei Plausible oder Fathom.
 *
 * Nicht gezählt: Bots nach Browserkennung und Maik selbst, solange er im
 * Status angemeldet ist (das Sitzungs-Cookie gilt für /status/).
 */
declare(strict_types=1);
require __DIR__ . '/_kern.php';

const SEITEN = ['start', 'rauchfrei', 'feuerwehr'];

function bildAus(): never
{
    header('Content-Type: image/gif');
    header('Cache-Control: no-store, max-age=0');
    header('X-Robots-Tag: noindex, nofollow');
    echo base64_decode('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7');
    exit;
}

$seite = (string)($_GET['s'] ?? '');
$ua    = (string)($_SERVER['HTTP_USER_AGENT'] ?? '');

if (!in_array($seite, SEITEN, true) || !einstellungen()
    || $ua === '' || preg_match('/bot|crawl|spider|slurp|preview|fetch|curl|wget|python|httpclient|monitor|uptime|headless|lighthouse/i', $ua)
    || isset($_COOKIE['scarnet_status'])) {
    bildAus();
}

try {
    schemaPruefen();
    $pdo = db();
    $heute = date('Y-m-d');

    /* Tageswechsel: neuer Schlüssel, alte Kennungen weg. */
    if (wert('salz_tag') !== $heute) {
        $pdo->beginTransaction();
        $st = $pdo->prepare("SELECT wert FROM werte WHERE name = 'salz_tag' FOR UPDATE");
        $st->execute();
        if ($st->fetchColumn() !== $heute) {
            $pdo->exec('DELETE FROM besuch_kennungen');
            wertSetzen('salz', bin2hex(random_bytes(32)), $pdo);
            wertSetzen('salz_tag', $heute, $pdo);
        }
        $pdo->commit();
    }

    $ip = (string)($_SERVER['REMOTE_ADDR'] ?? '');
    $kennung = substr(hash('sha256', wert('salz') . '|' . $ip . '|' . $ua . '|' . $seite, true), 0, 16);

    $neu = $pdo->prepare('INSERT IGNORE INTO besuch_kennungen (seite, kennung) VALUES (?, ?)');
    $neu->execute([$seite, $kennung]);
    $istNeu = $neu->rowCount() === 1 ? 1 : 0;

    $pdo->prepare('INSERT INTO besuche (tag, seite, aufrufe, besucher) VALUES (?, ?, 1, ?)
        ON DUPLICATE KEY UPDATE aufrufe = aufrufe + 1, besucher = besucher + VALUES(besucher)')
        ->execute([$heute, $seite, $istNeu]);

    /* Tageszahlen älter als zwei Jahre braucht niemand. */
    if (random_int(1, 500) === 1) {
        $pdo->prepare('DELETE FROM besuche WHERE tag < ?')->execute([date('Y-m-d', strtotime('-2 years'))]);
    }
} catch (Throwable $t) {
    error_log('status/zaehlen: ' . $t->getMessage());
}

bildAus();
