import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { slackApi } from '../../layers/nuxi/agent/lib/slack/api'
import { resetSlackMemberCache } from '../../layers/nuxi/agent/lib/slack/members'
import tasks from '../../layers/nuxi/agent/schedules/tasks'

vi.mock('../../layers/nuxi/agent/lib/slack/api', () => ({ slackApi: vi.fn() }))

const mockedSlackApi = vi.mocked(slackApi)

const payload = {
  task: 'Post weekly summary',
  teamId: 'T_HOME',
  userId: 'U_CREATOR',
  channelId: 'C_PUBLIC'
}

function runAuth() {
  const disable = vi.fn(async () => {})
  return {
    disable,
    result: tasks.auth({
      principal: {
        authenticator: 'slack-webhook',
        issuer: `slack:${payload.teamId}`,
        principalId: `slack:${payload.teamId}:${payload.userId}`,
        principalType: 'user'
      },
      payload,
      schedule: { disable } as never,
      occurrence: {} as never
    })
  }
}

beforeEach(() => {
  resetSlackMemberCache()
  mockedSlackApi.mockReset()
  vi.stubEnv('SLACK_TEAM_ID', '')
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('tasks schedule auth', () => {
  it('allows an installation workspace member in a public channel without listing members', async () => {
    mockedSlackApi.mockImplementation(async (operation) => {
      if (operation === 'users.info') {
        return { ok: true, user: { team_id: 'T_HOME', profile: { display_name: 'Ada' } } }
      }
      if (operation === 'conversations.info') {
        return { ok: true, channel: { is_private: false, is_im: false, is_mpim: false } }
      }
      throw new Error(`unexpected operation: ${operation}`)
    })

    const { disable, result } = runAuth()
    expect(await result).toEqual({
      attributes: {
        author_type: 'user',
        channel_id: 'C_PUBLIC',
        user_id: 'U_CREATOR',
        full_name: 'Ada'
      }
    })
    expect(disable).not.toHaveBeenCalled()
    expect(mockedSlackApi).not.toHaveBeenCalledWith('conversations.members', expect.anything())
  })

  it('disables the schedule when an external Slack Connect user loses access to a public channel', async () => {
    mockedSlackApi.mockImplementation(async (operation) => {
      if (operation === 'users.info') {
        return { ok: true, user: { team_id: 'T_EXT', profile: { display_name: 'Ext' } } }
      }
      if (operation === 'conversations.info') {
        return { ok: true, channel: { is_private: false, is_im: false, is_mpim: false } }
      }
      if (operation === 'conversations.members') {
        return { ok: true, members: ['U_HOME_1', 'U_HOME_2'] }
      }
      throw new Error(`unexpected operation: ${operation}`)
    })

    const { disable, result } = runAuth()
    expect(await result).toBeNull()
    expect(disable).toHaveBeenCalledTimes(1)
    expect(mockedSlackApi).toHaveBeenCalledWith('conversations.members', {
      channel: 'C_PUBLIC',
      limit: 1000
    })
  })

  it('allows an external Slack Connect user who is still a member of a shared public channel', async () => {
    mockedSlackApi.mockImplementation(async (operation) => {
      if (operation === 'users.info') {
        return { ok: true, user: { team_id: 'T_EXT', profile: { display_name: 'Ext' } } }
      }
      if (operation === 'conversations.info') {
        return { ok: true, channel: { is_private: false, is_im: false, is_mpim: false } }
      }
      if (operation === 'conversations.members') {
        return { ok: true, members: ['U_HOME_1', 'U_CREATOR'] }
      }
      throw new Error(`unexpected operation: ${operation}`)
    })

    const { disable, result } = runAuth()
    expect(await result).toEqual({
      attributes: {
        author_type: 'user',
        channel_id: 'C_PUBLIC',
        user_id: 'U_CREATOR',
        full_name: 'Ext'
      }
    })
    expect(disable).not.toHaveBeenCalled()
  })

  it('checks membership for a public channel when users.info omits team_id', async () => {
    mockedSlackApi.mockImplementation(async (operation) => {
      if (operation === 'users.info') {
        return { ok: true, user: { profile: { display_name: 'Unknown' } } }
      }
      if (operation === 'conversations.info') {
        return { ok: true, channel: { is_private: false, is_im: false, is_mpim: false } }
      }
      if (operation === 'conversations.members') {
        return { ok: true, members: ['U_OTHER'] }
      }
      throw new Error(`unexpected operation: ${operation}`)
    })

    const { disable, result } = runAuth()
    expect(await result).toBeNull()
    expect(disable).toHaveBeenCalledTimes(1)
  })
})
