---
title: Thanks, Computer
description: 'Deploy your static Nuxt Application to Thanks, Computer.'
logoSrc: '/assets/integrations/thanks-computer.svg'
category: Hosting
website: 'https://www.thanks.computer'
---

Nuxt supports deploying static sites to [Thanks, Computer](https://www.thanks.computer) with a Nitro preset.

::caution
Thanks, Computer only supports static sites. Nuxt will pre-render your application to static HTML files. Server rendering and API routes are not available.
::

## Setup

1. Install the preset (Nuxt 4):

    ```bash [Terminal]
    npm install -D @txco/nitro-preset
    ```

2. Add it to your Nuxt config:

    ```ts [nuxt.config.ts]
    export default defineNuxtConfig({
      nitro: { preset: '@txco/nitro-preset' }
    })
    ```

3. Set the `build` script in `package.json` to `nuxt generate`, and add `txco-web` and `dist` to `.gitignore`.

## Deploy from GitHub

1. Push your project to GitHub.
2. Sign in to the [console](https://console.thanks.computer), choose **new project**, connect your repository and pick the branch to deploy.
3. Press **Add the workflow**. This starts the first deploy, and every later push to that branch deploys again.

## Learn more

::read-more{to="https://www.thanks.computer/docs/hosting/deploy-from-github" target="_blank"}
Head over to the **Thanks, Computer documentation** to learn more about deploying from GitHub.
::
