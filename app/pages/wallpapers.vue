<script setup lang="ts">
definePageMeta({
  layout: 'wallpapers',
  colorMode: 'dark',
  viewTransition: { enabled: true, toTypes: ['wallpapers'], fromTypes: ['wallpapers-exit'] }
})

const gallery = useTemplateRef('gallery')
// Nuxt skips view transitions for reduced motion, so this only runs when motion is welcome.
useRuntimeHook('page:view-transition:start', (transition) => {
  const art = gallery.value?.querySelector<HTMLImageElement>('.landscape img')
  if (!transition.types?.has('wallpapers-exit') || !art?.complete) return
  // The strip's thumbnail is same-origin and framed like the desktop art; phone art has no such copy.
  const thumb = gallery.value?.querySelector<HTMLImageElement>('[aria-current=true] img')
  const desktopArt = Math.abs(art.naturalWidth / art.naturalHeight - 16 / 9) < 0.02
  playWallpaperExit(art, transition, desktopArt && thumb?.complete ? thumb : art)
})
const editing = ref(false)
// ?w=wake opens on that wallpaper, so each one has a link to share.
const route = useRoute()
const findLinked = (name: unknown) => wallpapers.findIndex(wallpaper => wallpaperSlug(wallpaper) === name)
const linked = findLinked(route.query.w)
const index = ref(Math.max(0, linked))
// A router navigation to this same page, such as from search, keeps it mounted.
watch(() => route.query.w, (name) => {
  index.value = Math.max(0, findLinked(name))
})
const current = computed(() => wallpapers[index.value]!)
const img = useImage()

useSeoMeta({
  title: 'Wallpapers',
  ogTitle: () => findLinked(route.query.w) < 0 ? 'Nuxt Wallpapers' : `${current.value.name} · Nuxt Wallpapers`,
  description: 'Download mountain and particle wallpapers from Nuxt for your desktop, tablet or phone.'
})
useCanonical()
// A shared ?w=<name> link shows that piece; the gallery link shows a few side by side.
const piece = wallpapers[linked]
defineOgImage('Wallpaper.takumi', piece
  ? { name: piece.name, image: wallpaperPath(piece), dark: piece.name === 'Graphite' }
  : { name: 'Wallpapers', slices: ['Spindrift', 'Echo', 'Peek', 'Wake', 'Tarn'].map(name => wallpaperPath(wallpapers.find(w => w.name === name)!, '-phone')) }, { width: 1200, height: 630 })

// A query change keeps the page, so Nuxt starts no view transition and keeps the scroll.
// Going through the router keeps its current route in step, so a link back to /wallpapers still navigates.
const router = useRouter()
watch(index, (i) => {
  router.replace({ query: { ...route.query, w: wallpaperSlug(wallpapers[i]!) } })
})

function preloadNeighbors() {
  for (const direction of [1, -1]) {
    preloadWallpaper(img, wallpapers[(index.value + direction + wallpapers.length) % wallpapers.length]!)
  }
}

// The server-rendered image can finish loading before hydration attaches @load.
onMounted(() => {
  if (gallery.value?.querySelector<HTMLImageElement>('.landscape img')?.complete) preloadNeighbors()
})

const sources = computed(() => wallpaperSources(img, current.value))
const portrait = useMediaQuery(portraitQuery)
// Keep both Nuxis in frame on portrait tablets.
const portraitArt = computed(() => ['Peek', 'Golden Hour'].includes(current.value.name))
const upright = useMediaQuery('(orientation: portrait)')
const phoneArt = computed(() => portrait.value || (portraitArt.value && upright.value))
const phone = wallpaperFormats.find(format => format.label === 'Phone')

function step(direction: number) {
  index.value = (index.value + direction + wallpapers.length) % wallpapers.length
}

onKeyStroke(['ArrowRight', 'ArrowLeft'], async (event) => {
  if (editing.value || event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) return
  if (document.querySelector('[role="dialog"], [role="menu"]')) return
  event.preventDefault()
  step(event.key === 'ArrowRight' ? 1 : -1)
  if ((event.target as HTMLElement).closest('nav')) {
    await nextTick()
    gallery.value?.querySelector<HTMLButtonElement>('[aria-current=true]')?.focus({ preventScroll: true })
  }
})

useSwipe(gallery, {
  onSwipeEnd(_, direction) {
    if (direction === 'left') step(1)
    if (direction === 'right') step(-1)
  }
})
</script>

