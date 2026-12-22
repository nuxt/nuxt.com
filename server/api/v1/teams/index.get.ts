import { serverFetch } from 'nuxt/server'
import type { GitHubTeamMember } from '../../../types/github'

export default defineCachedEventHandler(async (event) => {
  const fetchTeam = async (path: '/api/v1/teams/core' | '/api/v1/teams/ecosystem') => {
    const res = await serverFetch(event, path, { forwardHeaders: false })
    if (!res.ok) throw createError({ statusCode: res.status, statusMessage: res.statusText })
    return res.json() as Promise<GitHubTeamMember[]>
  }
  const [core, _ecosystem] = await Promise.all([
    fetchTeam('/api/v1/teams/core'),
    fetchTeam('/api/v1/teams/ecosystem')
  ])

  const filteredEcosystem = [] as GitHubTeamMember[]
  const coreLogins = new Set(core.map(c => c.login))

  for (const member of _ecosystem) {
    if (!coreLogins.has(member.login)) {
      filteredEcosystem.push({
        ...member,
        websiteUrl: !member.websiteUrl || member.websiteUrl.startsWith('http://') || member.websiteUrl.startsWith('https://') ? member.websiteUrl : `https://${member.websiteUrl}`
      })
    }
  }

  return {
    core,
    ecosystem: filteredEcosystem
  }
}, {
  name: 'teams',
  swr: true,
  maxAge: 60 * 60 // 1 hour
})
