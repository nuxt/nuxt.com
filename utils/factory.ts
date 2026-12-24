import { join } from 'node:path'
import { Agent, RetryAgent } from 'undici'
import type { CacheOptions, Source } from '@nuxt/content'
import { createNuxtContent } from '@nuxt/content/server'
import fs from '@nuxt/content/sources/fs'
import forge, { lastCommit } from '@nuxt/content/sources/forge'
import { github } from 'forges/github'
import markdown from '@nuxt/content/plugins/markdown'
import yaml from '@nuxt/content/plugins/yaml'
import json from '@nuxt/content/plugins/json'
import tracingOtel from '@nuxt/content/plugins/tracing/otel'
import { comarkPlugins, instancePlugins, sanitizePlugin } from '../server/utils/content/plugins/index.ts'
import { instanceSource } from '../server/utils/content/instances.ts'
import type { ContentInstanceKey } from '../shared/utils/content.ts'
import { contentTracer } from '../server/utils/tracer.ts'

// Nuxt Content reads all sources in parallel, so share one connection budget per GitHub origin.
const dispatcher = new RetryAgent(new Agent({ connections: 32 }), {
  maxRetries: 2,
  errorCodes: ['ETIMEDOUT', 'ECONNRESET', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_SOCKET'],
  statusCodes: [] // forges handles rate limits.
})

export function instanceOptions(key: ContentInstanceKey) {
  const { name, source: { listingFields } } = instanceSource(key)
  const tracer = contentTracer()
  return {
    name,
    plugins: [
      markdown({ comark: { plugins: comarkPlugins }, listingFields }),
      yaml({ listingFields }),
      json({ listingFields }),
      ...instancePlugins(key),
      sanitizePlugin,
      tracer && tracingOtel({ tracer })
    ]
  }
}

export function instanceSourceFor(key: ContentInstanceKey, remote = false) {
  const { source } = instanceSource(key)
  const { repo, branch, contentDir, exclude, schema, envOverride } = source
  const options = { prefix: source.prefix === '/' ? undefined : source.prefix, exclude, schema }
  const local = envOverride && process.env[envOverride]
  if (!remote && local) return fs(join(local, contentDir), options)
  if (!remote && import.meta.dev && source.local) return fs(contentDir, options)

  const token = process.env.NUXT_GITHUB_TOKEN || process.env.GITHUB_TOKEN
  return forge({
    provider: github({
      auth: token ? { type: 'token', token } : undefined,
      fetch(url, init) {
        const options = { ...init, dispatcher }
        return fetch(url, options)
      }
    }),
    repo,
    path: contentDir,
    ref: lastCommit(branch, { checkEvery: process.env.VERCEL_ENV === 'production' ? 3600 : 600 }),
    ...options
  })
}

export function createStandaloneInstance(key: ContentInstanceKey, { source, cache }: { source: Source, cache?: CacheOptions }) {
  return createNuxtContent({ ...instanceOptions(key), source, cache })
}
