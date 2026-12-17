<div align="center">

<img src="packages/client/public/favicon.svg" alt="Gangio" width="88" height="88" />

<img src="packages/client/public/logo.svg" alt="Gangio" width="260" />

# Gangio Web

The official web client for [Gangio](https://gangio.pro), built with [Solid.js](https://www.solidjs.com/) and TypeScript.

[Website](https://gangio.pro) · [GitHub](https://github.com/Gangio-App) · [Report a bug](https://github.com/Gangio-App/web/issues)

![Solid.js](https://img.shields.io/badge/Solid.js-1.9-2C4F7C?logo=solid&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)
![License](https://img.shields.io/badge/License-AGPL--3.0-b865a6)

</div>

---

## What is Gangio Web?

Gangio Web is the browser and desktop front end of Gangio. It includes chat, communities, voice and video calls, profiles, badges, the shop, Genesis and more.

It uses:

- **Solid.js** for the UI
- **TypeScript** for the code
- **Panda CSS** for styles
- **Lingui** for translations
- **stoat.js** for the API client
- **Vite** for the build

## Getting started

### Requirements

- [mise](https://mise.jdx.dev/) (installs Node, pnpm and the other tools)
- Git

### Install and run locally

```bash
# clone the repository with its assets
git clone --recursive https://github.com/Gangio-App/web.git
cd web

# install tools and packages
mise install
mise build:deps

# set up the environment
cp packages/client/.env.example packages/client/.env

# start the dev server
mise dev
```

Open the URL that Vite prints in the terminal (usually http://localhost:5173).

You can also run commands with pnpm directly:

```bash
pnpm --filter stoat.js build
pnpm --filter client exec vite --host
```

### Environment

Edit `packages/client/.env` to point the client at your backend:

```env
VITE_API_URL=http://localhost:14702
VITE_WS_URL=ws://localhost:14703
VITE_MEDIA_URL=http://localhost:14704
VITE_PROXY_URL=http://localhost:14705
```

Other options, such as the hCaptcha site key and Sentry DSN, are listed in `.env.example`.

### Checks

```bash
mise check   # install, build, lint, type check, format and e2e tests
mise lint
mise format
mise test
```

## Docker

The Docker image is built by GitHub Actions on every push to `main` and pushed to `ghcr.io/gangio-app/web:latest`.

```bash
# build the image locally (needs the git submodules)
git submodule update --init --recursive
docker build -t gangio-web .

# run it
docker run -p 5000:5000 \
  -e VITE_API_URL=https://gangio.chromemt2.fun/api \
  -e VITE_WS_URL=wss://gangio.chromemt2.fun/ws \
  -e VITE_MEDIA_URL=https://gangio.chromemt2.fun/autumn \
  -e VITE_PROXY_URL=https://gangio.chromemt2.fun/january \
  gangio-web
```

The image runs on port `5000`. The `VITE_*` variables are injected at container start, so one image can be used for different servers.

## Project structure

```text
web/
├── packages/
│   ├── client/                    # the web app (Solid.js)
│   │   ├── src/                   # routes and app shell
│   │   ├── components/            # UI, modals, settings, features
│   │   ├── public/                # logo, favicon and static assets
│   │   └── scripts/               # asset copy scripts
│   ├── stoat.js/                  # API client
│   ├── solid-livekit-components/  # voice and video UI
│   └── js-lingui-solid/           # Lingui plugins for Solid
├── docker/                        # runtime server for the built app
├── Dockerfile
├── BUILD_NUMBER                   # counted build number, e.g. 044
└── package.json                   # app version, e.g. 0.4.2
```

## Versioning

The version is shown as **`0.4.2 build 044`**:

- `package.json` holds the SemVer version (`0.4.2`).
- `BUILD_NUMBER` holds the build count (`044`). Increase it by one for each release.
- The build ID and `version.json` are generated at build time.

After pushing a new build number:

1. Wait for the **Build and Push Docker Image** workflow to finish.
2. On the server, pull the image and restart the web container:

```bash
docker compose pull web
docker compose up -d web
```

## License

Gangio Web is licensed under the [GNU Affero General Public License v3.0](LICENSE).
