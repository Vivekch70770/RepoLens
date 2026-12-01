import dagre from '@dagrejs/dagre'
import type { View } from './view'

export const NODE_W = 270
export const NODE_H = 76
export type GraphLayout = 'LR' | 'TB' | 'GRID'

/** Returns top-left positions keyed by view node id. */
export function layoutView(view: View, direction: GraphLayout = 'GRID'): Record<string, { x: number; y: number }> {
  if (direction === 'GRID') {
    const columns = Math.ceil(Math.sqrt(view.nodes.length))
    const ordered = [...view.nodes].sort((a, b) =>
      (b.in_degree + b.out_degree) - (a.in_degree + a.out_degree) || a.label.localeCompare(b.label),
    )
    const positions: Record<string, { x: number; y: number }> = {}
    ordered.forEach((node, index) => {
      positions[node.id] = {
        x: 24 + (index % columns) * (NODE_W + 64),
        y: 24 + Math.floor(index / columns) * (NODE_H + 28),
      }
    })
    return positions
  }

  const g = new dagre.graphlib.Graph()
  g.setGraph({
    rankdir: direction, nodesep: 44, ranksep: 80, edgesep: 20, marginx: 24, marginy: 24,
    ranker: 'network-simplex', acyclicer: 'greedy',
  })
  g.setDefaultEdgeLabel(() => ({}))
  for (const n of view.nodes) g.setNode(n.id, { width: NODE_W, height: NODE_H })
  for (const e of view.edges) g.setEdge(e.source, e.target)
  dagre.layout(g)
  const pos: Record<string, { x: number; y: number }> = {}
  for (const n of view.nodes) {
    const p = g.node(n.id)
    pos[n.id] = { x: (p?.x ?? 0) - NODE_W / 2, y: (p?.y ?? 0) - NODE_H / 2 }
  }
  return pos
}