<template>
  <section ref="gallery" class="flex flex-1 flex-col touch-pan-y" aria-label="Nuxt wallpapers">
    <Transition name="landscape">
      <div :key="current.name" class="landscape absolute inset-0 -z-20" :class="wallpaperSlug(current)">
        <picture>
          <source :media="portraitQuery" v-bind="sources.phone">
          <source v-if="portraitArt" media="(orientation: portrait)" v-bind="sources.phone">
          <img
            :src="wallpaperPath(current)"
            v-bind="sources.desktop"
            width="3840"
            height="2160"
            fetchpriority="high"
            alt=""
            class="size-full object-cover object-[40%_20%]"
            @load="preloadNeighbors"
          >
        </picture>
        <WallpapersMark v-if="['Contour', 'Peek'].includes(current.name)" :logo="wallpaperLogo(current, phoneArt ? phone : undefined)" />
      </div>
    </Transition>
    <div class="shade absolute inset-0 -z-10" />

    <div class="mx-(--inset) flex flex-1 flex-col sm:justify-center py-[clamp(2rem,7svh,5rem)] sm:py-8">
      <p class="reveal mb-3 text-xs font-mono uppercase tracking-[0.2em] text-primary">
        Wallpapers
      </p>
      <div aria-live="polite" aria-atomic="true">
        <h1 :key="current.name" class="reveal text-[clamp(3rem,5vw,6.5rem)] tracking-[-0.045em] leading-none">
          {{ current.name }}
        </h1>
        <p :key="current.description" class="reveal mt-4 max-w-96 text-base leading-6 text-pretty text-white/80 [--delay:70ms]">
          {{ current.description }}
          <a v-if="current.credit" :href="`/assets/wallpapers/${wallpaperSlug(current)}.txt`" target="_blank" class="block text-xs underline underline-offset-2">Photo credits · CC BY-SA 3.0</a>
        </p>
      </div>
      <WallpapersActions v-model:open="editing" :wallpaper="current" class="actions mt-6 sm:mt-8" />
    </div>

    <div class="reveal flex items-center gap-2 mx-(--inset) mb-5 [--delay:210ms]">
      <button aria-label="Previous wallpaper" class="arrow" @click="step(-1)">
        <UIcon name="i-lucide-chevron-left" class="size-4" />
      </button>
      <button aria-label="Next wallpaper" class="arrow" @click="step(1)">
        <UIcon name="i-lucide-chevron-right" class="size-4" />
      </button>
      <span class="ml-2 text-xs font-mono text-white/70">{{ String(index + 1).padStart(2, '0') }} <span class="text-white/40">/</span> {{ wallpapers.length }}</span>
    </div>

    <nav aria-label="Choose a wallpaper" class="filmstrip mb-[clamp(2rem,7svh,6rem)]">
      <div class="strip flex items-end mx-(--inset)" :style="{ '--index': index }">
        <button
          v-for="(wallpaper, i) in wallpapers"
          :key="wallpaper.name"
          class="tile reveal group shrink-0 text-left rounded-lg focus-visible:outline-primary outline-offset-4"
          :style="{ '--delay': `${250 + i * 55}ms` }"
          :aria-current="i === index"
          :tabindex="i === index ? 0 : -1"
          @click="i === index ? editing = true : index = i"
        >
          <span class="relative isolate block aspect-video rounded-[inherit] overflow-hidden ring ring-inset ring-white/15">
            <img
              :src="wallpaperPath(wallpaper, '-thumb')"
              width="640"
              height="360"
              alt=""
              loading="lazy"
              draggable="false"
              class="absolute inset-0 size-full -z-10"
            >
            <WallpapersMark :logo="wallpaperLogo(wallpaper)" />
            <UIcon v-if="i === index" name="i-lucide-maximize" class="absolute right-3 bottom-3 size-4 opacity-0 group-hover:opacity-100 transition-opacity drop-shadow-lg" />
          </span>
          <span class="mt-3 flex items-center gap-2.5 text-sm font-medium">
            <span class="text-xs font-mono font-normal text-white/55 group-aria-current:text-primary">{{ String(i + 1).padStart(2, '0') }}</span>
            {{ wallpaper.name }}
          </span>
        </button>
      </div>
    </nav>
  </section>
</template>

<style scoped>
@reference "~/assets/css/main.css";

@media (min-aspect-ratio: 6/5) {
  .landscape {
    transform-origin: 10% 50%;
    transform: scale(1.22);
  }

  .spindrift {
    transform-origin: left bottom;
    transform: scale(1.24);
    & img { object-position: center; }
  }

  .signal {
    transform-origin: left top;
    & img { object-position: left top; }
  }

  .contour {
    transform-origin: left bottom;
    transform: scale(1.11);
  }

  .flux, .galaxy, .peek, .golden-hour { transform: none; }
  .peek img { object-position: center; }
}

