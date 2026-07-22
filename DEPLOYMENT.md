# Deployment Guide

## Microsoft Store / PWA readiness

This project now includes core PWA support for the frontend:

- `client/public/manifest.webmanifest`
- `client/public/sw.js`
- `client/src/registerServiceWorker.ts`
- `client/index.html` with `manifest`, `theme-color`, and app metadata

### What this means

- The frontend can be installed as a Progressive Web App on supported platforms.
- The PWA manifest and service worker are emitted by Vite as part of `npm run build`.
- The service worker registers only in production.

### Important note

Because this repository includes a backend API, a Microsoft Store / PWA package is only fully functional when the backend is available over HTTPS.

Options:

1. Host the backend remotely, then package the frontend as a PWA using PWABuilder.
2. Use containerized backend deployment with Docker for local or server hosting.
3. For a truly bundled Windows app with a local Node backend, consider a separate desktop wrapper (Electron / WinUI / MSIX with local Node) outside of the PWA flow.

## Docker support

Added:

- `Dockerfile`
- `.dockerignore`
- `docker-compose.yml`
- `package.json` scripts:
  - `docker:build`
  - `docker:run`

### Build and run

From repository root:

```bash
npm install
npm run build
npm run docker:build
npm run docker:run
```

Or with Docker Compose:

```bash
docker compose up --build
```

The service listens on `5000` by default; the runtime container exposes `5000`.

### Environment

The backend now respects:

- `PORT` (default `5000`)
- `HOST` (default `0.0.0.0`)

## Production startup

Build the app:

```bash
npm run build
```

Start the server:

```bash
npm start
```

## Notes

- If you want to publish a PWA to the Microsoft Store, point PWABuilder at the deployed frontend URL.
- If you want a local Windows package, the backend must be hosted separately or wrapped in a desktop app shell.
