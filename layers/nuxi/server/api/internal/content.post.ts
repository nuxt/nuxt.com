import { z } from 'zod'
import { content } from '#server/content'
import type { BlogAuthorFrontmatter, TemplateCheck } from '#shared/types'
import { blogAuthors } from '#shared/utils/blog'
import { defineHandler, readValidatedBody } from 'nuxt/server'

const blogBodySchema = z.object({
  kind: z.literal('blog'),
  title: z.string()
})

const deployBodySchema = z.object({
  kind: z.literal('deploy'),
  name: z.string().trim().min(1)
})

const templatesBodySchema = z.object({
  kind: z.literal('templates'),
  names: z.array(z.string().trim().min(1)).min(1)
})

const showcaseBodySchema = z.object({
  kind: z.literal('showcase')
})

export default defineHandler(async (event) => {
  requireInternalRequest(event)

  const body = await readValidatedBody(event, z.discriminatedUnion('kind', [
    blogBodySchema,
    deployBodySchema,
    templatesBodySchema,
    showcaseBodySchema
  ]).parse)

  if (body.kind === 'showcase') {
    const page = await content.from('site').get('/showcase')
    const websites = (page?.data?.websites ?? []) as Array<{ name: string, url: string, industry?: string }>

    return {
      websites: websites.map(({ name, url, industry }) => ({ name, url, industry }))
    }
  }

  if (body.kind === 'blog') {
    const posts = (await listByDir('/blog'))
      .filter(p => p.extension === '.md')
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))

    const post = posts.find(p =>
      p.path !== '/blog'
      && (
        p.title?.toLowerCase().includes(body.title.toLowerCase())
        || p.path?.toLowerCase().includes(body.title.toLowerCase())
      )
    )

    if (!post) {
      return { error: `Blog post matching "${body.title}" not found` }
    }

    return {
      title: post.title,
      description: post.description,
      path: post.path,
      date: post.date,
      image: post.image,
      category: post.category,
      authors: blogAuthors(post.authors as BlogAuthorFrontmatter[] | undefined).map(author => ({
        name: author.name,
        avatar: author.avatar?.src
      }))
    }
  }

  if (body.kind === 'deploy') {
    const needle = body.name.trim().toLowerCase()
    const providers = await listByDir('/deploy')
    const provider = providers.find(p =>
      p.path !== '/deploy'
      && (
        p.title?.toLowerCase() === needle
        || p.path?.toLowerCase().endsWith(`/${needle}`)
        || p.title?.toLowerCase().includes(needle)
      )
    )

    if (!provider) {
      return { error: `Hosting provider "${body.name}" not found` }
    }

    return {
      title: provider.title,
      description: provider.description,
      path: provider.path,
      logoSrc: provider.logoSrc,
      logoIcon: provider.logoIcon,
      category: provider.category,
      nitroPreset: provider.nitroPreset,
      website: provider.website
    }
  }

  const [allTemplates, checks] = await Promise.all([
    listByDir('/templates'),
    fetchTemplateChecks().catch((error): Record<string, TemplateCheck> | null => {
      console.error('[nuxi] template checks failed', error)
      return null
    })
  ])

  const results = body.names.map((rawName) => {
    const name = rawName.trim().toLowerCase()
    // Exact matches first: `ui` is the Nuxt UI starter, not the first name containing "UI".
    const template = allTemplates.find(t => t.slug.toLowerCase() === name || t.name.toLowerCase() === name)
      ?? allTemplates.find(t => t.slug.toLowerCase().includes(name) || t.name.toLowerCase().includes(name))

    if (!template) return null

    return {
      name: template.name,
      slug: template.slug,
      description: template.description,
      repo: template.repo,
      source: template.source,
      template: template.template,
      kind: template.kind,
      demo: template.demo,
      badge: template.badge,
      purchase: template.purchase,
      env: template.deploy?.env,
      // `null` is "no recent check"; `undefined` drops the field when the checks couldn't be read.
      check: checks ? checks[template.slug] ?? null : undefined
    }
  }).filter(Boolean)

  if (!results.length) {
    return { error: `No templates found matching: ${body.names.join(', ')}` }
  }

  return checks ? { templates: results } : { templates: results, checksUnavailable: true }
})
