import type { View, ViewNode } from './view'

export interface ForceNode {
  id: string
  x: number
  y: number
  vx: number
  vy: number
  radius: number
  cluster: string
  clusterIndex: number
  degree: number
  loc: number
  viewNode: ViewNode
}

export interface ForceCluster {
  id: string
  label: string
  x: number
  y: number
  anchorX: number
  anchorY: number
  vx: number
  vy: number
  radius: number
  nodeIndices: number[]
  connected: boolean
}

export interface ForceLink {
  sourceIdx: number
  targetIdx: number
  kind: 'verified' | 'inferred'
  weight: number
  cyclic: boolean
}

export interface ForceClusterLink {
  sourceIdx: number
  targetIdx: number
  weight: number
}

export interface ForceGraph {
  nodes: ForceNode[]
  links: ForceLink[]
  clusters: ForceCluster[]
  clusterLinks: ForceClusterLink[]
  indexById: Map<string, number>
  isolatedCenter: { x: number; y: number } | null
  isolatedRadius: number
}

export function nodeRadiusFor(node: ViewNode, sizeBy: 'degree' | 'loc'): number {
  if (node.kind === 'group') {
    const base = sizeBy === 'loc'
      ? Math.sqrt(Math.max(1, node.loc) / 80) * 1.2
      : Math.sqrt(Math.max(1, node.files)) * 1.1 + Math.sqrt(node.in_degree + node.out_degree) * 0.8
    return Math.max(4.5, Math.min(13, 4 + base))
  }
  const metric = sizeBy === 'loc'
    ? Math.sqrt(Math.max(1, node.loc) / 100) * 1.2
    : Math.sqrt(node.in_degree + node.out_degree) * 1.35
  return Math.max(2.8, Math.min(10, 2.8 + metric))
}

export function moduleClusterKey(module: string | null | undefined, folder: string): string {
  return module?.trim() || folder.split('/').filter(Boolean)[0] || '(root)'
}

const ISOLATED_CLUSTER_ID = '\u0000isolated'

function clusterKey(node: ViewNode): string {
  if (node.kind === 'group') {
    return node.path || '(root)'
  }
  const folder = node.folder || node.path.split('/').slice(0, -1).join('/')
  return moduleClusterKey(node.module, folder)
}

function clusterLabel(id: string): string {
  if (id === ISOLATED_CLUSTER_ID) return 'Isolated files'
  return id.split('/').filter(Boolean).pop() || id
}

function ellipsePositions(count: number, radius: number, verticalScale: number): { x: number; y: number }[] {
  if (count === 1) return [{ x: 0, y: 0 }]
  if (count === 2) {
    return verticalScale > 1
      ? [{ x: 0, y: -radius * verticalScale }, { x: 0, y: radius * verticalScale }]
      : [{ x: -radius, y: 0 }, { x: radius, y: 0 }]
  }
  return Array.from({ length: count }, (_, i) => {
    const angle = -Math.PI / 2 + i * Math.PI * 2 / count
    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius * verticalScale }
  })
}

