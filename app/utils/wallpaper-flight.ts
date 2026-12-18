// Keep the same particles alive while the footer unmounts and the gallery takes its place.
export function createWallpaperFlight(anchor: HTMLElement) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  canvas.className = 'pointer-events-none fixed inset-0 z-50 size-full'
  canvas.setAttribute('aria-hidden', 'true')
  document.body.append(canvas)

  const particles = Array.from({ length: 2800 }, () => {
    const x = Math.random() * 2 - 1
    const depth = 0.35 + Math.random() * 1.3
    const scatter = Math.random() ** 4
    return {
      x, depth,
      phase: Math.random() * Math.PI * 2,
      height: (Math.random() - 0.5) * (5 + 135 * scatter),
      radius: 0.55 + Math.random() ** 4 * 1.15,
      opacity: (1 - x * x) ** 2 * (0.24 + 0.7 * Math.random()),
      color: Math.random() < 0.8 ? '#00dc82' : '#a1ffda'
    }
  })

  let frame = 0
  let start = 0
  let origin = anchor.getBoundingClientRect()
  const entered = performance.now()

  function stop() {
    cancelAnimationFrame(frame)
    canvas.remove()
  }

  const draw = (now: number) => {
    if (anchor.isConnected) origin = anchor.getBoundingClientRect()
    const width = innerWidth
    const height = innerHeight
    const dpr = Math.min(devicePixelRatio, 2)
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.scale(dpr, dpr)
      ctx.lineCap = 'round'
    }
    const t = start ? Math.min(1, Math.max(0, now - start) / 1500) : 0
    const travel = 1.8 * t ** 1.6
    const bloom = 1 - Math.exp(-Math.max(0, now - entered) / 185)
    const cx = origin.left + origin.width / 2
    const cy = origin.top + origin.height / 2
    const spread = Math.min(390, width * 0.61) * (0.2 + 0.8 * bloom)
    const seconds = now / 1000
    ctx.clearRect(0, 0, width, height)

    for (const p of particles) {
      // Perspective: the closest flakes pass the camera first. The wake widens as the ridge breaks up.
      const z = p.depth - travel
      if (z < 0.02) continue
      const scale = p.depth / z
      const wind = Math.sin(p.phase + seconds / p.depth)
      const gust = Math.sin(p.x * 12 - seconds * 1.7 + p.depth)
      const x = p.x * spread + wind * (8 + Math.abs(p.height)) + gust * 12
      const peak = Math.max(0, 1 - Math.abs(Math.abs(p.x) - 0.24) * 4.5)
      const y = (p.height + gust * 9 - peak * (46 - 18 * p.depth)) * bloom + 5 * wind
      const dx = x * scale * (1 + travel * 2)
      const dy = (y + travel * 115 * Math.cos(p.phase)) * scale * (1 + travel * 3)
      const px = cx + dx
      const py = cy + dy + (height / 2 - cy) * t
      if (px < 0 || px > width || py < 0 || py > height) continue

      const clearCenter = Math.min(1, (x * x + y * y) / 1250 + 3 * t)
      const radius = p.radius * Math.min(3, scale) * (1 + t)
      ctx.globalAlpha = bloom * p.opacity * clearCenter * (1 - t ** 3)
      if (t > 0) {
        const trail = Math.min(0.2, t * 0.055 * scale)
        ctx.strokeStyle = p.color
        ctx.lineWidth = radius
        ctx.beginPath()
        ctx.moveTo(px, py)
        ctx.lineTo(px - dx * trail, py - dy * trail)
        ctx.stroke()
      } else {
        ctx.fillStyle = p.color
        ctx.fillRect(px, py, radius, radius)
      }
    }
    if (t < 1) frame = requestAnimationFrame(draw)
  }

  frame = requestAnimationFrame(draw)
  return {
    fade() {
      cancelAnimationFrame(frame)
      canvas.animate({ opacity: [1, 0] }, { duration: 360, easing: 'ease-out' }).finished.then(stop, stop)
    },
    fly(transition: ViewTransition) {
      canvas.style.viewTransitionName = 'wallpaper-flight'
      transition.ready.then(() => {
        start = performance.now()
      }, stop)
      transition.finished.then(stop, stop)
    }
  }
}
