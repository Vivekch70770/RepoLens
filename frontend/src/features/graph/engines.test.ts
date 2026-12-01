import { describe, expect, it } from 'vitest'
import type { GraphNode } from '../../types/api'
import { nodeRadiusFor, runForceLayout } from './forceLayout'
import { buildTreemapTree, findTreemapNode, squarifyTreemap } from './treemap'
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

describe('forceLayout', () => {
  it('computes finite centered positions for all nodes', () => {
    const graph = runForceLayout(sampleView, 'degree', 60)
    expect(graph.nodes).toHaveLength(4)
    expect(graph.links).toHaveLength(3)
    for (const n of graph.nodes) {
      expect(Number.isFinite(n.x)).toBe(true)
      expect(Number.isFinite(n.y)).toBe(true)
      expect(n.radius).toBeGreaterThanOrEqual(4.5)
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
