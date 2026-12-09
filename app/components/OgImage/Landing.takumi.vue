<!-- The landing card: a particle range baked from nuxt-peaks, fading into black behind the site hero's two-tone headline. -->
<template>
  <div class="relative w-full h-full flex bg-[#0a0a0a]" style="font-family: Inter">
    <img src="/og/hero.webp" width="1200" height="600" class="absolute top-[-85px] left-0 w-[1200px] h-[600px]" alt="">
    <div class="absolute top-0 left-0 w-[1200px] h-[600px] bg-[linear-gradient(0deg,#0a0a0a_0%,#0a0a0a_22%,rgba(10,10,10,0.85)_36%,rgba(10,10,10,0)_52%)]" />
    <div class="absolute top-0 left-0 w-[1200px] h-[600px] bg-[linear-gradient(180deg,#0a0a0a_0%,rgba(10,10,10,0.75)_10%,rgba(10,10,10,0.3)_22%,rgba(10,10,10,0)_34%)]" />
    <div class="relative flex flex-col items-center justify-end w-full h-full pb-[64px]">
      <h1 class="m-0 flex flex-col items-center text-[76px] font-medium leading-[1] tracking-[-0.035em]" style="font-family: Outfit">
        <span class="text-white">The Full-Stack</span>
        <span class="text-[#00DC82]">Vue Framework</span>
      </h1>
      <img src="/assets/design-kit/logo-green-white.svg" width="96" height="24" class="mt-8 w-[96px] h-[24px]" alt="">
    </div>
  </div>
</template>
