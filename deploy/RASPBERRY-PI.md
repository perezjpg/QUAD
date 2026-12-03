# Running QUAD Bot on a Raspberry Pi 5

Three steps. About 15 minutes, most of it waiting.

## 1. Set up the Pi

Flash **Raspberry Pi OS Lite (64 bit)** with [Raspberry Pi Imager](https://www.raspberrypi.com/software/).
Before writing, click **Edit settings** and set a username, password and your Wi Fi, and turn on
**SSH** in the Services tab. Put the card in the Pi and power it on.

## 2. Run the installer

From PowerShell on your PC, log in to the Pi (use the username you picked):

```powershell
ssh YOUR_USER@raspberrypi.local
```

Then paste this one line:

```bash
curl -fsSL https://raw.githubusercontent.com/perezjpg/QUAD/main/deploy/pi-install.sh | bash
```

It installs everything, asks for your bot token and application ID, and asks you to pick a panel
password (or makes one for you). When it finishes, the bot is online and starts by itself every
time the Pi boots.

## 3. Open the panel

On any phone or computer on your Wi Fi, open **http://raspberrypi.local:3030** and log in.

**Stop the bot on your PC** so two copies are not running with the same token.

## Bringing your data over (optional)

Your levels, coins, marriages and custom commands live in the `data` folder on your PC.
Press **Stop** in the panel, run this in PowerShell on your PC, then press **Start**:

```powershell
scp -r "$HOME\Documents\QUAD\data" YOUR_USER@raspberrypi.local:~/QUAD/
```

## Updating

Run the same installer line again. It pulls the newest code, keeps your settings and data, and
restarts the bot.

If YouTube songs stop playing, update yt-dlp:

```bash
~/QUAD/node_modules/youtube-dl-exec/bin/yt-dlp -U
```

then press **Restart** in the panel.

## Good to know

* Do not open port 3030 on your router. Keep the panel on your home network only.
* Use the official active cooler or a case with a fan, since it runs all day.
* A USB SSD lasts longer than an SD card.
* If the panel will not load, check the service from the Pi:
  `systemctl status quad-bot` and `journalctl -u quad-bot -f`.
* Back up the `data` folder now and then with the same `scp` command in reverse:
  `scp -r YOUR_USER@raspberrypi.local:~/QUAD/data ./data-backup`
