import { Maximize2, Minus, Plus, RotateCcw } from 'lucide-react'
import {
  forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState,
} from 'react'
import type { NetworkColorBy, NetworkSizeBy } from '../../stores/graph'
import { useUi } from '../../stores/ui'
import { formatNumber, languageColor, moduleColor } from '../../utils/format'
import { runForceLayout, stepForceGraph, type ForceGraph, type ForceNode } from './forceLayout'
import type { View } from './view'

export interface NetworkCanvasHandle {
  zoomIn: () => void
  zoomOut: () => void
  zoomTo100: () => void
  fitView: () => void
  exportPng: (filename: string) => void
  exportSvg: (filename: string) => void
}

interface NetworkCanvasProps {
  view: View
  selectedId: string | null
  highlightConnected: boolean
  colorBy: NetworkColorBy
  sizeBy: NetworkSizeBy
  onSelect: (id: string | null) => void
  onDoubleClickNode: (id: string) => void
}

interface ThemeColors {
  bg: string
  panel: string
  fg: string
  muted: string
  line: string
  accent: string
  teal: string
  bad: string
  warn: string
}

function readThemeColors(): ThemeColors {
  const s = getComputedStyle(document.documentElement)
  const rgb = (name: string, fallback: string) => {
    const v = s.getPropertyValue(name).trim()
    return v ? `rgb(${v.split(/\s+/).join(', ')})` : fallback
  }
  return {
    bg: rgb('--bg', '#09090b'),
    panel: rgb('--panel', '#101014'),
    fg: rgb('--fg', '#f4f4f6'),
    muted: rgb('--muted', '#8e8e99'),
    line: rgb('--line', '#26262d'),
    accent: rgb('--accent', '#818cf8'),
    teal: rgb('--teal', '#2dd4bf'),
    bad: rgb('--bad', '#f87171'),
    warn: rgb('--warn', '#fbbf24'),
  }
}

function nodeFillColor(node: ForceNode, colorBy: NetworkColorBy): string {
  if (colorBy === 'module') {
    const key = node.viewNode.module || node.cluster
    return moduleColor(key)
  }
  if (node.viewNode.kind === 'group') {
    return node.viewNode.language ? languageColor(node.viewNode.language) : moduleColor(node.viewNode.path)
  }
  return languageColor(node.viewNode.language)
}

