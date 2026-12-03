# QUAD Bot

A self-hosted Discord bot with music, moderation, utility, fun and server-management
commands. Every command works both as a slash command (`/play`) and as a text command
(`!play`) — one implementation behind both.

Music plays from **YouTube**, **Spotify** and **SoundCloud**. `ffmpeg` and `yt-dlp` are
installed automatically by `npm install`, so there is nothing else to set up on the
machine.

---

## Quick start

```bash
npm install          # also downloads ffmpeg and yt-dlp
cp .env.example .env # then fill in DISCORD_TOKEN and CLIENT_ID (see below)
npm run doctor       # checks everything before you start
npm run deploy       # registers the slash commands with Discord
npm start
```

On Windows PowerShell, use `copy .env.example .env` instead of `cp`.

---

## Creating the Discord application

1. Go to <https://discord.com/developers/applications> and click **New Application**.
   Name it `QUAD Bot`.
2. **General Information** → copy the **Application ID** into `CLIENT_ID` in `.env`.
3. **Bot** → **Reset Token** → copy it into `DISCORD_TOKEN` in `.env`.
   Treat this like a password; anyone with it controls the bot.
4. Still on the **Bot** page, scroll to **Privileged Gateway Intents** and turn on:

   | Intent | Why it is needed |
   | --- | --- |
   | **Server Members Intent** | Welcome/goodbye messages, autorole |
   | **Message Content Intent** | Text commands like `!play` |

   Without these the bot exits at startup with a "disallowed intents" error.

5. Invite the bot. Start it once with `npm start` — if it is in no servers yet, it prints
   a ready-made invite link with the right permissions. Otherwise build one under
   **OAuth2 → URL Generator** with the scopes `bot` and `applications.commands`.

### Getting your server ID (optional but recommended)

In Discord, enable **Settings → Advanced → Developer Mode**, then right-click your server
icon and **Copy Server ID**. Put it in `GUILD_ID`.

With `GUILD_ID` set, `npm run deploy` registers commands to that one server and they appear
**instantly**. Leave it blank to register globally, which works everywhere but can take up
to an hour to propagate.

---

## Spotify (optional)

Spotify does not let third parties stream its audio. QUAD reads the track list from a
Spotify link and plays the matching audio from YouTube — so playlists, albums and artist
links all work, and what you hear comes from YouTube.

1. Go to <https://developer.spotify.com/dashboard> and **Create app** (any name; the
   redirect URI is not used, but the form requires one — `http://localhost:3000` is fine).
2. Copy the **Client ID** and **Client Secret** into `SPOTIFY_CLIENT_ID` and
   `SPOTIFY_CLIENT_SECRET`.

Skip this and everything else still works; Spotify links just get a clear error.

---

## Commands

44 commands across five categories. Run `/help` in Discord for the live list, or
`/help <command>` for one command's arguments.

### 🎵 Music

| Command | What it does |
| --- | --- |
| `/play <query>` | Play a search term or a YouTube / Spotify / SoundCloud link. Playlists supported. |
| `/search <query>` | Search YouTube and pick from a menu of results. |
| `/queue [page]` | Show what is playing and what is next, with page buttons. |
| `/nowplaying` | Current track with a progress bar. |
| `/skip [count]` · `/previous` | Move through the queue. |
| `/pause` · `/resume` · `/stop` | `/stop` also clears the queue and leaves. |
| `/seek <position>` | `1:30`, `90`, `2m10s`, or `+30` / `-15` to move relatively. |
| `/volume [0-200]` | Show or set volume. |
| `/loop [off\|track\|queue]` | Repeat one track or the whole queue. |
| `/shuffle` · `/clear` | Shuffle or empty the queue. |
| `/remove <position>` · `/move <from> <to>` | Rearrange the queue. |
| `/join [channel]` | Bring the bot into a voice channel. |

The now-playing message carries buttons for pause/skip/stop/loop/queue.

### 🛡️ Moderation

`/kick` · `/ban` · `/unban` · `/timeout` · `/purge` · `/warn` · `/warnings` ·
`/clearwarnings` · `/slowmode` · `/role add|remove` · `/lock`

Warnings persist in `data/warnings.json`. Every action is written to the configured log
channel and to Discord's own audit log.

### 🔧 Utility

`/help` · `/ping` · `/serverinfo` · `/userinfo` · `/avatar` · `/poll` · `/remind` · `/say`

Reminders survive a restart — they live in `data/reminders.json` and fire when due.

### 🎲 Fun

`/8ball` · `/coinflip` · `/roll` · `/choose` · `/rps` · `/joke`

`/roll` takes standard dice notation: `d20`, `2d6`, `4d8+2`.

### ⚙️ Server setup

