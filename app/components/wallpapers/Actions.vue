<script setup lang="ts">
const props = defineProps<{ wallpaper: Wallpaper }>()
const open = defineModel<boolean>('open', { required: true })
const format = ref(wallpaperFormats[0]!)
const style = ref(props.wallpaper.logo)
const color = ref(props.wallpaper.color)
const size = ref(100)
const position = ref<{ x: number, y: number }>()
const ready = ref(false)
const failed = ref(false)
const logo = computed(() => wallpaperLogo(props.wallpaper, format.value, style.value, color.value, size.value, position.value))
const movable = computed(() => ready.value && logo.value && !logo.value.mask)
const crop = computed(() => (props.wallpaper.cropY ?? 50) / 100)
const downloading = ref(false)
const toast = useToast()

onMounted(() => {
  if (window.matchMedia(portraitQuery).matches) {
    format.value = wallpaperFormats.find(f => f.label === 'Phone')!
  }
})

function reset() {
  style.value = props.wallpaper.logo
  color.value = props.wallpaper.color
  size.value = 100
  position.value = undefined
}

watch(() => props.wallpaper, reset)

let grabX = 0
let grabY = 0

function placeLogo(event: PointerEvent) {
  if (!movable.value || !logo.value || !event.isPrimary || event.buttons !== 1) return
  const preview = event.currentTarget as HTMLElement
  if (event.type === 'pointermove' && !preview.hasPointerCapture(event.pointerId)) return
  const { left, top, width, height } = preview.getBoundingClientRect()
  const x = (event.clientX - left) / width
  const y = (event.clientY - top) / height
  if (event.type === 'pointerdown') {
    preview.setPointerCapture(event.pointerId)
    const onLogo = event.target instanceof HTMLImageElement
    grabX = onLogo ? x - logo.value.x : 0
    grabY = onLogo ? y - logo.value.y : 0
  }
  position.value = { x: x - grabX, y: y - grabY }
}

function nudgeLogo(dx: number, dy: number) {
  if (!logo.value) return
  position.value = { x: logo.value.x + dx / 100, y: logo.value.y + dy / 100 }
}

const source = computed(() => {
  const { label } = format.value
  const variant = label === 'Phone' ? '-phone' : label === 'Ultrawide' && props.wallpaper.wide ? '-wide' : ''
  return wallpaperPath(props.wallpaper, variant)
})

watch(source, () => {
  position.value = undefined
  ready.value = false
  failed.value = false
})

async function download() {
  const { width, height } = format.value
  const { wallpaper } = props
  downloading.value = true
  try {
    const blob = await renderWallpaper(source.value, format.value, logo.value, crop.value)
    if (!blob) throw new Error('Could not encode wallpaper')
    const file = new File([blob], `Nuxt-${wallpaper.name}-${width}x${height}.jpg`, { type: blob.type })
    // Mobile browsers open a downloaded image instead of saving it; the share sheet offers Save Image.
    if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      try {
        return await navigator.share({ files: [file] })
      } catch (error) {
        if ((error as DOMException).name === 'AbortError') return
      }
    }
    const link = document.createElement('a')
    link.href = URL.createObjectURL(file)
    link.download = file.name
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  } catch {
    toast.add({ title: 'Could not download this wallpaper. Please try again.', color: 'error' })
  } finally {
    downloading.value = false
  }
}
</script>

