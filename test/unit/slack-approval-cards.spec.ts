import { describe, expect, it } from 'vitest'
import { describeCron, describeTiming, readableApproval } from '../../layers/nuxi/agent/lib/slack/approval-cards'

describe('describeCron', () => {
  it.each([
    ['30 9 * * 1', 'Every Monday at 09:30'],
    ['0 8 * * 0', 'Every Sunday at 08:00'],
    ['5 17 * * 1,4', 'Every Monday and Thursday at 17:05'],
    ['0 9 * * 1-3', 'Every Monday, Tuesday and Wednesday at 09:00'],
    ['0 9 * * 1-5', 'Every weekday at 09:00'],
    ['0 0 * * *', 'Every day at 00:00'],
    ['0 10 12 * *', 'On the 12th of every month at 10:00'],
    ['0 10 22 * *', 'On the 22nd of every month at 10:00']
  ])('reads %s as "%s"', (cron, words) => {
    expect(describeCron(cron)).toBe(words)
  })

  it.each(['*/15 * * * *', '0 9,17 * * *', '0 9 1 6 *', '0 9 * * 5-1'])('keeps %s as an expression it can\'t say in words', (cron) => {
    expect(describeCron(cron)).toBe(`On the cron schedule \`${cron}\``)
  })
})

describe('describeTiming', () => {
  it('names the weekday of a one-time run in its own time zone', () => {
    expect(describeTiming({ type: 'single', at: '2026-12-14T09:30', timezone: 'Europe/London' }))
      .toBe('Once, on Monday 14 December 2026 at 09:30 (Europe/London)')
  })

  it('reads a delay in the largest whole unit', () => {
    expect(describeTiming({ type: 'delay', minutes: 2880 })).toBe('Once, in 2 days')
    expect(describeTiming({ type: 'delay', minutes: 90 })).toBe('Once, in 90 minutes')
  })
})

describe('readableApproval', () => {
  it('turns the weekly spec check Hugo approved into plain fields', () => {
    expect(readableApproval('schedule__tasks__create', {
      name: 'mcp-toolkit-spec-check',
      expression: { type: 'cron', cron: '30 9 * * 1', timezone: 'Europe/London' },
      payload: { task: 'Weekly MCP spec alignment check for nuxt-modules/mcp-toolkit.', reply: 'new_thread' }
    })).toEqual({
      prompt: 'Create the schedule “mcp-toolkit-spec-check”?',
      fields: {
        When: 'Every Monday at 09:30 (Europe/London)',
        Task: 'Weekly MCP spec alignment check for nuxt-modules/mcp-toolkit.',
        Posts: 'A new thread in this conversation each time'
      }
    })
  })

  it('names a schedule without its management suffix', () => {
    expect(readableApproval('schedule__tasks__delete', { name: 'mcp-toolkit-spec-check--c56e477c-c6db-4b47-b987-37879dfb1ccc' }))
      .toEqual({ prompt: 'Delete the schedule “mcp-toolkit-spec-check”?', fields: {} })
  })

  it('leaves other tools to eve', () => {
    expect(readableApproval('schedule__tasks__list', {})).toBeUndefined()
    expect(readableApproval('github__createPullRequest', { title: 'x' })).toBeUndefined()
  })

  it('shows a draft change on a pull request edit', () => {
    expect(readableApproval('github__updatePullRequest', { owner: 'nuxt', repo: 'nuxt.com', pullNumber: 12, draft: false })).toEqual({
      prompt: 'Edit pull request nuxt/nuxt.com#12?',
      fields: { Draft: 'No, ready for review' }
    })
  })

  it('renders a readable card for publishing a PR artifact on someone else\'s PR', () => {
    expect(readableApproval('github__publishPullRequestArtifact', {
      owner: 'nuxt',
      repo: 'ui',
      pullNumber: 42,
      name: 'ui-comparison',
      type: 'embedded_html',
      commitSha: '1234567890abcdef1234567890abcdef12345678'
    })).toEqual({
      prompt: 'Publish artifact “ui-comparison” to pull request nuxt/ui#42?',
      fields: {
        Type: 'Interactive HTML',
        Commit: '12345678'
      }
    })
  })
})
