import { renderMarkdown } from 'comark/render'
import { content } from '#server/content'
import { getAgentSiteUrl } from '#agent-discovery'

export default defineCachedEventHandler(async (event) => {
  const domain = getAgentSiteUrl(event)

  const document = await content.from('site').get('/design')
  if (!document) {
    throw createError({ statusCode: 404, statusMessage: 'Not found' })
  }

  setResponseHeader(event, 'Content-Type', 'text/markdown; charset=utf-8')
  setResponseHeader(event, 'Link', [
    `<${domain}/design.md>; rel="canonical"`,
    `<${domain}/design-kit>; rel="alternate"; type="text/html"`
  ].join(', '))

  return renderMarkdown(document)
}, {
  name: 'design-md',
  swr: true,
  maxAge: 60 * 60
})
