import { describe, expect, it } from 'vitest'
import type { GraphNode } from '../../types/api'
import { forceGraphBounds, nodeRadiusFor, runForceLayout } from './forceLayout'
import { buildTreemapTree, findTreemapItem, findTreemapNode, squarifyTreemap } from './treemap'
import type { View } from './view'

const sampleView: View = {
  nodes: [
    { id: 'src/app.py', label: 'app.py', kind: 'file', language: 'Python', files: 1, loc: 220, in_degree: 1, out_degree: 2, members: ['src/app.py'], path: 'src/app.py', folder: 'src', module: 'src' },
    { id: 'src/routes.py', label: 'routes.py', kind: 'file', language: 'Python', files: 1, loc: 140, in_degree: 2, out_degree: 1, members: ['src/routes.py'], path: 'src/routes.py', folder: 'src', module: 'src' },
    { id: 'src/utils.py', label: 'utils.py', kind: 'file', language: 'Python', files: 1, loc: 80, in_degree: 2, out_degree: 0, members: ['src/utils.py'], path: 'src/utils.py', folder: 'src', module: 'src' },
    { id: 'tests/test_app.py', label: 'test_app.py', kind: 'file', language: 'Python', files: 1, loc: 90, in_degree: 0, out_degree: 1, members: ['tests/test_app.py'], path: 'tests/test_app.py', folder: 'tests', module: 'tests' },
  ],
  edges: [
    { id: 'src/app.py->src/routes.py', source: 'src/app.py', target: 'src/routes.py', kind: 'verified', kinds: ['verified'], weight: 1, cyclic: false },
    { id: 'src/routes.py->src/utils.py', source: 'src/routes.py', target: 'src/utils.py', kind: 'verified', kinds: ['verified'], weight: 1, cyclic: false },
    { id: 'tests/test_app.py->src/app.py', source: 'tests/test_app.py', target: 'src/app.py', kind: 'inferred', kinds: ['inferred'], weight: 1, cyclic: false },
  ],
}

function clusteredView(clusterCount: number, nodesPerCluster: number): View {
  const nodes: View['nodes'] = []
  const edges: View['edges'] = []
  for (let cluster = 0; cluster < clusterCount; cluster++) {
    for (let index = 0; index < nodesPerCluster; index++) {
      const path = `src/module-${cluster}/file-${index}.ts`
      nodes.push({
        id: path,
        label: `file-${index}.ts`,
        kind: 'file',
        language: 'TypeScript',
        files: 1,
        loc: 100 + index * 10,
        in_degree: 0,
        out_degree: 0,
        members: [path],
        path,
        folder: `src/module-${cluster}`,
        module: `src/module-${cluster}`,
      })
    }
  }
  const addEdge = (source: string, target: string) => {
    edges.push({ id: `${source}->${target}`, source, target, kind: 'verified', kinds: ['verified'], weight: 1, cyclic: false })
  }
  for (let cluster = 0; cluster < clusterCount; cluster++) {
    const first = cluster * nodesPerCluster
    for (let index = 1; index < nodesPerCluster; index++) {
      addEdge(nodes[first].id, nodes[first + index].id)
    }
    addEdge(nodes[first].id, nodes[((cluster + 1) % clusterCount) * nodesPerCluster].id)
  }
  for (const edge of edges) {
    const source = nodes.find((node) => node.id === edge.source)!
    const target = nodes.find((node) => node.id === edge.target)!
    source.out_degree += 1
    target.in_degree += 1
  }
  return { nodes, edges }
}

