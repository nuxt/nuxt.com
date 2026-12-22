import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { H3Event } from 'nitro/h3'
import { $fetch } from 'ofetch'
import type { RequestEvent } from 'nuxt/server'
import type { BatchItem } from 'drizzle-orm/batch'
import { and, asc, count, desc, eq, inArray, isNotNull, lte, sql, sum } from 'drizzle-orm'
import type { NuxterBadges, NuxterLinks, NuxterProfile, NuxtersMap, NuxtersPage, NuxtersPeriod, NuxterSummary } from '#shared/types'
import {
  NUXTERS_MIN_ROWS,
  NUXTERS_PROFILES_FILE,
  NUXTERS_SOURCE,
  canUnlockNuxterRole,
  nuxterHackathons,
  nuxtersPeriodFromFile,
  isNuxtersPeriod,
  nuxtersSourceUrl,
  parseNuxterProfilesFile,
  parseNuxtersFile,
  rowToNuxter,
  sortNuxtersPeriods
} from '#shared/utils/nuxters'

/** 28 columns per row: stays well under SQLite's 32,766 bound-variable limit. */
const INSERT_CHUNK_SIZE = 500
/** The `nuxters_syncs` key of `profiles.json`: never a period. */
const PROFILES_SYNC_KEY = 'profiles'

type NuxterDbRow = typeof schema.nuxters.$inferSelect

function toProfile(rows: NuxterDbRow[], profile: (NuxterLinks & { country: string | null }) | null): NuxterProfile | null {
  const allTime = rows.find(row => row.period === 'all')
  if (!allTime) return null

  const byPeriod = new Map(rows.map(row => [row.period, row]))
  return {
    ...rowToNuxter(allTime),
    // Full stats per period (14 rows at most): the profile switches period without a request.
    periods: sortNuxtersPeriods(rows.map(row => row.period).filter(period => period !== 'all')).map((period) => {
      const { githubId: _id, username: _username, firstContributionAt: _first, ...stats } = rowToNuxter(byPeriod.get(period)!)
      return { period, ...stats }
    }),
    // A profile row can hold a country only: no links to show then.
    links: profile && (profile.name || profile.website || profile.socialAccounts.length)
      ? { name: profile.name, website: profile.website, socialAccounts: profile.socialAccounts }
      : null,
    country: profile?.country ?? null
  }
}

/** The leaderboard of a period, or of the Nuxters of one country in it. */
function inPeriod(period: NuxtersPeriod, country?: string | null) {
  return and(
    eq(schema.nuxters.period, period),
    country
      ? inArray(schema.nuxters.githubId, db.select({ githubId: schema.nuxterProfiles.githubId }).from(schema.nuxterProfiles).where(eq(schema.nuxterProfiles.country, country)))
      : undefined
  )
}

/**
 * What a period (and, with `profiles`, its countries) was imported from. Totals and maps scan a whole
 * period (28k rows for all time) on every page render: they are cached under this version instead,
 * so an import changes the key and nothing needs purging.
 */
function syncVersion(syncs: Array<{ period: string, sha: string }>, period: NuxtersPeriod, profiles: boolean) {
  const sha = (key: string) => syncs.find(sync => sync.period === key)?.sha ?? 'none'
  return profiles ? `${sha(period)}-${sha(PROFILES_SYNC_KEY)}` : sha(period)
}

/** Kept a week: the key changes with every import anyway. */
const SYNC_CACHE_MAX_AGE = 7 * 24 * 60 * 60

// The event comes first: Nitro only keeps the cache write alive after the response (`waitUntil`) for an event argument.
const cachedTotals = defineCachedFunction(async (_event: H3Event | RequestEvent, period: NuxtersPeriod, country: string | null, _version: string) => {
  // One indexed scan of the period: contributors and what they made.
  const [totals] = await db.select({
    contributors: count(),
    mergedPullRequests: sum(schema.nuxters.prAll),
    issues: sum(schema.nuxters.issues),
    comments: sum(schema.nuxters.comments)
  }).from(schema.nuxters).where(inPeriod(period, country))
  // SQLite `SUM` is `NULL` on an empty period, and drizzle returns it as a string.
  return {
    contributors: totals?.contributors ?? 0,
    mergedPullRequests: Number(totals?.mergedPullRequests ?? 0),
    issues: Number(totals?.issues ?? 0),
    comments: Number(totals?.comments ?? 0)
  }
}, {
  name: 'nuxters-totals',
  maxAge: SYNC_CACHE_MAX_AGE,
  getKey: (_event, period, country, version) => `${period}-${country ?? 'all'}-${version}`
})

