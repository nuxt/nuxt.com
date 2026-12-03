<script lang="ts" setup>
defineProps<{
  background: string
  title: string
  headline?: string
  version?: string
  description?: string
}>()
</script>

<!--
  The shared OG card: the dev loading screen's particle range along the top, baked
  from nuxt-peaks into /og/*.webp because the renderer has no WebGL, fading into black
  behind the text. Each piece of the "Nuxt · Section · version" line is its own span:
  Takumi drops bare text that sits next to a v-if sibling.
-->
<template>
  <div class="relative w-full h-full flex bg-[#0a0a0a]" style="font-family: Inter">
    <img :src="background" width="1200" height="400" class="absolute top-0 left-0 w-[1200px] h-[400px]" alt="">
    <div class="absolute top-0 left-0 w-[1200px] h-[400px] bg-[linear-gradient(180deg,rgba(10,10,10,0)_45%,rgba(10,10,10,0.85)_80%,#0a0a0a_100%)]" />

    <div class="relative flex flex-col justify-end w-full h-full px-[72px] pb-[72px]">
      <div class="flex items-center mb-4 text-[20px]">
        <span class="font-medium text-white">Nuxt</span>
        <span v-if="headline" class="w-[4px] h-[4px] mx-[12px] rounded-full bg-neutral-600" />
        <span v-if="headline" class="font-medium text-[#00DC82]">{{ headline }}</span>
        <span v-if="version" class="w-[4px] h-[4px] mx-[12px] rounded-full bg-neutral-600" />
        <span v-if="version" class="text-neutral-400">{{ version }}</span>
      </div>
      <h1 class="m-0 w-[1000px] text-[64px] font-medium leading-[1.05] tracking-[-0.03em] text-white line-clamp-2" style="font-family: Outfit; text-wrap: balance">
        {{ title }}
      </h1>
      <p v-if="description" class="m-0 mt-4 w-[880px] text-[22px] leading-[1.45] text-neutral-400 line-clamp-2">
        {{ description }}
      </p>
    </div>
    <OgMark :size="30" class="absolute right-[72px] bottom-[80px]" />
  </div>
</template>
