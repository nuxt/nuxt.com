import { defineCachedFunction } from 'nitro/cache'
import { hash } from 'ohash'
import type { H3Event } from 'nitro/h3'
import { z } from 'zod'
import { NUXTERS_CORE_MULTIPLIER, NUXTERS_CORE_REPOS, isNuxtersPeriod, nuxterCountryCode, nuxtersPeriodLabel } from '#shared/utils/nuxters'
import { countryName } from '#shared/utils/nuxters-countries'

const inputSchema = z.object({
  period: z.string().optional().default('all').describe('"all", "30d", "12m", or a year since 2016 (e.g. "2024")'),
  country: z.string().trim().optional().describe('ISO 3166-1 alpha-2 code (e.g. "FR")'),
  search: z.string().trim().max(39).optional().describe('GitHub username substring'),
  limit: z.number().int().min(1).max(50).optional().default(10).describe('Max entries (1-50)'),
  offset: z.number().int().min(0).optional().default(0).describe('Entries to skip (ignored with search)')
})

const getResult = defineCachedFunction(async (event: H3Event, { period = 'all', country: requestedCountry, search, limit = 10, offset = 0 }: z.output<typeof inputSchema>) => {
  if (!isNuxtersPeriod(period)) {
    throw createError({ statusCode: 400, message: `Invalid period "${period}": use all, 30d, 12m or a year from 2016` })
  }
  const country = requestedCountry === undefined ? null : nuxterCountryCode(requestedCountry)
  if (requestedCountry !== undefined && !country) {
    throw createError({ statusCode: 400, message: `Invalid country "${requestedCountry}": use an ISO 3166-1 alpha-2 code such as FR` })
  }

  const page = await nuxters.list(event, { period, country, offset: search ? 0 : offset, limit: search ? 1 : limit })
  const items = search
  // GitHub usernames: letters, digits and hyphens
    ? await nuxters.search({ query: search.replace(/[^a-z0-9-]/gi, ''), period, country, limit })
    : page.items
  const query = period === 'all' ? '' : `?period=${period}`
  // `/nuxters` alone shows the default period, not all time.
  const leaderboardQuery = new URLSearchParams({ period, ...(country ? { country } : {}) }).toString()

  return {
    period,
    periodLabel: nuxtersPeriodLabel(period),
    country: country && { code: country, name: countryName(country) },
    totals: { contributors: page.total, ...page.totals },
    availablePeriods: page.periods,
    updatedAt: page.syncedAt,
    nuxters: items.map(nuxter => ({
      rank: nuxter.rank,
      username: nuxter.username,
      score: nuxter.score,
      url: `https://nuxt.com/nuxters/${nuxter.username}${query}`
    })),
    leaderboardUrl: `https://nuxt.com/nuxters?${leaderboardQuery}`
  }
}, {
  name: 'mcp-list-nuxters',
  maxAge: 600,
  swr: false,
  getKey: (event, args) => hash([getRequestURL(event).origin, args.period, args.country?.toUpperCase(), args.search?.toLowerCase(), args.limit, args.offset])
})

export default defineMcpTool({
  public: true,
  description: `Lists Nuxters contributors ranked by score for a period, optionally filtered by country or username. Core repos (${NUXTERS_CORE_REPOS.join(', ')}) count ${NUXTERS_CORE_MULTIPLIER}x. Use get-nuxter for one profile.`,
  inputSchema: inputSchema.meta({ examples: [
    { period: '2024', limit: 20 },
    { country: 'FR' }
  ] }),
  annotations: {
    readOnlyHint: true,
    openWorldHint: false
  },
  handler: args => getResult(useEvent(), args)
})
