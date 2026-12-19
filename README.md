# scarnet.de

Statische Startseite für [scarnet.de](https://scarnet.de), ausgeliefert vom Webspace
bei united-domains, Quelle ist der Branch `main`. Kein Build, kein Generator — was hier liegt, ist die Seite.

## Dateien

| Datei | Zweck |
|---|---|
| `index.html` | Startseite: Hero-Bild und Menü |
| `rauchfrei.html` | Reiter „Rauchfrei“ — Zähler mit 3D-Himmel; Gestaltung in `css/`, Logik in `js/` |
| `js/himmel.js` | Der 3D-Himmel im Rauchfrei-Bereich, reines WebGL ohne Bibliothek |
| `impressum.html` | Anbieterkennzeichnung nach § 5 DDG |
| `datenschutz.html` | Datenschutzerklärung |
| `Welcome.jpg` | Hero-Bild quer (1672 × 941), ab Viewport ≥ 769 px |
| `Welcome-mobile.jpg` | Hero-Bild hoch (941 × 1672), bis Viewport ≤ 768 px |
| `.htaccess` | Apache: Umleitung www/http auf https://scarnet.de, Zwischenspeicher 10 Minuten |
| `robots.txt` | hält den persönlichen Bereich aus Suchmaschinen |
| `status/` | Reiter „Status“ — Homelab-Zustand hinter Anmeldung, **PHP + MySQL** (siehe unten) |
| `homelab/` | Meldeskript für die Uptime-Kuma-VM, wird nicht hochgeladen |
| `feuerwehr/` | Landingpage „Wasser marsch!“ mit Lösch-Animation — **gebaute Ausgabe**, nicht von Hand bearbeiten (siehe unten) |

## Unterseite /feuerwehr

**Besucherzähler:** Vor `</body>` steht in `feuerwehr/index.html` von Hand
`<img src="/status/zaehlen.php?s=feuerwehr" alt="" width="1" height="1" hidden>`.
Beim nächsten Astro-Bau geht das verloren — die Zeile gehört in die Quelle
(Layout, vor `</body>`), ebenso der Menüpunkt `<a href="/status/">Status</a>`.

`feuerwehr/` ist die Ausgabe eines Astro-Projekts (Astro, Tailwind, GSAP, Lenis).
Die Quelle liegt auf dem Windows-PC unter
`C:\Users\Admin\Documents\Websites\scarnet-feuerwehr`. Ändern heißt: dort
bearbeiten, `npm.cmd run build`, den Inhalt von `dist/` nach `feuerwehr/`
kopieren (vorher den alten Inhalt löschen, die Dateinamen tragen Prüfsummen).

- Die Assets liegen in `feuerwehr/assets/`, **nicht** in `_astro/`: Das stammt aus der Zeit
  mit GitHub Pages (Jekyll), das keine Ordner mit `_` am Anfang veröffentlicht.
- Alles kommt von scarnet.de — Schriften (Archivo, Big Shoulders Display) und
  Skripte sind mitgebaut, Lizenztexte in `feuerwehr/LIZENZEN/`.
- Impressum und Datenschutz verlinkt die Seite auf die zentralen Dateien im
  Hauptverzeichnis. Die Schriften sind in `datenschutz.html` genannt.
- Ist im Betriebssystem „Animationen reduzieren“ an, zeigt die Seite ein
  Standbild mit Startknopf. Zum Testen `?animation` an die Adresse hängen.

Jede Seite ist für sich vollständig — kein gemeinsames Stylesheet, kein
Skript von außen, nichts von einem fremden Server. Das ist Absicht:
So läuft jede Datei auch per Doppelklick lokal, und es geht nichts an Dritte
raus, was datenschutzrechtlich relevant wäre.

## Schriften

In `schriften/` liegen drei variable WOFF2 mit ihren Lizenztexten (alle SIL
Open Font License, bezogen über Fontsource). **Benutzt wird eine:
Space Grotesk.** Die anderen beiden liegen bereit, kosten den Besucher aber
nichts — einen `@font-face`-Block, auf den keine Regel zeigt, lädt kein
Browser. Nachgemessen: beim Abruf der Startseite geht genau eine
Schriftanfrage raus.

| Datei | Größe | Gewichte |
|---|---|---|
| `space-grotesk.woff2` | 21 KB | 300–700, **aktiv** |
| `manrope.woff2` | 24 KB | 200–800 |
| `inter.woff2` | 47 KB | 100–900 |

Umschalten heißt: `--sans` in `impressum.html` und `datenschutz.html` ändern,
die `font-family` auf `html, body` in `index.html`, **und den Preload in
`index.html` mitziehen** — sonst wird die falsche Schrift vorgeladen.

**Ausnahme Rauchfrei:** Seit Fassung 27 (Dezember 2026) trägt der
Rauchfrei-Bereich **Manrope**, freundlicher und runder als Space Grotesk.
Eingestellt in `css/rauchfrei.css` (`--sans`) und vorgeladen in
`rauchfrei.html`. Wer dort wechselt, zieht beides mit, zählt `FASSUNG` hoch
und ändert den Absatz „Keine Einbindung Dritter“ in `datenschutz.html`.

Geladen wird nur die lateinische Teilmenge; die deckt äöü und ß ab, `latin-ext`
wäre für Deutsch unnötiger Ballast. Npm wurde nur zum Beschaffen gebraucht —
die Seite bleibt buildfrei, die Dateien liegen im Repo.

## Ein neuer Menüpunkt

Das Menü steht als `<nav class="nav">` in jeder Seite. Neuer Reiter heißt:
in `index.html` und in allen bestehenden Seiten eine Zeile in `.tabs`
ergänzen, und auf der neuen Seite bekommt der eigene Reiter
`aria-current="page"`. Bei drei Seiten ist das Kopieren billiger als eine
gemeinsame Datei, die jede Seite erst laden müsste. Ab etwa sechs Reitern
lohnt sich der Umbau.

## Der Rauchfrei-Bereich seit Fassung 27

**Keine Anmeldung mehr** (seit 10.12.2026). Wer die Seite zum ersten Mal
öffnet, landet in der Ersteinrichtung; wer schon Zahlen im Browser hat, direkt
beim Zähler. `setup.html`, die Prüfsummen-Liste `KONTEN` und der SHA-256 in
`basis.js` sind entfernt.

Bis Fassung 26 lagen die Daten in `scarnet.rauchfrei.v1` unter der Kennung des
Kontos. Seitdem liegt das eine Profil dort unter dem Schlüssel `ich`. Beim
ersten Besuch übernimmt `profilHolen()` das alte Profil: zuerst das Konto, mit
dem der Browser zuletzt angemeldet war (`scarnet.rauchfrei.sitzung`, wird danach
gelöscht), sonst das mit dem frühesten Start. Die alten Einträge bleiben liegen,
damit bei einer falschen Wahl nichts verloren ist. Unter „Einstellungen und
Daten“ löscht **Alles löschen** den ganzen Speicher und startet neu.

**Gestaltung „Morgenhimmel“.** Hell statt des früheren dunklen Grüns. Oben
liegt ein 3D-Himmel (`js/himmel.js`): volumetrische Wolken per Raymarching
durch Rauschen, Himmelsverlauf mit Horizontdunst und eine Sonne, deren Licht
durch die Wolken streut (seit Fassung 32; vorher Kugelwolken, zu comichaft).
Gerechnet wird mit begrenztem Pixelbudget und höchstens 30 Bildern je
Sekunde, auf dem Handy mit weniger Schritten; wird es zäh, sinkt das Budget
von selbst. Reines WebGL, keine Bibliothek, nichts von außen. Zwei
Werte kommen aus der Anwendung über `window.HIMMEL`:

- `dunst` — der Rauch des ersten Tages. Der Himmel ist zu Beginn grau
  verhangen und klart in 24 Stunden auf.
- `sonne` — die Stunden bis zum nächsten Tag. Die Sonne steigt mit.

Ohne WebGL bleibt ein CSS-Verlauf stehen; bei „Bewegung reduzieren“ steht der
Himmel still. Läuft er außer Sicht oder ist der Tab im Hintergrund, rechnet er
nicht.

Die Tageszahl steht in einem Ring aus 24 Strichen, einer je Stunde bis zum
nächsten freigeschalteten Tag.

**Ein Kartenstandard** (seit Fassung 28): Unter dem Himmel ist jedes Feld ein
weißes Blatt mit derselben Kopfzeile (Symbol, Titel, Zahl als Pille) und
Himmelblau als einzigem Akzent. Keine freistehenden Zwischenüberschriften und
keine Sonderfarben je Karte mehr. „Für zwischendurch“ ist eine Karte mit Spruch
und Vorschlag. Neu ist die Karte **Nächste große Marke**: ein Balken von der
zuletzt erreichten zur nächsten Marke aus `TROPHAEEN` und alle Marken als
Punkte auf einer Linie.

**Reihenfolge** (seit Fassung 29): Als Nächstes, Nächste große Marke, Gespart,
Kennzahlen, dann Freigeschaltet und **Verlangen überstanden** (früher
„Standhaft“; zählt, wie oft man über den Krisenknopf eine Welle ausgesessen
hat, und erklärt das jetzt in einem Satz), zuletzt Für zwischendurch.

**Krisenknopf** (seit Fassung 30): heißt „Schmacht?“ statt „Schwach?“, ist
gut sichtbar und himmelblau, mit einem atmenden Kreis. Hintergrund in
CLAUDE.md, Abschnitt 5.

## Wo die Daten liegen

Ausschließlich im `localStorage` des jeweiligen Browsers. Nichts wird
übertragen, es gibt keinen Server und keine Datenbank. Das bedeutet auch:
Handy und Laptop wissen nichts voneinander. Für den Umzug gibt es unter
„Einstellungen und Daten“ einen Export und einen Import.

Ist der Speicher gesperrt, etwa im privaten Modus, läuft die Seite weiter
und weist darauf hin, dass nichts gesichert wird.

## Tageserfolge

`rauchfrei.html` zeigt für jeden Tag einen eigenen Erfolg. Die Quellen dafür,
in dieser Reihenfolge:

1. `TAGE` — 90 handgeschriebene Einträge für die ersten 90 Tage. Dort gibt es
   belegte körperliche Veränderungen im Tagesabstand.
2. `LANGZEIT` — dokumentierte Marken an ihren Tagen: 4 Monate, ein halbes Jahr,
   9 Monate, 1, 2, 3, 5, 10 und 15 Jahre.
3. Sonst ein aus den eigenen Zahlen **errechneter** Erfolg — nicht gerauchte
   Zigaretten, gespartes Geld, zurückgerechnete Lebenszeit, abgeschlossene
   Wochen und Monate.

Der dritte Weg ist Absicht: Der Körper tut nicht an jedem einzelnen Tag etwas
neu Dokumentiertes, und erfundene Medizin für Tag 243 wäre schlechter als eine
wahre Zahl. Geprüft über 10 Jahre: kein Tag ohne Eintrag, kein Tag gleich wie
der Vortag, 3.608 verschiedene Texte.

## Impressum und Datenschutz

`impressum.html` und `datenschutz.html` sind zwei getrennte Seiten. Getrennt,
weil die Datenschutzerklärung nach Art. 13 DSGVO für sich erreichbar sein muss
und nicht unter dem Impressum versteckt gehört.

Verlinkt sind sie **nicht im Menü, sondern in einer Fußzeile** (`.rechtsfuss`)
auf der Startseite und im Rauchfrei-Bereich. Mit vier Reitern scrollt die
Menüleiste auf einem 375 Pixel breiten Display seitwärts, und der letzte
Eintrag fällt aus dem Bild — ausgerechnet der, der leicht erreichbar sein muss.
Unten sucht ihn ohnehin jeder zuerst.

Auf der Startseite liegt die Fußzeile `absolute` im Hero und nicht `fixed`: der
Hero ist `100svh` hoch und endet damit über der Adressleiste des
Handybrowsers, die ein `fixed`-Element auf `bottom:0` verdecken würde. Im
Rauchfrei-Bereich steht sie als Letztes im `.wrap`, also innerhalb der 88 Pixel
Bodenabstand, die den Krisenknopf freihalten.

Beide Rechtsseiten sind für sich vollständig, mit eigenem `<style>` im Kopf. Wer am Menü oder an der Farbwelt etwas ändert, muss es in
beiden Dateien tun.

**Name und ladungsfähige Anschrift stehen auf beiden Seiten** (seit November
2026). § 5 DDG greift für eine private Seite ohne Werbung und Einnahmen nicht,
wohl aber § 18 Abs. 1 MStV: Er gilt für jedes Angebot, das nicht
*ausschließlich* persönlichen oder familiären Zwecken dient. Das wird eng
ausgelegt, und eine öffentliche Seite mit Rauchfrei-Bereich für Besucher fällt
nicht darunter. „Anschrift auf Anfrage“ genügt nicht, ein Postfach auch nicht.
Eine c/o-Adresse eines Impressum-Service ist zulässig. Wird die Seite jemals
gewerblich, kommen die Angaben nach § 5 DDG dazu (E-Mail als Kontakt steht
schon da).

**Die E-Mail-Adresse steht ohne At-Zeichen und ohne anklickbaren Verweis**
(`scar(at)scarnet.de`), weil Adress-Sammler genau nach diesen beiden Mustern
suchen. Sie bleibt dabei normaler Text: markierbar, kopierbar und für einen
Screenreader in der richtigen Reihenfolge. Wer daran etwas ändert, sollte
danach gegenprüfen, dass keine Seite mehr auf ein Adressmuster passt:

```bash
grep -rEil '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|mailto' --include='*.html' .
```

Die Ausgabe muss leer bleiben.

## Ändern

Datei bearbeiten, committen, auf `main` pushen. Die Action
`.github/workflows/webspace.yml` lädt dann alles per SFTP in den Ordner
`scarnet.de/` auf dem Webspace bei united-domains (Webspace S), meist in unter
einer Minute. Nicht hochgeladen werden `.git/`, `.github/`, `werkzeug/`,
`README.md`, `CLAUDE.md`, `.gitignore` und `_pruef*.html`. Dateien, die im Repo
gelöscht werden, verschwinden auch dort. Das Passwort liegt als Secret
`SFTP_PASSWORD` im Repo. GitHub Pages ist seit dem 19.12.2026 nicht mehr im
Einsatz; das Repo bleibt Versionsverwaltung und Backup.

## Bilder austauschen

Beide Hero-Bilder sind JPEG in Qualitätsstufe 90. Wer sie ersetzt, sollte

- das Format beibehalten (Desktop quer, Mobil hoch) — `background-size:cover`
  beschneidet sonst an unerwarteter Stelle,
- **kein PNG hochladen**: dieselben Fotos lagen vorher als PNG bei zusammen
  4,1 MB statt 711 KB, ohne sichtbar besser auszusehen.

Der Schriftzug „scaRnet" steckt als Pixel im Bild. Damit er auch für Screenreader
und Suchmaschinen existiert, steht er zusätzlich als unsichtbare `<h1>` im Markup —
beim Bildwechsel also mit anpassen, falls sich der Name ändert.
- Im Menü steht „Feuerwehr“ als dritter Reiter auf allen Seiten (Start,
  Rauchfrei, Feuerwehr). Nachgemessen bei 375 px: die Leiste braucht 269 px
  und passt ohne seitliches Scrollen; erst unter ca. 360 px scrollt sie.

## Unterseite /status

Einziger Teil mit PHP und Datenbank. Uptime Kuma (VM 107) meldet jede Minute
an `status/melden.php`; die Verbindung geht vom Homelab nach außen, zu Hause
ist kein Port offen. Nur Name, Typ, Zustand, Antwortzeit, Zertifikatstage und
Verfügbarkeit werden übertragen, keine Adressen.

| Datei | Zweck |
|---|---|
| `status/index.php` | Übersicht: Gesamtlage, 24-Stunden-Leiste je Dienst, Störungen (14 Tage) |
| `status/anmelden.php`, `abmelden.php` | Login; 10 Fehlversuche in 15 Minuten sperren die Anmeldung |
| `status/melden.php` | nimmt die Meldung an, Kopfzeile `X-Status-Token` |
| `status/besucher.php`, `zaehlen.php` | Besucherzähler: unsichtbares Bild auf Start, Rauchfrei, Feuerwehr; Tageszahlen ohne Cookies und ohne gespeicherte IP (Tages-Prüfsumme mit täglich neuem Schlüssel) |
| `status/einrichten.php` | einmalig: Datenbank, Login, Meldeschlüssel; danach gesperrt |
| `status/_kern.php`, `_stil.css` | gemeinsamer Code und Stil, per `.htaccess` nicht abrufbar |
| `homelab/status-melden.py` | liest `/metrics` von Uptime Kuma, schickt JSON; `--probe` zeigt nur an |

**Zugangsdaten stehen nicht im Repo** (öffentlich), sondern in `geheim/status.php`
auf dem Webspace — neben dem Ordner `scarnet.de/` oder, falls PHP dort nicht
schreiben darf, in `scarnet.de/geheim/`. Der Workflow lässt `geheim/` beim
`mirror --delete` aus. Datei löschen = Einrichtung zurücksetzen. Der
Einrichtcode steht nur als SHA-256 in `_kern.php`.

Messpunkte werden nach 35 Tagen gelöscht (nebenbei in `melden.php`, ohne Cronjob).

Lokal prüfen: `php -S 127.0.0.1:8080` im Repo-Ordner plus eine MariaDB;
`python3 -m http.server` reicht hier nicht.
