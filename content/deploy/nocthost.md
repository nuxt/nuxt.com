---
title: NoctHost
description: 'Deploy your Nuxt Application to a NoctHost Linux VPS.'
logoSrc: '/assets/integrations/nocthost.svg'
category: Hosting
website: 'https://nocthost.com/'
---

[NoctHost](https://nocthost.com/) provides hourly-billed Linux VPS servers on [NoctHost Cloud](https://nocthost.com/nocthost-cloud) (AMD EPYC NVMe in Amsterdam and Frankfurt) and six partner clouds from one dashboard and API.

## Build for Node.js server

This deployment targets Nitro's `node-server` preset (the default when no other preset is configured). If your `nuxt.config.ts` specifies a different Nitro preset, remove it or override it with `NITRO_PRESET=node-server` before building.

Install dependencies with your project's package manager and build for production:

```bash
# npm (requires package-lock.json)
npm ci
NITRO_PRESET=node-server npm run build

# pnpm
pnpm install --frozen-lockfile
NITRO_PRESET=node-server pnpm run build

# yarn
yarn install --frozen-lockfile
NITRO_PRESET=node-server yarn build
```

This creates a standalone production server in `.output/server/index.mjs`.

## Deploy on a NoctHost VPS

1. Provision an Ubuntu 24.04 VPS in [NoctHost](https://nocthost.com/nocthost-cloud) and connect via SSH.
2. Install Node.js 24 system-wide (for example via the official NodeSource Debian/Ubuntu package repository so `/usr/bin/node` is available), Nginx, and Git, then clone and build your project under `/var/www/nuxt-app`.
3. Create a dedicated unprivileged system user and grant it ownership of the application directory:

```bash
useradd --system --home /var/www/nuxt-app --shell /usr/sbin/nologin nuxt
chown -R nuxt:nuxt /var/www/nuxt-app
```

4. Create a `systemd` service at `/etc/systemd/system/nuxt.service` (if you installed Node.js with a version manager such as nvm, replace `/usr/bin/node` with the absolute path returned by `which node`):

```ini
[Unit]
Description=Nuxt Production Server
After=network.target

[Service]
Type=simple
User=nuxt
Group=nuxt
WorkingDirectory=/var/www/nuxt-app
Environment=HOST=127.0.0.1
Environment=PORT=3000
ExecStart=/usr/bin/node /var/www/nuxt-app/.output/server/index.mjs
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

5. Enable the service and proxy traffic from Nginx on ports 80/443 (with Certbot TLS) to `http://127.0.0.1:3000`:

```bash
systemctl daemon-reload
systemctl enable --now nuxt
```

## Learn more

- [NoctHost Cloud VPS plans](https://nocthost.com/nocthost-cloud)
- [NoctHost REST API docs](https://nocthost.com/docs/api)