const cachedMap = defineCachedFunction(async (_event: RequestEvent, period: NuxtersPeriod, _version: string): Promise<NuxtersMap> => {
  const located = and(eq(schema.nuxters.period, period), isNotNull(schema.nuxterProfiles.country))
  const ranked = db.select({
    country: schema.nuxterProfiles.country,
    username: schema.nuxters.username,
    position: sql<number>`row_number() over (partition by ${schema.nuxterProfiles.country} order by ${schema.nuxters.rank})`.as('position')
  }).from(schema.nuxters)
    .innerJoin(schema.nuxterProfiles, eq(schema.nuxterProfiles.githubId, schema.nuxters.githubId))
    .where(located)
    .as('ranked')
  const [counts, top, [all]] = await Promise.all([
    db.select({ code: schema.nuxterProfiles.country, count: count() })
      .from(schema.nuxters)
      .innerJoin(schema.nuxterProfiles, eq(schema.nuxterProfiles.githubId, schema.nuxters.githubId))
      .where(located)
      .groupBy(schema.nuxterProfiles.country)
      .orderBy(desc(count()), asc(schema.nuxterProfiles.country)),
    db.select({ country: ranked.country, username: ranked.username }).from(ranked)
      .where(lte(ranked.position, 3))
      .orderBy(asc(ranked.position)),
    db.select({ total: count() }).from(schema.nuxters).where(eq(schema.nuxters.period, period))
  ])
  const countries = counts.flatMap(({ code, count }) => code
    ? [{ code, count, top: top.filter(row => row.country === code).map(row => row.username) }]
    : [])
  return {
    period,
    total: all?.total ?? 0,
    located: countries.reduce((sum, country) => sum + country.count, 0),
    countries
  }
}, {
  name: 'nuxters-map',
  maxAge: SYNC_CACHE_MAX_AGE,
  getKey: (_event, period, version) => `${period}-${version}`
})

