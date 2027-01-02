---
title: xCloud
description: 'Deploy your Nuxt Application to your own server with xCloud.'
logoSrc: '/assets/integrations/xcloud.svg'
category: Hosting
nitroPreset: 'node'
website: 'https://xcloud.host/'
---

[xCloud](https://xcloud.host) is a server management panel. It builds your Nuxt application from a Git repository and runs it as a Node.js process, on your own server or one managed by xCloud.

## Setup

1. Push your project to a Git repository.
2. In your xCloud dashboard, click **Add New Site**, choose your server and open the **Deploy via Git** tab.
3. Paste your repository URL. For a private repository, connect your Git provider first.
4. Choose a staging domain or your own domain, and check the branch.
5. Under **Build & serving**, keep **SSR (Node process)** and make sure the **Start command** is:
    ```bash
    node .output/server/index.mjs
    ```
6. Click **Deploy**.

xCloud installs your dependencies, runs your `build` script (`nuxt build` in the Nuxt starter) and starts the server. It sets the `PORT` environment variable, which the Nitro server reads.

## Learn more

Head over to the [xCloud guide to deploying Node.js applications](https://xcloud.host/docs/how-to-deploy-a-node-js-application/) for environment variables, Node.js versions and deploying on every push.
