<script lang='ts' setup>
const props = defineProps<{
  name: string
  icon?: string
  category?: string
  headline?: string
  title: string
  description?: string
}>()

// Not named `icon`: a local variable with a prop's name hides the prop from nuxt-og-image.
const iconUrl = moduleImage(props.icon || 'nuxt.svg')

// Each group of categories shares one range, so related modules look related.
const RANGES: Record<string, number> = {
  'UI Components': 0, 'UI Frameworks': 0, 'CSS & Theming': 0, 'Icons & Fonts': 0, 'Animation': 0, 'Images & Media': 0, 'Charts & Maps': 0, 'Widgets & Embeds': 0,
  'API & Data Fetching': 1, 'Backend & Database': 1, 'State Management': 1, 'Realtime': 1, 'Forms & Validation': 1,
  'CMS & Content': 2, 'SEO': 2, 'i18n': 2, 'Email & Notifications': 2,
  'Authentication': 3, 'Security': 3, 'Ecommerce & Payments': 3,
  'Deployment': 4, 'Performance': 4, 'Monitoring & Logging': 4, 'Analytics': 4, 'Mobile & Desktop': 4
}
const frame = RANGES[props.category ?? ''] ?? 5
// Where each range's ridge crosses the icon's column, so every icon sinks to the same depth.
const RIDGES = [128, 119, 108, 161, 135, 165]
const iconTop = 190 + RIDGES[frame]! - 170
</script>

<!--
  The module card: text on the left, the module's icon rising on the right behind its
  category's range, baked from nuxt-peaks with a transparent sky so the particles pass in front.
-->
<template>
  <div class="relative w-full h-full flex bg-[#0a0a0a]" style="font-family: Inter">
    <div class="absolute left-[925px] w-[10px] h-[10px] rounded-full bg-[#00DC82]/20" :style="{ top: `${iconTop + 120}px`, boxShadow: '0 0 260px 150px rgba(0,220,130,0.16)' }" />
    <img
      :src="iconUrl"
      width="260"
      height="260"
      class="absolute left-[800px] w-[260px] h-[260px]"
      :style="{ top: `${iconTop}px` }"
      alt=""
    >
    <img :src="`/og/rise-${frame}.webp`" width="1200" height="400" class="absolute top-[190px] left-0 w-[1200px] h-[400px]" alt="">
    <div class="absolute top-0 left-0 w-[1200px] h-[600px] bg-[linear-gradient(90deg,#0a0a0a_0%,#0a0a0a_30%,rgba(10,10,10,0.75)_45%,rgba(10,10,10,0)_62%)]" />
    <div class="absolute top-0 left-0 w-[1200px] h-[600px] bg-[linear-gradient(0deg,#0a0a0a_0%,rgba(10,10,10,0.6)_12%,rgba(10,10,10,0)_30%)]" />

    <div class="relative flex flex-col justify-center w-[640px] h-full pl-[72px]">
      <OgMark :size="30" class="mb-8" />
      <div class="flex items-center mb-4 text-[20px]">
        <span class="font-medium text-white">Nuxt</span>
        <span class="w-[4px] h-[4px] mx-[12px] rounded-full bg-neutral-600" />
        <span class="font-medium text-[#00DC82]">{{ headline || 'Modules' }}</span>
      </div>
      <h1 class="m-0 w-[580px] text-[64px] font-medium leading-[1.2] tracking-[-0.035em] text-white line-clamp-2" style="font-family: Outfit">
        {{ title }}
      </h1>
      <p v-if="description" class="m-0 mt-4 w-[520px] text-[22px] leading-[1.45] text-neutral-400 line-clamp-2">
        {{ description }}
      </p>
    </div>
  </div>
</template>
