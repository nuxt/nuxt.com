/** List all `##` headings in a Markdown document outside code fences. */
export function listMarkdownHeadings(markdown: string): string[] {
  const headings: string[] = []
  let fence: { char: string, length: number } | null = null
  for (const line of markdown.split('\n')) {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})/)
    if (marker) {
      const run = marker[1]!
      if (!fence) fence = { char: run[0]!, length: run.length }
      else if (run[0] === fence.char && run.length >= fence.length && !line.slice(marker[0].length).trim()) fence = null
      continue
    }
    if (!fence && line.startsWith('## ')) {
      const title = line.slice(3).replace(/:[a-z][\w-]*\[[^\]]*\](?:\{[^}]*\})?/gi, '').replace(/`/g, '').trim()
      if (title) headings.push(title)
    }
  }
  return headings
}

/** Suggest the closest existing paths by token overlap. */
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

  return candidates
    .map((candidate) => {
      const hay = `${candidate.path} ${candidate.title ?? ''}`.toLowerCase()
      let score = 0
      for (const token of tokens) {
        if (candidate.path.toLowerCase().endsWith(`/${token}`)) score += 4
        else if (candidate.path.toLowerCase().includes(token)) score += 2
        else if (hay.includes(token)) score += 1
      }
      return { path: candidate.path, score }
    })
    .filter(entry => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.path.length - b.path.length)
    .slice(0, limit)
    .map(entry => entry.path)
}
