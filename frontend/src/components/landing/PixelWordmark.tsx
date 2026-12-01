import { useEffect, useRef } from 'react'

type Pixel = { x: number; y: number; seed: number }

export function PixelWordmark({ text }: { text: string }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!wrap || !canvas || !context) return

    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
    let reducedMotion = motionPreference.matches
    let raf = 0
    let visible = false
    let startTime = 0
    let pixels: Pixel[] = []
    let width = 0
    let height = 0
    let dpr = 1

    const resize = () => {
      const bounds = wrap.getBoundingClientRect()
      width = Math.max(1, Math.round(bounds.width))
      height = Math.max(1, Math.round(bounds.height))
      dpr = Math.min(1.5, window.devicePixelRatio || 1)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      context.setTransform(dpr, 0, 0, dpr, 0, 0)

      const mask = document.createElement('canvas')
      mask.width = width
      mask.height = height
      const maskContext = mask.getContext('2d')
      if (!maskContext) return
      const fontSize = Math.min(height * 0.78, width / (text.length * 0.66))
      maskContext.fillStyle = '#fff'
      maskContext.font = `700 ${fontSize}px "Inter Variable", Inter, sans-serif`
      maskContext.textAlign = 'center'
      maskContext.textBaseline = 'middle'
      maskContext.fillText(text, width / 2, height / 2)

      const image = maskContext.getImageData(0, 0, width, height)
      pixels = []
      const step = Math.max(6, Math.round(fontSize / 20))
      for (let y = 0; y < height; y += step) {
        for (let x = 0; x < width; x += step) {
          if (image.data[(y * width + x) * 4 + 3] > 100) {
            const seed = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453
            pixels.push({ x, y, seed: seed - Math.floor(seed) })
          }
        }
      }
      if (visible) start()
      else draw(1)
    }

    const draw = (progress: number) => {
      context.clearRect(0, 0, width, height)
      const ease = 1 - (1 - Math.min(1, progress)) ** 3
      const size = Math.max(2, Math.min(6, width / 135))
      for (const pixel of pixels) {
        const angle = pixel.seed * Math.PI * 2
        const scatter = (1 - ease) * Math.min(width, height) * 0.45
        const x = pixel.x + Math.cos(angle) * scatter
        const y = pixel.y + Math.sin(angle) * scatter - (1 - ease) * height * 0.3
        context.globalAlpha = 0.38 + ease * 0.62
        context.fillStyle = pixel.seed > 0.82 ? '#d9e0e6' : '#f7f8f9'
        context.fillRect(x, y, size, size)
      }
      context.globalAlpha = 1
    }

    const tick = (now: number) => {
      const progress = reducedMotion ? 1 : (now - startTime) / 1200
      draw(progress)
      if (progress < 1) raf = requestAnimationFrame(tick)
    }
    const start = () => {
      cancelAnimationFrame(raf)
      startTime = reducedMotion ? 0 : performance.now()
      if (reducedMotion) draw(1)
      else raf = requestAnimationFrame(tick)
    }
    const onMotionChange = () => {
      reducedMotion = motionPreference.matches
      if (visible) start()
      else if (reducedMotion) draw(1)
    }

    resize()
    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(wrap)
    const intersectionObserver = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting)
      if (visible) start()
      else cancelAnimationFrame(raf)
    })
    intersectionObserver.observe(wrap)
    motionPreference.addEventListener('change', onMotionChange)

    return () => {
      cancelAnimationFrame(raf)
      resizeObserver.disconnect()
      intersectionObserver.disconnect()
      motionPreference.removeEventListener('change', onMotionChange)
    }
  }, [text])

  return <div ref={wrapRef} className="lp-wordmark" role="img" aria-label={text}><canvas ref={canvasRef} aria-hidden="true" /></div>
}
