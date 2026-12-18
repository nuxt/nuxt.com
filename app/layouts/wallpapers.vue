<template>
  <main class="relative isolate flex min-h-dvh flex-col overflow-clip bg-neutral-950 text-white [--inset:6vw] sm:[--inset:10vw]">
    <header class="flex items-end gap-2 mx-(--inset) mt-[clamp(1.75rem,7svh,6rem)]">
      <HeaderLogo />
      <span class="-mb-1 text-[24px]/none font-medium tracking-tight text-white/55">Wallpapers</span>
    </header>
    <slot />
  </main>
</template>
