import { expect, test } from './fixtures'

test.describe('Homepage', () => {
  test('December lights hang below the navigation without blocking clicks', async ({ page, goto }) => {
    await page.clock.setFixedTime(new Date('2026-12-15T12:00:00Z'))
    await goto('/')
    test.skip(!await page.evaluate(() => !!navigator.gpu), 'WebGPU unavailable')

    const lights = page.locator('main canvas[data-renderer="shaders"]')
    await expect(lights).toBeVisible()
    await expect(lights).toHaveCSS('pointer-events', 'none')
    const header = page.getByRole('banner').first()
    const bottom = await header.evaluate(el => el.getBoundingClientRect().bottom)
    expect(await lights.evaluate(el => el.getBoundingClientRect().top)).toBeCloseTo(bottom, 0)
  })

  test('has a visible hero description', async ({ page, goto }) => {
    await goto('/')
    const h1 = page.getByRole('heading', { level: 1 }).first()
    await expect(h1).toBeVisible()
    // The hero tagline rendered below the headline should have meaningful text
    const description = h1.locator('..').locator('[data-slot="description"]')
    await expect(description).toHaveText(/.{10,}/)
  })
})

test.describe('Content Pages', () => {
  test('key pages load successfully', async ({ page, goto }) => {
    const pages = ['/templates', '/updates', '/showcase', '/team']

    for (const path of pages) {
      await goto(path)
      await expect(page).toHaveTitle(/Nuxt|Template|Updates|Showcase|Team/i)
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    }
  })

  test('the blog index redirects to updates', async ({ page, goto }) => {
    await goto('/blog')
    await expect(page).toHaveURL(/\/updates$/)
  })

  // TODO: https://github.com/nuxt/ui/issues/5635
  test.skip('blog posts are navigable', async ({ page, goto }) => {
    await goto('/updates')

    const firstBlogLink = page.locator('a[href^="/blog/"]:not([href="/blog"]):not([href="/blog/"]):not([href*="rss"])').first()
    await firstBlogLink.click()
    await expect(page).toHaveURL(/\/blog\/[^/]+/)

    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
  })
})

test.describe('Enterprise Pages', () => {
  test('all enterprise pages are accessible', async ({ page, goto }) => {
    const enterprisePages = ['/enterprise', '/enterprise/agencies', '/sponsors']

    for (const path of enterprisePages) {
      const response = await goto(path)
      expect(response?.status()).toBeLessThan(400)
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    }
  })
})