@media (min-width: 641px) {
  .echo, .tarn {
    inset: 40% auto auto 68%;
    width: 110%;
    aspect-ratio: 16 / 9;
    transform: translate(-50%, -50%);
    mask-image: linear-gradient(to right, transparent, black 16%), linear-gradient(transparent, black 16%, black 82%, transparent);
    mask-composite: intersect;
  }

  .echo { width: 95%; }

  .tarn {
    top: 35%;
    left: 72%;
    width: clamp(60%, 150vh, 100%);
  }
}

@media (min-width: 641px) and (orientation: portrait) {
  .peek, .golden-hour {
    inset: 0 auto 0 50%;
    aspect-ratio: 1320 / 2868;
    translate: -50%;
    mask-image: linear-gradient(to right, transparent, black 14%, black 86%, transparent);
  }
}

@media (min-width: 641px) and (max-aspect-ratio: 6/5) {
  .landscape img { object-position: center; }
  .galaxy img { object-position: 80% center; }
  .contour { right: -32%; top: -22%; }

  .tarn {
    top: 45%;
    width: 140%;
  }
}

.golden-hour img {
  /* Keep the pair above the filmstrip without changing the download crop. */
  object-position: 85% 86%;
  transform: translateY(-19%);
  mask-image: linear-gradient(black 85%, transparent);
}

.shade {
  background:
    linear-gradient(to top, #050608 0%, #050608bb 22%, transparent 55%),
    linear-gradient(90deg, #030608e0, #030608a8 32%, transparent 72%);
}

.arrow {
  @apply grid size-11 sm:size-9 place-items-center rounded-full ring ring-inset ring-white/15 bg-white/5 hover:bg-white/15 transition-colors focus-visible:outline-primary;
}

.filmstrip {
  mask-image: linear-gradient(to right, transparent, black var(--inset), black calc(100% - var(--inset)), transparent);
  padding-block: 10px;
  margin-top: -10px;
}

.strip {
  --gap: clamp(1rem, 1.8vw, 2.5rem);
  --thumb: clamp(9rem, 14vw, 21rem);
  gap: var(--gap);
  width: max-content;
  height: calc(var(--thumb) * 1.38 * 9 / 16 + 2rem);
  /* Keep the last few wallpapers in view when the selected tile reaches the end. */
  transform: translateX(min(0px, max(100vw - 2 * var(--inset) - 100%, -1 * var(--index) * (var(--thumb) + var(--gap)))));
}

.tile {
  width: var(--thumb);
  opacity: 0.72;

  &:hover, &:focus-visible { opacity: 1; }

  &[aria-current=true] {
    width: calc(1.38 * var(--thumb));
    opacity: 1;
  }
}

@media (max-width: 640px) and (orientation: portrait) {
  .signal {
    background: black;
    & img { transform: translateY(20%); }
  }

  .contour { bottom: -20%; }
  .echo {
    transform: translateY(30%);
    mask-image: linear-gradient(transparent, black 20%);
  }

  .shade {
    background: linear-gradient(to top, #050608 2%, #050608aa 28%, transparent 40%, #050608b8 57%, #050608bb);
  }
}

@media (prefers-reduced-motion: no-preference) {
  .spindrift picture img {
    animation: approach 1800ms cubic-bezier(.16, .7, .28, 1) backwards;
  }

  .landscape-enter-active, .landscape-leave-active {
    transition: opacity 650ms, filter 850ms var(--ease-snappy);
  }

  .landscape-enter-from, .landscape-leave-to {
    opacity: 0;
    filter: blur(14px);
  }

  .strip { transition: transform 650ms var(--ease-snappy); }
  .tile { transition: width 650ms var(--ease-snappy), opacity 250ms; }
  .tile:hover > span:first-child { transform: translateY(-4px); }
  .tile > span:first-child { transition: transform 350ms var(--ease-snappy); }

  .actions :deep(.buttons) { --delay: 140ms; }
  .actions :deep(button[aria-haspopup]) { --delay: 200ms; }

  .reveal, .actions :deep(.buttons), .actions :deep(button[aria-haspopup]) {
    animation: resolve 700ms var(--ease-snappy) calc(var(--summit-delay, 0ms) + var(--delay, 0ms)) backwards;
  }
}

@keyframes approach {
  from { transform: scale(1.18) translate(-3%, 3%); }
}

@keyframes resolve {
  from { opacity: 0; filter: blur(10px); transform: translateY(14px); }
}
</style>
