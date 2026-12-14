import { describe, expect, it } from 'vitest'
import { parseMarkdown } from 'comark'
import { plainFollowUp, stripFollowUpSuggestions } from '../../layers/nuxi/app/utils/ai'
import { surfaceInstructions } from '../../layers/nuxi/agent/lib/identity/surface-instructions'

describe('follow-up suggestions', () => {
  const suggestions = ':follow-ups{first="What does `lazy: true` change?" second="How do I refresh after a submit?"}'

  it('parses the suggestions as component props', async () => {
    const parsed = await parseMarkdown(`An answer.\n\n${suggestions}`)
    expect(parsed.nodes.at(-1)).toEqual(['follow-ups', { first: 'What does `lazy: true` change?', second: 'How do I refresh after a submit?' }])
  })

  it('copies the answer without the suggestions, but keeps them in a code sample', () => {
    expect(stripFollowUpSuggestions(`An answer.\n\n${suggestions}\n`)).toBe('An answer.')
    const sample = `For example:\n\n\`\`\`md\n${suggestions}\n\`\`\``
    expect(stripFollowUpSuggestions(sample)).toBe(sample)
  })

  it('shows and sends suggestions as plain text without mangling names', () => {
    expect(plainFollowUp('How do I use *middleware* with **useFetch**?')).toBe('How do I use middleware with useFetch?')
    expect(plainFollowUp('What does `lazy: true` change, *really*?')).toBe('What does lazy: true change, really?')
    expect(plainFollowUp('Why does `*.vue` match ~~nothing~~?')).toBe('Why does *.vue match nothing?')
    expect(plainFollowUp('Do *.vue files run *middleware* first?')).toBe('Do *.vue files run middleware first?')
    for (const text of ['Why does pages/**/*.vue match twice?', 'Where does _id come from in Nitro?', 'Is __dirname defined in Nitro?', 'What does __proto__ do?', 'Why is __init__ _private_?']) {
      expect(plainFollowUp(text)).toBe(text)
    }
  })

  it('requests suggestions only for the web chat', () => {
    expect(surfaceInstructions('web')).toContain(':follow-ups{')
    for (const surface of ['slack', 'discord', 'schedule', 'cli'] as const) {
      expect(surfaceInstructions(surface) ?? '').not.toContain(':follow-ups{')
    }
  })
})
