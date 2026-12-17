---
title: Gregale
description: 'Deploy your Nuxt Application to Gregale.'
logoSrc: '/assets/integrations/gregale.svg'
category: Hosting
nitroPreset: 'node-server'
website: 'https://gregale.dev'
---

Nuxt supports deploying to [Gregale](https://gregale.dev) with zero configuration, using the default `node-server` preset. Gregale builds the app from source and runs the Nitro server in a microVM that is parked when idle and restored on the next request.

## Deploy with the CLI

1. Install the Gregale CLI and sign in:

   ```bash [Terminal]
   curl -fsSL https://get.gregale.dev | sh
   gregale login
   ```

2. Deploy from your project directory:

   ```bash [Terminal]
   gregale deploy
   ```

   Gregale installs dependencies using the package manager specified by your lockfile and runs `nuxt build`. By default, it starts `node .output/server/index.mjs` without a `start` script. If you set `hosting.start` in `gregale.yaml`, Gregale runs that command instead.

3. On paid plans, a new app's URL requires a Gregale API key. To make it public:

   ```bash [Terminal]
   gregale app update <app-name> --no-require-authn
   ```

::read-more{to="https://gregale.dev/docs/deploy-nuxt" target="_blank"}
For more information, refer to the **Gregale Nuxt guide**.
::