export const nuxters = {
  /** All-time profile with every period, by username (case-insensitive). On a clash (renamed account), the best ranked wins. */
  async get(username: string): Promise<NuxterProfile | null> {
    const [allTime] = await db.select({ githubId: schema.nuxters.githubId }).from(schema.nuxters)
      .where(and(eq(schema.nuxters.period, 'all'), eq(schema.nuxters.usernameLower, username.toLowerCase())))
      .orderBy(asc(schema.nuxters.rank))
      .limit(1)
    return allTime ? nuxters.getByGithubId(allTime.githubId) : null
  },

  async getByGithubId(githubId: number | string): Promise<NuxterProfile | null> {
    const id = Number(githubId)
    if (!Number.isSafeInteger(id)) return null
    const [rows, [profile]] = await Promise.all([
      db.select().from(schema.nuxters).where(eq(schema.nuxters.githubId, id)),
      db.select({
        name: schema.nuxterProfiles.name,
        website: schema.nuxterProfiles.website,
        socialAccounts: schema.nuxterProfiles.socialAccounts,
        country: schema.nuxterProfiles.country
      }).from(schema.nuxterProfiles).where(eq(schema.nuxterProfiles.githubId, id))
    ])
    return toProfile(rows, profile ?? null)
  },

  /** `country`: the Nuxters of this ISO code only, still with their rank among everyone. */
  async list(event: H3Event | RequestEvent, { period = 'all', country = null, offset = 0, limit = 100 }: { period?: NuxtersPeriod, country?: string | null, offset?: number, limit?: number } = {}): Promise<NuxtersPage> {
    const allSyncs = await db.select().from(schema.nuxtersSyncs)
    const syncs = allSyncs.filter(sync => isNuxtersPeriod(sync.period))
    const [items, { contributors, mergedPullRequests, issues, comments }] = await Promise.all([
      db.select({
        githubId: schema.nuxters.githubId,
        username: schema.nuxters.username,
        rank: schema.nuxters.rank,
        score: schema.nuxters.score
      }).from(schema.nuxters)
        .where(inPeriod(period, country))
        .orderBy(asc(schema.nuxters.rank))
        .limit(limit)
        .offset(offset),
      cachedTotals(event, period, country, syncVersion(allSyncs, period, Boolean(country)))
    ])
    return {
      period,
      country,
      periods: sortNuxtersPeriods(syncs.filter(sync => sync.count > 0).map(sync => sync.period)),
      total: contributors,
      totals: {
        contributions: mergedPullRequests + issues + comments,
        mergedPullRequests,
        issues,
        comments
      },
      items: items satisfies NuxterSummary[],
      syncedAt: syncs.find(sync => sync.period === period)?.syncedAt.toISOString() ?? null
    }
  },

  /**
   * The Nuxters of a period by country, with the 3 best ranked of each.
   * Only profiles with a location GitHub resolved to a country are counted.
   */
  async map(event: RequestEvent, period: NuxtersPeriod = 'all'): Promise<NuxtersMap> {
    const syncs = await db.select({ period: schema.nuxtersSyncs.period, sha: schema.nuxtersSyncs.sha }).from(schema.nuxtersSyncs)
    return cachedMap(event, period, syncVersion(syncs, period, true))
  },

  /**
   * Usernames containing `query` in a period: names starting with it first, then by rank.
   * About 27k rows at most per period, so a scan is fast enough and needs no extra index.
   */
  async search({ query, period = 'all', country = null, limit = 8 }: { query: string, period?: NuxtersPeriod, country?: string | null, limit?: number }): Promise<NuxterSummary[]> {
    const term = query.trim().toLowerCase()
    if (!term) return []
    const position = sql`instr(${schema.nuxters.usernameLower}, ${term})`
    return db.select({
      githubId: schema.nuxters.githubId,
      username: schema.nuxters.username,
      rank: schema.nuxters.rank,
      score: schema.nuxters.score
    }).from(schema.nuxters)
      .where(and(inPeriod(period, country), sql`${position} > 0`))
      .orderBy(sql`case when ${position} = 1 then 0 else 1 end`, asc(schema.nuxters.rank))
      .limit(limit)
  },

  /** All-time scores by lowercased username, for the team pages. */
  async scores(usernames: string[]): Promise<Map<string, number>> {
    if (!usernames.length) return new Map()
    const rows = await db.select({ usernameLower: schema.nuxters.usernameLower, score: schema.nuxters.score })
      .from(schema.nuxters)
      .where(and(
        eq(schema.nuxters.period, 'all'),
        inArray(schema.nuxters.usernameLower, usernames.map(username => username.toLowerCase()))
      ))
    return new Map(rows.map(row => [row.usernameLower, row.score]))
  },

  /**
   * Which of these people have a Nuxter profile: GitHub ids (stable across renames) and lowercased usernames
   * (for lists that only have the login, like module maintainers). Looked up 100 at a time: D1 binds 100 values at most.
   */
  async known({ githubIds = [], usernames = [] }: { githubIds?: number[], usernames?: string[] }): Promise<{ githubIds: Set<number>, usernames: Set<string> }> {
    const chunks = <T>(values: T[]) => Array.from({ length: Math.ceil(values.length / 100) }, (_, index) => values.slice(index * 100, index * 100 + 100))
    const ids = [...new Set(githubIds.filter(id => Number.isSafeInteger(id)))]
    const logins = [...new Set(usernames.map(username => username.toLowerCase()))]
    const rows = await Promise.all([
      ...chunks(ids).map(chunk => db.select({ githubId: schema.nuxters.githubId, usernameLower: schema.nuxters.usernameLower }).from(schema.nuxters)
        .where(and(eq(schema.nuxters.period, 'all'), inArray(schema.nuxters.githubId, chunk)))),
      ...chunks(logins).map(chunk => db.select({ githubId: schema.nuxters.githubId, usernameLower: schema.nuxters.usernameLower }).from(schema.nuxters)
        .where(and(eq(schema.nuxters.period, 'all'), inArray(schema.nuxters.usernameLower, chunk))))
    ])
    return {
      githubIds: new Set(rows.flat().map(row => row.githubId)),
      usernames: new Set(rows.flat().map(row => row.usernameLower))
    }
  },

  /** The imported period files, one per period. */
  async syncs() {
    const syncs = await db.select().from(schema.nuxtersSyncs)
    return syncs.filter(sync => isNuxtersPeriod(sync.period))
  },

  /** Badges are earned on all-time stats. */
  async badges(event: H3Event | RequestEvent, user: { username: string, providerId: string }, nuxter: NuxterProfile | null): Promise<NuxterBadges> {
    const login = user.username.toLowerCase()
    const [modules, translations] = await Promise.all([
      fetchModules(event).catch(() => undefined).then(modules => modules ?? []),
      nuxterTranslations(event, user.username)
    ])
    const moduleAuthor = modules.some(module => module.maintainers?.some(maintainer => maintainer.github?.toLowerCase() === login))

    const translator = translations.filter(locale => locale.edited + locale.verified > 0).map(locale => locale.locale)

    return {
      nuxter: moduleAuthor || translator.length > 0 || canUnlockNuxterRole(nuxter),
      moduleAuthor,
      hackathons: nuxterHackathons(user.providerId).map(hackathon => hackathon.id),
      translator
    }
  }
}

