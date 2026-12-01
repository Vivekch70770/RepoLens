import dagre from '@dagrejs/dagre'
import type { View, ViewEdge, ViewNode } from './view'

export const NODE_W = 276
export const NODE_H = 82
export type GraphLayout = 'LR' | 'TB' | 'GRID'

function connectedComponents(nodes: ViewNode[], edges: ViewEdge[]): { nodes: ViewNode[]; edges: ViewEdge[] }[] {
  const adj = new Map<string, string[]>()
  for (const n of nodes) adj.set(n.id, [])
  for (const e of edges) {
    adj.get(e.source)?.push(e.target)
    adj.get(e.target)?.push(e.source)
  }
  const nodeMap = new Map(nodes.map((n) => [n.id, n]))
  const visited = new Set<string>()
  const components: { nodes: ViewNode[]; edges: ViewEdge[]; compIdx: number }[] = []
  const nodeToComp = new Map<string, number>()

  for (const n of nodes) {
    if (visited.has(n.id)) continue
    const queue = [n.id]
    visited.add(n.id)
    const compNodes: ViewNode[] = []
    const compIdx = components.length
    while (queue.length > 0) {
      const id = queue.shift()!
      const vn = nodeMap.get(id)
      if (vn) compNodes.push(vn)
      nodeToComp.set(id, compIdx)
      for (const next of adj.get(id) ?? []) {
        if (!visited.has(next)) {
          visited.add(next)
          queue.push(next)
        }
      }
    }
    components.push({ nodes: compNodes, edges: [], compIdx })
  }

  for (const e of edges) {
    const c = nodeToComp.get(e.source)
    if (c !== undefined && c === nodeToComp.get(e.target)) {
      components[c].edges.push(e)
    }
  }

  // Largest / most-connected components first
  components.sort((a, b) => b.nodes.length - a.nodes.length || b.edges.length - a.edges.length)
  return components.map(({ nodes: ns, edges: es }) => ({ nodes: ns, edges: es }))
}

function layoutDagreComponent(
  nodes: ViewNode[],
  edges: ViewEdge[],
  direction: 'LR' | 'TB',
): { positions: Record<string, { x: number; y: number }>; width: number; height: number } {
  if (nodes.length === 1) {
    return {
      positions: { [nodes[0].id]: { x: 0, y: 0 } },
      width: NODE_W,
      height: NODE_H,
    }
  }

  const g = new dagre.graphlib.Graph()
  g.setGraph({
    rankdir: direction,
    nodesep: direction === 'LR' ? 32 : 40,
    ranksep: direction === 'LR' ? 88 : 68,
    edgesep: 18,
    marginx: 0,
    marginy: 0,
    ranker: 'network-simplex',
    acyclicer: 'greedy',
  })
  g.setDefaultEdgeLabel(() => ({}))
  for (const n of nodes) g.setNode(n.id, { width: NODE_W, height: NODE_H })
  for (const e of edges) g.setEdge(e.source, e.target)
  dagre.layout(g)

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const raw: Record<string, { x: number; y: number }> = {}
  for (const n of nodes) {
    const p = g.node(n.id)
    const x = (p?.x ?? 0) - NODE_W / 2
    const y = (p?.y ?? 0) - NODE_H / 2
    raw[n.id] = { x, y }
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x + NODE_W)
    maxY = Math.max(maxY, y + NODE_H)
  }

  const normalized: Record<string, { x: number; y: number }> = {}
  for (const [id, p] of Object.entries(raw)) {
    normalized[id] = { x: p.x - minX, y: p.y - minY }
  }
  return {
    positions: normalized,
    width: Math.max(NODE_W, maxX - minX),
    height: Math.max(NODE_H, maxY - minY),
  }
}

/** Returns top-left positions keyed by view node id, packing disconnected components into a balanced canvas. */
export function layoutView(view: View, direction: GraphLayout = 'GRID'): Record<string, { x: number; y: number }> {
  if (view.nodes.length === 0) return {}

  if (direction === 'GRID') {
    const columns = Math.max(1, Math.ceil(Math.sqrt(view.nodes.length * 1.15)))
    const ordered = [...view.nodes].sort(
      (a, b) => (b.in_degree + b.out_degree) - (a.in_degree + a.out_degree) || a.label.localeCompare(b.label),
    )
    const positions: Record<string, { x: number; y: number }> = {}
    ordered.forEach((node, index) => {
      positions[node.id] = {
        x: 24 + (index % columns) * (NODE_W + 44),
        y: 24 + Math.floor(index / columns) * (NODE_H + 28),
      }
    })
    return positions
  }

  const comps = connectedComponents(view.nodes, view.edges)
  const laidOut = comps.map((c) => layoutDagreComponent(c.nodes, c.edges, direction))

  // Estimate target row width for balanced ~1.5:1 aspect ratio
  const totalArea = laidOut.reduce((sum, c) => sum + (c.width + 48) * (c.height + 48), 0)
  const maxCompW = Math.max(...laidOut.map((c) => c.width))
  const targetRowWidth = Math.max(maxCompW, Math.sqrt(totalArea * 1.45))

  const gapX = 56
  const gapY = 48
  let curX = 24
  let curY = 24
  let rowH = 0
  const finalPos: Record<string, { x: number; y: number }> = {}

  for (const comp of laidOut) {
    if (curX > 24 && curX + comp.width > targetRowWidth) {
      curX = 24
      curY += rowH + gapY
      rowH = 0
    }
    for (const [id, p] of Object.entries(comp.positions)) {
      finalPos[id] = { x: curX + p.x, y: curY + p.y }
    }
    curX += comp.width + gapX
    rowH = Math.max(rowH, comp.height)
  }

  return finalPos
}
