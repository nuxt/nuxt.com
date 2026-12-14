import type { UIMessage } from 'ai'
import { isTextUIPart } from 'ai'

export interface FollowUpActions {
  send: (text: string) => void
  edit: (text: string) => void
}

/** Drops the `:follow-ups{…}` line Nuxi ends a web answer with, for copying. */
export function stripFollowUpSuggestions(text: string): string {
  return text.replace(/(?:^|\n+):follow-ups\{[^\n]*\}\s*$/, '')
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