function downloadBlobUrl(url: string, filename: string, revoke = false) {
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  if (revoke) setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const NetworkCanvas = forwardRef<NetworkCanvasHandle, NetworkCanvasProps>(function NetworkCanvas(
  { view, selectedId, highlightConnected, colorBy, sizeBy, onSelect, onDoubleClickNode },
  ref,
) {
  const theme = useUi((s) => s.theme)
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ width: 900, height: 600 })
  const [hovered, setHovered] = useState<{ node: ForceNode; clientX: number; clientY: number } | null>(null)
  const [zoomDisplay, setZoomDisplay] = useState(100)

  const graphRef = useRef<ForceGraph>({ nodes: [], links: [], indexById: new Map() })
  const camRef = useRef({ x: 0, y: 0, zoom: 1 })
  const colorsRef = useRef<ThemeColors>(readThemeColors())
  const drawRef = useRef<() => void>(() => {})
  const animRef = useRef<number | null>(null)
  const camAnimRef = useRef<number | null>(null)
  const alphaRef = useRef(0)
  const focusBlendRef = useRef(0)
  const dragRef = useRef<{
    kind: 'pan' | 'node'
    startX: number
    startY: number
    camX: number
    camY: number
    nodeIdx: number | null
    moved: boolean
  } | null>(null)
  const hoveredIdRef = useRef<string | null>(null)

  const neighborsByNode = useMemo(() => {
    const map = new Map<string, Set<string>>()
    for (const n of view.nodes) map.set(n.id, new Set([n.id]))
    for (const e of view.edges) {
      map.get(e.source)?.add(e.target)
      map.get(e.target)?.add(e.source)
    }
    return map
  }, [view])

  useEffect(() => {
    colorsRef.current = readThemeColors()
  }, [theme])

  // ResizeObserver for crisp HiDPI sizing
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const update = () => {
      const rect = el.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: Math.floor(rect.width), height: Math.floor(rect.height) })
      }
    }
    update()
    const obs = new ResizeObserver(update)
    obs.observe(el)
    return () => obs.disconnect()
  }, [])

  const animateCameraTo = useCallback((target: { x: number; y: number; zoom: number }, duration = 220) => {
    if (camAnimRef.current !== null) cancelAnimationFrame(camAnimRef.current)
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduced || duration <= 0) {
      camRef.current = target
      setZoomDisplay(Math.round(target.zoom * 100))
      drawRef.current()
      return
    }
    const start = { ...camRef.current }
    const t0 = performance.now()
    const step = (now: number) => {
      const raw = Math.min(1, (now - t0) / duration)
      const ease = 1 - Math.pow(1 - raw, 3)
      camRef.current = {
        x: start.x + (target.x - start.x) * ease,
        y: start.y + (target.y - start.y) * ease,
        zoom: start.zoom + (target.zoom - start.zoom) * ease,
      }
      setZoomDisplay(Math.round(camRef.current.zoom * 100))
      drawRef.current()
      if (raw < 1) camAnimRef.current = requestAnimationFrame(step)
      else camAnimRef.current = null
    }
    camAnimRef.current = requestAnimationFrame(step)
  }, [])

  const fitCamera = useCallback((w = size.width, h = size.height, animate = false) => {
    const nodes = graphRef.current.nodes
    if (nodes.length === 0 || w <= 0 || h <= 0) {
      camRef.current = { x: 0, y: 0, zoom: 1 }
      setZoomDisplay(100)
      return
    }
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const n of nodes) {
      minX = Math.min(minX, n.x - n.radius - 28)
      minY = Math.min(minY, n.y - n.radius - 20)
      maxX = Math.max(maxX, n.x + n.radius + 28)
      maxY = Math.max(maxY, n.y + n.radius + 20)
    }
    const bw = Math.max(80, maxX - minX)
    const bh = Math.max(80, maxY - minY)
    const pad = 0.88
    const zoom = Math.min(1.35, Math.max(0.28, Math.min((w * pad) / bw, (h * pad) / bh)))
    const target = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, zoom }
    if (animate) animateCameraTo(target)
    else {
      camRef.current = target
      setZoomDisplay(Math.round(zoom * 100))
    }
  }, [size.width, size.height, animateCameraTo])

  const draw = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = window.devicePixelRatio || 1
    const targetW = Math.max(1, Math.floor(size.width * dpr))
    const targetH = Math.max(1, Math.floor(size.height * dpr))
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW
      canvas.height = targetH
    }

    const c = colorsRef.current
    const cam = camRef.current
    const graph = graphRef.current

    ctx.save()
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    // Background fill
    ctx.fillStyle = c.bg
    ctx.fillRect(0, 0, size.width, size.height)

    // Subtle dot matrix grid aligned to world space
    const gridStep = 28 * cam.zoom
    if (gridStep >= 10) {
      ctx.fillStyle = c.line
      ctx.globalAlpha = 0.45
      const ox = ((size.width / 2 - cam.x * cam.zoom) % gridStep + gridStep) % gridStep
      const oy = ((size.height / 2 - cam.y * cam.zoom) % gridStep + gridStep) % gridStep
      for (let gx = ox; gx < size.width; gx += gridStep) {
        for (let gy = oy; gy < size.height; gy += gridStep) {
          ctx.fillRect(gx - 0.5, gy - 0.5, 1.2, 1.2)
        }
      }
      ctx.globalAlpha = 1
    }

    // World transform
    ctx.translate(size.width / 2, size.height / 2)
    ctx.scale(cam.zoom, cam.zoom)
    ctx.translate(-cam.x, -cam.y)

    const activeFocusId = hoveredIdRef.current ?? selectedId
    const dimming = highlightConnected && activeFocusId !== null
    const blend = dimming ? Math.max(0.1, focusBlendRef.current) : 0
    const focusNeighbors = activeFocusId ? neighborsByNode.get(activeFocusId) : undefined

    // 1. Draw Edges
    for (const link of graph.links) {
      const a = graph.nodes[link.sourceIdx]
      const b = graph.nodes[link.targetIdx]
      const connected = !dimming || a.id === activeFocusId || b.id === activeFocusId

      ctx.save()
      if (link.cyclic) ctx.strokeStyle = c.bad
      else if (link.kind === 'inferred') ctx.strokeStyle = c.warn
      else if (connected && dimming) ctx.strokeStyle = c.accent
      else ctx.strokeStyle = c.muted

      ctx.globalAlpha = connected ? (dimming ? 0.24 + 0.61 * blend : 0.24) : 0.24 - 0.2 * blend
      ctx.lineWidth = (connected && dimming ? 1.55 : Math.min(1.6, 0.75 + Math.log2(link.weight + 1) * 0.25)) / Math.max(0.6, Math.sqrt(cam.zoom))
      if (link.kind === 'inferred') ctx.setLineDash([4 / cam.zoom, 3 / cam.zoom])

      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.stroke()

      // Directional arrowhead for highlighted edges or high zoom
      if ((connected && dimming) || cam.zoom > 0.9) {
        const angle = Math.atan2(b.y - a.y, b.x - a.x)
        const tipDist = b.radius + 2.5
        const tx = b.x - Math.cos(angle) * tipDist
        const ty = b.y - Math.sin(angle) * tipDist
        const headLen = Math.max(4.5, 6 / Math.sqrt(cam.zoom))
        ctx.setLineDash([])
        ctx.fillStyle = ctx.strokeStyle
        ctx.beginPath()
        ctx.moveTo(tx, ty)
        ctx.lineTo(tx - headLen * Math.cos(angle - Math.PI / 6), ty - headLen * Math.sin(angle - Math.PI / 6))
        ctx.lineTo(tx - headLen * Math.cos(angle + Math.PI / 6), ty - headLen * Math.sin(angle + Math.PI / 6))
        ctx.closePath()
        ctx.fill()
      }
      ctx.restore()
    }

    // 2. Draw Nodes
    for (const n of graph.nodes) {
      const isSelected = n.id === selectedId
      const isHovered = n.id === hoveredIdRef.current
      const isNeighbor = focusNeighbors?.has(n.id) ?? false
      const dimmed = dimming && !isNeighbor
      const fill = nodeFillColor(n, colorBy)

      ctx.save()
      ctx.globalAlpha = dimmed ? 1 - 0.86 * blend : 1

      // Outer selection / hover halo
      if (isSelected || isHovered) {
        ctx.beginPath()
        ctx.arc(n.x, n.y, n.radius + 4 / Math.sqrt(cam.zoom), 0, Math.PI * 2)
        ctx.fillStyle = isSelected ? c.accent : c.fg
        ctx.globalAlpha = isSelected ? 0.24 : 0.16
        ctx.fill()
        ctx.globalAlpha = 1
      }

      // Node circle
      ctx.beginPath()
      ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2)
      ctx.fillStyle = fill
      ctx.fill()

      // Group ring or selected border
      if (n.viewNode.kind === 'group') {
        ctx.lineWidth = 1.6 / Math.sqrt(cam.zoom)
        ctx.strokeStyle = c.fg
        ctx.globalAlpha = dimmed ? 0.15 : 0.75
        ctx.stroke()
      } else if (isSelected || isHovered) {
        ctx.lineWidth = 1.8 / Math.sqrt(cam.zoom)
        ctx.strokeStyle = c.fg
        ctx.stroke()
      }

      ctx.restore()
    }

    // 3. Zoom-aware collision-free labels
    const labelCandidates = [...graph.nodes].sort((a, b) => {
      const aPri = (a.id === selectedId ? 10000 : 0) + (a.id === hoveredIdRef.current ? 9000 : 0) + (focusNeighbors?.has(a.id) ? 1000 : 0) + a.degree * 10 + a.radius
      const bPri = (b.id === selectedId ? 10000 : 0) + (b.id === hoveredIdRef.current ? 9000 : 0) + (focusNeighbors?.has(b.id) ? 1000 : 0) + b.degree * 10 + b.radius
      return bPri - aPri
    })

    const placedBoxes: { x1: number; y1: number; x2: number; y2: number }[] = []
    const fontSize = Math.max(9.5, Math.min(12.5, 11 / Math.pow(cam.zoom, 0.35)))
    ctx.font = `500 ${fontSize}px "Inter Variable", system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'

    const maxLabels = cam.zoom < 0.45 ? 18 : cam.zoom < 0.75 ? 45 : cam.zoom < 1.1 ? 110 : 260
    let drawnLabels = 0

    for (const n of labelCandidates) {
      const isKey = n.id === selectedId || n.id === hoveredIdRef.current || (dimming && (focusNeighbors?.has(n.id) ?? false))
      if (!isKey) {
        if (dimming) continue
        if (drawnLabels >= maxLabels) continue
        if (cam.zoom < 0.5 && n.degree < 3 && n.viewNode.kind !== 'group') continue
        if (cam.zoom < 0.72 && n.degree < 1 && n.viewNode.kind !== 'group') continue
      }

      const text = n.viewNode.label
      const metrics = ctx.measureText(text)
      const padX = 4 / cam.zoom
      const padY = 2 / cam.zoom
      const textW = metrics.width
      const textH = fontSize
      const lx = n.x
      const ly = n.y + n.radius + 4 / cam.zoom
      const box = { x1: lx - textW / 2 - padX, y1: ly - padY, x2: lx + textW / 2 + padX, y2: ly + textH + padY }

      // Screen-space culling
      const sx = (lx - cam.x) * cam.zoom + size.width / 2
      const sy = (ly - cam.y) * cam.zoom + size.height / 2
      if (sx < -80 || sx > size.width + 80 || sy < -40 || sy > size.height + 40) continue

      if (!isKey) {
        const collides = placedBoxes.some((b) => !(box.x2 < b.x1 || box.x1 > b.x2 || box.y2 < b.y1 || box.y1 > b.y2))
        if (collides) continue
      }

      placedBoxes.push(box)
      drawnLabels += 1

      ctx.save()
      ctx.globalAlpha = isKey ? 0.96 : 0.88
      ctx.fillStyle = c.bg
      ctx.beginPath()
      ctx.roundRect(box.x1, box.y1, box.x2 - box.x1, box.y2 - box.y1, 3 / cam.zoom)
      ctx.fill()

      ctx.fillStyle = isKey ? c.fg : c.muted
      ctx.globalAlpha = 1
      ctx.fillText(text, lx, ly)
      ctx.restore()
    }

    ctx.restore()
  }, [size.width, size.height, selectedId, highlightConnected, colorBy, neighborsByNode])

  useEffect(() => {
    drawRef.current = draw
  }, [draw])

  // Build initial force layout when view or sizeBy changes
  useEffect(() => {
    const graph = runForceLayout(view, sizeBy, view.nodes.length > 250 ? 90 : 120)
    graphRef.current = graph
    fitCamera(size.width, size.height)
    draw()
  }, [view, sizeBy]) // eslint-disable-line react-hooks/exhaustive-deps

  // Smoothly animate highlight focus blend on hover/select changes
  useEffect(() => {
    const active = highlightConnected && (hoveredIdRef.current !== null || selectedId !== null)
    const target = active ? 1 : 0
    if (Math.abs(focusBlendRef.current - target) < 0.01) {
      focusBlendRef.current = target
      draw()
      return
    }
    let frame: number
    const tick = () => {
      focusBlendRef.current += (target - focusBlendRef.current) * 0.28
      if (Math.abs(focusBlendRef.current - target) < 0.02) {
        focusBlendRef.current = target
        draw()
        return
      }
      draw()
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [draw, theme, selectedId, highlightConnected, hovered?.node.id])

  // Interactive physics animation loop (runs when dragging or settling)
  const startSimulation = useCallback((initialAlpha = 0.35) => {
    alphaRef.current = Math.max(alphaRef.current, initialAlpha)
    if (animRef.current !== null) return
    const tick = () => {
      const pinned = dragRef.current?.kind === 'node' ? dragRef.current.nodeIdx : null
      const energy = stepForceGraph(graphRef.current, alphaRef.current, pinned)
      alphaRef.current *= 0.94
      draw()
      if ((alphaRef.current > 0.02 && energy > 0.004) || pinned !== null) {
        animRef.current = requestAnimationFrame(tick)
      } else {
        animRef.current = null
      }
    }
    animRef.current = requestAnimationFrame(tick)
  }, [draw])

  useEffect(() => {
    return () => {
      if (animRef.current !== null) cancelAnimationFrame(animRef.current)
      if (camAnimRef.current !== null) cancelAnimationFrame(camAnimRef.current)
    }
  }, [])

  const screenToWorld = useCallback((clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    const sx = clientX - rect.left
    const sy = clientY - rect.top
    const cam = camRef.current
    return {
      x: (sx - size.width / 2) / cam.zoom + cam.x,
      y: (sy - size.height / 2) / cam.zoom + cam.y,
    }
  }, [size.width, size.height])

  const hitTestNode = useCallback((wx: number, wy: number): { node: ForceNode; index: number } | null => {
    const nodes = graphRef.current.nodes
    const hitPad = 5 / Math.max(0.5, camRef.current.zoom)
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i]
      const dx = wx - n.x
      const dy = wy - n.y
      const r = n.radius + hitPad
      if (dx * dx + dy * dy <= r * r) return { node: n, index: i }
    }
    return null
  }, [])

  const zoomAt = useCallback((factor: number, clientX?: number, clientY?: number) => {
    const cam = camRef.current
    const nextZoom = Math.min(4, Math.max(0.15, cam.zoom * factor))
    if (clientX !== undefined && clientY !== undefined && canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect()
      const sx = clientX - rect.left - size.width / 2
      const sy = clientY - rect.top - size.height / 2
      const wx = sx / cam.zoom + cam.x
      const wy = sy / cam.zoom + cam.y
      cam.x = wx - sx / nextZoom
      cam.y = wy - sy / nextZoom
    }
    cam.zoom = nextZoom
    setZoomDisplay(Math.round(nextZoom * 100))
    draw()
  }, [size.width, size.height, draw])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault()
      zoomAt(event.deltaY < 0 ? 1.12 : 0.89, event.clientX, event.clientY)
    }
    canvas.addEventListener('wheel', handleWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', handleWheel)
  }, [zoomAt])

  useImperativeHandle(ref, () => ({
    zoomIn: () => zoomAt(1.25),
    zoomOut: () => zoomAt(0.8),
    zoomTo100: () => {
      camRef.current.zoom = 1
      setZoomDisplay(100)
      draw()
    },
    fitView: () => {
      fitCamera(size.width, size.height, true)
    },
    exportPng: (filename: string) => {
      const canvas = canvasRef.current
      if (!canvas) return
      downloadBlobUrl(canvas.toDataURL('image/png'), filename)
    },
    exportSvg: (filename: string) => {
      const graph = graphRef.current
      if (graph.nodes.length === 0) return
      const c = colorsRef.current
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
      for (const n of graph.nodes) {
        minX = Math.min(minX, n.x - n.radius - 60)
        minY = Math.min(minY, n.y - n.radius - 30)
        maxX = Math.max(maxX, n.x + n.radius + 60)
        maxY = Math.max(maxY, n.y + n.radius + 30)
      }
      const w = Math.max(400, Math.round(maxX - minX))
      const h = Math.max(300, Math.round(maxY - minY))
      const esc = (str: string) => str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
      const edgeSvg = graph.links.map((l) => {
        const a = graph.nodes[l.sourceIdx]
        const b = graph.nodes[l.targetIdx]
        const stroke = l.cyclic ? c.bad : l.kind === 'inferred' ? c.warn : c.muted
        const dash = l.kind === 'inferred' ? ' stroke-dasharray="4 3"' : ''
        return `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="${stroke}" stroke-opacity="0.45" stroke-width="1.2"${dash} />`
      }).join('')
      const nodeSvg = graph.nodes.map((n) => {
        const fill = nodeFillColor(n, colorBy)
        return `<g><circle cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="${n.radius.toFixed(1)}" fill="${fill}" />`
          + (n.degree >= 2 || n.viewNode.kind === 'group'
            ? `<text x="${n.x.toFixed(1)}" y="${(n.y + n.radius + 11).toFixed(1)}" text-anchor="middle" font-size="10" font-family="Inter, system-ui, sans-serif" fill="${c.muted}">${esc(n.viewNode.label)}</text>`
            : '')
          + '</g>'
      }).join('')
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX.toFixed(1)} ${minY.toFixed(1)} ${w} ${h}" width="${w}" height="${h}"><rect x="${minX.toFixed(1)}" y="${minY.toFixed(1)}" width="${w}" height="${h}" fill="${c.bg}"/>${edgeSvg}${nodeSvg}</svg>`
      const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }))
      downloadBlobUrl(url, filename, true)
    },
  }), [zoomAt, fitCamera, draw, colorBy])

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const world = screenToWorld(e.clientX, e.clientY)
    const hit = hitTestNode(world.x, world.y)
    dragRef.current = {
      kind: hit ? 'node' : 'pan',
      startX: e.clientX,
      startY: e.clientY,
      camX: camRef.current.x,
      camY: camRef.current.y,
      nodeIdx: hit ? hit.index : null,
      moved: false,
    }
    if (hit) startSimulation(0.25)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current
    if (drag) {
      const dx = e.clientX - drag.startX
      const dy = e.clientY - drag.startY
      if (Math.hypot(dx, dy) > 3) drag.moved = true

      if (drag.kind === 'pan') {
        camRef.current.x = drag.camX - dx / camRef.current.zoom
        camRef.current.y = drag.camY - dy / camRef.current.zoom
        draw()
      } else if (drag.kind === 'node' && drag.nodeIdx !== null) {
        const world = screenToWorld(e.clientX, e.clientY)
        const n = graphRef.current.nodes[drag.nodeIdx]
        n.x = world.x
        n.y = world.y
        alphaRef.current = Math.max(alphaRef.current, 0.25)
        draw()
      }
      return
    }

    const world = screenToWorld(e.clientX, e.clientY)
    const hit = hitTestNode(world.x, world.y)
    const nextHoverId = hit ? hit.node.id : null
    if (hoveredIdRef.current !== nextHoverId) {
      hoveredIdRef.current = nextHoverId
      draw()
    }
    setHovered(hit ? { node: hit.node, clientX: e.clientX, clientY: e.clientY } : null)
  }

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current
    dragRef.current = null
    if (!drag) return
    if (!drag.moved) {
      const world = screenToWorld(e.clientX, e.clientY)
      const hit = hitTestNode(world.x, world.y)
      onSelect(hit ? hit.node.id : null)
    } else if (drag.kind === 'node') {
      startSimulation(0.18)
    }
  }

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const world = screenToWorld(e.clientX, e.clientY)
    const hit = hitTestNode(world.x, world.y)
    if (hit) onDoubleClickNode(hit.node.id)
  }

  return (
    <div ref={containerRef} className="relative h-full w-full select-none overflow-hidden bg-bg">
      <canvas
        ref={canvasRef}
        className={`block h-full w-full ${hovered ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          if (hoveredIdRef.current !== null) {
            hoveredIdRef.current = null
            draw()
          }
          setHovered(null)
        }}
        onDoubleClick={handleDoubleClick}
        aria-label="Interactive force-directed dependency network"
      />

      {/* Hover tooltip */}
      {hovered && !dragRef.current && (
        <div
          className="card pointer-events-none fixed z-50 max-w-xs px-3 py-2 text-xs shadow-2xl"
          style={{
            left: Math.min(hovered.clientX + 14, window.innerWidth - 260),
            top: Math.min(hovered.clientY + 14, window.innerHeight - 130),
          }}
        >
          <div className="flex items-center gap-1.5 font-semibold text-fg">
            <span className="h-2 w-2 rounded-full" style={{ background: nodeFillColor(hovered.node, colorBy) }} />
            <span className="truncate">{hovered.node.viewNode.label}</span>
          </div>
          <div className="mt-0.5 truncate font-mono text-[10px] text-muted">{hovered.node.viewNode.path}</div>
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted">
            {hovered.node.viewNode.kind === 'group' ? (
              <span>{hovered.node.viewNode.files} files</span>
            ) : (
              <span>{hovered.node.viewNode.language ?? 'Text'}</span>
            )}
            <span>{formatNumber(hovered.node.loc)} LOC</span>
            <span>{hovered.node.viewNode.in_degree} in · {hovered.node.viewNode.out_degree} out</span>
          </div>
        </div>
      )}

      {/* Floating obsidian-style zoom & fit controls */}
      <div className="card absolute bottom-3 right-3 flex items-center divide-x divide-line shadow-lg">
        <button type="button" onClick={() => zoomAt(0.8)} className="p-1.5 text-muted hover:bg-raised hover:text-fg" aria-label="Zoom out" title="Zoom out">
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => animateCameraTo({ ...camRef.current, zoom: 1 })}
          className="px-2 py-1 font-mono text-[11px] tabular-nums text-muted hover:bg-raised hover:text-fg"
          title="Reset zoom to 100%"
        >
          {zoomDisplay}%
        </button>
        <button type="button" onClick={() => zoomAt(1.25)} className="p-1.5 text-muted hover:bg-raised hover:text-fg" aria-label="Zoom in" title="Zoom in">
          <Plus className="h-3.5 w-3.5" />
        </button>
        <button type="button" onClick={() => fitCamera(size.width, size.height, true)} className="p-1.5 text-muted hover:bg-raised hover:text-fg" aria-label="Fit network" title="Fit to canvas">
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            graphRef.current = runForceLayout(view, sizeBy, 120)
            fitCamera()
            draw()
          }}
          className="p-1.5 text-muted hover:bg-raised hover:text-fg"
          aria-label="Re-run simulation"
          title="Re-settle layout"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Subtle interaction hint */}
      <div className="pointer-events-none absolute bottom-3 left-3 hidden rounded-md border border-line/80 bg-panel/90 px-2.5 py-1 text-[11px] text-muted sm:block">
        Drag nodes to rearrange · Scroll to zoom · Click to inspect · Double-click to focus
      </div>
    </div>
  )
})
