interface Fence {
  char: string
  length: number
}

function trackFence(open: Fence | null, line: string): Fence | null {
  const marker = line.match(/^ {0,3}(`{3,}|~{3,})/)
  if (!marker) return open
  const run = marker[1]!
  if (!open) return { char: run[0]!, length: run.length }
  return run[0] === open.char && run.length >= open.length && !line.slice(marker[0].length).trim() ? null : open
}

/** Strip inline MDC badges (`:badge[+4.4]{...}`), backticks, and extra whitespace from a Markdown heading. */
export function cleanHeadingTitle(heading: string): string {
  return heading
    .replace(/:[a-z][\w-]*\[[^\]]*\](?:\{[^}]*\})?/gi, '')
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** List all `##` headings in a Markdown document outside code fences. */
export function listMarkdownHeadings(markdown: string): string[] {
  const headings: string[] = []
  let fence: Fence | null = null
  for (const line of markdown.split('\n')) {
    fence = trackFence(fence, line)
    if (fence) continue
    if (line.startsWith('## ')) {
      const title = cleanHeadingTitle(line.slice(3))
      if (title) headings.push(title)
    }
  }
  return headings
}

/**
 * Extract requested `##` or `###` sections from Markdown, matching case-insensitively after
 * stripping inline MDC badges and backticks. Unlike `nuxt-agent-discovery`'s `extractSections`,
 * this matches `h3` headings and badge-decorated headings and reports available `h2` headings
 * when nothing matches instead of silently dumping a 30 KB page.
 */
export function extractFlexibleSections(
  markdown: string,
  sectionTitles: string[]
): { markdown: string, matched: boolean, available: string[] } {
  const wanted = sectionTitles.map(t => cleanHeadingTitle(t).toLowerCase()).filter(Boolean)
  const available = listMarkdownHeadings(markdown)
  if (!wanted.length) {
    return { markdown, matched: true, available }
  }

  const lines = markdown.split('\n')
  const header: string[] = []
  let start = 0
  if (lines[0] === '---') {
    const close = lines.indexOf('---', 1)
    if (close !== -1) {
      header.push(...lines.slice(0, close + 1))
      start = close + 1
    }
  }

  let fence: Fence | null = null
  for (let i = start; i < lines.length; i++) {
    const line = lines[i]!
    fence = trackFence(fence, line)
    if (!fence && (line.startsWith('## ') || line.startsWith('### '))) break
    header.push(line)
    if (!fence && line.startsWith('>')) {
      header.push('')
      break
    }
  }

  // Collect all h2/h3 blocks with their line spans so an h2 includes its nested h3 subsections,
  // while an explicitly requested h3 returns only that h3 subsection.
  const blocks: Array<{ depth: 2 | 3, normalized: string, startLine: number }> = []
  fence = null
  for (let i = start; i < lines.length; i++) {
    const line = lines[i]!
    fence = trackFence(fence, line)
    if (fence) continue
    const match = line.match(/^(#{2,3}) (.+)$/)
    if (match) {
      blocks.push({
        depth: match[1]!.length as 2 | 3,
        normalized: cleanHeadingTitle(match[2]!).toLowerCase(),
        startLine: i
      })
    }
  }

  const matchedIndices = new Set<number>()
  for (const w of wanted) {
    const exact = blocks.map((b, i) => b.normalized === w ? i : -1).filter(i => i >= 0)
    const indices = exact.length
      ? exact
      : blocks.map((b, i) => (b.normalized.includes(w) || w.includes(b.normalized)) ? i : -1).filter(i => i >= 0)
    for (const idx of indices) matchedIndices.add(idx)
  }

  const selected: string[] = []
  const coveredUntil = { line: -1 }
  let matched = false

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i]!
    if (block.startLine < coveredUntil.line) continue
    if (!matchedIndices.has(i)) continue

    let endLine = lines.length
    for (let j = i + 1; j < blocks.length; j++) {
      if (blocks[j]!.depth <= block.depth) {
        endLine = blocks[j]!.startLine
        break
      }
    }
    selected.push(...lines.slice(block.startLine, endLine), '')
    coveredUntil.line = endLine
    matched = true
  }

  if (!matched) {
    return { markdown, matched: false, available }
  }

  return {
    markdown: [...header, ...selected].join('\n').trim(),
    matched: true,
    available
  }
}

/** Suggest the closest existing paths by token overlap and substring similarity. */
export function suggestClosestPaths(
  queryPath: string,
  candidates: ReadonlyArray<{ path: string, title?: string }>,
  limit = 3
): string[] {
  const tokens = queryPath
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(t => t.length >= 2 && !['docs', 'raw', 'md', '4', '3', '5', 'x', 'guide', 'api'].includes(t))
  if (!tokens.length) return []

  const scored: Array<{ path: string, score: number }> = []
  for (const candidate of candidates) {
    const hay = `${candidate.path} ${candidate.title ?? ''}`.toLowerCase()
    let score = 0
    for (const token of tokens) {
      if (candidate.path.toLowerCase().endsWith(`/${token}`)) score += 4
      else if (candidate.path.toLowerCase().includes(token)) score += 2
      else if (hay.includes(token)) score += 1
    }
    if (score > 0) scored.push({ path: candidate.path, score })
  }

  return scored
    .sort((a, b) => b.score - a.score || a.path.length - b.path.length)
    .slice(0, limit)
    .map(entry => entry.path)
}
