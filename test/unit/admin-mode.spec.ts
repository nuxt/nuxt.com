import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isAdminMode } from '../../layers/nuxi/agent/lib/identity/admin-mode'
import { getToken } from '@vercel/connect'
import { assertAppInstalled, githubToolsApproval, repositoryInput, repositoryName, updatePullRequestApproval } from '../../layers/nuxi/agent/lib/github'
import { withGithubToken } from '../../layers/nuxi/agent/lib/github-token'

vi.mock('@vercel/connect', () => ({ getToken: vi.fn(async () => 'app-token') }))

vi.mock('@vercel/global-config', () => ({
  getAll: vi.fn(async () => ({ discord: { channels: { admin: ['C_ADMIN'], public: ['C_PUBLIC'] } } }))
}))

const localDevAuth = {
  authenticator: 'local-dev',
  principalId: 'local-dev',
  principalType: 'local-dev',
  attributes: {}
} as const

describe('isAdminMode', () => {
  beforeEach(() => {
    vi.stubEnv('GLOBAL_CONFIG', 'https://edge-config.vercel.com/ecfg_test?token=test')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('denies when there is no auth', async () => {
    expect(await isAdminMode(null)).toBe(false)
    expect(await isAdminMode(undefined)).toBe(false)
  })

  it('grants the schedule app principal', async () => {
    expect(await isAdminMode({ principalId: 'eve:app', principalType: 'runtime' })).toBe(true)
  })

  it('grants a human Slack user', async () => {
    expect(await isAdminMode({
      issuer: 'slack:T123',
      principalId: 'slack:T123:U1',
      principalType: 'user',
      attributes: { user_id: 'U1', author_type: 'user' }
    })).toBe(true)
  })

  it('denies a Slack bot', async () => {
    expect(await isAdminMode({
      issuer: 'slack:T123',
      principalId: 'slack:T123:bot:B1',
      principalType: 'service',
      attributes: { user_id: 'B1', author_type: 'bot' }
    })).toBe(false)
  })

  it('grants a Discord user from an admin channel', async () => {
    expect(await isAdminMode({
      issuer: 'discord',
      principalId: 'discord:U1',
      principalType: 'user',
      attributes: { channel_id: 'C_ADMIN' }
    })).toBe(true)
  })

  it('denies a Discord user from a public (non-admin) channel', async () => {
    expect(await isAdminMode({
      issuer: 'discord',
      principalId: 'discord:U1',
      principalType: 'user',
      attributes: { channel_id: 'C_PUBLIC' }
    })).toBe(false)
  })

  it('denies a Discord user from a channel outside both tiers', async () => {
    expect(await isAdminMode({
      issuer: 'discord',
      principalId: 'discord:U1',
      principalType: 'user',
      attributes: { channel_id: 'C_OTHER' }
    })).toBe(false)
  })

  it('denies a Discord session with no channel claim (e.g. an unverified HITL resume)', async () => {
    expect(await isAdminMode({ issuer: 'discord', principalId: 'discord:U1', principalType: 'user', attributes: {} })).toBe(false)
  })

  it('grants a web session with the admin role', async () => {
    expect(await isAdminMode({ issuer: 'nuxt.com', principalId: 'u1', principalType: 'user', attributes: { role: 'admin' } })).toBe(true)
  })

  it('denies a web session without the admin role, identified or anonymous', async () => {
    expect(await isAdminMode({ issuer: 'nuxt.com', principalId: 'u1', principalType: 'user', attributes: { role: 'user' } })).toBe(false)
    expect(await isAdminMode({ issuer: 'nuxt.com', principalId: 'anon', principalType: 'anonymous' })).toBe(false)
  })

  it('denies an unrecognized issuer even with a stray admin role attribute (intentional hardening)', async () => {
    expect(await isAdminMode({
      issuer: 'some-future-channel',
      principalId: 'x',
      principalType: 'user',
      attributes: { role: 'admin' }
    })).toBe(false)
  })

  it('grants the local CLI when NUXI_CLI_ADMIN=1 outside production', async () => {
    vi.stubEnv('NUXI_CLI_ADMIN', '1')
    vi.stubEnv('VERCEL_ENV', '')
    expect(await isAdminMode(localDevAuth)).toBe(true)
  })

  it('denies the local CLI without NUXI_CLI_ADMIN', async () => {
    vi.stubEnv('NUXI_CLI_ADMIN', '')
    vi.stubEnv('VERCEL_ENV', '')
    expect(await isAdminMode(localDevAuth)).toBe(false)
  })

  it('denies the local CLI on Vercel production even with NUXI_CLI_ADMIN=1', async () => {
    vi.stubEnv('NUXI_CLI_ADMIN', '1')
    vi.stubEnv('VERCEL_ENV', 'production')
    expect(await isAdminMode(localDevAuth)).toBe(false)
  })
})

describe('the repositories the coder may write to', () => {
  it('takes any repository named as `owner/name`, in the lower case GitHub reads it in', () => {
    expect(repositoryName('nuxt/nuxt.com')).toBe('nuxt/nuxt.com')
    expect(repositoryName('nuxt-modules/mcp-toolkit')).toBe('nuxt-modules/mcp-toolkit')
    expect(repositoryName('Nuxt-Modules/.github')).toBe('nuxt-modules/.github')
  })

  it.each([
    ['an owner pattern', 'nuxt-modules/*'],
    ['a third segment', 'nuxt-modules/i18n/extra'],
    ['a name that climbs', 'nuxt-modules/..'],
    ['a name with a query', 'nuxt-modules/i18n?x=1'],
    ['no name', 'nuxt-modules/'],
    ['no owner', 'nuxt.com'],
    ['something that is not text', null]
  ])('refuses %s', (_, repository) => {
    expect(repositoryName(repository)).toBeUndefined()
  })

  it('gives a tool the default repository, and refuses a malformed one before the tool runs', () => {
    const input = repositoryInput('Repository to commit to')

    expect(input.parse(undefined)).toBe('nuxt/nuxt.com')
    expect(input.parse('nuxt-modules/mcp-toolkit')).toBe('nuxt-modules/mcp-toolkit')
    expect(() => input.parse('nuxt-modules/*')).toThrow('Name a GitHub repository as `owner/name`.')
  })

  it('refuses a repository the nuxi-code App has no token for', async () => {
    vi.mocked(getToken).mockRejectedValueOnce(new Error('Connector installation is required'))

    await expect(assertAppInstalled('someone/else')).rejects.toThrow('Nuxi works only on repositories where the nuxi-code GitHub App is installed, and it got no token of the App for someone/else: Connector installation is required')
    await expect(assertAppInstalled('nuxt-modules/mcp-toolkit')).resolves.toBeUndefined()
    expect(vi.mocked(getToken)).toHaveBeenLastCalledWith('github/nuxi-code', {
      subject: { type: 'app' },
      authorizationDetails: [{ type: 'github_app_installation', org: 'nuxt-modules', repositories: ['mcp-toolkit'] }]
    })
  })
})

describe('githubToolsApproval', () => {
  beforeEach(() => {
    vi.stubEnv('GLOBAL_CONFIG', 'https://edge-config.vercel.com/ecfg_test?token=test')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  const slackUser = { issuer: 'slack:T123', principalId: 'slack:T123:U1', principalType: 'user', attributes: { user_id: 'U1', author_type: 'user' } }
  const denied = { type: 'denied', reason: 'GitHub tools are only available to the Nuxt team on Slack and in admin Discord channels.' }

  function decide(toolName: string, auth: Record<string, unknown> | null, toolInput?: Record<string, unknown>) {
    return githubToolsApproval({ toolName, toolInput, session: { auth: { current: auth } } } as unknown as Parameters<typeof githubToolsApproval>[0])
  }

  /** GitHub with two open pull requests, from `renovate/vue-3.x` and `nuxi/showcase-world-triathlon`. Returns the `head` of every lookup. */
  function githubWithPullRequests() {
    const heads: Array<string | null> = []
    vi.stubGlobal('fetch', async (input: string | URL) => {
      const url = new URL(String(input))
      const head = url.searchParams.get('head')
      heads.push(head)
      const numbers: Record<string, number> = { 'nuxt:renovate/vue-3.x': 2690, 'nuxt:nuxi/showcase-world-triathlon': 2679 }
      return Response.json(url.pathname === '/repos/nuxt/nuxt.com/pulls' && head && numbers[head] ? [{ number: numbers[head] }] : [])
    })
    return heads
  }

  it('asks before a commit to someone else\'s branch that has an open pull request', async () => {
    githubWithPullRequests()

    expect(await decide('commit_changes', slackUser, { repository: 'nuxt/nuxt.com', branch: 'renovate/vue-3.x', message: 'chore: merge main' })).toBe('user-approval')
    expect(await decide('commit_changes', slackUser, { branch: 'renovate/vue-3.x' })).toBe('user-approval')
  })

  it('lets a commit to a `nuxi/*` branch through without a lookup, with its pull request open or not', async () => {
    const heads = githubWithPullRequests()

    expect(await decide('commit_changes', slackUser, { branch: 'nuxi/showcase-world-triathlon' })).toBeUndefined()
    expect(await decide('commit_changes', slackUser, { branch: 'nuxi/showcase-world-triathlon-assets' })).toBeUndefined()
    expect(await decide('commit_changes', slackUser, { repository: 'nuxt-modules/mcp-toolkit', branch: 'nuxi/fix-typo' })).toBeUndefined()
    expect(heads).toEqual([])
  })

  it('asks for a branch that only looks like a `nuxi/*` branch', async () => {
    vi.stubGlobal('fetch', async () => Response.json([{ number: 1 }]))

    expect(await decide('commit_changes', slackUser, { branch: 'renovate/nuxi/x' })).toBe('user-approval')
    expect(await decide('commit_changes', slackUser, { branch: 'nuxi' })).toBe('user-approval')
    expect(await decide('commit_changes', slackUser, { branch: 'Nuxi/x' })).toBe('user-approval')
  })

  it('leaves a branch without a pull request to the tool, and looks up nothing for other tools', async () => {
    const heads = githubWithPullRequests()

    expect(await decide('commit_changes', slackUser, { branch: 'main' })).toBeUndefined()
    expect(await decide('github__createPullRequest', slackUser, { head: 'renovate/vue-3.x' })).toBeUndefined()
    expect(await decide('capture_screenshot', slackUser, { name: 'world-triathlon' })).toBeUndefined()
    expect(heads).toEqual(['nuxt:main'])
  })

  it('asks whatever the case of the repository, which GitHub ignores', async () => {
    const heads = githubWithPullRequests()

    expect(await decide('commit_changes', slackUser, { repository: 'Nuxt/Nuxt.com', branch: 'renovate/vue-3.x' })).toBe('user-approval')
    expect(heads).toEqual(['nuxt:renovate/vue-3.x'])
  })

  it('reads the repository where the tool does, so an input the tool ignores can\'t move the lookup', async () => {
    githubWithPullRequests()

    expect(await decide('commit_changes', slackUser, { owner: 'nuxt', repo: 'ui', branch: 'renovate/vue-3.x' })).toBe('user-approval')
  })

  it('denies a commit it can\'t place, instead of letting it through unasked', async () => {
    const heads = githubWithPullRequests()
    const unplaced = { type: 'denied', reason: 'A commit names a branch and a repository, as `owner/name`.' }

    expect(await decide('commit_changes', slackUser, { repository: 'nuxt-modules/*', branch: 'nuxi/showcase-world-triathlon' })).toEqual(unplaced)
    expect(await decide('commit_changes', slackUser, { repository: null, branch: 'nuxi/showcase-world-triathlon' })).toEqual(unplaced)
    expect(await decide('commit_changes', slackUser, { message: 'docs: fix typo' })).toEqual(unplaced)
    expect(await decide('commit_changes', slackUser)).toEqual(unplaced)
    expect(heads).toEqual([])
  })

  it('asks when GitHub can\'t say whether the branch has a pull request', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ message: 'Bad credentials' }, { status: 401 }))
    vi.spyOn(console, 'warn').mockImplementation(() => {})

    expect(await decide('commit_changes', slackUser, { branch: 'renovate/vue-3.x' })).toBe('user-approval')
  })

  it('leaves GitHub tools to their own policy for a human on Slack and in an admin Discord channel', async () => {
    expect(await decide('github__createPullRequest', slackUser)).toBeUndefined()
    expect(await decide('github__createPullRequest', { issuer: 'discord', principalId: 'discord:U1', principalType: 'user', attributes: { channel_id: 'C_ADMIN' } })).toBeUndefined()
  })

  it('denies GitHub tools in a public Discord channel', async () => {
    expect(await decide('github__getFileContent', { issuer: 'discord', principalId: 'discord:U1', principalType: 'user', attributes: { channel_id: 'C_PUBLIC' } })).toEqual(denied)
  })

  it('denies GitHub tools to web admins and schedules', async () => {
    expect(await decide('github__getFileContent', { principalId: 'eve:app', principalType: 'runtime' })).toEqual(denied)
    expect(await decide('github__getFileContent', { issuer: 'nuxt.com', principalId: 'u1', principalType: 'user', attributes: { role: 'admin' } })).toEqual(denied)
  })

  it('denies GitHub tools to a Slack bot and to anonymous web visitors', async () => {
    expect(await decide('github__updatePullRequest', { ...slackUser, principalType: 'service', attributes: { user_id: 'B1', author_type: 'bot' } })).toEqual(denied)
    expect(await decide('github__updatePullRequest', { issuer: 'nuxt.com', principalId: 'anon', principalType: 'anonymous' })).toEqual(denied)
    expect(await decide('github__publishPullRequestArtifact', { issuer: 'nuxt.com', principalId: 'anon', principalType: 'anonymous' })).toEqual(denied)
  })

  it('leaves other tools alone in public sessions', async () => {
    expect(await decide('search_docs', { issuer: 'nuxt.com', principalId: 'anon', principalType: 'anonymous' })).toBeUndefined()
  })
})

