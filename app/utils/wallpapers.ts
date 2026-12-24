export const logoColors = { Green: '#00DC82', White: '#FFFFFF', Black: '#000000' }
export const logoStyles = ['No logo', 'Icon', 'Full logo'] as const

export type Wallpaper = {
  name: string
  description: string
  logo: typeof logoStyles[number]
  color: keyof typeof logoColors
  y: number
  phoneY?: number
  cropY?: number
  wide?: boolean
  skyMask?: boolean
}

// Public domain photos: https://commons.wikimedia.org/?curid= followed by the source ID.
// Ascent 163359251, Veil 163319862, Eclipse 163319867.
export const wallpapers: Wallpaper[] = [{
  name: 'Spindrift',
  description: 'Wind lifts the summit\'s snow into Nuxt green.',
  logo: 'No logo', color: 'White',
  y: 22, phoneY: 30
}, {
  name: 'Echo',
  description: 'The logo\'s two peaks, blurred behind ribbed glass.',
  logo: 'No logo', color: 'White',
  y: 80, phoneY: 20, wide: true
}, {
  name: 'Tarn',
  description: 'The lake shows a green the mountain keeps hidden.',
  logo: 'No logo', color: 'White',
  y: 12, phoneY: 20, wide: true
}, {
  name: 'Wake',
  description: 'The logo\'s peaks, drawn again and again in light.',
  logo: 'No logo', color: 'Green',
  y: 12, phoneY: 20
}, {
  name: 'Ascent',
  description: 'A green trail climbs to the light at the summit.',
  logo: 'No logo', color: 'White',
  y: 14, phoneY: 22, cropY: 14
}, {
  name: 'Contour',
  description: 'The waves from the 2024 homepage, adrift in deep blue.',
  logo: 'Full logo', color: 'Green',
  y: 50
}, {
  name: 'Eclipse',
  description: 'The logo rises behind the mountain like a moon.',
  logo: 'Icon', color: 'Green',
  y: 22, cropY: 56.5, skyMask: true
}, {
  name: 'Flux',
  description: 'The loading screen\'s wave, caught mid-swell.',
  logo: 'No logo', color: 'Green',
  y: 22, wide: true
}, {
  name: 'Veil',
  description: 'Ascent\'s summit, on a day the clouds stayed.',
  logo: 'Icon', color: 'Black',
  y: 14, cropY: 14
}, {
  name: 'Signal',
  description: 'The peaks as the loading screen builds them, grain by grain.',
  logo: 'Icon', color: 'Green',
  y: 78, wide: true
}, {
  name: 'Galaxy',
  description: 'The gems that once floated across the Nuxt 2 homepage.',
  logo: 'Full logo', color: 'Green',
  y: 50
}, {
  name: 'Graphite',
  description: 'The loading screen\'s peaks, sketched in pencil.',
  logo: 'Full logo', color: 'Black',
  y: 22, wide: true
}, {
  name: 'Peek',
  description: 'Two plush Nuxis, checking in on your work.',
  logo: 'Full logo', color: 'Green',
  y: 50, wide: true
}]

export const wallpaperFormats = [
  { label: 'Desktop', icon: 'i-lucide-monitor', width: 3840, height: 2160 },
  { label: 'Laptop', icon: 'i-lucide-laptop', width: 3456, height: 2160 },
  { label: 'Ultrawide', icon: 'i-lucide-rectangle-horizontal', width: 3440, height: 1440 },
  { label: 'Tablet', icon: 'i-lucide-tablet', width: 2732, height: 2048 },
  { label: 'Phone', icon: 'i-lucide-smartphone', width: 1320, height: 2868 }
]

export type WallpaperFormat = typeof wallpaperFormats[number]

export const portraitQuery = '(max-width: 640px) and (orientation: portrait)'

export function wallpaperPath(wallpaper: Wallpaper, variant = '') {
  return `/assets/wallpapers/${wallpaper.name.toLowerCase()}${variant}.webp`
}

