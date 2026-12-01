import { useEffect, useRef } from 'react'

// Adapted from Tessel Agent Landing by Kedhareswer Naidu (MIT).
type Scene = 'columns' | 'silk' | 'bloom'

const RAMP = [
  '#08090b', '#0b0c0f', '#0e1013', '#121418', '#171a1f', '#1d2026',
  '#24282e', '#2c3037', '#353a42', '#40464f', '#4d545e', '#5b636e',
  '#6a737f', '#7b8591', '#8d98a4', '#a0abb7', '#b4bec8', '#c9d1d9',
]

const clamp01 = (value: number) => Math.max(0, Math.min(1, value))

function hash2(x: number, y: number, seed: number) {
  let hash = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177)
  hash ^= hash >>> 16
  return (hash >>> 0) / 4294967296
}

function noise2(x: number, y: number, seed: number) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = x - xi
  const yf = y - yi
  const u = xf * xf * (3 - 2 * xf)
  const v = yf * yf * (3 - 2 * yf)
  const a = hash2(xi, yi, seed)
  const b = hash2(xi + 1, yi, seed)
  const c = hash2(xi, yi + 1, seed)
  const d = hash2(xi + 1, yi + 1, seed)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

function fbm(x: number, y: number, seed: number) {
  return (noise2(x, y, seed) * 0.5 + noise2(x * 2, y * 2, seed + 17) * 0.25 + noise2(x * 4, y * 4, seed + 34) * 0.125) / 0.875
}

function fieldAt(scene: Scene, x: number, y: number, time: number, width: number, height: number) {
  if (scene === 'silk') {
    const noise = fbm(x / 240 + time * 0.035, y / 240, 7)
    return clamp01(0.48 + 0.44 * Math.sin((x * 0.62 + y) / 85 + noise * 5.5 + time * 0.32) + (noise - 0.5) * 0.6)
  }
  if (scene === 'bloom') {
    const dx = x / width - 0.5
    const dy = y / height - 1.04
    const radius = Math.sqrt(dx * dx * 1.5 + dy * dy)
    const noise = fbm(x / 190 + time * 0.045, y / 190 - time * 0.035, 3)
    return clamp01(1.18 - radius * 1.2 + (noise - 0.5) * 0.6)
  }
  const noise = fbm(x / 160 + time * 0.045, y / 820 - time * 0.028, 11)
  const band = noise2(x / 58, 0.5, 5)
  const dx = x / width - 0.5
  const dy = y / height - 0.5
  const glow = Math.exp(-(dx * dx * 3.4 + dy * dy * 4.2))
  return clamp01((noise * 0.78 + band * 0.24 + glow * 0.46 - 0.26 - 0.42) * 1.55 + 0.45)
}

