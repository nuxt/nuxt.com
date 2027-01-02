// Leaving the gallery turns the artwork's bright pixels into snow that blows off on the wind
// while the page dims (main.css), then the next page fades in under the last flakes.
// `source` is a same-origin copy of the art with the same framing: production serves `img` from
// ipx.nuxt.com without CORS, and reading its pixels would throw.
export function playWallpaperExit(img: HTMLImageElement, transition: ViewTransition, source: HTMLImageElement = img) {
  const width = innerWidth
  const height = innerHeight
  const step = 4
  const sample = document.createElement('canvas')
  sample.width = Math.ceil(width / step)
  sample.height = Math.ceil(height / step)
  const sampleCtx = sample.getContext('2d', { willReadFrequently: true })
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!sampleCtx || !ctx) return

  // Redraw the picture as object-fit: cover places it, so particles start on the pixels people see.
  const rect = img.getBoundingClientRect()
  const scale = Math.max(rect.width / source.naturalWidth, rect.height / source.naturalHeight)
  const drawnWidth = source.naturalWidth * scale
  const drawnHeight = source.naturalHeight * scale
  const [posX = 0.5, posY = 0.5] = getComputedStyle(img).objectPosition.split(' ').map(value => Number.parseFloat(value) / 100)
  sampleCtx.drawImage(source, (rect.left + (rect.width - drawnWidth) * posX) / step, (rect.top + (rect.height - drawnHeight) * posY) / step, drawnWidth / step, drawnHeight / step)
  let data: Uint8ClampedArray
  try {
    data = sampleCtx.getImageData(0, 0, sample.width, sample.height).data
  } catch {
    return
  }

  const lights = new Float32Array(data.length / 4)
  let brightest = 0.01
  for (let i = 0; i < lights.length; i++) {
    lights[i] = 0.3 * data[i * 4]! + 0.59 * data[i * 4 + 1]! + 0.11 * data[i * 4 + 2]!
    brightest = Math.max(brightest, lights[i]!)
  }
  const particles = []
  for (let i = 0; i < data.length; i += 4) {
    // Relative to the brightest pixel, so dark pieces still give off as many flakes as bright ones.
    if (Math.random() > (lights[i / 4]! / brightest) ** 2.2) continue
    const index = i / 4
    const boost = 1.8 * 255 / brightest
    particles.push({
      x: (index % sample.width) * step + Math.random() * step,
      y: Math.floor(index / sample.width) * step + Math.random() * step,
      color: `rgb(${Math.min(255, data[i]! * boost)} ${Math.min(255, data[i + 1]! * boost)} ${Math.min(255, data[i + 2]! * boost)})`,
      size: 1 + Math.random() ** 3 * 2,
      seed: Math.random(),
      phase: Math.random() * Math.PI * 2
    })
  }
  particles.sort(() => Math.random() - 0.5).splice(5000)

  const dpr = Math.min(devicePixelRatio, 2)
  canvas.width = Math.round(width * dpr)
  canvas.height = Math.round(height * dpr)
  ctx.scale(dpr, dpr)
  canvas.className = 'pointer-events-none fixed inset-0 z-50 size-full'
  canvas.setAttribute('aria-hidden', 'true')
  canvas.style.viewTransitionName = 'wallpaper-flight'
  document.body.append(canvas)

  let start = 0
  let frame = 0
  // A Back press can cut the transition short, so it also stops the snow over the returned page.
  const stop = () => {
    cancelAnimationFrame(frame)
    canvas.remove()
  }

  const draw = (now: number) => {
    const t = start ? Math.min(1, (now - start) / 1500) : 0
    ctx.clearRect(0, 0, width, height)
    for (const p of particles) {
      // The summit goes first, then the wind works down the slopes.
      const delay = 0.05 + p.seed * 0.3 + (p.y / height) * 0.2
      const u = Math.max(0, (t - delay) / (1 - delay))
      const x = p.x + u * u * width * (0.25 + p.seed * 0.45)
      const y = p.y - u * height * (0.04 + p.seed * 0.1) + Math.sin(p.phase + u * 7) * 10 * u
      const alpha = Math.min(1, t / 0.08) * (1 - u) ** 1.4
      if (alpha <= 0.01 || x > width || y < 0) continue
      ctx.globalAlpha = alpha
      ctx.fillStyle = p.color
      ctx.fillRect(x, y, p.size, p.size)
    }
    if (t < 1) frame = requestAnimationFrame(draw)
    else stop()
  }
  frame = requestAnimationFrame(draw)

  transition.ready.then(() => {
    start = performance.now()
  }, stop)
  transition.finished.finally(stop)
}