| Command | What it does |
| --- | --- |
| `/config view` | Show every current setting. |
| `/config prefix <value>` | Change the text prefix for this server. |
| `/config welcome <channel> [message]` | Greet new members. |
| `/config goodbye <channel> [message]` | Announce members leaving. |
| `/config autorole <role>` | Give every new member a role. |
| `/config logchannel <channel>` | Send joins, leaves, edits, deletions and mod actions here. |
| `/config djrole <role>` | Restrict skip/stop/volume to one role. |
| `/config disable <feature>` | Turn any of the above back off. |
| `/reactionrole create\|add\|remove\|list` | Self-assignable roles by reacting. |

Welcome and goodbye messages support `{user}`, `{username}`, `{tag}`, `{displayname}`,
`{id}`, `{server}` and `{membercount}`.

---

## Slash vs. text commands

Both forms run the same code. The text form maps words onto the same named arguments:

```text
/play query:never gonna give you up
!play never gonna give you up
```
```

Quoting is only needed to keep a multi-word value out of the *next* argument:

```
!purge 50 @someone
!config welcome #general Welcome {user} to {server}!
```

The bot also answers when you mention it — `@QUAD Bot help` — which is the way out if
someone forgets the server's prefix.

---

## Configuration reference

Everything lives in `.env`. Only the first two are required.

| Variable | Default | Meaning |
| --- | --- | --- |
| `DISCORD_TOKEN` | — | Bot token. **Required.** |
| `CLIENT_ID` | — | Application ID. **Required.** |
| `GUILD_ID` | *(blank)* | Register slash commands to one server, instantly. |
| `DEFAULT_PREFIX` | `!` | Prefix for servers that have not set their own. |
| `OWNER_IDS` | *(blank)* | Comma-separated user IDs for owner-only commands. |
| `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET` | *(blank)* | Enables Spotify links. |
| `LEAVE_ON_IDLE_SECONDS` | `300` | Leave an idle/empty channel after this long. `0` disables. |
| `DEFAULT_VOLUME` | `100` | Starting volume, 0–200. |
| `MAX_PLAYLIST_SIZE` | `200` | Cap on tracks added from one playlist. |
| `FFMPEG_PATH` / `YTDLP_PATH` | *(bundled)* | Override the auto-installed binaries. |
| `YTDLP_COOKIES` | *(blank)* | Path to a `cookies.txt`, if YouTube starts demanding sign-in. |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn`, `error` or `silent`. |

---

## Project layout

```
src/
  index.js              start-up, intents, graceful shutdown
  config.js             .env loading, binary resolution
  deploy-commands.js    slash-command registration
  core/
    context.js          one API over slash + prefix commands
    store.js            small JSON persistence
    embeds.js  util.js  logger.js  errors.js
  handlers/
    commands.js  events.js  runner.js   loading, gates, error handling
  music/
    manager.js          per-guild players and the permission guards
    player.js           queue state machine, ffmpeg pipeline, reconnects
    resolver.js         query/URL → tracks
    ytdlp.js            yt-dlp wrapper
    spotify.js          Spotify metadata lookup
    track.js            queue entry, lazily resolved
  commands/<category>/  one file per command
  events/               one file per gateway event
  services/             moderation, reminders, greetings, logging, reaction roles
scripts/
  doctor.js             pre-flight check
  selftest.js           offline tests, no Discord needed
data/                   created at runtime; JSON state lives here
```

Adding a command means dropping a file into `src/commands/<category>/`. Export a
`data` (a `SlashCommandBuilder`) and an `execute(ctx)`, then run `npm run deploy`. The
loader picks it up and the prefix parser derives its argument handling from the same
definition.

---

## Troubleshooting

**"Used disallowed intents"** — turn on the Server Members and Message Content intents on
the Bot page of the developer portal (step 4 above).

**Slash commands don't appear** — run `npm run deploy`. If `GUILD_ID` is blank they are
global and can take an hour; set `GUILD_ID` for instant updates. Also make sure the bot was
invited with the `applications.commands` scope.

**Text commands do nothing** — the Message Content intent is off, or the server uses a
different prefix. Mention the bot instead: `@QUAD Bot help`.

**"Sign in to confirm you're not a bot"** — YouTube is rate-limiting this IP. Export a
`cookies.txt` from a logged-in browser and point `YTDLP_COOKIES` at it.

**Tracks keep failing** — yt-dlp goes stale when YouTube changes. Update it:

```bash
node_modules/youtube-dl-exec/bin/yt-dlp -U
```

**No audio at all, but the bot joins** — check the bot has both **Connect** and **Speak**
in that voice channel, and run `npm run doctor` to confirm ffmpeg and the opus encoder
loaded.

**Anything else** — run `npm run doctor`, then start with `LOG_LEVEL=debug` for the full
yt-dlp and ffmpeg output.

---

## Running it continuously

`npm start` runs in the foreground. To keep it up across reboots:

```bash
npm install -g pm2
pm2 start src/index.js --name quad-bot
pm2 save && pm2 startup
```

The bot shuts down cleanly on Ctrl+C — it leaves voice channels and flushes `data/` to disk
first.
