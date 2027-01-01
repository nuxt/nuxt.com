import type { ToolModelOutput, ToolModelOutputContext, ToolModelOutputPart } from 'eve/tools'

/** Default per-call UTF-8 byte ceiling for privileged MCP connection and tool responses. */
export const DEFAULT_TOOL_OUTPUT_MAX_BYTES = 16_384

const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: false })

export function utf8ByteLength(text: string): number {
  return encoder.encode(text).byteLength
}

function truncateUtf8(text: string, maxBytes: number): string {
  if (maxBytes <= 0) return ''
  const bytes = encoder.encode(text)
  if (bytes.byteLength <= maxBytes) return text
  let end = maxBytes
  while (end > 0 && (bytes[end]! & 0xC0) === 0x80) end -= 1
  return decoder.decode(bytes.subarray(0, end))
}

function truncateWithNotice(text: string, maxBytes: number): { text: string, truncated: boolean } {
  const originalBytes = utf8ByteLength(text)
  if (originalBytes <= maxBytes) return { text, truncated: false }
  const notice = `\n...[truncated to ${maxBytes} bytes; original was ${originalBytes} bytes]`
  const noticeBytes = utf8ByteLength(notice)
  if (noticeBytes >= maxBytes) {
    return { text: truncateUtf8(notice.trimStart(), maxBytes), truncated: true }
  }
  return {
    text: `${truncateUtf8(text, maxBytes - noticeBytes)}${notice}`,
    truncated: true
  }
}

function partBytes(part: ToolModelOutputPart): number {
  if (part.type === 'text') return utf8ByteLength(part.text)
  return utf8ByteLength(part.data.type === 'data' ? part.data.data : part.data.url)
}

function capContentParts(parts: readonly ToolModelOutputPart[], maxBytes: number): ToolModelOutput {
  const totalBytes = parts.reduce((sum, part) => sum + partBytes(part), 0)
  if (totalBytes <= maxBytes) return { type: 'content', value: parts }

  const notice = `\n...[truncated to ${maxBytes} bytes; original was ${totalBytes} bytes]`
  const noticeBytes = utf8ByteLength(notice)
  const budget = Math.max(0, maxBytes - noticeBytes)

  const kept: ToolModelOutputPart[] = []
  let used = 0

  for (const part of parts) {
    const size = partBytes(part)
    if (used + size <= budget) {
      kept.push(part)
      used += size
      continue
    }
    if (part.type === 'text' && used < budget) {
      const slice = truncateUtf8(part.text, budget - used)
      if (slice) kept.push({ type: 'text', text: slice })
    }
    break
  }

  kept.push({ type: 'text', text: noticeBytes <= maxBytes ? notice : truncateUtf8(notice.trimStart(), maxBytes) })
  return { type: 'content', value: kept }
}

/** Strips `<connection>__` from a qualified connection tool name. */
export function bareConnectionToolName(connectionName: string, toolName: string): string {
  const prefix = `${connectionName}__`
  return toolName.startsWith(prefix) ? toolName.slice(prefix.length) : toolName
}

/**
 * Caps the serialized model-facing output of a tool or MCP connection to `maxBytes` UTF-8 bytes
 * so a single call cannot return unbounded payloads into the conversation context.
 */
export function capToolOutput(maxBytes = DEFAULT_TOOL_OUTPUT_MAX_BYTES) {
  if (!Number.isInteger(maxBytes) || maxBytes < 1) {
    throw new TypeError('capToolOutput: maxBytes must be a positive integer.')
  }

  return (output: unknown, ctx: ToolModelOutputContext): ToolModelOutput => {
    const projected = ctx.defaultModelOutput(output)

    switch (projected.type) {
      case 'text':
      case 'error-text': {
        const result = truncateWithNotice(projected.value, maxBytes)
        return result.truncated ? { type: projected.type, value: result.text } : projected
      }
      case 'json': {
        const serialized = JSON.stringify(projected.value) ?? 'null'
        const result = truncateWithNotice(serialized, maxBytes)
        return result.truncated ? { type: 'text', value: result.text } : projected
      }
      case 'content':
        return capContentParts(projected.value, maxBytes)
    }
  }
}
