import { describe, expect, it } from 'vitest'
import { isContentInstanceKey, moduleInstanceKey, searchInstanceKeys } from '../../shared/utils/content'
import { CURRENT_DOCS_VERSION, DOC_VERSIONS } from '../../shared/utils/docs'
import { MODULE_DOCS_NAMES } from '../../shared/utils/module-docs'

describe('searchInstanceKeys', () => {
  it('names every instance the browser search hub composes, for every version', () => {
    for (const version of DOC_VERSIONS) {
      const keys = searchInstanceKeys(version)
      expect(keys.length).toBeGreaterThan(0)
      for (const key of keys) {
        expect(isContentInstanceKey(key), key).toBe(true)
      }
    }
  })

  it('searches only its own docs on an archived version, without the Nuxt 3+ examples or module docs', () => {
    expect(searchInstanceKeys('2.x')).toEqual(['docs:2.x'])
  })

  it('searches every hosted module\'s docs alongside the current docs', () => {
    expect(searchInstanceKeys(CURRENT_DOCS_VERSION)).toEqual(expect.arrayContaining(MODULE_DOCS_NAMES.map(moduleInstanceKey)))
  })
})
