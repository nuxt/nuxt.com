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

2. Deploy from your project directory. If your repository has an `origin` remote, this command uploads the committed `HEAD`. Otherwise, it uploads the files on disk:

   ```bash [Terminal]
   gregale deploy
   ```

   To include uncommitted changes in a repository with an `origin` remote, use `gregale deploy --source=worktree` instead.

   For a standard Nuxt starter without a Dockerfile, Gregale selects the package manager from your lockfile, installs dependencies and runs the `build` script in `package.json` (usually `nuxt build`).

   For this source build, Gregale uses `hosting.start` in `gregale.yaml` first, then the `web:` entry in a `Procfile`, then the command detected by the build (such as a `start` script). If none is set, the Nuxt default is `node .output/server/index.mjs`.

   For a Dockerfile build, Gregale uses the root `Dockerfile` by default. Set `build.dockerfile` in `gregale.yaml` to select another path relative to the source root. The image supplies the default start command unless you set `hosting.start`.

3. On paid plans, a new app's URL requires a Gregale API key. To make it public:

   ```bash [Terminal]
   gregale app update <app-name> --no-require-authn
   ```

::read-more{to="https://gregale.dev/docs/deploy-nuxt" target="_blank"}
For more information, refer to the **Gregale Nuxt guide**.
::
