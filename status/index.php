<?php
/* Übersicht: Gesamtlage, jeder Dienst mit 24-Stunden-Leiste, Störungen.
 * Lädt sich jede Minute neu — so oft meldet das Homelab. */
declare(strict_types=1);
require __DIR__ . '/_kern.php';

$ich = anmeldungPflicht();
$pdo = db();
$jetzt = time();

$letzte = (int)(wert('letzte_meldung') ?? 0);
$stumm  = $letzte === 0 || ($jetzt - $letzte) > STILL_NACH_S;

/* Nur Dienste, die in der letzten Meldung dabei waren; in Uptime Kuma
 * gelöschte oder pausierte verschwinden so von selbst. */
$dienste = $pdo->prepare('SELECT * FROM monitore WHERE zuletzt >= ? ORDER BY status = 1, name');
$dienste->execute([$letzte - 120]);
$dienste = $dienste->fetchAll();

$gestoert = array_values(array_filter($dienste, fn($d) => (int)$d['status'] === 0));

/* 24-Stunden-Leiste: 48 Felder zu 30 Minuten. Ein Feld ist rot, sobald
 * darin ein Messpunkt „down“ war. */
$start = $jetzt - 86400;
$st = $pdo->prepare('SELECT monitor_id, FLOOR((zeit - ?) / 1800) AS feld,
        SUM(status = 0) AS ab, SUM(status = 1) AS an, SUM(status = 3) AS wartung
    FROM messungen WHERE zeit >= ? GROUP BY monitor_id, feld');
$st->execute([$start, $start]);
$leisten = [];
foreach ($st as $r) {
    $f = (int)$r['feld'];
    if ($f < 0 || $f > 47) {
        continue;
    }
    $leisten[(int)$r['monitor_id']][$f] = $r['ab'] > 0 ? 0 : ($r['an'] > 0 ? 1 : ($r['wartung'] > 0 ? 3 : 2));
}

$st = $pdo->query('SELECT s.von, s.bis, m.name FROM stoerungen s JOIN monitore m ON m.id = s.monitor_id
    WHERE s.bis IS NULL OR s.von >= UNIX_TIMESTAMP() - 14 * 86400 ORDER BY s.bis IS NULL DESC, s.von DESC LIMIT 30');
$stoerungen = $st->fetchAll();

$zustandText = [0 => 'gestört', 1 => 'läuft', 2 => 'prüft', 3 => 'Wartung'];

seitenKopf('Status', '<meta http-equiv="refresh" content="60">');
?>
<main class="wrap">
  <h1>Status</h1>
  <p class="lede">Was im Homelab läuft — gemeldet von Uptime Kuma, jede Minute.</p>
  <nav class="unterreiter" aria-label="Bereich"><a href="./" aria-current="page">Dienste</a><a href="besucher.php">Besucher</a></nav>

  <?php if ($letzte === 0): ?>
    <div class="lage stumm"><span class="puls" aria-hidden="true"></span><div>
      <div class="gross">Noch keine Meldung</div>
      <div class="klein">Sobald das Skript auf der Uptime-Kuma-VM läuft, erscheinen hier die Dienste.</div>
    </div></div>
  <?php elseif ($stumm): ?>
    <div class="lage stumm"><span class="puls" aria-hidden="true"></span><div>
      <div class="gross">Das Homelab meldet sich seit <?= h(vorSoLangem($jetzt - $letzte)) ?> nicht</div>
      <div class="klein">Internet, Strom oder die Uptime-Kuma-VM sind vermutlich weg. Unten steht der letzte bekannte Stand.</div>
    </div></div>
  <?php elseif ($gestoert): ?>
    <div class="lage stoerung"><span class="puls" aria-hidden="true"></span><div>
      <div class="gross"><?= count($gestoert) === 1 ? '1 Dienst ist gestört' : count($gestoert) . ' Dienste sind gestört' ?></div>
      <div class="klein"><?= h(implode(', ', array_map(fn($d) => $d['name'], $gestoert))) ?></div>
    </div></div>
  <?php else: ?>
    <div class="lage"><span class="puls" aria-hidden="true"></span><div>
      <div class="gross">Alles läuft</div>
      <div class="klein"><?= count($dienste) ?> Dienste überwacht, keiner gestört.</div>
    </div></div>
  <?php endif; ?>
  <?php if ($letzte): ?>
    <p class="stand">Letzte Meldung: <?= h(date('d.m.Y, H:i:s', $letzte)) ?> Uhr</p>
  <?php endif; ?>

  <?php if ($dienste): ?>
  <h2>Dienste</h2>
  <ul class="dienste">
    <?php foreach ($dienste as $d):
        $s = (int)$d['status'];
        $id = (int)$d['id']; ?>
    <li class="dienst s<?= $s ?><?= $stumm ? ' alt' : '' ?>">
      <div class="zeile">
        <span class="punkt" aria-hidden="true"></span>
        <span class="name"><?= h($d['name']) ?></span>
        <span class="typ"><?= h($d['typ']) ?></span>
        <span class="werte">
          <span class="zustand"><?= h($zustandText[$s] ?? '?') ?><?php if ($d['seit']): ?> seit <?= h(dauer($jetzt - (int)$d['seit'], true)) ?><?php endif; ?></span>
          <?php if ($d['ms'] !== null && $s === 1): ?><span><b><?= (int)$d['ms'] ?></b> ms</span><?php endif; ?>
          <?php if ($d['uptime_30d'] !== null): ?><span title="Verfügbarkeit laut Uptime Kuma">24 h <b><?= h(prozent($d['uptime_1d'] === null ? null : (float)$d['uptime_1d'])) ?></b></span><span title="Verfügbarkeit laut Uptime Kuma">30 T <b><?= h(prozent((float)$d['uptime_30d'])) ?></b></span><?php endif; ?>
          <?php if ($d['zert_tage'] !== null): ?><span class="<?= (int)$d['zert_tage'] < 14 ? 'warnung' : '' ?>">Zertifikat <?= (int)$d['zert_tage'] ?> Tage</span><?php endif; ?>
        </span>
      </div>
      <div class="leiste" role="img" aria-label="Verlauf der letzten 24 Stunden">
        <?php for ($f = 0; $f < 48; $f++): ?><i class="b<?= $leisten[$id][$f] ?? 'x' ?>"></i><?php endfor; ?>
      </div>
    </li>
    <?php endforeach; ?>
  </ul>
  <div class="leiste-achse" aria-hidden="true"><span>vor 24 Stunden</span><span>jetzt</span></div>
  <?php endif; ?>

  <h2>Störungen der letzten 14 Tage</h2>
  <?php if (!$stoerungen): ?>
    <p class="leer">Keine.</p>
  <?php else: ?>
  <table>
    <thead><tr><th>Dienst</th><th>Beginn</th><th>Dauer</th></tr></thead>
    <tbody>
    <?php foreach ($stoerungen as $s): ?>
      <tr>
        <td><?= h($s['name']) ?></td>
        <td class="zahl"><?= h(date('d.m. H:i', (int)$s['von'])) ?></td>
        <td class="zahl"><?php if ($s['bis'] === null): ?><span class="laeuft">läuft seit <?= h(dauer($jetzt - (int)$s['von'], true)) ?></span><?php else: ?><?= h(dauer((int)$s['bis'] - (int)$s['von'])) ?><?php endif; ?></td>
      </tr>
    <?php endforeach; ?>
    </tbody>
  </table>
  <?php endif; ?>
</main>
<?php seitenFuss(true);
