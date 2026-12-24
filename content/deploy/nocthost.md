---
title: NoctHost
description: 'Deploy your Nuxt Application to a NoctHost Linux VPS.'
logoSrc: '/assets/integrations/nocthost.svg'
category: Hosting
nitroPreset: 'node-server'
website: 'https://nocthost.com/'
---

[NoctHost](https://nocthost.com/) provides hourly-billed Linux VPS servers on [NoctHost Cloud](https://nocthost.com/nocthost-cloud) (AMD EPYC NVMe in Amsterdam and Frankfurt) and six partner clouds from one dashboard and API.

## Build for Node.js server

Nuxt uses Nitro's `node-server` preset by default. Build your application for production:

```bash
npm ci
npm run build
```

This creates a standalone production server in `.output/server/index.mjs`.

## Deploy on a NoctHost VPS

1. Provision an Ubuntu 24.04 VPS in [NoctHost](https://nocthost.com/nocthost-cloud) and connect via SSH.
2. Install Node.js 24, Nginx, and Git, then clone and build your project under `/var/www/nuxt-app`.
3. Create a `systemd` service at `/etc/systemd/system/nuxt.service`:

```ini
[Unit]
Description=Nuxt Production Server
After=network.target

[Service]
Type=simple
WorkingDirectory=/var/www/nuxt-app
Environment=HOST=127.0.0.1
Environment=PORT=3000
ExecStart=/usr/bin/node /var/www/nuxt-app/.output/server/index.mjs
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

4. Enable the service and proxy traffic from Nginx on ports 80/443 (with Certbot TLS) to `http://127.0.0.1:3000`:

```bash
systemctl daemon-reload
systemctl enable --now nuxt
```

## Learn more

- [NoctHost Cloud VPS plans](https://nocthost.com/nocthost-cloud)
- [NoctHost REST API docs](https://nocthost.com/docs/api)