/** A period file of the source, with a hash to detect changes. */
interface NuxtersSourceFile {
  period: NuxtersPeriod
  name: string
  /** Git blob sha on GitHub, content hash for a local directory. */
  sha: string
}

interface NuxtersSource {
  commitSha: string
  files: NuxtersSourceFile[]
  /** `profiles.json`, missing from commits before it was collected. */
  profiles: Omit<NuxtersSourceFile, 'period'> | null
  read: (file: Pick<NuxtersSourceFile, 'name'>) => Promise<unknown>
}

export interface NuxtersSyncResult {
  status: 'imported' | 'skipped'
  commitSha: string
  imported: Array<{ period: NuxtersPeriod, count: number }>
  /** Periods whose file is no longer in the source: their rows are deleted. */
  removed: NuxtersPeriod[]
  unchanged: number
  /** Profiles imported from `profiles.json`, `null` when the file did not change or is missing. */
  profiles: number | null
}

/**
 * Import the period files of nuxt/nuxters at `sha` (default: the last commit that changed `public/`).
 * Only files whose content changed since the last import are imported, unless `force` is set.
 * `dir` reads a local `public/` directory instead of GitHub (dev only), e.g. a collector test output.
 */
export async function syncNuxters(options: { sha?: string, force?: boolean, dir?: string } = {}): Promise<NuxtersSyncResult> {
  if (options.sha && !/^[0-9a-f]{40}$/i.test(options.sha)) {
    throw createError({ statusCode: 400, statusMessage: `Invalid commit sha: ${options.sha}` })
  }
  if (options.dir && !import.meta.dev) {
    throw createError({ statusCode: 400, statusMessage: 'A local directory can only be imported in development' })
  }

  const source = options.dir ? await localSource(options.dir) : await githubSource(options.sha)
  if (!source.files.some(file => file.period === 'all')) {
    throw createError({ statusCode: 422, statusMessage: `contributors.json not found at ${source.commitSha}` })
  }

  const last = new Map((await nuxters.syncs()).map(sync => [sync.period, sync.sha]))
  // All time first: it is checked against the minimum before anything is written.
  const changed = sortNuxtersPeriods(source.files.map(file => file.period))
    .sort((a, b) => Number(b === 'all') - Number(a === 'all'))
    .map(period => source.files.find(file => file.period === period)!)
    .filter(file => options.force || last.get(file.period) !== file.sha)

  const imported: NuxtersSyncResult['imported'] = []
  for (const file of changed) {
    const rows = parseNuxtersFile(await source.read(file))
    // The minimum guards against a broken CI run. A local directory (dev only) is often a partial
    // run on a few repositories: `COLLECT_REPOS=… pnpm collect:contributors`.
    if (file.period === 'all' && rows.length < NUXTERS_MIN_ROWS && !options.dir) {
      throw createError({ statusCode: 422, statusMessage: `Refusing to import ${rows.length} contributors (minimum ${NUXTERS_MIN_ROWS})` })
    }

    const syncedAt = new Date()
    const statements: BatchItem<'sqlite'>[] = [db.delete(schema.nuxters).where(eq(schema.nuxters.period, file.period))]
    for (let index = 0; index < rows.length; index += INSERT_CHUNK_SIZE) {
      statements.push(db.insert(schema.nuxters).values(rows.slice(index, index + INSERT_CHUNK_SIZE).map(row => ({
        ...row,
        period: file.period,
        firstContributionAt: row.firstContributionAt ? new Date(row.firstContributionAt) : null,
        syncedAt
      }))))
    }
    const sync = { sha: file.sha, commitSha: source.commitSha, count: rows.length, syncedAt }
    statements.push(db.insert(schema.nuxtersSyncs).values({ period: file.period, ...sync }).onConflictDoUpdate({
      target: schema.nuxtersSyncs.period,
      set: sync
    }))

    // One transaction per period: a leaderboard is never half-imported.
    await db.batch(statements as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]])
    imported.push({ period: file.period, count: rows.length })
  }

  // The source is the reference: a period whose file is gone must leave the leaderboard too.
  const removed = [...last.keys()].filter(period => !source.files.some(file => file.period === period))
  if (removed.length) {
    await db.batch([
      db.delete(schema.nuxters).where(inArray(schema.nuxters.period, removed)),
      db.delete(schema.nuxtersSyncs).where(inArray(schema.nuxtersSyncs.period, removed))
    ])
  }

  const profiles = await importProfiles(source, options.force)

  return {
    status: imported.length || removed.length || profiles !== null ? 'imported' : 'skipped',
    commitSha: source.commitSha,
    imported,
    removed,
    unchanged: source.files.length - imported.length,
    profiles
  }
}

