import { describe, expect, it } from 'vitest'
import { layoutView, NODE_H, NODE_W } from './layout'
import type { View } from './view'

const view: View = {
  nodes: [
    { id: 'a', label: 'a', kind: 'file', language: 'TypeScript', files: 1, loc: 1, in_degree: 0, out_degree: 1, members: ['a'], path: 'a' },
    { id: 'b', label: 'b', kind: 'file', language: 'TypeScript', files: 1, loc: 1, in_degree: 1, out_degree: 0, members: ['b'], path: 'b' },
  ],
  edges: [{ id: 'a->b', source: 'a', target: 'b', kind: 'verified', kinds: ['verified'], weight: 1, cyclic: false }],
}

const mediumView: View = {
  nodes: Array.from({ length: 80 }, (_, index) => {
    const id = `pkg-${Math.floor(index / 10)}/file-${index}.py`
    return {
      id, label: `file-${index}.py`, kind: 'file' as const, language: 'Python', files: 1, loc: 20,
      in_degree: index % 5, out_degree: (index + 2) % 7, members: [id], path: id,
    }
  }),
  edges: Array.from({ length: 196 }, (_, index) => {
    const source = `pkg-${Math.floor((index % 80) / 10)}/file-${index % 80}.py`
    const targetIndex = (index * 7 + 1) % 80
    const target = `pkg-${Math.floor(targetIndex / 10)}/file-${targetIndex}.py`
    return { id: `${source}->${target}-${index}`, source, target, kind: 'verified' as const, kinds: ['verified'] as ('verified' | 'inferred')[], weight: 1, cyclic: false }
  }),
}

const fanOutView: View = {
  nodes: Array.from({ length: 25 }, (_, index) => {
    const id = index === 0 ? 'modules/core' : `modules/leaf-${index}`
    return {
      id,
      label: id,
      kind: 'group' as const,
      groupType: 'module' as const,
      language: 'TypeScript',
      files: 1,
      loc: 20,
      in_degree: index === 0 ? 0 : 1,
      out_degree: index === 0 ? 24 : 0,
      members: [id],
      path: id,
    }
  }),
  edges: Array.from({ length: 24 }, (_, index) => ({
    id: `modules/core->modules/leaf-${index + 1}`,
    source: 'modules/core',
    target: `modules/leaf-${index + 1}`,
    kind: 'verified' as const,
    kinds: ['verified'] as ('verified' | 'inferred')[],
    weight: 1,
    cyclic: false,
  })),
}

describe('layoutView', () => {
  it('orients layered layouts in the selected direction with readable node spacing', () => {
    const horizontal = layoutView(view, 'LR')
    const vertical = layoutView(view, 'TB')
    expect(horizontal.b.x).toBeGreaterThan(horizontal.a.x)
    expect(vertical.b.y).toBeGreaterThan(vertical.a.y)
  })

  it('places every node in a non-overlapping grid', () => {
    const positions = layoutView(view, 'GRID')
    expect(Object.keys(positions)).toHaveLength(view.nodes.length)
    expect(Math.abs(positions.a.x - positions.b.x) >= NODE_W || Math.abs(positions.a.y - positions.b.y) >= NODE_H).toBe(true)
    expect(positions.a.x).toBeGreaterThanOrEqual(0)
    expect(positions.a.y).toBeGreaterThanOrEqual(0)
  })

  it('keeps an 80-node, 196-edge graph in a balanced default layout', () => {
    const positions = layoutView(mediumView)
    const bounds = Object.values(positions)
    const width = Math.max(...bounds.map((position) => position.x + NODE_W)) - Math.min(...bounds.map((position) => position.x))
    const height = Math.max(...bounds.map((position) => position.y + NODE_H)) - Math.min(...bounds.map((position) => position.y))
    expect(mediumView.nodes).toHaveLength(80)
    expect(mediumView.edges).toHaveLength(196)
    expect(width / height).toBeLessThan(4)
  })

  it('reflows large dependency layers into balanced columns without overlapping modules', () => {
    const positions = layoutView(fanOutView, 'LR')
    const nodes = fanOutView.nodes.map((node) => ({
      ...positions[node.id],
      width: NODE_W,
      height: 166,
    }))
    const width = Math.max(...nodes.map((node) => node.x + node.width))
    const height = Math.max(...nodes.map((node) => node.y + node.height))

    expect(width / height).toBeLessThan(2)
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i]
        const b = nodes[j]
        expect(
          a.x + a.width <= b.x || b.x + b.width <= a.x
          || a.y + a.height <= b.y || b.y + b.height <= a.y,
        ).toBe(true)
      }
    }
  })
})
