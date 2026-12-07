import { describe, expect, it } from 'vitest'
import { createMarkdownParser } from 'comark'
import { comarkPlugins } from '../../server/utils/content/plugins'

const parse = createMarkdownParser({ plugins: comarkPlugins })

async function preProps(markdown: string) {
  const tree = await parse(markdown)
  const pre = tree.nodes.find(node => Array.isArray(node) && node[0] === 'pre') as [string, Record<string, unknown>]
  return pre[1]
}

describe('codeblockFilename', () => {
  it('reads a filename that follows a word after the language', async () => {
    const props = await preProps('```ts twoslash [nuxt.config.ts]\nexport default {}\n```\n')

    expect(props.filename).toBe('nuxt.config.ts')
    expect(props.meta).toBe('twoslash')
    expect(props.language).toBe('ts')
  })

  it('keeps the rest of meta around the filename', async () => {
    const props = await preProps('```ts {1} twoslash [app.vue] other\nconst a = 1\n```\n')

    expect(props.filename).toBe('app.vue')
    expect(props.meta).toBe('twoslash other')
  })

  it('drops meta when only the filename was in it', async () => {
    const props = await preProps('```ts {1} [app.vue]\nconst a = 1\n```\n')

    expect(props.filename).toBe('app.vue')
    expect(props.meta).toBeUndefined()
  })

  it('leaves a filename right after the language as comark parsed it', async () => {
    const props = await preProps('```vue [app/app.vue] twoslash\n<template />\n```\n')

    expect(props.filename).toBe('app/app.vue')
    expect(props.meta).toBe('twoslash')
  })

  it('leaves fences without a filename alone', async () => {
    const props = await preProps('```ts twoslash\nconst a = 1\n```\n')

    expect(props.filename).toBeUndefined()
    expect(props.meta).toBe('twoslash')
  })
})
