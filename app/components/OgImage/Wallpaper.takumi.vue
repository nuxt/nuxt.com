<script lang="ts" setup>
defineProps<{
  name: string
  // One piece, full bleed.
  image?: string
  // The gallery: phone versions side by side, since they are already framed tall.
  slices?: string[]
  // A dark label for pale art such as Graphite.
  dark?: boolean
}>()
</script>

<!-- The wallpaper card: only the art, with the mark and a name in a corner. -->
<template>
  <div class="relative w-full h-full flex bg-[#0a0a0a]" style="font-family: Inter">
    <img
      v-if="image"
      :src="image"
      width="1200"
      height="675"
      class="absolute top-[-22px] left-0 w-[1200px] h-[675px]"
      alt=""
    >
    <div v-for="(slice, i) in slices" :key="slice" class="absolute top-0 h-[630px] w-[236px] flex overflow-hidden" :style="{ left: `${i * 241}px` }">
      <img :src="slice" width="290" height="630" class="absolute top-0 left-[-27px] w-[290px] h-[630px]" alt="">
    </div>
    <div v-if="!dark" class="absolute top-0 left-0 w-[1200px] h-[630px] bg-[linear-gradient(20deg,rgba(10,10,10,0.6)_0%,rgba(10,10,10,0)_32%)]" />

    <div class="absolute left-[56px] bottom-[52px] flex items-center">
      <OgMark :size="22" />
      <span class="ml-[14px] text-[26px] font-medium tracking-[-0.02em]" :class="dark ? 'text-[#0a0a0a]' : 'text-white'" style="font-family: Outfit">{{ name }}</span>
    </div>
  </div>
</template>
