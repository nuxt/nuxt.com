import type { UIMessage } from 'ai'
import { isTextUIPart } from 'ai'

export function stripFollowUpSuggestions(text: string): string {
  return text.replace(/(?:^|\n)\s*:follow-ups\{(?:[^}"'\\]|\\[\s\S]|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*')*\}\s*$/u, '').trimEnd()
}

/**
 * A suggestion is the full message the user would send. A long one wraps its first words in `**`
 * so the pill can show just those; the message sent drops the markers.
 */
export function parseFollowUp(raw: string): { label: string, text: string } {
  const text = raw.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim()
  const label = /\*\*(.+?)\*\*/s.exec(raw)?.[1]?.replace(/\s+/g, ' ').trim()
  return { label: label || text, text }
}

export function getMergedParts(parts: UIMessage['parts']): UIMessage['parts'] {
  const result: UIMessage['parts'] = []
  for (const part of parts) {
    const prev = result[result.length - 1]
    if (part.type === 'source-url') {
      if (prev && isTextUIPart(prev)) {
        result[result.length - 1] = { ...prev, text: prev.text + sourceToInlineMdc(part.url) }
      }
      continue
    }
    if (isTextUIPart(part) && prev && isTextUIPart(prev)) {
      result[result.length - 1] = { ...part, ...('id' in prev && { id: prev.id }), text: prev.text + part.text }
    } else {
      result.push(part)
    }
  }
  return result
}
