<script setup lang="ts">
import logo from '~/assets/icons/nuxt.svg'

const root = ref<HTMLElement>()
const visible = useElementVisibility(root, { rootMargin: '0px 0px -100px 0px' })
</script>

<template>
  <div ref="root" class="benefits grid gap-7 md:grid-cols-3 md:gap-6 lg:gap-12" :class="{ play: visible }">
    <article>
      <svg viewBox="0 0 360 216" aria-hidden="true">
        <defs>
          <linearGradient id="ax-sheet" x2="0.3" y2="1">
            <stop stop-color="var(--ui-bg-elevated)" />
            <stop offset="1" stop-color="var(--ui-bg)" />
          </linearGradient>
          <linearGradient id="ax-green" x2="0.4" y2="1">
            <stop stop-color="var(--seam-accent)" stop-opacity="0.22" />
            <stop offset="1" stop-color="var(--seam-accent)" stop-opacity="0.04" />
          </linearGradient>
          <pattern id="ax-etch" width="4" height="4" patternUnits="userSpaceOnUse">
            <path d="M-1 1 1-1M0 4 4 0M3 5 5 3" stroke="currentColor" opacity="0.4" />
          </pattern>
          <path id="ax-folder" d="M0 79V6Q0 0 6 0H35Q39 0 42 4L47 10Q50 13 54 13H113Q119 13 119 19V79Q119 85 113 85H6Q0 85 0 79Z" />
        </defs>
        <g transform="matrix(1 -.5 0 1 87 81)">
          <g v-for="i in 3" :key="i" :transform="`translate(${(i - 1) * 27} ${(i - 1) * 27})`">
            <g class="folder" :class="{ accent: i === 3 }" :style="{ '--i': i - 1 }">
              <use href="#ax-folder" fill="url(#ax-sheet)" />
              <path d="M11 15H108Q112 15 112 19V69H7V19Q7 15 11 15Z" fill="url(#ax-sheet)" />
              <g transform="matrix(1 0 -.13 1 11 0)">
                <rect y="22" width="119" height="63" rx="6" fill="url(#ax-sheet)" />
                <rect
                  v-if="i === 3"
                  y="22"
                  width="119"
                  height="63"
                  rx="6"
                  fill="url(#ax-green)"
                />
                <path d="M11 31H108V38H11Z" fill="url(#ax-etch)" stroke="none" />
                <text
                  v-if="i === 3"
                  x="12"
                  y="70"
                  class="font-mono text-sm"
                  fill="currentColor"
                  stroke="none"
                >components/</text>
              </g>
            </g>
          </g>
        </g>
      </svg>
      <h3>Skip manual imports</h3>
      <p>Your agent can use <code>ProductCard</code> on any page without guessing its file path. Nuxt imports it automatically from <code>app/components/</code>.</p>
    </article>

    <article>
      <svg viewBox="0 0 360 216" aria-hidden="true">
        <defs>
          <path id="ax-tile" d="M-90 -4-8-45Q0-49 8-45L90-4Q98 0 90 4L8 45Q0 49-8 45L-90 4Q-98 0-90-4Z" />
        </defs>
        <path d="M86 66V155M274 66V155M180 19V105M180 113V200" stroke-dasharray="2 4" />
        <g v-for="i in 3" :key="i" :transform="`translate(180 ${190 - 42 * i})`">
          <g class="layer" :class="{ accent: i === 3 }" :style="{ '--i': i - 1 }">
            <path d="M-94 0V6Q-94 8-90 10L-8 51Q0 55 8 51L90 10Q94 8 94 6V0" fill="var(--ui-bg-elevated)" />
            <use href="#ax-tile" fill="url(#ax-sheet)" />
            <use v-if="i === 3" href="#ax-tile" fill="url(#ax-green)" />
            <use href="#ax-tile" transform="scale(.87)" fill="url(#ax-etch)" stroke="none" />
            <g v-if="i === 3" transform="matrix(.82 -.41 .82 .41 0 0)">
              <rect
                x="-48"
                y="-33"
                width="96"
                height="66"
                rx="8"
                fill="var(--ui-bg)"
              />
              <image :href="logo" x="-33" y="-23" width="66" height="44" />
            </g>
          </g>
        </g>
      </svg>
      <h3>Review less code</h3>
      <p>If your Nuxt API returns <code>price</code> as a number, the page gets that type automatically. Your agent doesn’t need to define it twice.</p>
    </article>

    <article>
      <svg viewBox="0 0 360 216" aria-hidden="true">
        <ellipse cx="180" cy="128" rx="122" ry="61" stroke-dasharray="2 4" />
        <g class="orbit">
          <path d="M72 128A108 54 0 0 1 279 106L270 104 279 106 280 97" pathLength="1" />
          <path d="M288 128A108 54 0 0 1 81 150L90 152 81 150 80 159" pathLength="1" class="accent" />
        </g>
        <g transform="matrix(1 -.5 0 1 134 62)">
          <path d="M0 6Q0 0 6 0H70L94 24V110Q94 116 88 116H6Q0 116 0 110Z" fill="url(#ax-sheet)" />
          <path d="M70 0V18Q70 24 76 24H94" fill="url(#ax-etch)" />
          <path d="M14 20H36M14 38H34M40 38H75M23 48H45M51 48H62M23 58H32M38 58H71M14 68H28M34 68H56M14 95H43" stroke-width="3" />
          <g class="verified accent">
            <circle cx="86" cy="99" r="29" fill="var(--ui-bg)" />
            <circle cx="86" cy="99" r="29" fill="url(#ax-green)" />
            <path class="check" d="m72 99 10 10 18-20" stroke-width="4" pathLength="1" />
          </g>
        </g>
      </svg>
      <h3>Step in less often</h3>
      <p>Some Nuxt errors include a suggested fix and a link to the docs. Your agent can try the fix and check the result before asking you for help.</p>
    </article>
  </div>
