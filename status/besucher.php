<?php
/* Besucherzahlen je Seite. Daten aus zaehlen.php, nur Tageszahlen. */
declare(strict_types=1);
require __DIR__ . '/_kern.php';

anmeldungPflicht();
schemaPruefen();
$pdo = db();

$seiten = ['start' => 'Start', 'rauchfrei' => 'Rauchfrei', 'feuerwehr' => 'Feuerwehr'];
$heute = date('Y-m-d');
$tage = 30;
$ab = date('Y-m-d', strtotime('-' . ($tage - 1) . ' days'));

$st = $pdo->prepare('SELECT tag, seite, aufrufe, besucher FROM besuche WHERE tag >= ? ORDER BY tag');
$st->execute([$ab]);
$z = [];   // $z[tag][seite] = [aufrufe, besucher]
foreach ($st as $r) {
    $z[$r['tag']][$r['seite']] = [(int)$r['aufrufe'], (int)$r['besucher']];
}

function summe(array $z, string $seite, int $vonTagen, int $bisTagen = 0): array
{
    $a = $b = 0;
    for ($i = $bisTagen; $i < $vonTagen; $i++) {
        $t = date('Y-m-d', strtotime("-$i days"));
        $a += $z[$t][$seite][0] ?? 0;
        $b += $z[$t][$seite][1] ?? 0;
    }
    return [$a, $b];
}

$zeitraeume = ['Heute' => [1, 0], 'Gestern' => [2, 1], '7 Tage' => [7, 0], '30 Tage' => [30, 0]];
$gesamtAllzeit = $pdo->query('SELECT MIN(tag) AS seit, SUM(besucher) AS b, SUM(aufrufe) AS a FROM besuche')->fetch();

/* Verlauf: Besucher je Tag, gestapelt nach Seite. */
$max = 1;
$verlauf = [];
for ($i = $tage - 1; $i >= 0; $i--) {
    $t = date('Y-m-d', strtotime("-$i days"));
    $werte = [];
    foreach ($seiten as $k => $_) {
        $werte[$k] = $z[$t][$k][1] ?? 0;
    }
    $verlauf[$t] = $werte;
    $max = max($max, array_sum($werte));
}

seitenKopf('Besucher', '<meta http-equiv="refresh" content="300">');
?>
<main class="wrap">
  <h1>Besucher</h1>
  <p class="lede">Wie viele Menschen Start, Rauchfrei und Feuerwehr aufrufen — ohne Cookies, ohne gespeicherte IP.</p>
  <nav class="unterreiter" aria-label="Bereich"><a href="./">Dienste</a><a href="besucher.php" aria-current="page">Besucher</a></nav>

  <h2>Überblick</h2>
  <div class="tabelle-rollen">
  <table class="zahlen">
    <thead><tr><th>Seite</th><?php foreach ($zeitraeume as $name => $_): ?><th><?= h($name) ?></th><?php endforeach; ?></tr></thead>
    <tbody>
    <?php foreach ($seiten as $k => $name): ?>
      <tr>
        <td class="seite"><span class="farbe f-<?= $k ?>" aria-hidden="true"></span><?= h($name) ?></td>
        <?php foreach ($zeitraeume as [$von, $bis]): [$a, $b] = summe($z, $k, $von, $bis); ?>
          <td class="zahl"><b><?= $b ?></b><span class="aufrufe"><?= $a ?><span class="lang"> Aufrufe</span></span></td>
        <?php endforeach; ?>
      </tr>
    <?php endforeach; ?>
    </tbody>
  </table>
  </div>
  <p class="hinweis">Fett: Besucher, darunter Aufrufe. Ein Besucher zählt je Seite und Tag einmal; wer an
    drei Tagen kommt, steckt in „7 Tage“ dreimal drin. Deine eigenen Besuche zählen nicht, solange du hier angemeldet bist.</p>

  <h2>Letzte 30 Tage</h2>
  <div class="verlauf" role="img" aria-label="Besucher je Tag in den letzten 30 Tagen">
    <?php foreach ($verlauf as $t => $werte): $sum = array_sum($werte); ?>
      <div class="tag" title="<?= h(date('d.m.', strtotime($t))) ?>: <?= $sum ?> Besucher">
        <?php foreach (array_reverse($werte, true) as $k => $w): if ($w > 0): ?>
          <i class="f-<?= $k ?>" style="height:<?= round($w / $max * 100, 2) ?>%"></i>
        <?php endif; endforeach; ?>
      </div>
    <?php endforeach; ?>
  </div>
  <div class="leiste-achse" aria-hidden="true"><span><?= h(date('d.m.', strtotime($ab))) ?></span><span>Spitze: <?= $max ?> am Tag</span><span>heute</span></div>
  <p class="legende"><?php foreach ($seiten as $k => $name): ?><span><span class="farbe f-<?= $k ?>"></span><?= h($name) ?></span><?php endforeach; ?></p>

  <?php if ($gesamtAllzeit && $gesamtAllzeit['seit']): ?>
    <p class="stand">Gezählt seit <?= h(date('d.m.Y', strtotime($gesamtAllzeit['seit']))) ?>: <?= (int)$gesamtAllzeit['b'] ?> Besucher, <?= (int)$gesamtAllzeit['a'] ?> Aufrufe.</p>
  <?php else: ?>
    <p class="leer">Noch keine Besuche gezählt.</p>
  <?php endif; ?>
</main>
<?php seitenFuss(true);