<template>
  <div class="space-y-5">
    <div :key="wallpaper.name" class="buttons flex items-center gap-3">
      <UButton
        label="Download"
        icon="i-lucide-download"
        color="neutral"
        size="xl"
        class="rounded-full px-4 sm:px-5 h-11 max-sm:text-sm"
        :loading="downloading"
        @click="download"
      />
      <UButton
        label="Customize"
        icon="i-lucide-sliders-horizontal"
        color="neutral"
        variant="ghost"
        size="xl"
        class="rounded-full px-4 sm:px-5 h-11 max-sm:text-sm text-white bg-white/10 hover:bg-white/20 backdrop-blur-md"
        @click="open = true"
      />
    </div>
    <WallpapersFormat v-model="format" />
    <UModal v-model:open="open" fullscreen :title="`Customize ${wallpaper.name}`" description="Preview and download your wallpaper" :ui="{ content: 'bg-black/85 backdrop-blur-2xl' }">
      <template #content="{ close }">
        <div class="h-dvh flex flex-col gap-5 px-5 py-6 sm:p-8 overflow-y-auto">
          <div class="flex items-center justify-between">
            <h2 class="text-xl text-white">
              {{ wallpaper.name }}
            </h2>
            <UButton
              icon="i-lucide-x"
              color="neutral"
              variant="ghost"
              aria-label="Close preview"
              size="xl"
              class="rounded-full bg-white/10"
              @click="close"
            />
          </div>
          <div class="flex-1 min-h-44 flex items-center justify-center [container-type:size]">
            <div
              class="relative overflow-hidden rounded-lg focus-visible:outline-primary"
              :class="{ 'touch-none cursor-move select-none': movable }"
              :tabindex="movable ? 0 : undefined"
              :title="movable ? 'Drag or use the arrow keys to move the logo' : undefined"
              :style="{ aspectRatio: format.width / format.height, width: `min(100%, ${100 * format.width / format.height}cqh)` }"
              @pointerdown="placeLogo"
              @pointermove="placeLogo"
              @keydown.left.prevent="nudgeLogo(-1, 0)"
              @keydown.right.prevent="nudgeLogo(1, 0)"
              @keydown.up.prevent="nudgeLogo(0, -1)"
              @keydown.down.prevent="nudgeLogo(0, 1)"
            >
              <img
                :key="source"
                :src="source"
                draggable="false"
                :alt="`${wallpaper.name} preview`"
                class="pointer-events-none absolute inset-0 size-full object-cover"
                :class="{ invisible: !ready }"
                :style="{ objectPosition: `center ${crop * 100}%` }"
                @load="ready = true"
                @error="failed = true"
              >
              <WallpapersMark v-if="ready" :logo="logo" />
            </div>
            <p v-if="failed" class="absolute">
              Could not load this wallpaper. Try another format.
            </p>
            <UIcon v-else-if="!ready" name="i-lucide-loader-circle" class="absolute size-6 animate-spin" />
          </div>
          <div class="flex flex-wrap justify-center items-center gap-x-6 gap-y-4 pt-2">
            <WallpapersFormat v-model="format" />
            <div role="group" aria-label="Nuxt logo" class="flex rounded-full bg-white/10 p-1">
              <button
                v-for="option in logoStyles"
                :key="option"
                class="rounded-full px-3.5 py-1.5 text-sm font-medium text-white/70 hover:text-white aria-pressed:bg-white aria-pressed:text-black transition-colors focus-visible:outline-primary"
                :aria-pressed="style === option"
                @click="style = option"
              >
                {{ option }}
              </button>
            </div>
            <div class="flex items-center gap-4">
              <button
                v-for="(hex, name) in logoColors"
                :key="name"
                :aria-label="`${name} logo`"
                :disabled="!logo"
                :aria-pressed="color === name && !!logo"
                :style="{ backgroundColor: hex }"
                class="relative size-5 after:absolute after:-inset-2 rounded-full ring ring-white/30 aria-pressed:ring-white aria-pressed:ring-offset-2 ring-offset-black disabled:opacity-30"
                @click="color = name"
              />
              <USlider
                v-model="size"
                aria-label="Logo size"
                :disabled="!logo"
                :min="25"
                :max="wallpaper.skyMask ? 120 : 180"
                :step="5"
                class="w-24"
                :class="{ 'opacity-30': !logo }"
              />
              <UButton
                icon="i-lucide-rotate-ccw"
                aria-label="Reset logo"
                size="xl"
                variant="ghost"
                color="neutral"
                class="rounded-full"
                @click="reset"
              />
            </div>
            <UButton
              label="Download"
              icon="i-lucide-download"
              color="neutral"
              size="xl"
              class="rounded-full px-5"
              :loading="downloading"
              :disabled="!ready"
              @click="download"
            />
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>