/** Seeds separate directory clusters and keeps isolated files in a compact inner orbit. */
export function initForceGraph(
  view: View,
  sizeBy: 'degree' | 'loc' = 'degree',
  orientation: 'horizontal' | 'vertical' = 'horizontal',
): ForceGraph {
  const directories = view.nodes.map(clusterKey)
  const hasLinks = new Set<string>()
  for (const edge of view.edges) {
    hasLinks.add(edge.source)
    hasLinks.add(edge.target)
  }
  const clusterIds = view.nodes.map((node, i) => hasLinks.has(node.id) ? directories[i] : ISOLATED_CLUSTER_ID)
  const clusters = [...new Set(clusterIds)].sort()
  const clusterIndex = new Map(clusters.map((id, i) => [id, i]))
  const membersByCluster = new Map<string, number[]>()
  for (let i = 0; i < clusterIds.length; i++) {
    const members = membersByCluster.get(clusterIds[i]) ?? []
    members.push(i)
    membersByCluster.set(clusterIds[i], members)
  }

  const clusterData: ForceCluster[] = clusters.map((id) => {
    const members = membersByCluster.get(id) ?? []
    const connected = id !== ISOLATED_CLUSTER_ID
    const localSpread = connected
      ? 24 + Math.sqrt(members.length) * 22
      : 18 + Math.sqrt(members.length) * 6
    const maxNodeRadius = Math.max(0, ...members.map((i) => nodeRadiusFor(view.nodes[i], sizeBy)))
    return {
      id,
      label: clusterLabel(id),
      x: 0,
      y: 0,
      anchorX: 0,
      anchorY: 0,
      vx: 0,
      vy: 0,
      radius: localSpread + maxNodeRadius + 14,
      nodeIndices: members,
      connected,
    }
  })

  const connectedClusters = clusterData.filter((cluster) => cluster.connected)
  const isolatedClusters = clusterData.filter((cluster) => !cluster.connected)
  const layoutClusters = connectedClusters.length ? connectedClusters : clusterData
  const verticalScale = orientation === 'vertical' ? 1.6 : 0.32
  const orbitScale = orientation === 'vertical' ? 0.76 : 1.5
  const orbitDemand = layoutClusters.reduce((sum, cluster) => sum + cluster.radius * 2 + 72, 0) / (Math.PI * 2)
  const orbitRadius = Math.max(320, orbitDemand * orbitScale)
  const positions = ellipsePositions(layoutClusters.length, orbitRadius, verticalScale)
  layoutClusters.forEach((cluster, i) => {
    cluster.x = positions[i].x
    cluster.y = positions[i].y
    cluster.anchorX = cluster.x
    cluster.anchorY = cluster.y
  })

  const connectedCenter = connectedClusters.length
    ? {
      x: connectedClusters.reduce((sum, cluster) => sum + cluster.x, 0) / connectedClusters.length,
      y: connectedClusters.reduce((sum, cluster) => sum + cluster.y, 0) / connectedClusters.length,
    }
    : null
  const isolatedClusterRadius = isolatedClusters.length ? isolatedClusters[0].radius : 0
  const isolatedOrbit = Math.min(180, Math.max(
    28 + Math.sqrt(isolatedClusters.length) * 7,
    connectedClusters.length === 1 ? connectedClusters[0].radius + isolatedClusterRadius + 18 : 0,
  ))
  const isolatedPositions = ellipsePositions(isolatedClusters.length, isolatedOrbit, verticalScale)
  if (connectedCenter) {
    isolatedClusters.forEach((cluster, i) => {
      const offset = isolatedClusters.length === 1
        ? verticalScale > 1 ? { x: 0, y: isolatedOrbit } : { x: isolatedOrbit, y: 0 }
        : isolatedPositions[i]
      cluster.x = connectedCenter.x + offset.x
      cluster.y = connectedCenter.y + offset.y
      cluster.anchorX = cluster.x
      cluster.anchorY = cluster.y
    })
  }

  const goldenAngle = Math.PI * (3 - Math.sqrt(5))
  const localIndexByNode = new Map<number, number>()
  for (const cluster of clusterData) {
    const ordered = [...cluster.nodeIndices].sort((a, b) => {
      const degreeA = view.nodes[a].in_degree + view.nodes[a].out_degree
      const degreeB = view.nodes[b].in_degree + view.nodes[b].out_degree
      return degreeB - degreeA || view.nodes[a].id.localeCompare(view.nodes[b].id)
    })
    ordered.forEach((nodeIdx, localIndex) => localIndexByNode.set(nodeIdx, localIndex))
  }

  const nodes: ForceNode[] = view.nodes.map((vn, nodeIdx) => {
    const id = clusterIds[nodeIdx]
    const cluster = clusterData[clusterIndex.get(id)!]
    const localIndex = localIndexByNode.get(nodeIdx) ?? 0
    const angle = localIndex * goldenAngle + (clusterIndex.get(id) ?? 0) * 0.4
    const localR = cluster.connected ? Math.sqrt(localIndex) * 22 : Math.sqrt(localIndex) * 6
    return {
      id: vn.id,
      x: cluster.x + Math.cos(angle) * localR,
      y: cluster.y + Math.sin(angle) * localR,
      vx: 0,
      vy: 0,
      radius: nodeRadiusFor(vn, sizeBy),
      cluster: id,
      clusterIndex: clusterIndex.get(id)!,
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

  const clusterLinkWeights = new Map<string, { sourceIdx: number; targetIdx: number; weight: number }>()
  for (const link of links) {
    const sourceIdx = nodes[link.sourceIdx].clusterIndex
    const targetIdx = nodes[link.targetIdx].clusterIndex
    if (sourceIdx === targetIdx) continue
    const low = Math.min(sourceIdx, targetIdx)
    const high = Math.max(sourceIdx, targetIdx)
    const key = `${low}:${high}`
    const current = clusterLinkWeights.get(key) ?? { sourceIdx: low, targetIdx: high, weight: 0 }
    current.weight += Math.max(0.25, link.weight)
    clusterLinkWeights.set(key, current)
  }
  const clusterLinks = [...clusterLinkWeights.values()]
  const isolatedRadius = connectedCenter
    ? Math.max(0, ...isolatedClusters.map((cluster) =>
      Math.hypot(cluster.x - connectedCenter.x, cluster.y - connectedCenter.y) + cluster.radius + 22,
    ))
    : 0

  return {
    nodes,
    links,
    clusters: clusterData,
    clusterLinks,
    indexById,
    isolatedCenter: connectedCenter,
    isolatedRadius,
  }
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
  const { nodes, links, clusters } = graph
  const count = nodes.length
  if (count === 0) return 0

  // 1. Relax directory centers independently so file hubs cannot pull modules together.
  for (const cluster of clusters) {
    cluster.vx += (cluster.anchorX - cluster.x) * 0.035 * alpha
    cluster.vy += (cluster.anchorY - cluster.y) * 0.035 * alpha
  }

  let clusterEnergy = 0
  for (let i = 0; i < clusters.length; i++) {
    const a = clusters[i]
    for (let j = i + 1; j < clusters.length; j++) {
      const b = clusters[j]
      if (!a.connected || !b.connected) continue
      const dx = b.x - a.x
      const dy = b.y - a.y
      const distance = Math.hypot(dx, dy) || 0.1
      const minDistance = a.radius + b.radius + 78
      let force = (15000 / Math.max(distance * distance, 10000)) * alpha
      if (distance < minDistance) force += (minDistance - distance) * 0.009 * alpha
      const fx = (dx / distance) * force
      const fy = (dy / distance) * force
      a.vx -= fx
      a.vy -= fy
      b.vx += fx
      b.vy += fy
    }
  }

  for (const link of graph.clusterLinks) {
    const a = clusters[link.sourceIdx]
    const b = clusters[link.targetIdx]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const distance = Math.hypot(dx, dy) || 0.1
    const targetDistance = a.radius + b.radius + 150
    const weight = Math.min(1.5, 0.5 + Math.log2(link.weight + 1) * 0.35)
    const force = ((distance - targetDistance) / distance) * 0.0035 * weight * alpha
    const fx = dx * force
    const fy = dy * force
    a.vx += fx
    a.vy += fy
    b.vx -= fx
    b.vy -= fy
  }

  for (const cluster of clusters) {
    const prevX = cluster.x
    const prevY = cluster.y
    cluster.vx *= 0.72
    cluster.vy *= 0.72
    const speed = Math.hypot(cluster.vx, cluster.vy)
    if (speed > 16) {
      cluster.vx = (cluster.vx / speed) * 16
      cluster.vy = (cluster.vy / speed) * 16
    }
    cluster.x += cluster.vx
    cluster.y += cluster.vy
    clusterEnergy += cluster.vx * cluster.vx + cluster.vy * cluster.vy
    const dx = cluster.x - prevX
    const dy = cluster.y - prevY
    if (dx || dy) {
      for (const idx of cluster.nodeIndices) {
        nodes[idx].x += dx
        nodes[idx].y += dy
      }
    }
  }

  // 2. Resolve local spacing within each directory cluster.
  for (const cluster of clusters) {
    const members = cluster.nodeIndices
    if (members.length < 2) continue
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const idx of members) {
      const n = nodes[idx]
      minX = Math.min(minX, n.x)
      minY = Math.min(minY, n.y)
      maxX = Math.max(maxX, n.x)
      maxY = Math.max(maxY, n.y)
    }
    const size = Math.max(maxX - minX, maxY - minY, 80) + 32
    const root = createQuad(minX - 16, minY - 16, size)
    for (const idx of members) insertBody(root, idx, nodes)
    const repulsion = !cluster.connected
      ? -160
      : members.length > 250 ? -420 : members.length > 80 ? -540 : -680
    for (const idx of members) {
      if (idx !== pinnedIdx) applyRepulsion(root, idx, nodes, repulsion, alpha, 0.72)
    }
    for (const idx of members) {
      if (idx === pinnedIdx) continue
      const n = nodes[idx]
      const centeringStrength = cluster.connected ? 0.003 : 0.02
      n.vx += (cluster.x - n.x) * centeringStrength * alpha
      n.vy += (cluster.y - n.y) * centeringStrength * alpha
    }
  }

  // 3. File springs stay local; cross-directory edges act only on cluster centers.
  for (const link of links) {
    const a = nodes[link.sourceIdx]
    const b = nodes[link.targetIdx]
    if (a.clusterIndex !== b.clusterIndex) continue
    let dx = b.x - a.x
    let dy = b.y - a.y
    let dist = Math.hypot(dx, dy)
    if (dist < 0.01) {
      dx = 0.1
      dy = 0.1
      dist = Math.SQRT2 * 0.1
    }
    const targetDist = 82 + (a.radius + b.radius) * 0.65
    const strength = (link.kind === 'verified' ? 0.055 : 0.03) * alpha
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

  // 4. Integrate file movement and account for cluster motion in the settle energy.
  let energy = 0
  for (let i = 0; i < count; i++) {
    if (i === pinnedIdx) {
      nodes[i].vx = 0
      nodes[i].vy = 0
      continue
    }
    const n = nodes[i]
    n.vx *= 0.72
    n.vy *= 0.72
    const speed = Math.hypot(n.vx, n.vy)
    if (speed > 24) {
      n.vx = (n.vx / speed) * 24
      n.vy = (n.vy / speed) * 24
    }
    n.x += n.vx
    n.y += n.vy
    energy += n.vx * n.vx + n.vy * n.vy
  }

  // 5. Resolve collisions with a spatial hash instead of an all-pairs scan.
  if (count > 1) {
    let maxDiameter = 0
    for (const node of nodes) maxDiameter = Math.max(maxDiameter, node.radius * 2 + 6)
    const cellSize = Math.max(22, maxDiameter)
    const buckets = new Map<string, number[]>()
    const cellFor = (x: number, y: number) => `${Math.floor(x / cellSize)},${Math.floor(y / cellSize)}`
    for (let i = 0; i < count; i++) {
      const key = cellFor(nodes[i].x, nodes[i].y)
      const bucket = buckets.get(key) ?? []
      bucket.push(i)
      buckets.set(key, bucket)
    }

    for (let i = 0; i < count; i++) {
      const a = nodes[i]
      const cellX = Math.floor(a.x / cellSize)
      const cellY = Math.floor(a.y / cellSize)
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const bucket = buckets.get(`${cellX + ox},${cellY + oy}`)
          if (!bucket) continue
          for (const j of bucket) {
            if (j <= i) continue
            const b = nodes[j]
            const minD = a.radius + b.radius + 5
            const dx = b.x - a.x
            const dy = b.y - a.y
            if (Math.abs(dx) >= minD || Math.abs(dy) >= minD) continue
            const dSq = dx * dx + dy * dy
            if (dSq >= minD * minD) continue
            const d = Math.sqrt(dSq) || 0.1
            const separation = (minD - d) * 0.55
            const moveA = i === pinnedIdx ? 0 : 0.5
            const moveB = j === pinnedIdx ? 0 : 0.5
            const totalMove = moveA + moveB
            if (totalMove === 0) continue
            const ux = dx / d
            const uy = dy / d
            a.x -= ux * separation * moveA / totalMove
            a.y -= uy * separation * moveA / totalMove
            b.x += ux * separation * moveB / totalMove
            b.y += uy * separation * moveB / totalMove
          }
        }
      }
    }
  }

  return (energy + clusterEnergy) / (count + clusters.length)
}

/** Runs cluster and file forces so the graph starts centered and legible. */
export function runForceLayout(
  view: View,
  sizeBy: 'degree' | 'loc' = 'degree',
  ticks = 110,
  orientation: 'horizontal' | 'vertical' = 'horizontal',
): ForceGraph {
  const graph = initForceGraph(view, sizeBy, orientation)
  for (let i = 0; i < ticks; i++) {
    const alpha = Math.max(0.12, 1 - i / ticks)
    stepForceGraph(graph, alpha)
  }
  const linkedNodes = new Set<number>()
  for (const link of graph.links) {
    linkedNodes.add(link.sourceIdx)
    linkedNodes.add(link.targetIdx)
  }
  const centerNodes = graph.nodes.filter((_, index) => linkedNodes.has(index))
  const nodesToCenter = centerNodes.length ? centerNodes : graph.nodes
  if (nodesToCenter.length > 0) {
    const cx = nodesToCenter.reduce((sum, node) => sum + node.x, 0) / nodesToCenter.length
    const cy = nodesToCenter.reduce((sum, node) => sum + node.y, 0) / nodesToCenter.length
    for (const node of graph.nodes) {
      node.x -= cx
      node.y -= cy
    }
    for (const cluster of graph.clusters) {
      cluster.x -= cx
      cluster.y -= cy
      cluster.anchorX -= cx
      cluster.anchorY -= cy
    }
    if (graph.isolatedCenter) {
      graph.isolatedCenter.x -= cx
      graph.isolatedCenter.y -= cy
    }
  }
  updateIsolatedBounds(graph)
  return graph
}

function updateIsolatedBounds(graph: ForceGraph): void {
  const connected = graph.clusters.filter((cluster) => cluster.connected)
  const isolated = graph.clusters.filter((cluster) => !cluster.connected)
  if (connected.length === 0 || isolated.length === 0) {
    graph.isolatedCenter = null
    graph.isolatedRadius = 0
    return
  }
  const center = {
    x: connected.reduce((sum, cluster) => sum + cluster.x, 0) / connected.length,
    y: connected.reduce((sum, cluster) => sum + cluster.y, 0) / connected.length,
  }
  graph.isolatedCenter = center
  graph.isolatedRadius = Math.max(0, ...isolated.map((cluster) => {
    const radius = Math.max(0, ...cluster.nodeIndices.map((idx) =>
      Math.hypot(graph.nodes[idx].x - cluster.x, graph.nodes[idx].y - cluster.y) + graph.nodes[idx].radius,
    ))
    const labelPad = Math.min(56, cluster.label.length * 3 + 12)
    return Math.hypot(cluster.x - center.x, cluster.y - center.y) + radius + labelPad + 12
  }))
}

export interface ForceBounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/** Returns meaningful graph bounds, limiting disconnected files to their compact orbit. */
export function forceGraphBounds(graph: ForceGraph): ForceBounds | null {
  const linkedNodes = new Set<number>()
  for (const link of graph.links) {
    linkedNodes.add(link.sourceIdx)
    linkedNodes.add(link.targetIdx)
  }
  const connected = graph.nodes.filter((_, index) => linkedNodes.has(index))
  const nodes = connected.length ? connected : graph.nodes
  if (nodes.length === 0) return null

  const bounds: ForceBounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  for (const node of nodes) {
    const labelPad = Math.min(32, node.viewNode.label.length * 2.4 + 8)
    bounds.minX = Math.min(bounds.minX, node.x - node.radius - labelPad)
    bounds.minY = Math.min(bounds.minY, node.y - node.radius - 18)
    bounds.maxX = Math.max(bounds.maxX, node.x + node.radius + labelPad)
    bounds.maxY = Math.max(bounds.maxY, node.y + node.radius + 18)
  }

  if (connected.length && graph.isolatedCenter && graph.isolatedRadius > 0) {
    bounds.minX = Math.min(bounds.minX, graph.isolatedCenter.x - graph.isolatedRadius)
    bounds.minY = Math.min(bounds.minY, graph.isolatedCenter.y - graph.isolatedRadius)
    bounds.maxX = Math.max(bounds.maxX, graph.isolatedCenter.x + graph.isolatedRadius)
    bounds.maxY = Math.max(bounds.maxY, graph.isolatedCenter.y + graph.isolatedRadius)
  }

  for (const cluster of graph.clusters) {
    if (connected.length && !cluster.connected) continue
    const labelPad = Math.min(96, cluster.label.length * 4 + 14)
    bounds.minX = Math.min(bounds.minX, cluster.x - labelPad)
    bounds.maxX = Math.max(bounds.maxX, cluster.x + labelPad)
    bounds.minY = Math.min(bounds.minY, cluster.y - cluster.radius - 34)
  }
  return bounds
}
