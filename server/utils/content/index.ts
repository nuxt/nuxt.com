import type { ComarkContent } from 'comark-content'
import { content } from '../../content'
import { instanceName, type ContentInstanceKey } from '#shared/utils/content'

export async function getInstanceAtHead(key: ContentInstanceKey): Promise<ComarkContent> {
  const instance = content.from(instanceName(key))
  // Some callers use stat(), which requires an initialized manifest.
  await instance.init()
  return instance
}
