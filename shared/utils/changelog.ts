/** Repositories whose releases make up the changelog, with the product name blog posts use. */
export const CHANGELOG_PRODUCTS = {
  'nuxt/nuxt': 'Nuxt',
  'nuxt/image': 'Nuxt Image',
  'nuxt/fonts': 'Nuxt Fonts',
  'nuxt/ui': 'Nuxt UI',
  'nuxt/content': 'Nuxt Content',
  'nuxt/devtools': 'Nuxt DevTools',
  'nuxt/test-utils': 'Nuxt Test Utils',
  'nuxt/scripts': 'Nuxt Scripts',
  'nuxt/eslint': 'Nuxt ESLint',
  'nuxt/icon': 'Nuxt Icon',
  'nuxt/hints': 'Nuxt Hints'
} as const satisfies Record<string, string>

export type ChangelogRepo = keyof typeof CHANGELOG_PRODUCTS

export const CHANGELOG_REPOS = Object.keys(CHANGELOG_PRODUCTS) as [ChangelogRepo, ...ChangelogRepo[]]