describe('updatePullRequestApproval', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  function decide(toolInput?: Record<string, unknown>, toolName = 'github__updatePullRequest') {
    return updatePullRequestApproval({ toolName, toolInput } as unknown as Parameters<typeof updatePullRequestApproval>[0])
  }

  /** GitHub with these pull requests of nuxt/nuxt.com. Returns the path of every lookup. */
  function githubWith(pulls: Record<number, { ref: string, repo: string | null }>) {
    const paths: string[] = []
    vi.stubGlobal('fetch', async (input: string | URL) => {
      const { pathname } = new URL(String(input))
      paths.push(pathname)
      const pull = pulls[Number(pathname.match(/^\/repos\/nuxt\/nuxt\.com\/pulls\/(\d+)$/)?.[1])]
      return pull
        ? Response.json({ head: { ref: pull.ref, repo: pull.repo && { full_name: pull.repo } } })
        : Response.json({ message: 'Not Found' }, { status: 404 })
    })
    return paths
  }

  it('lets an edit or artifact publish on the pull request of a `nuxi/*` branch through', async () => {
    const paths = githubWith({ 2713: { ref: 'nuxi/hero-run-in-a-sandbox', repo: 'nuxt/nuxt.com' } })

    expect(await decide({ pullNumber: 2713, body: 'New description' })).toBe('not-applicable')
    expect(await decide({ owner: 'Nuxt', repo: 'Nuxt.com', pullNumber: 2713, state: 'closed' })).toBe('not-applicable')
    expect(await decide({ pullNumber: 2713, name: 'nuxi-validation', body: '## Checks' }, 'github__publishPullRequestArtifact')).toBe('not-applicable')
    expect(paths).toEqual(['/repos/nuxt/nuxt.com/pulls/2713', '/repos/nuxt/nuxt.com/pulls/2713', '/repos/nuxt/nuxt.com/pulls/2713'])
  })

  it('asks for a pull request from any other branch, from a fork, or from a fork that is gone', async () => {
    githubWith({
      2690: { ref: 'renovate/vue-3.x', repo: 'nuxt/nuxt.com' },
      2691: { ref: 'nuxi/fix-typo', repo: 'someone/nuxt.com' },
      2692: { ref: 'nuxi/fix-typo', repo: null }
    })

    expect(await decide({ pullNumber: 2690, body: 'New description' })).toBe('user-approval')
    expect(await decide({ pullNumber: 2691, body: 'New description' })).toBe('user-approval')
    expect(await decide({ pullNumber: 2692, body: 'New description' })).toBe('user-approval')
    expect(await decide({ pullNumber: 2690, name: 'nuxi-validation', body: '## Checks' }, 'github__publishPullRequestArtifact')).toBe('user-approval')
  })

  it('asks when it can\'t tell which pull request the call edits', async () => {
    const paths = githubWith({ 2713: { ref: 'nuxi/hero-run-in-a-sandbox', repo: 'nuxt/nuxt.com' } })
    vi.spyOn(console, 'warn').mockImplementation(() => {})

    expect(await decide({ pullNumber: 9999 })).toBe('user-approval')
    expect(paths).toEqual(['/repos/nuxt/nuxt.com/pulls/9999'])
    expect(await decide({ pullNumber: '2713' })).toBe('user-approval')
    expect(await decide({ owner: 'nuxt', repo: 'ui', pullNumber: 2713 })).toBe('user-approval')
    expect(await decide({ repo: 'ui', pullNumber: 2713 })).toBe('user-approval')
    expect(await decide()).toBe('user-approval')
    expect(paths).toEqual(['/repos/nuxt/nuxt.com/pulls/9999', '/repos/nuxt/ui/pulls/2713', '/repos/nuxt/ui/pulls/2713'])
  })
})

describe('withGithubToken', () => {
  it('passes actingAs="user" for a user principal and actingAs="app" otherwise', async () => {
    const userCall = vi.fn(async (token: string, actingAs: 'user' | 'app') => ({ token, actingAs }))
    const userCtx = {
      session: { auth: { current: { principalType: 'user' } } },
      getToken: vi.fn(async () => ({ token: 'user-token' })),
      requireAuth: vi.fn()
    } as unknown as Parameters<typeof withGithubToken>[0]

    expect(await withGithubToken(userCtx, 'nuxt/nuxt.com', userCall)).toEqual({ token: 'user-token', actingAs: 'user' })

    const appCall = vi.fn(async (token: string, actingAs: 'user' | 'app') => ({ token, actingAs }))
    const appCtx = {
      session: { auth: { current: localDevAuth } },
      getToken: vi.fn(),
      requireAuth: vi.fn()
    } as unknown as Parameters<typeof withGithubToken>[0]

    expect(await withGithubToken(appCtx, 'nuxt/nuxt.com', appCall)).toEqual({ token: 'app-token', actingAs: 'app' })
    expect(appCtx.getToken).not.toHaveBeenCalled()
  })
})
