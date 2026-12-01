import type { View, ViewNode } from './view'

export interface ForceNode {
  id: string
  x: number
  y: number
  vx: number
  vy: number
  radius: number
  cluster: string
  degree: number
  loc: number
  viewNode: ViewNode
}

export interface ForceLink {
  sourceIdx: number
  targetIdx: number
  kind: 'verified' | 'inferred'
  weight: number
  cyclic: boolean
}

export interface ForceGraph {
  nodes: ForceNode[]
  links: ForceLink[]
  indexById: Map<string, number>
}

export function nodeRadiusFor(node: ViewNode, sizeBy: 'degree' | 'loc'): number {
  if (node.kind === 'group') {
    const base = sizeBy === 'loc'
      ? Math.sqrt(Math.max(1, node.loc) / 40) * 1.9
      : Math.sqrt(Math.max(1, node.files)) * 2.4 + Math.sqrt(node.in_degree + node.out_degree) * 1.1
    return Math.max(8, Math.min(22, 6 + base))
  }
  const metric = sizeBy === 'loc'
    ? Math.sqrt(Math.max(1, node.loc) / 30) * 1.8
    : Math.sqrt(node.in_degree + node.out_degree) * 2.5
  return Math.max(4.5, Math.min(17, 4.5 + metric))
}

function clusterKey(node: ViewNode): string {
  if (node.kind === 'group') return node.path.split('/')[0] || '(root)'
  const folder = node.folder || node.path.split('/').slice(0, -1).join('/')
  return node.module || folder.split('/')[0] || '(root)'
}

/** Builds deterministic initial positions arranged by cluster spiral. */
export function initForceGraph(view: View, sizeBy: 'degree' | 'loc' = 'degree'): ForceGraph {
  const clusters = [...new Set(view.nodes.map(clusterKey))].sort()
  const clusterIndex = new Map(clusters.map((c, i) => [c, i]))
  const clusterCount = Math.max(1, clusters.length)
  const spread = Math.max(120, Math.sqrt(view.nodes.length) * 34)
  const goldenAngle = Math.PI * (3 - Math.sqrt(5))

  const clusterOffsets = new Map<string, { cx: number; cy: number }>()
  clusters.forEach((c, i) => {
    const r = clusterCount === 1 ? 0 : spread * 0.45 * Math.sqrt((i + 0.5) / clusterCount)
    const theta = i * goldenAngle
    clusterOffsets.set(c, { cx: Math.cos(theta) * r, cy: Math.sin(theta) * r })
  })

  const perClusterCount = new Map<string, number>()
  const nodes: ForceNode[] = view.nodes.map((vn) => {
    const c = clusterKey(vn)
    const idx = perClusterCount.get(c) ?? 0
    perClusterCount.set(c, idx + 1)
    const anchor = clusterOffsets.get(c) ?? { cx: 0, cy: 0 }
    const angle = idx * goldenAngle + (clusterIndex.get(c) ?? 0) * 0.4
    const localR = 14 + Math.sqrt(idx + 1) * 18
    return {
      id: vn.id,
      x: anchor.cx + Math.cos(angle) * localR,
      y: anchor.cy + Math.sin(angle) * localR,
      vx: 0,
      vy: 0,
      radius: nodeRadiusFor(vn, sizeBy),
      cluster: c,
      degree: vn.in_degree + vn.out_degree,
      loc: vn.loc,
      viewNode: vn,
    }
  })

  const indexById = new Map(nodes.map((n, i) => [n.id, i]))
  const links: ForceLink[] = []
  for (const e of view.edges) {
    const s = indexById.get(e.source)
    const t = indexById.get(e.target)
    if (s !== undefined && t !== undefined && s !== t) {
      links.push({ sourceIdx: s, targetIdx: t, kind: e.kind, weight: e.weight, cyclic: e.cyclic })
    }
  }

  return { nodes, links, indexById }
}

interface QuadNode {
  x: number
  y: number
  size: number
  mass: number
  cx: number
  cy: number
  bodyIdx: number
  children: (QuadNode | null)[] | null
}