/**
 * Replace the links with `profiles.json`, when it changed. A missing file (older commit, or a collector
 * run where GitHub failed to return them) keeps the current links: they are a bonus, not the reference.
 */
async function importProfiles(source: NuxtersSource, force?: boolean): Promise<number | null> {
  const file = source.profiles
  if (!file) return null
  const [last] = await db.select({ sha: schema.nuxtersSyncs.sha }).from(schema.nuxtersSyncs)
    .where(eq(schema.nuxtersSyncs.period, PROFILES_SYNC_KEY))
  if (!force && last?.sha === file.sha) return null

  const rows = parseNuxterProfilesFile(await source.read(file))
  // Thousands of contributors set links: an empty file is a broken collection, keep the current ones.
  if (!rows.length) {
    console.warn(`[nuxters] ${NUXTERS_PROFILES_FILE} at ${source.commitSha} has no profiles, keeping the current links`)
    return null
  }
  const syncedAt = new Date()
  const statements: BatchItem<'sqlite'>[] = [db.delete(schema.nuxterProfiles)]
  for (let index = 0; index < rows.length; index += INSERT_CHUNK_SIZE) {
    statements.push(db.insert(schema.nuxterProfiles).values(rows.slice(index, index + INSERT_CHUNK_SIZE).map(row => ({ ...row, syncedAt }))))
  }
  const sync = { sha: file.sha, commitSha: source.commitSha, count: rows.length, syncedAt }
  statements.push(db.insert(schema.nuxtersSyncs).values({ period: PROFILES_SYNC_KEY, ...sync }).onConflictDoUpdate({
    target: schema.nuxtersSyncs.period,
    set: sync
  }))
  await db.batch(statements as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]])
  return rows.length
}

function githubHeaders() {
  const token = process.env.NUXT_GITHUB_TOKEN
  return {
    'Accept': 'application/vnd.github+json',
    'User-Agent': 'nuxt.com',
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  }
}

async function githubSource(sha?: string): Promise<NuxtersSource> {
  const commitSha = sha || await latestNuxtersSha()
  // Lists the blob sha of every file: a file is only downloaded when it changed.
  const entries = await $fetch<Array<{ name: string, sha: string, type: string }>>(
    `https://api.github.com/repos/${NUXTERS_SOURCE.repo}/contents/${NUXTERS_SOURCE.dir}`,
    { query: { ref: commitSha }, headers: githubHeaders() }
  )

  const profiles = entries.find(entry => entry.type === 'file' && entry.name === NUXTERS_PROFILES_FILE)
  return {
    commitSha,
    files: entries.flatMap((entry) => {
      const period = entry.type === 'file' ? nuxtersPeriodFromFile(entry.name) : null
      return period ? [{ period, name: entry.name, sha: entry.sha }] : []
    }),
    profiles: profiles ? { name: profiles.name, sha: profiles.sha } : null,
    // raw.githubusercontent.com serves `text/plain`: parse it explicitly.
    read: (file): Promise<unknown> => {
      const url: string = nuxtersSourceUrl(commitSha, file.name)
      return $fetch<unknown>(url, { parseResponse: JSON.parse })
    }
  }
}

async function localSource(dir: string): Promise<NuxtersSource> {
  const files: NuxtersSourceFile[] = []
  let profiles: NuxtersSource['profiles'] = null
  for (const name of await readdir(dir)) {
    const period = nuxtersPeriodFromFile(name)
    if (!period && name !== NUXTERS_PROFILES_FILE) continue
    const sha = createHash('sha1').update(await readFile(join(dir, name))).digest('hex')
    if (period) files.push({ period, name, sha })
    else profiles = { name, sha }
  }
  return {
    commitSha: 'local',
    files,
    profiles,
    read: async file => JSON.parse(await readFile(join(dir, file.name), 'utf8'))
  }
}

/** The last commit on `main` that changed the period files. */
async function latestNuxtersSha(): Promise<string> {
  const [commit] = await $fetch<Array<{ sha: string }>>(`https://api.github.com/repos/${NUXTERS_SOURCE.repo}/commits`, {
    query: { sha: NUXTERS_SOURCE.branch, path: NUXTERS_SOURCE.dir, per_page: 1 },
    headers: githubHeaders()
  })
  if (!commit?.sha) {
    throw createError({ statusCode: 502, statusMessage: `No commit found for ${NUXTERS_SOURCE.repo}/${NUXTERS_SOURCE.dir}` })
  }
  return commit.sha
}
