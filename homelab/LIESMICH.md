# Meldeskript für scarnet.de/status

Läuft auf der Uptime-Kuma-VM (107), nicht auf dem Webspace. Wird nicht hochgeladen.

1. In Uptime Kuma unter *Einstellungen › API-Schlüssel* einen Schlüssel anlegen
   (Name z. B. `status-melden`). Damit ist `/metrics` lesbar.
2. Auf der VM als root:

   ```bash
   install -m 755 status-melden.py /usr/local/bin/status-melden.py
   groupadd --system status-melden
   useradd --system --gid status-melden --no-create-home --shell /usr/sbin/nologin status-melden
   install -m 640 -g status-melden /dev/null /etc/status-melden.conf
   cat > /etc/status-melden.conf <<'K'
   KUMA_URL=http://127.0.0.1:3001
   KUMA_API_KEY=uk1_...
   ZIEL=https://scarnet.de/status/melden.php
   TOKEN=<Meldeschlüssel aus einrichten.php>
   K
   python3 /usr/local/bin/status-melden.py --probe   # zeigt nur, was gesendet würde
   install -m 644 status-melden.service status-melden.timer /etc/systemd/system/
   systemctl daemon-reload && systemctl enable --now status-melden.timer
   journalctl -u status-melden -n 5                  # „… Monitore gemeldet: HTTP 200“
   ```

Pausierte Monitore und Gruppen erscheinen nicht. Adressen, Hostnamen und Ports
der Monitore verlassen das Heimnetz nicht.

Installiert am 19.12.2026 auf VM 107 (192.168.178.80), Uptime-Kuma-API-Schlüssel
„status-melden scarnet.de“. Der Timer meldet etwa alle 75 Sekunden.
