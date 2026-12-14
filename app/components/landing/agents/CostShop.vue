<script setup lang="ts">
// December 2026 storefront benchmark, one SSR build per framework and model.
// These are API list prices for the whole build, separate from the Nuxt evals.
const builds = [
  { model: 'Claude Sonnet 5.5', nuxt: 0.7374, others: [0.6246, 0.8481, 0.8603, 0.9324, 1.0002, 1.5551] },
  { model: 'Claude Opus 5.5', nuxt: 1.6644, others: [1.3796, 1.4957, 1.9566, 1.9774, 2.4607, 2.6813] }
].map(({ model, nuxt, others }) => {
  const costs = [nuxt, ...others].sort((a, b) => a - b)
  const median = costs[Math.floor(costs.length / 2)]!
  return { model, nuxt, costs, median, rank: costs.indexOf(nuxt) + 1 }
})
const ceiling = Math.ceil(Math.max(...builds.flatMap(b => b.costs)))
const root = ref<HTMLElement>()
const visible = useElementVisibility(root, { threshold: 0.25 })
</script>

<template>
  <div ref="root" :class="{ playing: visible }">
    <div class="grid gap-10 sm:grid-cols-2 xl:gap-16">
      <figure v-for="build in builds" :key="build.model" class="min-w-0 font-mono text-[11px] text-muted tabular-nums">
        <figcaption>
          <span class="flex items-center justify-between gap-2">
            <span class="font-sans text-sm font-medium text-highlighted">{{ build.model }}</span>
            <span class="flex items-center gap-1.5">
              <UIcon name="i-custom-nuxt" class="size-4 text-primary" />
              Nuxt · {{ build.rank }} of {{ build.costs.length }}
            </span>
          </span>
          <span class="mt-4 flex items-end gap-4">
            <span class="font-heading text-[44px]/none font-medium tracking-[-0.04em] text-highlighted xl:text-[52px]">
              <span class="mr-0.5 text-[0.65em] text-dimmed">$</span>{{ build.nuxt.toFixed(2) }}
            </span>
            <span class="pb-0.5">
              <span class="text-default">{{ Math.round((1 - build.nuxt / build.median) * 100) }}% below median</span>
              <span class="flex items-center gap-1.5">
                <svg
                  aria-hidden="true"
                  width="24"
                  height="10"
                  viewBox="0 0 24 10"
                  fill="none"
                  stroke="currentColor"
                >
                  <path d="M0 5h15" stroke-dasharray="3 3" />
                  <circle cx="20" cy="5" r="2.5" />
                </svg>
                Median ${{ build.median.toFixed(2) }}
              </span>
            </span>
          </span>
        </figcaption>
        <ol
          class="plot relative mt-6 mb-7 grid h-40 grid-cols-7 items-end border-b border-default xl:h-48"
          :style="{ '--median': `${build.median / ceiling * 100}%`, '--step': `${100 / ceiling}%` }"
          aria-label="Build costs from lowest to highest"
        >
          <li
            v-for="(price, i) in build.costs"
            :key="i"
            class="bar relative mx-auto w-[70%] max-w-12 rounded-t-[2px]"
            :class="{ 'nuxt text-green-700 dark:text-primary': i + 1 === build.rank, 'median': price === build.median }"
            :style="{ 'height': `${price / ceiling * 100}%`, '--delay': `${i * 50}ms` }"
          >
            <span class="absolute top-full left-1/2 -translate-x-1/2 pt-2.5 text-[10px]/none xl:text-[11px]">
              <span v-if="i + 1 === build.rank" class="sr-only">Nuxt: </span><span v-if="price === build.median" class="sr-only">Median: </span>${{ price.toFixed(2) }}
            </span>
          </li>
        </ol>
      </figure>
    </div>
    <UPopover
      :content="{ align: 'start', collisionPadding: 16 }"
      :ui="{ content: 'w-md max-w-[calc(100vw-2rem)] max-h-(--reka-popover-content-available-height) overflow-y-auto rounded-xl p-4 sm:p-5 text-sm/6 text-pretty text-muted space-y-3' }"
    >
      <button type="button" class="mt-3 flex cursor-pointer items-center gap-2 rounded-sm py-1.5 text-sm/6 font-medium text-default transition-colors hover:text-primary focus-visible:outline-primary aria-expanded:text-primary max-sm:min-h-11">
        <UIcon name="i-lucide-info" class="size-4" />
        How we compared the builds
      </button>
      <template #content="{ close }">
        <div class="flex items-center justify-between gap-2">
          <h4 class="font-medium text-highlighted">
            How we compared the builds
          </h4>
          <UButton
            icon="i-lucide-x"
            aria-label="Close comparison details"
            color="neutral"
            variant="ghost"
            size="sm"
            class="-me-1.5 max-sm:size-11 max-sm:shrink-0 max-sm:justify-center"
            @click="close"
          />
        </div>
        <p>
          Each model built the same server-rendered app once per framework, using official tools where available. All 14 builds passed the same 58 checks, including checkout without JavaScript.
        </p>
        <p>
          Costs use December 2026 API prices. The dashed line marks the median. Close results could change on a second run.
        </p>
        <p class="border-t border-default pt-3">
          <a
            href="https://nolanlawson.com/2026/10/28/the-ai-cost-of-javascript-frameworks/"
            target="_blank"
            rel="noopener"
            class="text-default underline decoration-accented underline-offset-4 hover:text-primary"
          >Nolan Lawson tested 12 frameworks</a> separately. Claude Code used the fewest tokens with Nuxt: a median of 3.85 million over five builds.
        </p>
      </template>
    </UPopover>
  </div>
