# ClipFetch Bot

TypeScript Telegram bot (grammY) for downloading single videos and audio tracks from YouTube, Instagram, and SoundCloud using `yt-dlp` and `ffmpeg`, with live download progress, cancellation, and optional MTProto upload support for files up to 2 GB.

## Features

- **YouTube**: Accepts `watch`, `youtu.be`, `/shorts/`, `/embed/`, and `/v/` links (ignores playlists to fetch only the linked item) as MP3 (LAME V0) or MP4 (H.264/AAC) with inline quality selection.
- **Instagram**: Supports Reels, video posts, and IGTV links in MP4 or MP3.
- **SoundCloud**: Direct track download to MP3 with embedded ID3 metadata and clean filenames.
- **Live Progress & Cancellation**: Streams real `yt-dlp` progress, speed, and ETA updates to Telegram; cancel button terminates the `yt-dlp` process tree and cleans up temporary files.
- **Large File Support**: Optional MTProto uploader (`telegram` library) to bypass the standard 50 MB Bot API limit up to 2 GB.
- **Queue & Resiliency**: Configurable concurrency, anti-block `yt-dlp` options, and bot token redaction in console error logs.

## Requirements

- Node.js `>= 24`
- `yt-dlp` and `ffmpeg` available in `PATH`
- A Telegram bot token from [@BotFather](https://t.me/BotFather)

## Setup & Running

```bash
git clone https://github.com/T58574/clipfetch-bot.git
cd clipfetch-bot

npm install
cp .env.example .env
# Edit .env and set BOT_TOKEN (plus optional MTProto credentials)

# Development
npm run dev

# Production build & start
npm run build
npm start
```

A sample systemd unit file is provided in `deploy/youtube-download-bot.service`.

## Verification

```bash
npm run typecheck
npm run typecheck:tests
npm test
```

## License

MIT. See [LICENSE](LICENSE).
