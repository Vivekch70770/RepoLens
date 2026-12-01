import { describe, expect, it } from 'vitest'
import type { GraphData, GraphNode } from '../../types/api'
import { buildView, connectedTo, defaultGranularityForNodeCount, focusView, foldersOf, type ViewOptions } from './view'

const node = (id: string, extra: Partial<GraphNode> = {}): GraphNode => ({
  id, label: id.split('/').pop()!, folder: id.split('/').slice(0, -1).join('/'), language: 'Python', loc: 10, size: 100, functions: 1, classes: 0,
  max_complexity: 1, in_degree: 0, out_degree: 0, module: id.split('/')[0], is_test: false, ...extra,
})
const data: GraphData = {
  nodes: [node('a/x.py'), node('a/y.py'), node('b/z.py', { language: 'Go' }), node('tests/t.py', { is_test: true })],
  edges: [
    { source: 'a/x.py', target: 'a/y.py', kind: 'verified', reason: null, weight: 1 },
    { source: 'a/y.py', target: 'b/z.py', kind: 'verified', reason: null, weight: 2 },
    { source: 'b/z.py', target: 'a/y.py', kind: 'verified', reason: null, weight: 1 },
    { source: 'tests/t.py', target: 'a/x.py', kind: 'inferred', reason: 'naming', weight: 1 },
  ],
  truncated: false, total_nodes: 4,
}
const opts = (o: Partial<ViewOptions> = {}): ViewOptions => ({ granularity: 'files', depth: 1, collapsed: [], expandedFolders: [], expandedModules: [], showInferred: true, hiddenLanguages: [], hideTests: false, query: '', ...o })

describe('buildView', () => {
  it('keeps typical graphs at file granularity and groups very large graphs', () => {
    expect(defaultGranularityForNodeCount(80)).toBe('files')
    expect(defaultGranularityForNodeCount(120)).toBe('files')
    expect(defaultGranularityForNodeCount(121)).toBe('folders')
  })

  it('keeps file nodes and flags mutual edges as cyclic', () => {
    const v = buildView(data, opts())
    expect(v.nodes).toHaveLength(4)
    expect(v.edges.find((e) => e.id === 'a/y.py->b/z.py')?.cyclic).toBe(true)
    expect(v.edges.find((e) => e.id === 'a/x.py->a/y.py')?.cyclic).toBe(false)
  })
  it('hides inferred edges and tests on request', () => {
    const v = buildView(data, opts({ showInferred: false, hideTests: true }))
    expect(v.nodes.map((n) => n.id)).not.toContain('tests/t.py')
    expect(v.edges.every((e) => e.kind === 'verified')).toBe(true)
  })
  it('filters by language and query', () => {
    expect(buildView(data, opts({ hiddenLanguages: ['Go'] })).nodes.map((n) => n.id)).not.toContain('b/z.py')
    expect(buildView(data, opts({ query: 'y.py' })).nodes).toHaveLength(1)
  })
  it('aggregates by folder and drops internal edges', () => {
    const v = buildView(data, opts({ granularity: 'folders', depth: 1 }))
    expect(v.nodes.map((n) => n.id).sort()).toEqual(['group:a', 'group:b', 'group:tests'])
    expect(v.nodes.find((n) => n.id === 'group:a')).toMatchObject({ files: 2, loc: 20 })
    expect(v.edges.find((e) => e.id === 'group:a->group:b')?.weight).toBe(2)
    expect(v.edges.some((e) => e.source === e.target)).toBe(false)
  })
  it('defaults architecture to module groups and expands selected modules to their files', () => {
    const grouped = buildView(data, opts({ granularity: 'modules' }))
    expect(grouped.nodes.map((item) => item.id).sort()).toEqual(['group:a', 'group:b', 'group:tests'])
    expect(grouped.nodes.find((item) => item.id === 'group:a')).toMatchObject({
      groupType: 'module',
      files: 2,
      loc: 20,
      members: ['a/x.py', 'a/y.py'],
    })

    const expanded = buildView(data, opts({ granularity: 'modules', expandedModules: ['a'] }))
    expect(expanded.nodes.map((item) => item.id)).toContain('a/x.py')
    expect(expanded.nodes.map((item) => item.id)).toContain('a/y.py')
    expect(expanded.nodes.map((item) => item.id)).toContain('group:b')
    expect(expanded.nodes.map((item) => item.id)).not.toContain('group:a')
  })
  it('retains both dependency kinds when parallel evidence is aggregated', () => {
    const mixed = {
      ...data,
      edges: [...data.edges, { source: 'a/y.py', target: 'b/z.py', kind: 'inferred' as const, reason: 'naming', weight: 1 }],
    }
    const edge = buildView(mixed, opts()).edges.find((e) => e.id === 'a/y.py->b/z.py')
    expect(edge?.kinds).toEqual(['verified', 'inferred'])
    expect(edge?.kind).toBe('verified')
  })
  it('collapses individual folders in file mode', () => {
    const v = buildView(data, opts({ collapsed: ['a'] }))
    expect(v.nodes.map((n) => n.id)).toContain('group:a')
    expect(v.nodes.map((n) => n.id)).not.toContain('a/x.py')
    expect(v.edges.find((e) => e.source === 'group:a' && e.target === 'b/z.py')).toBeTruthy()
  })
  it('expands one folder while keeping other folders grouped', () => {
    const v = buildView(data, opts({ granularity: 'folders', depth: 1, expandedFolders: ['a'] }))
    expect(v.nodes.map((n) => n.id)).toContain('a/x.py')
    expect(v.nodes.map((n) => n.id)).toContain('a/y.py')
    expect(v.nodes.map((n) => n.id)).toContain('group:b')
    expect(v.nodes.map((n) => n.id)).not.toContain('group:a')
  })
  it('focuses a file and its direct incoming and outgoing dependencies', () => {
    const focused = focusView(buildView(data, opts()), 'a/y.py')
    expect(focused.nodes.map((n) => n.id).sort()).toEqual(['a/x.py', 'a/y.py', 'b/z.py'])
    expect(focused.edges.map((e) => e.id).sort()).toEqual(['a/x.py->a/y.py', 'a/y.py->b/z.py', 'b/z.py->a/y.py'])
  })
  it('finds connected nodes and folders', () => {
    const v = buildView(data, opts())
    const c = connectedTo(v, 'a/y.py')
    expect([...c.nodes].sort()).toEqual(['a/x.py', 'a/y.py', 'b/z.py'])
    expect(connectedTo(v, null).nodes.size).toBe(0)
    expect(foldersOf(data)).toEqual(['a', 'b', 'tests'])
  })
})
