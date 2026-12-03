#!/usr/bin/env bash
# One command install for QUAD Bot and QUAD Panel on a Raspberry Pi (or any Debian/Ubuntu box).
#
#   curl -fsSL https://raw.githubusercontent.com/perezjpg/QUAD/main/deploy/pi-install.sh | bash
#
# Run it again any time to update. It keeps your .env and data folder.
set -euo pipefail

REPO="${QUAD_REPO:-https://github.com/perezjpg/QUAD.git}"
DIR="${QUAD_DIR:-$HOME/QUAD}"
SUDO=""; [ "$(id -u)" -ne 0 ] && SUDO="sudo"

say()  { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
ask()  { local reply; read -r -p "$1" reply < /dev/tty; printf '%s' "$reply"; }
ask_secret() { local reply; read -r -s -p "$1" reply < /dev/tty; echo > /dev/tty; printf '%s' "$reply"; }

# Set KEY=VALUE in .env, replacing the line if it is there. Values are passed
# through the environment so tokens and passwords never need escaping.
set_env() {
  KEY="$1" VALUE="$2" awk '
    BEGIN { k = ENVIRON["KEY"]; v = ENVIRON["VALUE"]; done = 0 }
    $0 ~ "^" k "=" { print k "=" v; done = 1; next }
    { print }
    END { if (!done) print k "=" v }
  ' .env > .env.tmp && mv .env.tmp .env
}
get_env() { grep -E "^$1=" .env 2>/dev/null | head -n1 | cut -d= -f2- || true; }

say "Installing system packages"
$SUDO apt-get update -qq
$SUDO apt-get install -y -qq git curl ca-certificates python3 > /dev/null

NODE_MAJOR="$(node -v 2>/dev/null | sed 's/^v\([0-9]*\).*/\1/' || echo 0)"
if [ "${NODE_MAJOR:-0}" -lt 20 ]; then
  say "Installing Node.js 22"
  curl -fsSL https://deb.nodesource.com/setup_22.x | ${SUDO:+$SUDO -E} bash - > /dev/null
  $SUDO apt-get install -y -qq nodejs > /dev/null
fi
echo "Node $(node -v)"

if [ -d "$DIR/.git" ]; then
  say "Updating the bot in $DIR"
  git -C "$DIR" pull --ff-only
else
  say "Downloading the bot to $DIR"
  git clone --depth 1 "$REPO" "$DIR"
fi
cd "$DIR"

say "Installing the bot's packages (this takes a few minutes the first time)"
npm install --no-audit --no-fund --loglevel=error

[ -f .env ] || cp .env.example .env

if [ -z "$(get_env DISCORD_TOKEN)" ]; then
  say "Discord setup"
  echo "Find these at https://discord.com/developers/applications (your bot's page)."
  TOKEN="${DISCORD_TOKEN:-}"; [ -n "$TOKEN" ] || TOKEN="$(ask_secret 'Bot token (Bot tab, hidden while you type): ')"
  APP_ID="${CLIENT_ID:-}";     [ -n "$APP_ID" ] || APP_ID="$(ask 'Application ID (General Information tab): ')"
  set_env DISCORD_TOKEN "$TOKEN"
  set_env CLIENT_ID "$APP_ID"
fi

if [ -z "$(get_env PANEL_PASSWORD)" ]; then
  PW="${PANEL_PASSWORD:-}"
  if [ -z "$PW" ]; then
    PW="$(ask_secret 'Choose a panel password (press Enter to make one for you): ')"
  fi
  if [ -z "$PW" ]; then
    PW="$(tr -dc 'A-Za-z0-9' < /dev/urandom | head -c 16 || true)"
    NEW_PW="$PW"
  fi
  set_env PANEL_PASSWORD "$PW"
fi
chmod 600 .env

if command -v systemctl > /dev/null && [ -d /run/systemd/system ]; then
  say "Starting QUAD as a service (it will start by itself on every boot)"
  bash deploy/install-service.sh --panel > /dev/null
  $SUDO systemctl restart quad-bot
  STARTED=1
fi

IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
PORT="$(get_env PANEL_PORT)"; PORT="${PORT:-3030}"

say "All done!"
echo "Open the panel from any device on your Wi Fi:"
echo "    http://$(hostname).local:$PORT"
[ -n "$IP" ] && echo "    http://$IP:$PORT"
[ -n "${NEW_PW:-}" ] && echo "Your panel password is: $NEW_PW  (it is also saved in $DIR/.env)"
[ -z "${STARTED:-}" ] && echo "No systemd here, so start it yourself with: cd $DIR && npm run panel"
echo
echo "Stop the bot on your PC first, so two copies do not run with the same token."
echo "To bring your levels, economy and custom commands over: press Stop in the panel,"
echo "run this in PowerShell on your PC, then press Start."
echo "    scp -r \"\$HOME\\Documents\\QUAD\\data\" $(id -un)@$(hostname).local:$DIR/"
