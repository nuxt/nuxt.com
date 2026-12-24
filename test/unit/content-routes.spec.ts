import { describe, expect, it } from 'vitest'
import { isContentRoute } from '../../server/utils/content/routes'

describe('isContentRoute', () => {
  it('accepts real pages', () => {
    expect(isContentRoute('/')).toBe(true)
    expect(isContentRoute('/docs/4.x/getting-started/introduction')).toBe(true)
    expect(isContentRoute('/blog/v4')).toBe(true)
    expect(isContentRoute('/deploy/vercel')).toBe(true)
    expect(isContentRoute('/showcase')).toBe(true)
  })

  it('rejects content with no route of its own', () => {
    expect(isContentRoute('/design')).toBe(false)
    expect(isContentRoute('/info')).toBe(false)
    expect(isContentRoute('/enterprise/manual-sponsors')).toBe(false)
    expect(isContentRoute('/templates/agency-os')).toBe(false)
    expect(isContentRoute('/video-courses/mastering-nuxt')).toBe(false)
  })

  it('keeps the listing page itself, only rejecting its children', () => {
    expect(isContentRoute('/templates')).toBe(true)
    expect(isContentRoute('/video-courses')).toBe(true)
  })
})
