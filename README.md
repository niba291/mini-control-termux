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
