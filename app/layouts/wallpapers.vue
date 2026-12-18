<template>
  <main class="relative isolate flex min-h-dvh flex-col overflow-clip bg-neutral-950 text-white [--inset:6vw] sm:[--inset:10vw]">
    <header class="flex items-center gap-4 mx-(--inset) mt-[clamp(1.75rem,7svh,6rem)]">
      <HeaderLogo />
      <span class="border-l border-white/25 pl-4 pt-0.5 font-medium text-sm text-white/85">Wallpapers</span>
    </header>
    <slot />
  </main>
</template>
