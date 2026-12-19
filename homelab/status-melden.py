#!/usr/bin/env python3
"""Meldet den Zustand aller Uptime-Kuma-Monitore an https://scarnet.de/status/.

Läuft auf der Uptime-Kuma-VM (107) jede Minute per systemd-Timer.
Liest /metrics von Uptime Kuma (API-Schlüssel) und schickt pro Monitor nur
Name, Typ, Zustand, Antwortzeit, Zertifikatstage und Verfügbarkeit.
Adressen, Hostnamen und Ports bleiben im Heimnetz.

Nur Python-Standardbibliothek. Einstellungen in /etc/status-melden.conf:

    KUMA_URL=http://127.0.0.1:3001
    KUMA_API_KEY=uk1_...
    ZIEL=https://scarnet.de/status/melden.php
    TOKEN=<Meldeschlüssel aus einrichten.php>

Aufruf mit --probe zeigt nur an, was gesendet würde.
"""

import base64
import json
import re
import sys
import urllib.request

KONF = "/etc/status-melden.conf"
ZEILE = re.compile(r'^([a-z_]+)\{(.*)\}\s+(\S+)$')
LABEL = re.compile(r'(\w+)="((?:[^"\\]|\\.)*)"')


def einstellungen(pfad=KONF):
    werte = {}
    with open(pfad, encoding="utf-8") as f:
        for z in f:
            z = z.strip()
            if z and not z.startswith("#") and "=" in z:
                k, v = z.split("=", 1)
                werte[k.strip()] = v.strip().strip('"')
    for pflicht in ("KUMA_URL", "KUMA_API_KEY", "ZIEL", "TOKEN"):
        if not werte.get(pflicht):
            sys.exit(f"{pfad}: {pflicht} fehlt")
    return werte


def metriken(url, schluessel):
    auth = base64.b64encode(f":{schluessel}".encode()).decode()
    req = urllib.request.Request(url.rstrip("/") + "/metrics",
                                 headers={"Authorization": "Basic " + auth})
    with urllib.request.urlopen(req, timeout=15) as r:
        return r.read().decode("utf-8", "replace")


def zahl(text):
    try:
        w = float(text)
    except ValueError:
        return None
    return None if w != w else w  # NaN raus


def auswerten(text):
    monitore = {}
    for z in text.splitlines():
        m = ZEILE.match(z)
        if not m:
            continue
        metrik, labels, wert = m.group(1), dict(LABEL.findall(m.group(2))), zahl(m.group(3))
        if not metrik.startswith("monitor_") or "monitor_name" not in labels:
            continue
        schluessel = labels.get("monitor_id") or labels["monitor_name"]
        mon = monitore.setdefault(schluessel, {
            "id": schluessel,
            "name": labels["monitor_name"].replace('\\"', '"'),
            "typ": labels.get("monitor_type", ""),
        })
        fenster = labels.get("window")
        if metrik == "monitor_status" and wert is not None:
            mon["status"] = int(wert)
        elif metrik == "monitor_response_time" and wert is not None and wert >= 0:
            mon["ms"] = round(wert)
        elif metrik == "monitor_cert_days_remaining" and wert is not None:
            mon["zertTage"] = round(wert)
        elif metrik == "monitor_uptime_ratio" and fenster == "1d":
            mon["uptime1d"] = wert
        elif metrik == "monitor_uptime_ratio" and fenster == "30d":
            mon["uptime30d"] = wert
    # Gruppen sind nur Ordner in Uptime Kuma; ohne Zustand nichts melden.
    return [m for m in monitore.values() if "status" in m and m["typ"] != "group"]


def senden(ziel, token, monitore):
    daten = json.dumps({"monitore": monitore}).encode()
    req = urllib.request.Request(ziel, data=daten, method="POST", headers={
        "Content-Type": "application/json",
        "X-Status-Token": token,
        "User-Agent": "scarnet-status-melden/1",
    })
    with urllib.request.urlopen(req, timeout=20) as r:
        return r.status, r.read().decode("utf-8", "replace")


def main():
    e = einstellungen()
    monitore = auswerten(metriken(e["KUMA_URL"], e["KUMA_API_KEY"]))
    if "--probe" in sys.argv:
        print(json.dumps(monitore, indent=2, ensure_ascii=False))
        return
    status, antwort = senden(e["ZIEL"], e["TOKEN"], monitore)
    print(f"{len(monitore)} Monitore gemeldet: HTTP {status} {antwort}")


if __name__ == "__main__":
    main()
