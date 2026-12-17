import { defineCachedFunction } from 'nitropack/runtime'
import { hash } from 'ohash'
import type { H3Event } from 'h3'
import { z } from 'zod'
import { NUXTERS_CORE_MULTIPLIER, NUXTERS_CORE_REPOS, isNuxtersPeriod, nuxterForPeriod, nuxterHackathons, nuxtersPeriodLabel } from '#shared/utils/nuxters'
import { countryName } from '#shared/utils/nuxters-countries'

const inputSchema = z.object({
  username: z.string().trim().min(1).max(39).describe('GitHub username, case-insensitive (e.g., "danielroe")'),
  period: z.string().optional().default('all').describe('"all" (default), "30d", "12m", or a year from 2016 such as "2024"')
})

const getResult = defineCachedFunction(async (event: H3Event, { username, period = 'all' }: z.output<typeof inputSchema>) => {
  if (!isNuxtersPeriod(period)) {
    throw createError({ statusCode: 400, message: `Invalid period "${period}": use all, 30d, 12m or a year from 2016` })
  }

  const profile = await nuxters.get(username)
  if (!profile) {
    throw createError({ statusCode: 404, message: `No Nuxter found for "${username}". Use list-nuxters with search to find the exact username.` })
  }

  const stats = nuxterForPeriod(profile, period)
  const [modules, blogPosts] = await Promise.all([nuxterModules(event, profile), nuxterBlogPosts(profile.username)])
  const path = `/nuxters/${profile.username}${period === 'all' ? '' : `?period=${period}`}`

  return {
    username: profile.username,
    period,
    periodLabel: nuxtersPeriodLabel(period),
    // `null` when the user did not contribute in this period
    stats: stats && {
      rank: stats.rank,
      score: stats.score,
      mergedPullRequests: stats.mergedPullRequests,
      issues: stats.issues,
      helpfulIssues: stats.helpfulIssues,
      comments: stats.comments,
      helpfulComments: stats.helpfulComments,
      reactionsReceived: stats.reactions,
      core: stats.core,
      translations: stats.translations
    },
    firstContributionAt: profile.firstContributionAt,
    hackathons: nuxterHackathons(profile.githubId).map(hackathon => hackathon.name),
    // `null` when the GitHub profile sets none
    links: profile.links,
    // ISO 3166-1 alpha-2, from the GitHub location; `null` when not set or not recognized
    country: profile.country && { code: profile.country, name: countryName(profile.country) },
    // Module slugs: /modules/<name>, or show_module in Nuxi
    modules: {
      maintained: modules.maintained.map(module => ({ name: module.name, npm: module.npm, downloads: module.stats?.downloads ?? 0 })),
      contributed: modules.contributed.map(module => module.name)
    },
    // Newest first: /blog/... paths, for get-blog-post or show_blog_post
    blogPosts: blogPosts.map(post => ({ title: post.title, path: post.path, date: post.date })),
    periods: [
      { period: 'all', rank: profile.rank, score: profile.score },
      ...profile.periods.map(row => ({ period: row.period, rank: row.rank, score: row.score }))
    ],
    path,
    url: `https://nuxt.com${path}`
  }
}, {
  name: 'mcp-get-nuxter',
  maxAge: 600,
  swr: false,
  getKey: (event, args) => hash([getRequestURL(event).origin, args.username.toLowerCase(), args.period])
})

export default defineMcpTool({
  public: true,
  description: `Retrieves one Nuxter's contribution stats, rank, modules, and blog posts by GitHub username for "all", "30d", "12m", or a year. Core repos (${NUXTERS_CORE_REPOS.join(', ')}) count ${NUXTERS_CORE_MULTIPLIER}x for merged PRs, helpful issues, and helpful comments. Use list-nuxters to rank or search contributors.`,
  inputSchema: inputSchema.meta({ examples: [
    { username: 'danielroe' },
    { username: 'atinux', period: '2024' }
  ] }),
  annotations: {
    readOnlyHint: true,
    openWorldHint: false
  },
  handler: args => getResult(useEvent(), args)
})
