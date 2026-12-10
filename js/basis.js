"use strict";
/* =====================================================================
   Grundlagen — wird von rauchfrei.html als Erstes geladen
   ---------------------------------------------------------------------
   Fassungsnummer, Zeitkonstanten und $. Bis Fassung 26 stand hier auch
   ein SHA-256 fuer die Anmeldung, zusammen mit setup.html. Die Anmeldung
   ist seit Fassung 27 entfernt, und mit ihr beides.
   ===================================================================== */

/* Fassungsnummer. Muss mit der Zahl hinter ?v= in rauchfrei.html und mit
   ERWARTET im Waechter am Ende von rauchfrei.html uebereinstimmen. Bei JEDER
   Aenderung an CSS oder JS hochzaehlen.

   Warum das noetig ist: GitHub Pages liefert jede Datei mit
   Cache-Control max-age=600 aus, also zehn Minuten, und zwar einzeln. Wer
   die Seite offen hatte und neu laedt, bekam dadurch neues HTML mit altem
   JavaScript. Am 18.08.2026 genau so passiert: das alte Skript griff auf
   einen Kasten zu, den es im neuen Markup nicht mehr gab, warf dort einen
   Fehler, und zeichnen() brach ab, bevor der Countdown aktualisiert wurde.
   Sichtbar war das als leerer Erfolgsbereich und ein "In -" in der Karte.

   Mit ?v= kann das nicht mehr vorkommen: neues HTML verweist auf neue
   Adressen, die im Zwischenspeicher gar nicht liegen. Als Netz prueft die
   Seite die Zahl zusaetzlich gegen. */
const FASSUNG = 31;

/* Das Datum, an dem diese Fassung ausgeliefert wurde. Steht bewusst hier
   neben der Nummer und nicht irgendwo im Markup: wer die eine aendert,
   sieht die andere und vergisst sie nicht. Wird unten in den Einstellungen
   angezeigt, damit bei einer Rueckmeldung feststeht, welcher Stand da
   ueberhaupt lief. */
const FASSUNG_DATUM = "10.12.2026";

/* Zeit. Steht hier, weil TROPHAEEN in inhalte.js damit rechnet und diese
   Datei zuerst geladen wird. */
const MIN = 60000, STD = 60 * MIN, TAG = 24 * STD;

const $ = id => document.getElementById(id);
