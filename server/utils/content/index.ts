import type { ContentInstance } from '@nuxt/content'
import { content } from '../../content'
import { instanceName, type ContentInstanceKey } from '#shared/utils/content'

export async function getInstanceAtHead(key: ContentInstanceKey): Promise<ContentInstance> {
  const instance = content.from(instanceName(key))
  // Some callers use stat(), which requires an initialized manifest.
  await instance.init()
  return instance
}
