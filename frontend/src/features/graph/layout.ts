import dagre from '@dagrejs/dagre'
import type { View, ViewEdge, ViewNode } from './view'

export const NODE_W = 276
export const NODE_H = 96
export const MODULE_NODE_H = 166
export type GraphLayout = 'LR' | 'TB' | 'GRID'
const MAX_NODES_PER_RANK = 8
const RANK_GAP = 88
const NODE_GAP = 32

export function nodeHeightFor(node: Pick<ViewNode, 'kind' | 'groupType'>): number {
  return node.kind === 'group' ? MODULE_NODE_H : NODE_H
}

export function nodeSizeFor(node: Pick<ViewNode, 'kind' | 'groupType'>): { width: number; height: number } {
  return { width: NODE_W, height: nodeHeightFor(node) }
}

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
      height: nodeHeightFor(nodes[0]),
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
  for (const n of nodes) g.setNode(n.id, nodeSizeFor(n))
  for (const e of edges) g.setEdge(e.source, e.target)
  dagre.layout(g)

  const ranks = new Map<number, ViewNode[]>()
  for (const node of nodes) {
    const position = g.node(node.id)
    const rank = Math.round(direction === 'LR' ? position.x : position.y)
    const group = ranks.get(rank) ?? []
    group.push(node)
    ranks.set(rank, group)
  }

  const positions: Record<string, { x: number; y: number }> = {}
  let width = 0
  let height = 0
  let rankOffset = 0
  const crossSizeFor = (node: ViewNode) => direction === 'LR' ? nodeHeightFor(node) : NODE_W
  for (const rank of [...ranks.keys()].sort((a, b) => a - b)) {
    const ordered = ranks.get(rank)!.sort((a, b) => {
      const aPosition = g.node(a.id)
      const bPosition = g.node(b.id)
      return direction === 'LR' ? aPosition.y - bPosition.y : aPosition.x - bPosition.x
    })
    const chunks: ViewNode[][] = []
    for (let index = 0; index < ordered.length; index += MAX_NODES_PER_RANK) {
      chunks.push(ordered.slice(index, index + MAX_NODES_PER_RANK))
    }

    const chunkSizes = chunks.map((chunk) => chunk.reduce(
      (total, node) => total + crossSizeFor(node), 0,
    ) + NODE_GAP * Math.max(0, chunk.length - 1))
    const maxChunkSize = Math.max(...chunkSizes)

    chunks.forEach((chunk, chunkIndex) => {
      let nodeOffset = (maxChunkSize - chunkSizes[chunkIndex]) / 2
      for (const node of chunk) {
        const crossSize = crossSizeFor(node)
        positions[node.id] = direction === 'LR'
          ? { x: rankOffset, y: nodeOffset }
          : { x: nodeOffset, y: rankOffset }
        nodeOffset += crossSize + NODE_GAP
      }
      rankOffset += NODE_W + RANK_GAP
    })

    if (direction === 'LR') height = Math.max(height, maxChunkSize)
    else width = Math.max(width, maxChunkSize)
  }

  if (direction === 'LR') width = rankOffset - RANK_GAP
  else height = rankOffset - RANK_GAP
  return {
    positions,
    width: Math.max(NODE_W, width),
    height: Math.max(NODE_H, height),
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
    const rowHeights: number[] = []
    for (let index = 0; index < ordered.length; index++) {
      const row = Math.floor(index / columns)
      rowHeights[row] = Math.max(rowHeights[row] ?? 0, nodeHeightFor(ordered[index]))
    }
    const rowTops: number[] = []
    for (let row = 0; row < rowHeights.length; row++) {
      rowTops[row] = row === 0 ? 24 : rowTops[row - 1] + rowHeights[row - 1] + 28
    }
    ordered.forEach((node, index) => {
      const row = Math.floor(index / columns)
      positions[node.id] = {
        x: 24 + (index % columns) * (NODE_W + 44),
        y: rowTops[row],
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
