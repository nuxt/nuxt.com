import { serverFetch } from 'nuxt/server'
import type { GitHubTeamMember } from '../../../types/github'

export default defineCachedEventHandler(async (event) => {
  const [core, _ecosystem] = await Promise.all([
    serverFetch(event, '/api/v1/teams/core').then(r => r.json() as Promise<GitHubTeamMember[]>),
    serverFetch(event, '/api/v1/teams/ecosystem').then(r => r.json() as Promise<GitHubTeamMember[]>)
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