</template>

<style scoped>
.benefits {
  --edge: color-mix(in oklab, var(--ui-text-muted) 72%, var(--ui-bg));
}
article { position: relative; }
article::before {
  content: '';
  position: absolute;
  inset: 0 0 auto;
  height: min(60%, 240px);
  background:
    repeating-linear-gradient(26.565deg, var(--hair) 0 1px, transparent 1px 28.62px) center,
    repeating-linear-gradient(-26.565deg, var(--hair) 0 1px, transparent 1px 28.62px) center;
  mask-image: radial-gradient(ellipse, #000 10%, transparent 73%);
}
svg {
  position: relative;
  width: 100%;
  height: auto;
  max-height: 240px;
  margin-bottom: 24px;
  color: var(--edge);
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.accent { color: var(--seam-accent); stroke: currentColor; }
h3 { font: 500 24px/1.2 var(--font-heading); color: var(--ui-text-highlighted); letter-spacing: -0.025em; }
p { margin-top: 10px; color: var(--ui-text-toned); font-size: 15px; line-height: 1.6; text-wrap: pretty; }
code { font-size: 0.9em; color: var(--ui-text-highlighted); }
@media (width < 768px) {
  article { display: grid; grid-template-columns: min(27%, 128px) 1fr; column-gap: 16px; }
  article::before { display: none; }
  svg { grid-row: span 2; align-self: center; width: 148%; margin: 0 -24%; stroke-width: 2; }
  h3 { align-self: end; font-size: 20px; }
  p { margin-top: 6px; font-size: 14px; line-height: 1.5; }
}
@media (prefers-reduced-motion: no-preference) and (scripting: enabled) {
  .folder { animation: fan 900ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
  .layer { animation: stack 1s 220ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
  .orbit path { animation: trace 850ms 400ms ease-out backwards; stroke-dasharray: 1; }
  .verified { animation: appear 350ms 950ms ease-out backwards; }
  .check { animation: trace 350ms 1150ms ease-out backwards; stroke-dasharray: 1; }
  .benefits:not(.play) svg * { animation-play-state: paused; }
  @keyframes fan { from { transform: translate(calc((1 - var(--i)) * 22px), calc((1 - var(--i)) * 22px)); } }
  @keyframes stack { from { transform: translateY(calc((var(--i) - 1) * 33px)); } }
  @keyframes appear { from { opacity: 0; transform: translateY(6px); } }
  @keyframes trace { from { stroke-dashoffset: 1; } }
}
</style>