</template>

<style scoped>
.plot {
  background: linear-gradient(var(--hair) 1px, transparent 1px) 0 0 / 100% var(--step);
}
.plot::after {
  content: '';
  position: absolute;
  inset-inline: 0 50%;
  bottom: calc(var(--median) - 0.5px);
  height: 1px;
  background: repeating-linear-gradient(90deg, var(--ui-text-muted) 0 3px, var(--ui-bg) 3px 6px);
  box-shadow: 0 1px var(--ui-bg);
}
.bar::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow: inset 0 1px var(--ui-text-dimmed);
  background:
    repeating-linear-gradient(-45deg, var(--ui-border-accented) 0 1px, transparent 1px 4px),
    linear-gradient(to bottom, var(--ui-bg-elevated), var(--ui-bg));
}
.median::after {
  content: '';
  position: absolute;
  top: 0;
  left: 50%;
  translate: -50% -50%;
  z-index: 1;
  width: 7px;
  height: 7px;
  border: 1.5px solid var(--ui-text-muted);
  border-radius: 50%;
  background: var(--ui-bg);
  box-shadow: 0 0 0 2px var(--ui-bg);
}
.nuxt::before {
  background: linear-gradient(to bottom, var(--ui-primary), color-mix(in oklab, var(--ui-primary) 15%, var(--ui-bg)));
  box-shadow: inset 0 1px color-mix(in oklab, var(--ui-primary), white 40%), 0 -6px 28px -8px color-mix(in oklab, var(--ui-primary) 40%, transparent);
}

@media (prefers-reduced-motion: no-preference) {
  .playing .bar::before {
    transform-origin: bottom;
    animation: grow 650ms cubic-bezier(0.16, 1, 0.3, 1) var(--delay) backwards;
  }
  .playing .plot::after {
    transform-origin: left;
    animation: trace 400ms ease-out 350ms backwards;
  }
  .playing .median::after {
    animation: fade-in 200ms ease 650ms backwards;
  }
  @keyframes grow {
    from { transform: scaleY(0); }
  }
  @keyframes trace {
    from { transform: scaleX(0); }
  }
}
</style>
