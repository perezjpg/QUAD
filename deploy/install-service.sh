#!/usr/bin/env bash
# Installs QUAD Bot as a systemd service so it starts on boot and restarts after a crash.
# Run it from the bot folder on the Pi:  bash deploy/install-service.sh
set -euo pipefail

BOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
# With --panel the web panel runs instead, and it starts and watches the bot.
ENTRY="src/index.js"
if [ "${1:-}" = "--panel" ]; then ENTRY="panel/server.js"; fi
BOT_USER="$(id -un)"
NODE_BIN="$(command -v node)"

if [ ! -f "$BOT_DIR/.env" ]; then
  echo "No .env found in $BOT_DIR. Copy it over first."
  exit 1
fi

sudo tee /etc/systemd/system/quad-bot.service > /dev/null <<EOF
[Unit]
Description=QUAD Discord bot
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=$BOT_USER
WorkingDirectory=$BOT_DIR
ExecStart=$NODE_BIN $ENTRY
Restart=always
RestartSec=10
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now quad-bot
echo "Done. Check it with: systemctl status quad-bot"
