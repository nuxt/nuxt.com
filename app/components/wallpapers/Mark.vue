<script setup lang="ts">
defineProps<{ logo: ReturnType<typeof wallpaperLogo> }>()
</script>

<template>
  <span
    v-if="logo"
    class="absolute inset-0 mask-cover"
    :style="logo.mask ? { maskImage: `url(${logo.mask})`, maskPosition: `center ${logo.cropY}%` } : undefined"
  >
    <img
      :src="logo.src"
      alt=""
      draggable="false"
      class="absolute max-w-none -translate-1/2"
      :style="{ left: `${logo.x * 100}%`, top: `${logo.y * 100}%`, width: `${logo.width * 100}%` }"
    >
  </span>
</template>
