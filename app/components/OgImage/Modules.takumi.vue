<script lang='ts' setup>
defineProps<{
  count?: number
}>()

// One flat grid of identical module tiles behind the range. Opacity falls off quadratically
// from the Nuxt tile, so the grid dissolves into the dark instead of ending on an edge.
// Icons are handed out nearest-first, so the best-known logos sit in the light.
const TILE = 56
const PITCH = 72
const COLS = 17
const ROWS = 6
const X0 = 600 - (COLS * PITCH) / 2 + (PITCH - TILE) / 2
const Y0 = -20
const FOCUS = { x: 600, y: 190 }
const REACH = 520

const cells = Array.from({ length: COLS * ROWS }, (_, i) => {
  const x = X0 + (i % COLS) * PITCH
  const y = Y0 + Math.floor(i / COLS) * PITCH
  return { x, y, d: Math.hypot(x + TILE / 2 - FOCUS.x, (y + TILE / 2 - FOCUS.y) * 1.35) }
})
const order = cells.map((_, i) => i).sort((a, b) => cells[a]!.d - cells[b]!.d)
const tiles = order.map((i, n) => {
  const c = cells[i]!
  return {
    key: i,
    nuxt: n === 0,
    left: c.x,
    top: c.y,
    opacity: n === 0 ? 0.9 : Math.max(0, 1 - (c.d / REACH) ** 2),
    src: n === 0 ? '' : `https://ipx.nuxt.com/s_80x80/gh/nuxt/modules/main/icons/${OG_MODULE_ICONS[(n - 1) % OG_MODULE_ICONS.length]}`
  }
}).filter(t => t.opacity >= 0.03)
// The glow sits under the Nuxt tile, so its centre dot is hidden.
const mark = tiles[0]!
const glow = { left: `${mark.left + TILE / 2 - 5}px`, top: `${mark.top + TILE / 2 - 5}px` }
</script>

<!--
  The /modules card: a wall of real module icons lit from the Nuxt tile, sinking behind
  the particle range, with the landing card's centred two-tone title and the live count.
-->
<template>
  <div class="relative w-full h-full flex bg-[#0a0a0a]" style="font-family: Inter">
    <div class="absolute w-[10px] h-[10px] rounded-full" :style="{ ...glow, boxShadow: '0 0 240px 140px rgba(0,220,130,0.08)' }" />
    <div
      v-for="t in tiles"
      :key="t.key"
      class="absolute flex items-center justify-center w-[56px] h-[56px] rounded-[14px] bg-[linear-gradient(180deg,#171717_0%,#0f0f0f_100%)] border"
      :style="{ left: `${t.left}px`, top: `${t.top}px`, opacity: t.opacity, borderColor: t.nuxt ? 'rgba(0,220,130,0.28)' : 'rgba(255,255,255,0.07)' }"
    >
      <OgMark v-if="t.nuxt" :size="20" />
      <img
        v-else
        :src="t.src"
        width="28"
        height="28"
        class="w-[28px] h-[28px]"
        style="object-fit: contain"
        alt=""
      >
    </div>
    <img src="/og/rise-3.webp" width="1200" height="400" class="absolute top-[210px] left-0 w-[1200px] h-[400px]" alt="">
    <div class="absolute top-0 left-0 w-[1200px] h-[600px] bg-[linear-gradient(0deg,#0a0a0a_0%,#0a0a0a_24%,rgba(10,10,10,0.85)_36%,rgba(10,10,10,0)_52%)]" />

    <div class="relative flex flex-col items-center justify-end w-full h-full pb-[56px]">
      <h1 class="m-0 flex text-[72px] font-medium leading-[1] tracking-[-0.035em]" style="font-family: Outfit">
        <span class="text-white">Nuxt&nbsp;</span>
        <span class="text-[#00DC82]">Modules</span>
      </h1>
      <p class="m-0 mt-5 flex text-[22px] text-neutral-400">
        <span v-if="count" class="text-white">{{ count }}+ modules&nbsp;</span>
        <span>built by the Nuxt team and the community.</span>
      </p>
    </div>
  </div>
</template>
