import { Maximize2, Minus, Plus, RotateCcw } from 'lucide-react'
import {
  forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState,
} from 'react'
import type { NetworkColorBy, NetworkSizeBy } from '../../stores/graph'
import { useUi } from '../../stores/ui'
import { formatNumber, languageColor, moduleColor } from '../../utils/format'
import { forceGraphBounds, runForceLayout, stepForceGraph, type ForceGraph, type ForceNode } from './forceLayout'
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
  showLegend?: boolean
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

interface Star {
  x: number
  y: number
  radius: number
  opacity: number
}

function noise(seed: number): number {
  const value = Math.sin(seed * 127.1 + 78.233) * 43758.5453123
  return value - Math.floor(value)
}

function makeStarField(width: number, height: number): Star[] {
  const count = Math.max(32, Math.min(140, Math.round(width * height / 11000)))
  return Array.from({ length: count }, (_, index) => ({
    x: noise(index + 11) * width,
    y: noise(index + 101) * height,
    radius: 0.35 + noise(index + 211) * 0.5,
    opacity: 0.06 + noise(index + 307) * 0.11,
  }))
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

function nodeFillColor(node: ForceNode, colorBy: NetworkColorBy, colors: ThemeColors): string {
  if (colorBy === 'monochrome') return colors.fg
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
  { view, selectedId, highlightConnected, colorBy, sizeBy, onSelect, onDoubleClickNode, showLegend = false },
  ref,
) {
  const theme = useUi((s) => s.theme)
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ width: 900, height: 600 })
  const stars = useMemo(() => makeStarField(size.width, size.height), [size.width, size.height])
  const layoutOrientation = size.height > size.width * 1.1 ? 'vertical' : 'horizontal'
  const [hovered, setHovered] = useState<{ node: ForceNode; clientX: number; clientY: number } | null>(null)
  const [zoomDisplay, setZoomDisplay] = useState(100)

  const graphRef = useRef<ForceGraph>({
    nodes: [], links: [], clusters: [], clusterLinks: [], indexById: new Map(),
    isolatedCenter: null, isolatedRadius: 0,
  })
  const camRef = useRef({ x: 0, y: 0, zoom: 1 })
  const colorsRef = useRef<ThemeColors>(readThemeColors())
  const drawRef = useRef<() => void>(() => {})
  const animRef = useRef<number | null>(null)
  const camAnimRef = useRef<number | null>(null)
  const cameraInteractedRef = useRef(false)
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
    drawRef.current()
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
    const bounds = forceGraphBounds(graphRef.current)
    if (!bounds || w <= 0 || h <= 0) {
      camRef.current = { x: 0, y: 0, zoom: 1 }
      setZoomDisplay(100)
      return
    }
    const bw = Math.max(80, bounds.maxX - bounds.minX)
    const bh = Math.max(80, bounds.maxY - bounds.minY)
    const pad = 0.9
    const zoom = Math.min(2.6, Math.max(0.15, Math.min((w * pad) / bw, (h * pad) / bh)))
    const target = { x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2, zoom }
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

    // Fixed screen-space particles keep the canvas atmospheric while the graph moves.
    ctx.fillStyle = c.fg
    for (const star of stars) {
      ctx.globalAlpha = star.opacity
      ctx.beginPath()
      ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1

    // World transform
    ctx.translate(size.width / 2, size.height / 2)
    ctx.scale(cam.zoom, cam.zoom)
    ctx.translate(-cam.x, -cam.y)

    const activeFocusId = hoveredIdRef.current ?? selectedId
    const dimming = highlightConnected && activeFocusId !== null
    const blend = dimming ? Math.max(0.1, focusBlendRef.current) : 0
    const focusNeighbors = activeFocusId ? neighborsByNode.get(activeFocusId) : undefined
    const averageDegree = graph.nodes.length
      ? graph.nodes.reduce((sum, node) => sum + node.degree, 0) / graph.nodes.length
      : 0
    const haloThreshold = Math.max(5, averageDegree * 1.8)

    // 1. Draw Edges
    for (const link of graph.links) {
      const a = graph.nodes[link.sourceIdx]
      const b = graph.nodes[link.targetIdx]
      const connected = !dimming || a.id === activeFocusId || b.id === activeFocusId

      ctx.save()
      if (link.cyclic) ctx.strokeStyle = c.fg
      else if (link.kind === 'inferred') ctx.strokeStyle = c.muted
      else if (connected && dimming) ctx.strokeStyle = c.fg
      else ctx.strokeStyle = c.fg

      ctx.globalAlpha = dimming
        ? connected ? 0.46 + 0.3 * blend : 0.035
        : link.cyclic ? 0.3 : link.kind === 'inferred' ? 0.075 : 0.16
      ctx.lineWidth = (link.cyclic ? 1.05 : 0.72) / Math.max(0.15, cam.zoom)
      if (link.kind === 'inferred') ctx.setLineDash([4 / cam.zoom, 3 / cam.zoom])

      const dx = b.x - a.x
      const dy = b.y - a.y
      const distance = Math.hypot(dx, dy) || 1
      const direction = a.id < b.id ? 1 : -1
      const curveScale = a.clusterIndex === b.clusterIndex ? 0.14 : 0.1
      const curve = Math.min(54, distance * curveScale) * direction
      const controlX = (a.x + b.x) / 2 - (dy / distance) * curve
      const controlY = (a.y + b.y) / 2 + (dx / distance) * curve
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.quadraticCurveTo(controlX, controlY, b.x, b.y)
      ctx.stroke()

      // Directional arrowhead for highlighted edges or high zoom
      if ((connected && dimming) || cam.zoom > 2.2) {
        const angle = Math.atan2(b.y - controlY, b.x - controlX)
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
      const fill = nodeFillColor(n, colorBy, c)

      ctx.save()
      ctx.globalAlpha = dimmed ? 1 - 0.86 * blend : 1

      // Soft halos emphasize highly connected, hovered, and selected nodes.
      if (isSelected || isHovered || n.degree >= haloThreshold) {
        const haloRadius = n.radius + (isSelected || isHovered ? 17 : 10) / cam.zoom
        const halo = ctx.createRadialGradient(n.x, n.y, n.radius * 0.25, n.x, n.y, haloRadius)
        halo.addColorStop(0, c.fg)
        halo.addColorStop(1, 'transparent')
        ctx.beginPath()
        ctx.arc(n.x, n.y, haloRadius, 0, Math.PI * 2)
        ctx.fillStyle = halo
        ctx.globalAlpha = (isSelected ? 0.42 : isHovered ? 0.32 : 0.18) * (dimmed ? 0.3 : 1)
        ctx.fill()
        ctx.globalAlpha = dimmed ? 1 - 0.86 * blend : 1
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

    // 3. Keep directory/community labels ahead of individual file labels.
    const placedBoxes: { x1: number; y1: number; x2: number; y2: number }[] = []
    const clusterCandidates = [...graph.clusters].sort((a, b) => b.nodeIndices.length - a.nodeIndices.length)
    const maxClusterLabels = cam.zoom < 0.55 && graph.clusters.length > 24 ? 16 : 40
    let drawnClusterLabels = 0
    for (const cluster of clusterCandidates) {
      if (drawnClusterLabels >= maxClusterLabels) break
      const text = cluster.label.length > 26 ? `${cluster.label.slice(0, 23)}…` : cluster.label
      const fontSize = 12 / cam.zoom
      ctx.font = `600 ${fontSize}px "Inter Variable", system-ui, sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      const textWidth = ctx.measureText(text).width
      const padX = 7 / cam.zoom
      const padY = 4 / cam.zoom
      const lx = cluster.x
      const ly = cluster.y - cluster.radius - 20 / cam.zoom
      const sx = (lx - cam.x) * cam.zoom + size.width / 2
      const sy = (ly - cam.y) * cam.zoom + size.height / 2
      if (sx < -100 || sx > size.width + 100 || sy < -40 || sy > size.height + 40) continue
      const screenBox = {
        x1: sx - textWidth * cam.zoom / 2 - 7,
        y1: sy - fontSize * cam.zoom / 2 - 4,
        x2: sx + textWidth * cam.zoom / 2 + 7,
        y2: sy + fontSize * cam.zoom / 2 + 4,
      }
      const collides = placedBoxes.some((box) =>
        !(screenBox.x2 < box.x1 || screenBox.x1 > box.x2 || screenBox.y2 < box.y1 || screenBox.y1 > box.y2),
      )
      if (collides) continue
      placedBoxes.push(screenBox)

      ctx.save()
      ctx.fillStyle = c.panel
      ctx.strokeStyle = c.line
      ctx.lineWidth = 1 / cam.zoom
      ctx.globalAlpha = 0.94
      ctx.beginPath()
      ctx.roundRect(lx - textWidth / 2 - padX, ly - fontSize / 2 - padY, textWidth + padX * 2, fontSize + padY * 2, 6 / cam.zoom)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = c.fg
      ctx.globalAlpha = 1
      ctx.fillText(text, lx, ly)
      ctx.restore()
      drawnClusterLabels += 1
    }

    // 4. Zoom-aware collision-free file labels.
    const labelCandidates = [...graph.nodes].sort((a, b) => {
      const aPri = (a.id === selectedId ? 10000 : 0) + (a.id === hoveredIdRef.current ? 9000 : 0) + (focusNeighbors?.has(a.id) ? 1000 : 0) + a.degree * 10 + a.radius
      const bPri = (b.id === selectedId ? 10000 : 0) + (b.id === hoveredIdRef.current ? 9000 : 0) + (focusNeighbors?.has(b.id) ? 1000 : 0) + b.degree * 10 + b.radius
      return bPri - aPri
    })

    const fontSize = 11 / cam.zoom
    ctx.font = `500 ${fontSize}px "Inter Variable", system-ui, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'

    const maxLabels = cam.zoom < 0.45 ? 10 : cam.zoom < 0.7 ? 22 : cam.zoom < 1 ? 40 : cam.zoom < 1.55 ? 68 : graph.nodes.length
    let drawnLabels = 0

    for (const n of labelCandidates) {
      const isSelectedOrHovered = n.id === selectedId || n.id === hoveredIdRef.current
      const isKey = isSelectedOrHovered || (dimming && (focusNeighbors?.has(n.id) ?? false))
      if (dimming && !isKey) continue
      if (!isSelectedOrHovered) {
        if (drawnLabels >= maxLabels) continue
        if (cam.zoom < 0.45 && n.degree < 2 && n.viewNode.kind !== 'group') continue
        if (cam.zoom < 0.68 && n.degree < 1 && n.viewNode.kind !== 'group') continue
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

      const screenBox = {
        x1: sx - textW * cam.zoom / 2 - 4,
        y1: sy - 2,
        x2: sx + textW * cam.zoom / 2 + 4,
        y2: sy + textH * cam.zoom + 2,
      }
      if (!isSelectedOrHovered) {
        const collides = placedBoxes.some((b) => !(screenBox.x2 < b.x1 || screenBox.x1 > b.x2 || screenBox.y2 < b.y1 || screenBox.y1 > b.y2))
        if (collides) continue
      }

      placedBoxes.push(screenBox)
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
  }, [size.width, size.height, selectedId, highlightConnected, colorBy, neighborsByNode, stars])

  useEffect(() => {
    drawRef.current = draw
  }, [draw])

  // Build initial force layout when view or sizeBy changes
  useEffect(() => {
    const graph = runForceLayout(view, sizeBy, view.nodes.length > 250 ? 90 : 120, layoutOrientation)
    graphRef.current = graph
    cameraInteractedRef.current = false
    fitCamera(size.width, size.height)
    draw()
  }, [view, sizeBy, layoutOrientation]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!cameraInteractedRef.current && graphRef.current.nodes.length > 0) {
      fitCamera(size.width, size.height)
    }
    drawRef.current()
  }, [fitCamera, size.width, size.height])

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
    cameraInteractedRef.current = true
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
      cameraInteractedRef.current = false
      fitCamera(undefined, undefined, true)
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
        const stroke = l.kind === 'inferred' ? c.muted : c.fg
        const dash = l.kind === 'inferred' ? ' stroke-dasharray="4 3"' : ''
        const width = l.cyclic ? 1.4 : 0.9
        return `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="${stroke}" stroke-opacity="0.5" stroke-width="${width}"${dash} />`
      }).join('')
      const nodeSvg = graph.nodes.map((n) => {
        const fill = nodeFillColor(n, colorBy, c)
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
        cameraInteractedRef.current = true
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
            <span className="h-2 w-2 rounded-full" style={{ background: nodeFillColor(hovered.node, colorBy, colorsRef.current) }} />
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
          onClick={() => {
            cameraInteractedRef.current = true
            animateCameraTo({ ...camRef.current, zoom: 1 })
          }}
          className="px-2 py-1 font-mono text-[11px] tabular-nums text-muted hover:bg-raised hover:text-fg"
          title="Reset zoom to 100%"
        >
          {zoomDisplay}%
        </button>
        <button type="button" onClick={() => zoomAt(1.25)} className="p-1.5 text-muted hover:bg-raised hover:text-fg" aria-label="Zoom in" title="Zoom in">
          <Plus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            cameraInteractedRef.current = false
            fitCamera(size.width, size.height, true)
          }}
          className="p-1.5 text-muted hover:bg-raised hover:text-fg"
          aria-label="Fit network"
          title="Fit to canvas"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            graphRef.current = runForceLayout(view, sizeBy, 120, layoutOrientation)
            cameraInteractedRef.current = false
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

      {showLegend ? (
        <div className="card pointer-events-none absolute bottom-3 left-3 hidden bg-panel/90 px-2.5 py-2 text-[10px] shadow-lg sm:block" role="group" aria-label="Network legend">
          <div className="font-medium text-fg">Node size · {sizeBy === 'degree' ? 'connections' : 'lines of code'}</div>
          <div className="mt-1 flex items-center gap-2.5 text-muted">
            <span className="inline-flex items-center gap-1"><i className="h-1.5 w-1.5 rounded-full bg-fg" />Low</span>
            <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-fg" />Typical</span>
            <span className="inline-flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-full bg-fg" />High</span>
          </div>
        </div>
      ) : (
        <div className="pointer-events-none absolute bottom-3 left-3 hidden rounded-md border border-line/80 bg-panel/90 px-2.5 py-1 text-[11px] text-muted sm:block">
          Drag nodes to rearrange · Scroll to zoom · Click to inspect · Double-click to focus
        </div>
      )}
    </div>
  )
})
