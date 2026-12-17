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

   If your Git repository has an `origin` remote, Gregale deploys the committed `HEAD`. Otherwise, it uses the files on disk. To include uncommitted changes, run `gregale deploy --source=worktree`.

   Gregale uses your lockfile to choose a package manager, installs dependencies and runs the `build` script in `package.json` (usually `nuxt build`). If you have no `start` script, the default command is `node .output/server/index.mjs`. A `hosting.start` setting in `gregale.yaml` overrides the start command.

3. On paid plans, a new app's URL requires a Gregale API key. To make it public:

   ```bash [Terminal]
   gregale app update <app-name> --no-require-authn
   ```

::read-more{to="https://gregale.dev/docs/deploy-nuxt" target="_blank"}
For more information, refer to the **Gregale Nuxt guide**.
::
