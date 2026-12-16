# ClipNest

A mobile-friendly web app for saving video and audio from YouTube, Instagram,
Facebook, TikTok, Snapchat, and Pinterest. It is powered by the
[yt-dlp](https://github.com/yt-dlp/yt-dlp) command-line engine and `ffmpeg`, so
it needs **no API keys** and makes no calls to paid media APIs.

![Node.js](https://img.shields.io/badge/node-%3E%3D20-brightgreen)
![License](https://img.shields.io/badge/license-MIT-blue)

## Features

- Paste a link and get a thumbnail, title, description, duration, and uploader.
- Copy the title or description with one tap.
- Six video quality rows: **1080p, 720p, 480p, 360p, 240p, 144p**. Unsupported
  qualities are shown as unavailable. Extra streams that do not match a standard
  size (TikTok backups, Snapchat Spotlight, 4K YouTube) get a **Source** row with
  their real resolution, so nothing available is hidden.
- Every available quality has both a **direct stream URL** (copy/open) and a
  **download** button that merges video + audio into an MP4 on the server.
- Audio panel with a **direct audio URL** and an **MP3 download**.
- Responsive, touch-friendly interface that works well on phones.
- Async download jobs with progress polling and automatic temp-file cleanup.
- Only URLs from the six supported platforms are accepted, which keeps the
  yt-dlp process away from internal services.

## Requirements

- Node.js **20 or newer**
- Python **3.10+** (for yt-dlp and the YouTube fallback)
- `ffmpeg` and `ffprobe` on `PATH` (merging and audio conversion)
- `yt-dlp` on `PATH` or at `~/.local/bin/yt-dlp` / `.tools/yt-dlp`
- `pytubefix` (installed by `npm run setup`; used only when yt-dlp is blocked)

## Quick start

```bash
git clone https://github.com/7r8e9e8n7a18954-hash/Video-download.git
cd Video-download
npm run setup     # installs yt-dlp + ffmpeg when possible, then npm deps
npm start
```

Open <http://localhost:3000>. To preview from a phone on the same network, open
the `Network:` URL printed at startup.

### Public preview in GitHub Codespaces

A Codespace is only reachable from your phone if its forwarded port is public.
From the Codespace terminal run:

```bash
PORT=3000 npm run expose
```

That prints a URL like
`https://<codespace-name>-3000.app.github.dev`. Open that address on any device.
The same URL is the default inside the Android app; use **⋮ → Change server
URL** if it changes.

Codespaces stop after a period of inactivity. When that happens, reopen the
Codespace, run `npm start` (or `npm run expose` first), and the same public URL
works again.

### Android APK

A signed WebView app is included at [`dist/ClipNest.apk`](dist/ClipNest.apk).
Download it on an Android phone and install it (allow installs from your
browser/file manager when prompted). The app opens the hosted ClipNest site and
hands MP4/MP3 downloads to Android's DownloadManager, so files appear in your
Downloads folder or notification shade.

Use the **⋮ → Change server URL** menu inside the app if your ClipNest server
address changes. The default points at the public Codespaces preview.

On the first visit, GitHub may show a **“You are about to access a development
port served by someone's codespace”** notice. Tap **Continue** once; it is shown
once per Codespaces session. The app has been smoke-tested on Android 15:
metadata lookup, all six YouTube qualities, and a merged 1080p MP4 download all
work end to end.

To rebuild the APK from source:

```bash
npm run build:apk
```

This uses the Android SDK command-line tools directly (no Gradle/Android
Studio). See [`android/build.sh`](android/build.sh) for the required packages.

### Manual setup

If you prefer to install the tools yourself:

```bash
# Debian / Ubuntu
sudo apt-get update && sudo apt-get install -y ffmpeg python3 python3-pip
python3 -m pip install --user -U yt-dlp

# macOS
brew install ffmpeg yt-dlp

npm install
npm start
```

The server searches these locations for yt-dlp, in order: `YTDLP_PATH`,
`.tools/yt-dlp`, `~/.local/bin/yt-dlp`, `/usr/local/bin/yt-dlp`,
`/usr/bin/yt-dlp`, `yt-dlp` on `PATH`, then `python3 -m yt_dlp`.

## Configuration

Environment variables are optional. Copy `.env.example` if you want a file, and
load it with Node's built-in env-file support:

```bash
node --env-file=.env server.js
```

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `HOST` | `0.0.0.0` | Bind address |
| `DOWNLOAD_DIR` | `<tmp>/clipnest-downloads` | Temporary download directory |
| `METADATA_TIMEOUT_MS` | `60000` | Timeout for metadata extraction |
| `DOWNLOAD_TIMEOUT_MS` | `1200000` | Timeout for a download job |
| `MAX_ACTIVE_DOWNLOADS` | `2` | Concurrent download jobs |
| `YTDLP_PATH` | auto-detected | Absolute path to yt-dlp |
| `YTDLP_COOKIES` | unset | Netscape cookie file for age/login-gated posts |
| `PYTHON` | `python3` | Python used for `python3 -m yt_dlp` |
| `FFPROBE_PATH` | `ffprobe` | Absolute path to ffprobe |

## How it works

1. `POST /api/info` validates the URL, runs `yt-dlp --dump-single-json`, then
   normalises the format list in `src/media.js`. If YouTube blocks yt-dlp, a
   Python fallback (`scripts/youtube_fallback.py`, powered by `pytubefix`)
   extracts the same metadata with a different client and merges adaptive
   streams with `ffmpeg`. Snapchat links are read from their public page
   metadata and TikTok has a mirror fallback, both in `src/fallbacks.js`.
   `src/probe.js` asks `ffprobe` for dimensions when an extractor omits them.
2. The browser renders quality rows and audio details. Direct URLs point at the
   platform's own CDN stream.
3. `POST /api/downloads` starts a job and returns an ID. `GET
   /api/downloads/:id` reports progress; `GET /api/downloads/:id/file` streams
   the finished file and deletes the temp directory.

### API

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Engine version and download stats |
| `POST` | `/api/info` | `{ "url": "..." }` → normalised media |
| `POST` | `/api/downloads` | `{ "url", "type": "video"\|"audio", "quality": 720 }` |
| `GET` | `/api/downloads/:id` | Job status and progress |
| `GET` | `/api/downloads/:id/file` | Download the finished file |

## Platform notes

- **YouTube** works without cookies for most public videos. The server tries
  yt-dlp first, retries alternate player clients, then uses a Python
  `pytubefix` fallback. Age-restricted or heavily bot-checked videos may still
  need `YTDLP_COOKIES`. Verified: 1080p, 4K Source, 144p, and MP3.
- **Instagram** public reels and posts usually work; private posts do not.
  Verified: 720p download.
- **Facebook** public videos work, but some posts require login. Verified: 720p
  download.
- **TikTok** posts work through yt-dlp when it can read them; when TikTok
  answers with a browser check, the server automatically uses a public TikTok
  mirror and downloads the unwatermarked MP4. Photo slideshows are not videos
  and are rejected.
- **Snapchat** Spotlight links (`snapchat.com/spotlight/...`) work. The server
  reads the public page metadata and downloads the MP4 directly. Private or
  expired snaps cannot be downloaded.
- **Pinterest** video pins work, including regional domains. Verified: 360p
  download.

Direct URLs are short-lived CDN links. Use them soon after fetching; if one
expires, fetch the link again.

### If the website will not open

- Make sure the server is running: `npm start`.
- In a Codespace, check the port is public: `npm run expose`.
- A phone on the same Wi-Fi can use the `Network:` URL only while both devices
  are on that network; use the public Codespaces URL otherwise.
- If the page loads but a download fails, try a lower quality or fetch the link
  again. Platforms occasionally expire CDN links or require a fresh session.

Only download content you have the right to save. The app is intended for
personal, lawful use.

## Tests

```bash
npm test
```

Unit tests cover URL validation and media normalisation. End-to-end checks
against live platforms depend on their availability and are not part of the
test suite.

## License

MIT
