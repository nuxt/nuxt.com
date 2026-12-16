<script setup lang="ts">
type Lang = 'ts' | 'vue' | 'bash' | 'json'
type TokType = '' | 'k' | 's' | 'c' | 'n' | 'f' | 't' | 'a' | 'p' | 'x' | 'o'

interface Tok {
  t: TokType
  v: string
}

const props = withDefaults(defineProps<{
  code: string
  lang?: Lang
  filename?: string
  highlight?: number[]
  lineNumbers?: boolean
  copy?: boolean
}>(), {
  lang: 'ts',
  filename: undefined,
  highlight: () => [],
  lineNumbers: false,
  copy: true
})

const KEYWORDS = new Set([
  'import', 'export', 'default', 'from', 'const', 'let', 'var', 'function', 'return', 'await', 'async',
  'if', 'else', 'for', 'of', 'in', 'new', 'typeof', 'as', 'type', 'interface', 'extends', 'true',
  'false', 'null', 'undefined', 'this'
])

const BLOCK_COMMENT = /\/\*[\s\S]*?\*\//y
const LINE_COMMENT = /\/\/[^\n]*/y
const HASH_COMMENT = /#[^\n]*/y
const SQ = /'(?:\\.|[^'\\\n])*'/y
const SQ_BASH = /'[^']*'/y
const DQ = /"(?:\\.|[^"\\\n])*"/y
const BT = /`(?:\\.|[^`\\])*`/y
const NUM = /\d+(?:\.\d+)?/y
const ID = /[A-Z_$][\w$]*/iy
const BASH_WORD = /[A-Z_][\w.-]*/iy
const TAG = /<\/?[A-Z][\w.-]*/iy
const ATTR = /[:@#]?[A-Z][\w.:-]*(?==)/iy
const FLAG = /--?[A-Z][\w-]*/iy

function at(src: string, re: RegExp, i: number): string | null {
  re.lastIndex = i
  const m = re.exec(src)
  return m ? m[0] : null
}

function next(src: string, i: number, lang: Lang, state: { cmd: boolean }): Tok {
  const prev = i > 0 ? src.charAt(i - 1) : '\n'
  const ch = src.charAt(i)
  const isScript = lang === 'ts' || lang === 'vue'
  let m: string | null = null

  if (isScript) {
    m = at(src, BLOCK_COMMENT, i) || at(src, LINE_COMMENT, i)
    if (m) return { t: 'c', v: m }
  }

  if (lang === 'bash' && ch === '#' && /\s/.test(prev)) {
    m = at(src, HASH_COMMENT, i)
    if (m) return { t: 'c', v: m }
  }

  m = at(src, lang === 'bash' ? SQ_BASH : SQ, i) || at(src, DQ, i) || (isScript ? at(src, BT, i) : null)
  if (m) {
    if (lang === 'json' && /^\s*:/.test(src.slice(i + m.length, i + m.length + 8))) return { t: 'p', v: m }
    if (lang === 'bash') state.cmd = false
    return { t: 's', v: m }
  }

  if (lang === 'vue') {
    m = at(src, TAG, i)
    if (m) return { t: 't', v: m }
    if (/\s/.test(prev)) {
      m = at(src, ATTR, i)
      if (m) return { t: 'a', v: m }
    }
  }

  if (lang === 'bash' && ch === '-' && /\s/.test(prev)) {
    m = at(src, FLAG, i)
    if (m) return { t: 'x', v: m }
  }

  if (/\d/.test(ch) && !/[\w$.]/.test(prev)) {
    m = at(src, NUM, i)
    if (m) return { t: 'n', v: m }
  }

  if (!/[\w$]/.test(prev)) {
    m = at(src, lang === 'bash' ? BASH_WORD : ID, i)
    if (m) {
      if (lang === 'bash') {
        if (state.cmd) {
          state.cmd = false
          return { t: 'f', v: m }
        }
        return { t: '', v: m }
      }
      if (KEYWORDS.has(m)) return { t: 'k', v: m }
      const rest = src.slice(i + m.length, i + m.length + 24)
      if (lang !== 'json' && /^\(/.test(rest)) return { t: 'f', v: m }
      if (lang !== 'json' && /^\s*:(?!:)/.test(rest)) return { t: 'p', v: m }
      return { t: '', v: m }
    }
  }

  if (lang === 'bash') {
    if (ch === '|') {
      state.cmd = true
      return { t: 'o', v: ch }
    }
    if (ch === '\n') {
      state.cmd = !src.slice(0, i).trimEnd().endsWith('\\')
    }
  }

  return { t: '', v: ch }
}

function tokenize(src: string, lang: Lang): Tok[] {
  const out: Tok[] = []
  const state = { cmd: true }
  let i = 0
  while (i < src.length) {
    const tok = next(src, i, lang, state)
    const last = out[out.length - 1]
    if (!tok.t && last && !last.t) last.v += tok.v
    else out.push(tok)
    i += Math.max(tok.v.length, 1)
  }
  return out
}

const source = computed(() => props.code.replace(/^\n/, '').replace(/\s+$/, ''))

const lines = computed(() => {
  let row: Tok[] = []
  const rows: Tok[][] = [row]
  for (const tok of tokenize(source.value, props.lang)) {
    tok.v.split('\n').forEach((part, k) => {
      if (k > 0) {
        row = []
        rows.push(row)
      }
      if (part) row.push({ t: tok.t, v: part })
    })
  }
  return rows
})

const hl = computed(() => new Set(props.highlight))
const hasHeader = computed(() => Boolean(props.filename) || props.copy)

const icon = computed(() => {
  if (props.lang === 'bash') return 'i-lucide-square-terminal'
  if (props.lang === 'json') return 'i-lucide-braces'
  return 'i-lucide-file-code'
})

const copied = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

async function onCopy() {
  try {
    await navigator.clipboard.writeText(source.value)
    copied.value = true
    clearTimeout(timer)
    timer = setTimeout(() => {
      copied.value = false
    }, 1600)
  } catch {
    // Clipboard unavailable: leave the button as is
  }
}

onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="h4-card min-w-0 overflow-hidden rounded-xl border border-default bg-default">
    <div v-if="hasHeader" class="flex h-12 items-center gap-1 border-b border-default bg-muted ps-4 pe-1.5 sm:h-10 sm:gap-2">
      <UIcon :name="icon" class="size-3.5 shrink-0 text-dimmed" />
      <span class="truncate font-mono text-xs text-muted">{{ filename || lang }}</span>
      <UButton
        v-if="copy"
        class="ms-auto max-sm:size-11 max-sm:shrink-0 max-sm:justify-center"
        :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
        color="neutral"
        variant="ghost"
        size="xs"
        :aria-label="copied ? 'Copied' : 'Copy code'"
        @click="onCopy"
      />
    </div>
    <div class="overflow-x-auto py-4 font-mono text-[13px] leading-[1.7] text-default">
      <div class="grid w-max min-w-full">
        <div
          v-for="(line, i) in lines"
          :key="i"
          class="code-line flex px-4"
          :class="{ 'is-hl': hl.has(i + 1) }"
        >
          <span v-if="lineNumbers" class="code-ln" aria-hidden="true">{{ i + 1 }}</span>
          <span class="whitespace-pre"><span
            v-for="(tok, j) in line"
            :key="j"
            :class="tok.t ? `tk-${tok.t}` : undefined"
          >{{ tok.v }}</span></span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.code-line {
  min-height: 1.7em;
  font-variant-ligatures: none;
}

.code-ln {
  flex: none;
  width: 2ch;
  margin-inline-end: 20px;
  text-align: right;
  color: var(--ui-text-dimmed);
  user-select: none;
}

.is-hl {
  background: color-mix(in oklab, var(--ui-primary) 9%, transparent);
  box-shadow: inset 2px 0 0 var(--ui-primary);
}

.tk-k { color: #7c3aed; }
.tk-s { color: #15803d; }
.tk-c { color: #a1a1aa; }
.tk-n { color: #c2410c; }
.tk-f { color: #2563eb; }
.tk-t { color: #dc2626; }
.tk-a { color: #b45309; }
.tk-p { color: #0e7490; }
.tk-x { color: #0e7490; }
.tk-o { color: #a1a1aa; }

.dark .tk-k { color: #c4b5fd; }
.dark .tk-s { color: #86efac; }
.dark .tk-c { color: #71717a; }
.dark .tk-n { color: #fdba74; }
.dark .tk-f { color: #93c5fd; }
.dark .tk-t { color: #fca5a5; }
.dark .tk-a { color: #fcd34d; }
.dark .tk-p { color: #67e8f9; }
.dark .tk-x { color: #67e8f9; }
.dark .tk-o { color: #71717a; }
</style>
