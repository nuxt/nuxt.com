import { createNuxtContent } from '@nuxt/content/server'
import { contentHub } from 'comark-content'
import { CONTENT_INSTANCE_KEYS } from '../shared/utils/content'
import { instanceOptions, instanceSourceFor } from '../utils/factory'
import { contentCacheDriver } from './utils/content/cache'

// Each version has its own plugins, prefix and branch, even when two versions read the same repo.
export const content = contentHub(CONTENT_INSTANCE_KEYS.map(key => createNuxtContent({
  ...instanceOptions(key),
  source: instanceSourceFor(key),
  cache: { driver: contentCacheDriver(key) }
})), { basePath: '/__nuxt_content' })
