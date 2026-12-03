# Running QUAD Bot on a Raspberry Pi 5

This guide moves the bot from your PC to a Raspberry Pi 5 so it stays online all day.
An 8 GB Pi is plenty. The bot normally uses well under 1 GB of memory.

## 1. Prepare the Pi

Flash **Raspberry Pi OS (64 bit)** with Raspberry Pi Imager. In the Imager settings, turn on SSH
and set your username and Wi Fi. A USB SSD lasts longer than an SD card, but a good SD card works.
Use the official active cooler or a case with a fan.

Log in over SSH from your PC:

```bash
ssh YOUR_USER@raspberrypi.local
```

## 2. Install Node and Git

The Node in the default package list is too old, so install Node 22 from NodeSource:

```bash
sudo apt update && sudo apt full-upgrade -y
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs git python3
node -v
```

`node -v` should print v22 or newer. Python 3 is needed by yt-dlp and is usually already there.

## 3. Get the bot

```bash
cd ~
git clone https://github.com/perezjpg/QUAD.git
cd QUAD
npm install
```

Run `npm install` on the Pi. Do not copy `node_modules` from Windows, because it holds the Windows
versions of ffmpeg and yt-dlp. If `@discordjs/opus` fails to build, that is fine. It is optional and
the bot uses `opusscript` instead.

## 4. Copy your secrets and saved data

The `.env` file (your bot token) and the `data` folder (levels, economy, marriages and so on) are not
on GitHub. Copy them from your PC. Run this in PowerShell on the PC, from the bot folder:

```powershell
scp .env YOUR_USER@raspberrypi.local:~/QUAD/
scp -r data YOUR_USER@raspberrypi.local:~/QUAD/
```

Stop the bot on your PC before you start it on the Pi. Two copies logged in with the same token will
fight over the same server.

## 5. Check and start it

```bash
npm run doctor
npm start
```

When you see `QUAD Bot is ready`, press Ctrl+C. Now install it as a service so it starts on boot
and restarts itself if it crashes:

```bash
bash deploy/install-service.sh
```

## Web panel (optional)

The panel lets you start, stop and restart the bot, read its console, see CPU and memory,
and edit custom commands from any phone or computer on your network.

1. Add `PANEL_PASSWORD=something_long` to `.env` on the Pi.
2. Install the service with the panel instead of the plain bot:

   ```bash
   bash deploy/install-service.sh --panel
   ```

3. Open `http://raspberrypi.local:3030` on any device on your Wi Fi.

The panel starts the bot by itself and restarts it if it crashes. Do not forward port 3030 on
your router. Keep the panel on your home network only.

## Everyday commands

| What | Command |
| --- | --- |
| Is it running? | `systemctl status quad-bot` |
| Live logs | `journalctl -u quad-bot -f` |
| Restart | `sudo systemctl restart quad-bot` |
| Stop | `sudo systemctl stop quad-bot` |

## Updating the bot

After you push changes from your PC:

```bash
cd ~/QUAD
git pull
npm install
sudo systemctl restart quad-bot
```

If YouTube songs stop playing, update yt-dlp first, since it falls behind when YouTube changes:

```bash
node_modules/youtube-dl-exec/bin/yt-dlp -U
sudo systemctl restart quad-bot
```

## Backups

Copy the `data` folder off the Pi now and then. From PowerShell on your PC:

```powershell
scp -r YOUR_USER@raspberrypi.local:~/QUAD/data ./data-backup
```