describe('forceLayout', () => {
  it('computes finite centered positions for all nodes', () => {
    const graph = runForceLayout(sampleView, 'degree', 60)
    expect(graph.nodes).toHaveLength(4)
    expect(graph.links).toHaveLength(3)
    for (const n of graph.nodes) {
      expect(Number.isFinite(n.x)).toBe(true)
      expect(Number.isFinite(n.y)).toBe(true)
      expect(n.radius).toBeGreaterThan(0)
    }
    const meanX = graph.nodes.reduce((s, n) => s + n.x, 0) / graph.nodes.length
    const meanY = graph.nodes.reduce((s, n) => s + n.y, 0) / graph.nodes.length
    expect(Math.abs(meanX)).toBeLessThan(1e-6)
    expect(Math.abs(meanY)).toBeLessThan(1e-6)
  })

  it('scales node radius by degree or loc', () => {
    const hub = sampleView.nodes[1]
    const leaf = sampleView.nodes[3]
    expect(nodeRadiusFor(hub, 'degree')).toBeGreaterThan(nodeRadiusFor(leaf, 'degree'))
    expect(nodeRadiusFor(sampleView.nodes[0], 'loc')).toBeGreaterThan(nodeRadiusFor(sampleView.nodes[2], 'loc'))
  })

  it('keeps actual module clusters separated and prevents node overlap', () => {
    const graph = runForceLayout(sampleView, 'degree', 120)
    const centers = new Map<string, { x: number; y: number; count: number }>()
    for (const node of graph.nodes) {
      const center = centers.get(node.cluster) ?? { x: 0, y: 0, count: 0 }
      center.x += node.x
      center.y += node.y
      center.count += 1
      centers.set(node.cluster, center)
    }

    const [a, b] = [...centers.values()]
    const centroidDistance = Math.hypot(a.x / a.count - b.x / b.count, a.y / a.count - b.y / b.count)
    expect(centroidDistance).toBeGreaterThan(150)

    for (let i = 0; i < graph.nodes.length; i++) {
      for (let j = i + 1; j < graph.nodes.length; j++) {
        const aNode = graph.nodes[i]
        const bNode = graph.nodes[j]
        expect(Math.hypot(aNode.x - bNode.x, aNode.y - bNode.y)).toBeGreaterThan(aNode.radius + bNode.radius)
      }
    }
  })

  it('keeps connected module centers separated in a multi-cluster graph', () => {
    const graph = runForceLayout(clusteredView(8, 8), 'degree', 90)
    const clusters = graph.clusters.filter((cluster) => cluster.connected)
    expect(clusters).toHaveLength(8)
    let nearestCenterDistance = Infinity
    for (let i = 0; i < clusters.length; i++) {
      for (let j = i + 1; j < clusters.length; j++) {
        nearestCenterDistance = Math.min(nearestCenterDistance, Math.hypot(
          clusters[i].x - clusters[j].x,
          clusters[i].y - clusters[j].y,
        ))
      }
    }
    expect(nearestCenterDistance).toBeGreaterThan(180)
    for (const node of graph.nodes) {
      expect(Number.isFinite(node.x) && Number.isFinite(node.y)).toBe(true)
    }
  })

  it('adapts cluster distribution to portrait and landscape viewports', () => {
    const view = clusteredView(8, 8)
    const landscape = forceGraphBounds(runForceLayout(view, 'degree', 70, 'horizontal'))!
    const portrait = forceGraphBounds(runForceLayout(view, 'degree', 70, 'vertical'))!
    const landscapeRatio = (landscape.maxX - landscape.minX) / (landscape.maxY - landscape.minY)
    const portraitRatio = (portrait.maxX - portrait.minX) / (portrait.maxY - portrait.minY)
    expect(landscapeRatio).toBeGreaterThan(1.3)
    expect(portraitRatio).toBeLessThan(0.9)
  })

  it('bounds unlinked files as a compact orbit instead of treating raw degree counts as links', () => {
    const isolatedNodes = Array.from({ length: 60 }, (_, index) => {
      const path = `tests/generated-${index}/file.ts`
      return {
        id: path,
        label: 'file.ts',
        kind: 'file' as const,
        language: 'TypeScript',
        files: 1,
        loc: 20,
        in_degree: 2,
        out_degree: 3,
        members: [path],
        path,
        folder: `tests/generated-${index}`,
        module: `tests/generated-${index}`,
      }
    })
    const connectedView = clusteredView(1, 8)
    const graph = runForceLayout({
      nodes: [...connectedView.nodes, ...isolatedNodes],
      edges: connectedView.edges,
    }, 'degree', 90)
    const bounds = forceGraphBounds(graph)
    expect(bounds).not.toBeNull()
    expect(graph.isolatedCenter).not.toBeNull()
    expect(graph.isolatedRadius).toBeLessThan(360)
    expect(bounds!.maxX - bounds!.minX).toBeLessThan(900)
    expect(bounds!.maxY - bounds!.minY).toBeLessThan(900)
  })

  it('handles a larger repository view without non-finite positions', () => {
    const graph = runForceLayout(clusteredView(12, 24), 'degree', 70)
    expect(graph.nodes).toHaveLength(288)
    expect(graph.links.length).toBeGreaterThan(250)
    for (const node of graph.nodes) {
      expect(Number.isFinite(node.x) && Number.isFinite(node.y)).toBe(true)
    }
  })
})

describe('treemap', () => {
  const rawNodes: GraphNode[] = [
    { id: 'src/core/app.py', label: 'app.py', folder: 'src/core', language: 'Python', loc: 300, size: 9000, functions: 12, classes: 2, max_complexity: 8, in_degree: 2, out_degree: 3, module: 'src', is_test: false },
    { id: 'src/core/ctx.py', label: 'ctx.py', folder: 'src/core', language: 'Python', loc: 120, size: 3600, functions: 5, classes: 1, max_complexity: 4, in_degree: 4, out_degree: 1, module: 'src', is_test: false },
    { id: 'tests/test_app.py', label: 'test_app.py', folder: 'tests', language: 'Python', loc: 80, size: 2200, functions: 4, classes: 0, max_complexity: 2, in_degree: 0, out_degree: 2, module: 'tests', is_test: true },
  ]

  it('builds hierarchical tree with rolled up metrics and drill-down lookup', () => {
    const root = buildTreemapTree(rawNodes, 'loc')
    expect(root.loc).toBe(500)
    expect(root.files).toBe(3)
    expect(root.maxComplexity).toBe(8)

    const srcCore = findTreemapNode(root, 'src/core')
    expect(srcCore.files).toBe(2)
    expect(srcCore.loc).toBe(420)
    expect(srcCore.inDegree).toBe(6)
    expect(srcCore.outDegree).toBe(4)
    expect(findTreemapItem(root, 'src/core/app.py')).toMatchObject({
      kind: 'file',
      loc: 300,
      size: 9000,
      inDegree: 2,
      outDegree: 3,
    })
  })

  it('lays out squarified rectangles inside bounds with positive dimensions', () => {
    const root = buildTreemapTree(rawNodes, 'loc')
    const rects = squarifyTreemap(root.children, 0, 0, 800, 500, 1)
    expect(rects).toHaveLength(2)
    for (const r of rects) {
      expect(r.w).toBeGreaterThan(0)
      expect(r.h).toBeGreaterThan(0)
      expect(r.x).toBeGreaterThanOrEqual(0)
      expect(r.y).toBeGreaterThanOrEqual(0)
      expect(r.x + r.w).toBeLessThanOrEqual(800.1)
      expect(r.y + r.h).toBeLessThanOrEqual(500.1)
    }
  })
})