function createQuad(x: number, y: number, size: number): QuadNode {
  return { x, y, size, mass: 0, cx: 0, cy: 0, bodyIdx: -1, children: null }
}

function insertBody(quad: QuadNode, idx: number, nodes: ForceNode[], depth = 0): void {
  const n = nodes[idx]
  if (quad.mass === 0) {
    quad.mass = 1
    quad.cx = n.x
    quad.cy = n.y
    quad.bodyIdx = idx
    return
  }

  if (!quad.children) {
    if (depth >= 16) {
      const total = quad.mass + 1
      quad.cx = (quad.cx * quad.mass + n.x) / total
      quad.cy = (quad.cy * quad.mass + n.y) / total
      quad.mass = total
      return
    }
    quad.children = [null, null, null, null]
    const prevIdx = quad.bodyIdx
    quad.bodyIdx = -1
    if (prevIdx >= 0) placeIntoChild(quad, prevIdx, nodes, depth)
  }

  const total = quad.mass + 1
  quad.cx = (quad.cx * quad.mass + n.x) / total
  quad.cy = (quad.cy * quad.mass + n.y) / total
  quad.mass = total
  placeIntoChild(quad, idx, nodes, depth)
}

function placeIntoChild(quad: QuadNode, idx: number, nodes: ForceNode[], depth: number): void {
  const n = nodes[idx]
  const half = quad.size / 2
  const east = n.x >= quad.x + half ? 1 : 0
  const south = n.y >= quad.y + half ? 1 : 0
  const qIdx = south * 2 + east
  const children = quad.children!
  if (!children[qIdx]) {
    children[qIdx] = createQuad(quad.x + east * half, quad.y + south * half, half)
  }
  insertBody(children[qIdx]!, idx, nodes, depth + 1)
}

function applyRepulsion(quad: QuadNode, idx: number, nodes: ForceNode[], strength: number, alpha: number, theta = 0.85): void {
  if (quad.mass === 0) return
  const n = nodes[idx]
  if (!quad.children && quad.bodyIdx === idx) return

  let dx = quad.cx - n.x
  let dy = quad.cy - n.y
  let distSq = dx * dx + dy * dy
  if (distSq < 1e-4) {
    dx = ((idx % 7) - 3) * 0.05 || 0.05
    dy = ((idx % 5) - 2) * 0.05 || -0.05
    distSq = dx * dx + dy * dy
  }

  if (!quad.children || (quad.size * quad.size) / distSq < theta * theta) {
    const dist = Math.sqrt(distSq)
    const force = (strength * quad.mass * alpha) / Math.max(distSq, 36)
    n.vx += (dx / dist) * force
    n.vy += (dy / dist) * force
    return
  }

  for (const child of quad.children) {
    if (child) applyRepulsion(child, idx, nodes, strength, alpha, theta)
  }
}

