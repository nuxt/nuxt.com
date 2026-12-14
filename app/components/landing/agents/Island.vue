<script setup lang="ts">
// One block of structure in the glyph field. Markup: ^primary^, ~dim~; box drawing is always dim.
// Pass A is the SSR poster; the field reads both passes from the DOM.
const props = defineProps<{ a: readonly string[], b: readonly string[] }>()

function parse(lines: readonly string[]) {
  const out: { t: string, s: number }[] = []
  let mode = 2
  for (const ch of lines.join('\n')) {
    if (ch === '^' || ch === '~') {
      const m = ch === '^' ? 3 : 1
      mode = mode === m ? 2 : m
      continue
    }
    const s = ch === '\n' ? 0 : '─│└├┌┐'.includes(ch) ? 1 : mode
    const last = out[out.length - 1]
    if (last && last.s === s) last.t += ch
    else out.push({ t: ch, s })
  }
  return out
}

const pa = computed(() => parse(props.a))
const pb = computed(() => parse(props.b))
</script>

<template>
  <div data-island aria-hidden="true" class="absolute select-none">
    <pre data-pass="a" class="island m-0 font-mono"><span v-for="(seg, i) in pa" :key="i" :data-s="seg.s" :class="`s${seg.s}`">{{ seg.t }}</span></pre>
    <pre data-pass="b" class="island absolute inset-0 m-0 font-mono"><span v-for="(seg, i) in pb" :key="i" :data-s="seg.s" :class="`s${seg.s}`">{{ seg.t }}</span></pre>
  </div>
</template>

<style scoped>
[data-pass=b], .poster-b [data-pass=a] { opacity: 0; }
.poster-b [data-pass=b] { opacity: 1; }

.island {
  white-space: pre;
  font-size: 11px;
  line-height: 16px;
  color: var(--f-ink);
}

@media (prefers-reduced-motion: no-preference) {
  .island {
    transition: opacity 300ms ease;
  }
  [data-pass=a] {
    animation: reveal 700ms ease-out;
  }
  @keyframes reveal {
    from { clip-path: inset(0 0 88% 0); }
    to { clip-path: inset(0); }
  }
}

@media (min-width: 640px) {
  .island {
    font-size: 12px;
    line-height: 18px;
  }
}

@media (360px <= width < 640px) {
  .hero .island { font-size: 12px; }
}

.s1 {
  color: var(--f-dim);
}

.s3 {
  color: var(--f-pri);
}

.hero .s3 {
  background: color-mix(in srgb, var(--f-pri) 12%, transparent);
}
</style>
