---
title: Modelence
description: 'Deploy your Nuxt Application to Modelence.'
logoIcon: 'i-custom-modelence'
category: Hosting
nitroPreset: 'node-server'
website: 'https://modelence.com/'
---

Nuxt supports deploying on [Modelence](https://modelence.com/) with minimal configuration.

## Setup

1. Add a `modelence.config.json` file at the root of your project:

    ```json [modelence.config.json]
    {
      "$schema": "https://cloud.modelence.com/schema/modelence.config.json?version=1",
      "resources": {
        "web": {
          "type": "service",
          "image": "node-22-slim",
          "build": { "commands": ["npm ci", "npm run build"] },
          "start": { "commands": ["node .output/server/index.mjs"] }
        }
      }
    }
    ```

    If you use pnpm or Yarn, replace `npm ci` with `corepack enable && pnpm install --frozen-lockfile` or `corepack enable && yarn install --frozen-lockfile`, and `npm run build` with `pnpm build` or `yarn build`.

2. From your project's root directory, run the deploy command. It opens the browser, where you sign in and pick or create the application, then it uploads your project and follows the build until the app is live.

    ```bash [Terminal]
    npx modelence@latest deploy
    ```

Managed PostgreSQL, MongoDB and Redis can be added to the same file, and the deploy creates them next to your app.

## Learn more

::read-more{to="https://docs.modelence.com/deploy/setup" target="_blank"}
Head over to **Modelence documentation** to learn more about deploying to Modelence.
::
