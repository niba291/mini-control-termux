# Mini HomeLab Control

Self-hosted file management and administration platform for home labs. Runs on Linux and Android/Termux with web and console access.

## Overview

Mini Control Termux allows you to manage and access files stored on your Android device remotely through a web-based interface.

## Features

- Remote file management.
- WebDAV integration.
- Self-hosted architecture.
- Web-based interface.
- Runs on Android using Termux or Linux.

## Tech Stack

- **Backend:** Rust
- **Frontend:** Next.js
- **Environment:** Termux

## Configuration

The frontend proxies every `/api/*` request to the backend. By default it uses `http://127.0.0.1:8080`; set `BACKEND_URL` to point it at another host:

```bash
BACKEND_URL=http://192.168.1.71:8080 npm run dev
```

### Backend

The backend reads these environment variables:

| Variable | Default | Range |
| --- | --- | --- |
| `POCKET_THUMB_WIDTH` | `320` | 64-1024 |
| `POCKET_THUMB_CACHE_MB` | `512` | 1-10240 |
| `POCKET_THUMB_CONCURRENCY` | `2` | 1-8 |
| `POCKET_THUMB_TIMEOUT_SECS` | `15` | 1-120 |

Thumbnail cache pruning is FIFO by file creation time (the `.jpg` mtime): when the cache exceeds `POCKET_THUMB_CACHE_MB`, the oldest entries are deleted first. A cache hit does not refresh the entry. The cache is pruned at startup and then every 10 minutes.

Generation failures are cached by type: deterministic failures (for example a corrupt file) for 1 hour, and transient failures (timeout or a command that cannot start) for 60 seconds. Orphaned temporary files are removed after 5 minutes.

Thumbnails are never upscaled: when the source is narrower than `POCKET_THUMB_WIDTH`, the original width is kept. Conditional requests accept strong and weak validators, comma-separated lists, and `*` in `If-None-Match`.