// The page shows resized copies; downloads render from the original files.
export function wallpaperSources(img: ReturnType<typeof useImage>, wallpaper: Wallpaper) {
  const srcset = (variant: string, widths: number[]) => widths.map(width => `${img(wallpaperPath(wallpaper, variant), { width })} ${width}w`).join(', ')
  return {
    phone: { srcset: srcset('-phone', [660, 990, 1320]), sizes: '100vw' },
    // Covers the viewport and is scaled up to 1.22× on wide screens.
    desktop: { srcset: srcset('', [1280, 2048, 2880, 3840]), sizes: 'max(122vw, 217vh)' }
  }
}

// Fetches the same variant the gallery picture would pick, so it is in cache when shown.
export function preloadWallpaper(img: ReturnType<typeof useImage>, wallpaper: Wallpaper) {
  const sources = wallpaperSources(img, wallpaper)
  // Peek also shows its phone art on portrait tablets, matching its extra <source> in the gallery.
  const phone = window.matchMedia(portraitQuery).matches || (wallpaper.name === 'Peek' && window.matchMedia('(orientation: portrait)').matches)
  Object.assign(new Image(), phone ? sources.phone : sources.desktop)
}

// useImage needs the Nuxt context, which an event handler does not have.
export function preloadFirstWallpaper(nuxtApp: ReturnType<typeof useNuxtApp>) {
  nuxtApp.runWithContext(() => preloadWallpaper(useImage(), wallpapers[0]!))
}

export function wallpaperLogo(wallpaper: Wallpaper, format = wallpaperFormats[0]!, style = wallpaper.logo, color = wallpaper.color, size = 100, position?: { x: number, y: number }) {
  if (style === 'No logo') return
  const full = style === 'Full logo'
  const phone = format.label === 'Phone'
  const ink = wallpaper.color === 'Black' ? 'black' : 'white'
  const variant = full && color === 'Green' ? `green-${ink}` : color.toLowerCase()
  // Keep the large icon aligned to the photograph as the sides are cropped.
  const behindRidge = wallpaper.skyMask && !full
  const baseWidth = behindRidge
    ? (phone ? 1 : 0.51 * Math.max(1, 16 / 9 * format.height / format.width))
    : (phone ? 0.21 : 0.16 * format.height / format.width)
  const width = baseWidth * (full ? 2 : 1) * size / 100
  const height = width * format.width / format.height / (full ? 4 : 1)
  const y = (phone ? wallpaper.phoneY ?? wallpaper.y : wallpaper.y) / 100
  const inset = (value: number, extent: number) => Math.max(extent / 2, Math.min(1 - extent / 2, value))
  return {
    src: behindRidge && color === 'Green'
      ? wallpaperPath(wallpaper, '-rim')
      : `/assets/design-kit/${full ? 'logo' : 'icon'}-${variant}.svg`,
    mask: behindRidge ? wallpaperPath(wallpaper, phone ? '-phone-sky' : '-sky') : undefined,
    cropY: wallpaper.cropY ?? 50,
    width,
    x: behindRidge ? 0.5 : inset(position?.x ?? 0.5, width),
    y: behindRidge ? (phone ? 0.505 : 0.565) : inset(position?.y ?? y, height)
  }
}

async function loadImage(src: string) {
  const image = new Image()
  image.src = src
  await image.decode()
  return image
}

export async function renderWallpaper(source: string, { width, height }: WallpaperFormat, logo: ReturnType<typeof wallpaperLogo>, crop: number) {
  const [image, mark, mask] = await Promise.all([
    loadImage(source),
    logo && loadImage(logo.src),
    logo?.mask && loadImage(logo.mask)
  ])
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight)
  const w = image.naturalWidth * scale
  const h = image.naturalHeight * scale
  const x = (width - w) / 2
  const y = (height - h) * crop
  ctx.imageSmoothingQuality = 'high'

  if (logo && mark) {
    const logoWidth = width * logo.width
    const logoHeight = logoWidth * mark.naturalHeight / mark.naturalWidth
    ctx.drawImage(mark, width * logo.x - logoWidth / 2, height * logo.y - logoHeight / 2, logoWidth, logoHeight)
    if (mask) {
      ctx.globalCompositeOperation = 'destination-in'
      ctx.drawImage(mask, x, y, w, h)
    }
    ctx.globalCompositeOperation = 'destination-over'
  }
  ctx.drawImage(image, x, y, w, h)
  // Wallpapers are opaque, so a high-quality JPEG looks the same as PNG at a fraction of the size.
  return new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92))
}
