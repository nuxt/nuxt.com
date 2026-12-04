<script setup lang="ts">
const ic = 'font-mono text-[0.9em] px-1.5 py-0.5 rounded-md bg-elevated border border-default text-highlighted'

const tabs = ['All', 'Types', 'Lint', 'Vue', 'Nuxt']

const problems = [
  { dot: 'bg-error', tag: 'TS2322', msg: 'Type \'string\' is not assignable to type \'number\'.', at: 'app/pages/index.vue:12' },
  { dot: 'bg-warning', tag: 'eslint', msg: '\'post\' is assigned a value but never used. (no-unused-vars)', at: 'server/api/posts.get.ts:4' },
  { dot: 'bg-warning', tag: 'vue', msg: '<template v-for> key should be placed on the <template> tag.', at: 'app/components/List.vue:7' },
  { dot: 'bg-info', tag: 'nuxt', msg: 'Two component files resolve to the same name Card.', at: 'app/components/' }
]

// 0.6 s of 53 s, true proportion
const ratio = `${(0.6 / 53) * 100}%`
</script>

<template>
  <AgentsLabH4Section
    id="feedback-loop"
    label="feedback-loop"
    title="A fast feedback loop"
    lede="An agent works in a loop: change a file, read what the dev server reports, try again."
  >
    <template #left>
      <div class="flex flex-col">
        <div class="h4-card flex flex-col gap-7 rounded-xl border border-default bg-default p-5 sm:p-6">
          <div class="flex flex-col gap-3">
            <div class="flex items-end justify-between gap-4">
              <span class="font-mono text-[12px] text-dimmed">before</span>
              <span class="font-heading text-[32px]/none font-medium tracking-[-0.03em] text-toned tabular-nums">53<span class="ms-1 text-[16px] text-muted">s</span></span>
            </div>
            <div class="h-2.5 w-full rounded-full bg-(--seam-ink-3)" />
          </div>

          <div class="flex flex-col gap-3">
            <div class="flex items-end justify-between gap-4">
              <span class="font-mono text-[12px] text-dimmed">typed $fetch, opt-in</span>
              <span class="font-heading text-[48px]/none font-medium tracking-[-0.04em] text-primary tabular-nums">0.6<span class="ms-1 text-[20px]">s</span></span>
            </div>
            <div class="relative h-2.5 w-full rounded-full bg-elevated ring-1 ring-inset ring-default">
              <div
                class="absolute inset-y-0 left-0 min-w-2.5 rounded-full bg-primary"
                :style="{ width: ratio }"
              />
            </div>
          </div>

          <p class="font-mono text-[11px] text-dimmed">
            bars drawn to scale
          </p>
        </div>

        <p class="mt-6 text-[17px]/[1.5] font-medium text-highlighted">
          Typecheck, 3,000 typed routes
        </p>
        <p class="mt-1 text-[15px]/[1.65] text-muted">
          Down from 53 s. Maintainer benchmark for typed <code :class="ic">$fetch</code>, opt-in since Nuxt 4.6.
        </p>
        <UButton
          to="https://github.com/nuxt/nuxt/pull/36238"
          target="_blank"
          label="Check the source"
          variant="link"
          trailing-icon="i-lucide-arrow-up-right"
          class="mt-2 self-start px-0 min-h-11 text-[15px]"
        />
      </div>
    </template>

    <template #right>
      <div class="flex min-w-0 flex-col gap-6">
        <div class="h4-card overflow-hidden rounded-xl border border-default bg-default">
          <div class="flex h-10 items-center justify-between gap-4 border-b border-default bg-muted/40 px-4">
            <div class="flex items-center gap-2 text-[13px] font-medium text-highlighted">
              Problems
              <span class="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-elevated px-1.5 font-mono text-[11px] text-muted">4</span>
            </div>
            <div class="hidden sm:flex items-center gap-1 font-mono text-[12px]">
              <span
                v-for="(tab, i) in tabs"
                :key="tab"
                class="rounded-md px-2 py-0.5"
                :class="i === 0 ? 'bg-elevated text-highlighted' : 'text-dimmed'"
              >{{ tab }}</span>
            </div>
          </div>
          <ul class="divide-y divide-default">
            <li
              v-for="p in problems"
              :key="p.tag"
              class="flex min-h-14 items-start gap-3 px-4 py-3"
            >
              <span
                class="mt-[7px] size-2 shrink-0 rounded-full"
                :class="p.dot"
              />
              <span class="mt-px w-14 shrink-0 font-mono text-[12px] text-muted">{{ p.tag }}</span>
              <span class="flex min-w-0 flex-col gap-0.5">
                <span class="text-[13px]/[1.5] text-highlighted">{{ p.msg }}</span>
                <span class="truncate font-mono text-[12px] text-dimmed">{{ p.at }}</span>
              </span>
            </li>
          </ul>
        </div>

        <p class="text-[15px]/[1.65] text-muted">
          Since Nuxt 4.7, the dev overlay collects type errors, Vite checkers such as ESLint, Vue compiler warnings and Nuxt's own warnings in one problems list.
        </p>
      </div>
    </template>
  </AgentsLabH4Section>
</template>