export function PixelMosaic({ scene = 'columns', label }: { scene?: Scene; label?: string }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!wrap || !canvas || !context) return

    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
    let reducedMotion = motionPreference.matches
    const buckets: number[][] = RAMP.map(() => [])
    const pointer = { x: -9999, y: -9999, active: false, strength: 0 }
    let width = 0
    let height = 0
    let raf = 0
    let lastFrame = 0
    let visible = false
    let running = false
    let startedAt = performance.now()
    let scrollProgress = 0

    const draw = (now: number) => {
      if (!width || !height) return
      const elapsed = reducedMotion ? 4 : (now - startedAt) / 1000
      pointer.strength += ((pointer.active ? 1 : 0) - pointer.strength) * (reducedMotion ? 1 : 0.12)
      const radius = 150 * pointer.strength
      const intro = reducedMotion ? 1 : clamp01((now - startedAt) / 1100)
      const easedIntro = 1 - (1 - intro) ** 3
      const cell = reducedMotion ? 24 : Math.max(8, 92 - easedIntro * 68 + scrollProgress * 24)

      for (const bucket of buckets) bucket.length = 0
      const cols = Math.ceil(width / cell)
      const rows = Math.ceil(height / cell)
      const offsetX = (width - cols * cell) / 2
      const offsetY = (height - rows * cell) / 2

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const x = offsetX + col * cell
          const y = offsetY + row * cell
          const centerX = x + cell / 2
          const centerY = y + cell / 2
          const dx = centerX - pointer.x
          const dy = centerY - pointer.y
          const distance = radius > 1 ? Math.sqrt(dx * dx + dy * dy) : Number.POSITIVE_INFINITY

          if (distance < radius) {
            const subdivisions = distance < radius * 0.45 ? 4 : 2
            const subCell = cell / subdivisions
            const boost = 0.16 * (1 - distance / radius) ** 2
            for (let sy = 0; sy < subdivisions; sy++) {
              for (let sx = 0; sx < subdivisions; sx++) {
                const px = x + sx * subCell
                const py = y + sy * subCell
                const value = fieldAt(scene, px + subCell / 2, py + subCell / 2, elapsed, width, height) + boost
                const index = Math.max(0, Math.min(RAMP.length - 1, Math.round(value * (RAMP.length - 1))))
                buckets[index].push(px, py, subCell)
              }
            }
            continue
          }

          const grain = (hash2(col, row, 3) - 0.5) * 0.07
          const value = fieldAt(scene, centerX, centerY, elapsed, width, height) + grain
          const index = Math.max(0, Math.min(RAMP.length - 1, Math.round(value * (RAMP.length - 1))))
          buckets[index].push(x, y, cell)
        }
      }

      for (let index = 0; index < buckets.length; index++) {
        const bucket = buckets[index]
        if (!bucket.length) continue
        context.fillStyle = RAMP[index]
        context.beginPath()
        for (let item = 0; item < bucket.length; item += 3) {
          context.rect(bucket[item], bucket[item + 1], bucket[item + 2] + 0.6, bucket[item + 2] + 0.6)
        }
        context.fill()
      }
    }

    const tick = (now: number) => {
      if (now - lastFrame >= 33) {
        draw(now)
        lastFrame = now
      }
      raf = requestAnimationFrame(tick)
    }
    const start = () => {
      if (running) return
      running = true
      raf = requestAnimationFrame(tick)
    }
    const stop = () => {
      running = false
      cancelAnimationFrame(raf)
    }
    const sync = () => {
      if (visible && !reducedMotion && !document.hidden) start()
      else stop()
      if (reducedMotion) draw(performance.now())
    }
    const resize = () => {
      const bounds = wrap.getBoundingClientRect()
      width = Math.max(1, Math.round(bounds.width))
      height = Math.max(1, Math.round(bounds.height))
      const dpr = Math.min(1.5, window.devicePixelRatio || 1)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      context.setTransform(dpr, 0, 0, dpr, 0, 0)
      draw(performance.now())
    }
    const updateScroll = () => {
      const bounds = wrap.getBoundingClientRect()
      scrollProgress = clamp01(1 - bounds.bottom / (bounds.height * 0.8))
      if (reducedMotion) draw(performance.now())
    }
    const onPointerMove = (event: PointerEvent) => {
      const bounds = wrap.getBoundingClientRect()
      pointer.x = event.clientX - bounds.left
      pointer.y = event.clientY - bounds.top
      pointer.active = event.pointerType === 'mouse' || event.pointerType === 'pen'
      if (reducedMotion) draw(performance.now())
    }
    const onPointerLeave = () => {
      pointer.active = false
      if (reducedMotion) draw(performance.now())
    }
    const onMotionChange = () => {
      reducedMotion = motionPreference.matches
      startedAt = performance.now()
      sync()
    }

    resize()
    updateScroll()
    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(wrap)
    const intersectionObserver = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting)
      sync()
    })
    intersectionObserver.observe(wrap)
    const host = wrap.parentElement
    host?.addEventListener('pointermove', onPointerMove)
    host?.addEventListener('pointerleave', onPointerLeave)
    motionPreference.addEventListener('change', onMotionChange)
    window.addEventListener('scroll', updateScroll, { passive: true })
    document.addEventListener('visibilitychange', sync)

    return () => {
      stop()
      resizeObserver.disconnect()
      intersectionObserver.disconnect()
      host?.removeEventListener('pointermove', onPointerMove)
      host?.removeEventListener('pointerleave', onPointerLeave)
      motionPreference.removeEventListener('change', onMotionChange)
      window.removeEventListener('scroll', updateScroll)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [scene])

  return (
    <div ref={wrapRef} className="lp-mosaic" aria-hidden={label ? undefined : true} role={label ? 'img' : undefined} aria-label={label}>
      <canvas ref={canvasRef} />
    </div>
  )
}
