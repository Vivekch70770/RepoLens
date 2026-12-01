import dagre from '@dagrejs/dagre'
import type { View } from './view'

export const NODE_W = 190
export const NODE_H = 46

/** Left-to-right layered layout. Returns top-left positions keyed by view node id. */
export function layoutView(view: View, direction: 'LR' | 'TB' = 'LR'): Record<string, { x: number; y: number }> {
  const g = new dagre.graphlib.Graph()
  g.setGraph({ rankdir: direction, nodesep: 24, ranksep: 70, marginx: 20, marginy: 20 })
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
