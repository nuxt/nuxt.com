<template>
  <main class="relative isolate flex min-h-dvh flex-col overflow-clip bg-neutral-950 text-white [--inset:6vw] sm:[--inset:10vw]">
    <header class="flex mx-(--inset) mt-[clamp(1.75rem,7svh,6rem)]">
      <HeaderLogo />
    </header>
    <slot />
  </main>
</template>