/** Advances the force simulation by one tick. Returns residual kinetic energy. */
export function stepForceGraph(graph: ForceGraph, alpha: number, pinnedIdx: number | null = null): number {
  const { nodes, links } = graph
  const count = nodes.length
  if (count === 0) return 0

  // 1. Build Barnes-Hut tree
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const n of nodes) {
    if (n.x < minX) minX = n.x
    if (n.y < minY) minY = n.y
    if (n.x > maxX) maxX = n.x
    if (n.y > maxY) maxY = n.y
  }
  const size = Math.max(maxX - minX, maxY - minY, 100) + 40
  const root = createQuad(minX - 20, minY - 20, size)
  for (let i = 0; i < count; i++) insertBody(root, i, nodes)

  const repulsion = count > 250 ? -155 : count > 80 ? -185 : -220
  for (let i = 0; i < count; i++) {
    if (i === pinnedIdx) continue
    applyRepulsion(root, i, nodes, repulsion, alpha)
  }

  // 2. Cluster centroid attraction (Obsidian-style folder/module grouping)
  const clusterAcc = new Map<string, { sx: number; sy: number; n: number }>()
  for (const n of nodes) {
    const cur = clusterAcc.get(n.cluster) ?? { sx: 0, sy: 0, n: 0 }
    cur.sx += n.x
    cur.sy += n.y
    cur.n += 1
    clusterAcc.set(n.cluster, cur)
  }
  for (let i = 0; i < count; i++) {
    if (i === pinnedIdx) continue
    const n = nodes[i]
    const acc = clusterAcc.get(n.cluster)!
    if (acc.n > 1) {
      const cx = acc.sx / acc.n
      const cy = acc.sy / acc.n
      n.vx += (cx - n.x) * 0.032 * alpha
      n.vy += (cy - n.y) * 0.032 * alpha
    }
    // Gentle center gravity so disconnected components remain balanced
    n.vx += -n.x * 0.022 * alpha
    n.vy += -n.y * 0.022 * alpha
  }

  // 3. Spring links
  const baseRest = count > 200 ? 52 : count > 60 ? 64 : 78
  for (const link of links) {
    const a = nodes[link.sourceIdx]
    const b = nodes[link.targetIdx]
    let dx = b.x - a.x
    let dy = b.y - a.y
    let dist = Math.hypot(dx, dy)
    if (dist < 0.01) {
      dx = 0.1
      dy = 0.1
      dist = Math.SQRT2 * 0.1
    }
    const targetDist = baseRest + (a.radius + b.radius) * 1.15
    const strength = (link.kind === 'verified' ? 0.24 : 0.11) * alpha
    const pull = ((dist - targetDist) / dist) * strength
    const fx = dx * pull
    const fy = dy * pull
    if (link.sourceIdx !== pinnedIdx) {
      a.vx += fx
      a.vy += fy
    }
    if (link.targetIdx !== pinnedIdx) {
      b.vx -= fx
      b.vy -= fy
    }
  }

  // 4. Integrate & damp
  const damping = 0.62
  let energy = 0
  for (let i = 0; i < count; i++) {
    if (i === pinnedIdx) {
      nodes[i].vx = 0
      nodes[i].vy = 0
      continue
    }
    const n = nodes[i]
    n.vx *= damping
    n.vy *= damping
    const speed = Math.hypot(n.vx, n.vy)
    if (speed > 32) {
      n.vx = (n.vx / speed) * 32
      n.vy = (n.vy / speed) * 32
    }
    n.x += n.vx
    n.y += n.vy
    energy += n.vx * n.vx + n.vy * n.vy
  }

  // 5. Light collision separation for nearby nodes (grid-free for <= 600 nodes or bucketed)
  if (count <= 650) {
    for (let i = 0; i < count; i++) {
      const a = nodes[i]
      for (let j = i + 1; j < count; j++) {
        const b = nodes[j]
        const minD = a.radius + b.radius + 5
        const dx = b.x - a.x
        const dy = b.y - a.y
        if (Math.abs(dx) >= minD || Math.abs(dy) >= minD) continue
        const dSq = dx * dx + dy * dy
        if (dSq >= minD * minD) continue
        const d = Math.sqrt(dSq) || 0.1
        const overlap = ((minD - d) / d) * 0.42
        const ox = dx * overlap
        const oy = dy * overlap
        if (i !== pinnedIdx) { a.x -= ox; a.y -= oy }
        if (j !== pinnedIdx) { b.x += ox; b.y += oy }
      }
    }
  }

  return energy / count
}

/** Runs initial synchronous warmup ticks so the graph starts centered and legible. */
export function runForceLayout(view: View, sizeBy: 'degree' | 'loc' = 'degree', ticks = 110): ForceGraph {
  const graph = initForceGraph(view, sizeBy)
  for (let i = 0; i < ticks; i++) {
    const alpha = Math.max(0.08, 1 - i / ticks)
    stepForceGraph(graph, alpha)
  }
  // Recenter around origin
  if (graph.nodes.length > 0) {
    let sx = 0
    let sy = 0
    for (const n of graph.nodes) { sx += n.x; sy += n.y }
    const cx = sx / graph.nodes.length
    const cy = sy / graph.nodes.length
    for (const n of graph.nodes) { n.x -= cx; n.y -= cy }
  }
  return graph
}
