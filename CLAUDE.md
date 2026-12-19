# scarnet.de

Private Startseite aus `mschadwell-ops/scarnet.de`, Branch `main`, ausgeliefert
vom Webspace bei united-domains. **Kein Build, kein Generator** — was hier liegt,
ist die Seite. Push auf `main`, die Action lädt sie per SFTP hoch (unter einer
Minute). GitHub Pages ist seit 19.12.2026 abgeschaltet.

Die technische Aufteilung steht im [README](README.md). Hier stehen nur die
Regeln, die man dem Quelltext nicht ansieht und deren Verletzung teuer ist.

## 1. Nichts von fremden Servern — zur Laufzeit

Keine Google Fonts, keine CDNs, keine Symbolsätze, keine Karten, keine
Analysewerkzeuge. Die IP-Übertragung an Dritte ist in Deutschland
abmahnungsrelevant (LG München I, 2022); es sind seither über 100.000
Abmahnungen verschickt worden. **Alles, was der Besucher lädt, kommt von
scarnet.de.**

Ein **Bauschritt** ist davon nicht betroffen — er erzeugt ja gerade selbst
gehostete Dateien. Was auf dem Entwicklungsrechner passiert, geht niemanden
etwas an. Beides nicht verwechseln.

Seit dem 20.08.2026 läuft die Seite auf **Space Grotesk**, selbst gehostet aus
`schriften/`. Der Rauchfrei-Bereich trägt seit Fassung 27 **Manrope** aus
demselben Ordner. Inter liegt daneben, unbenutzt und deshalb ohne Kosten für
den Besucher. Details und der Weg zum Umschalten stehen im README — dabei immer
den **Preload in `index.html`** mitziehen und `FASSUNG` hochzählen.

Wer die Schrift wechselt, muss den Absatz „Keine Einbindung Dritter" in
`datenschutz.html` mitändern: dort steht der Name der Schrift.

## 2. Die Fassungsnummer ist die zentrale Regel

`FASSUNG` in `js/basis.js` muss übereinstimmen mit:

- jedem `?v=` in `rauchfrei.html` (fünf Stück: CSS und vier Skripte)
- der Konstante `ERWARTET` im Wächter-Skript am Ende von `rauchfrei.html`

**Bei jeder Änderung an CSS oder JS hochzählen.** Die `.htaccess` liefert jede
Datei mit `max-age=600` aus (wie früher GitHub Pages); ohne Hochzählen trifft neues Markup auf altes
Skript. Der Wächter fängt das ab und ersetzt die Seite durch eine Meldung —
lädt der Rauchfrei-Bereich ohne Meldung, stimmen die Zahlen.

Gegenprobe:

```bash
grep -n "const FASSUNG" js/basis.js; grep -o "?v=[0-9]*" rauchfrei.html | sort -u; grep -n "ERWARTET =" rauchfrei.html
```

## 3. Bilder

Hero-Bilder bleiben **JPEG**, Qualitätsstufe 90. Dieselben Fotos lagen als PNG
bei 4,14 MB statt 711 KB, ohne besser auszusehen. Desktop quer, Mobil hoch —
`background-size:cover` beschneidet sonst an unerwarteter Stelle.

Auf dem Mac konvertiert `sips` (auch nach WebP), auf dem Windows-PC geht es nur
über PowerShell mit WPF. Weder ImageMagick noch ffmpeg noch cwebp sind da.

## 4. Impressum und Datenschutz — bewusste Entscheidungen

- **Anschrift muss auf beiden Seiten stehen** (geändert im November 2026).
  § 5 DDG greift für die private Seite nicht, § 18 Abs. 1 MStV aber schon:
  Die Seite ist öffentlich und dient nicht *ausschließlich* persönlichen Zwecken.
  Pflicht sind Name und ladungsfähige Anschrift; „auf Anfrage“ und Postfach
  genügen nicht. Nicht wieder entfernen. Wird die Seite je gewerblich, kommen
  die Angaben nach § 5 DDG dazu.
- **Die E-Mail steht als `scar(at)scarnet.de`**, ohne At-Zeichen und ohne
  anklickbaren Verweis, auch nicht in Kommentaren. Gegen Adress-Sammler.
  Sie bleibt normaler Text: markierbar und für Screenreader in der richtigen
  Reihenfolge. Nach jeder Änderung an den HTML-Dateien gegenprüfen, Ausgabe
  muss leer bleiben:

  ```bash
  grep -rEil '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|mailto' --include='*.html' .
  ```

- **Verlinkt in der Fußzeile `.rechtsfuss`, nicht im Menü.** Mit vier Reitern
  braucht die Menüleiste 417 px bei 288 px Platz auf einem 375-px-Display, und
  „Datenschutz" fällt aus dem Bild. Nicht zurückbauen.

## 5. Der Krisenknopf „Schmacht?“

Bis Fassung 29 hieß er „Schwach?“ und war klein, halb durchsichtig und in der
Ecke versteckt — ein ständig sichtbarer Knopf mit Rauch-Bezug ist selbst ein
Hinweisreiz. Am 10.12.2026 wollte Maik ihn **deutlich sichtbarer** und mit
seinem Wort: **„Schmacht?“** (Ruhrpott für das Verlangen). Himmelblau, voll
deckend, mit einem ruhig atmenden Kreis. Bewusst trotzdem: kein
Zigaretten-Symbol, kein Rauch im Bild.

Er liegt `fixed` mit `z-index:20` und überlappt beim Vorbeiscrollen
Bedienelemente. Die 110 px `padding-bottom` am `.wrap` sorgen dafür, dass am
Scroll-Ende nichts verdeckt bleibt. **Geprüft, kein Fehler, nicht melden.**

**Keine Anmeldung** seit Fassung 27 (10.12.2026), auf Wunsch entfernt — nicht
wieder einbauen, ohne zu fragen. Daten liegen je Browser unter dem Schlüssel
`ich`; alte Profile aus der Zeit mit Konten übernimmt `profilHolen()`.

Der 3D-Himmel (`js/himmel.js`) ist reines WebGL ohne Bibliothek. Keine
Three.js-Datei von einem CDN einbinden (Regel 1). Er ist verzichtbar: Fällt er
aus, bleibt ein CSS-Verlauf, und der Wächter prüft ihn absichtlich nicht.

## 6. Statusseite /status — PHP und Datenbank

Ausnahme von „kein Build, nur statisch“: `status/` ist PHP mit MySQL, hinter
einem Login (Maiks Wunsch, 19.12.2026). Nichts davon ins Repo, was geheim ist:
Datenbank-Passwort und Meldeschlüssel liegen nur in `geheim/status.php` auf dem
Webspace. **`--exclude-glob geheim/` im Workflow nie entfernen**, sonst löscht
der nächste Deploy die Zugangsdaten. Details im README.

## 7. Prüfen

Im Browser, nicht per Werkzeugkette:

```bash
python3 -m http.server 8765
```

Echtes localhost, damit relative Pfade und `localStorage` funktionieren — unter
`file://` und `data:` fällt beides aus. Dann im zusammengesetzten Prüfabzug
(`werkzeug/LIESMICH.md`) `pruefung()` in der Konsole. Ein Kennwort gibt es
seit Fassung 27 nicht mehr.

**Merkmal für einen echten Lauf: rund 80 in „… Kennungen angesprochen".** Steht
dort eine einstellige Zahl, wurden nur eingebettete Skripte gesehen und der Lauf
hat nichts geprüft.

Bekannte Lücke: `werkzeug/pruefung.js` sieht nur Daten, nie die **Ausgabe**.
Sprachfehler im zur Laufzeit erzeugten Text („seit 2 Tage" statt „Tagen") kann
er nicht finden. Nach dem Ausliefern über den echten Weg gegenprüfen —
Startseite, Reiter, Zähler ansehen — nicht nur per `curl`.

## 8. Arbeitskopie

Maßgeblich ist **`origin/main`**. Der Ordner
`~/Library/CloudStorage/Dropbox/Claude/scarnet.de` ist ein veralteter
Schnappschuss und nicht anzufassen: in Dropbox wurde `.git` mitsynchronisiert,
was Git-Operationen beschädigen kann.

`gh` ist nicht installiert, bewusst. Pull Requests laufen über einen
vorausgefüllten Compare-Link, Push über SSH.
