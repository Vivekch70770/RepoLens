import type { GraphData, GraphEdge, GraphNode } from '../../types/api'

export type Granularity = 'files' | 'folders' | 'modules'

export interface ViewNode {
  id: string
  label: string
  kind: 'file' | 'group'
  groupType?: 'folder' | 'module'
  language: string | null
  files: number
  loc: number
  in_degree: number
  out_degree: number
  members: string[]
  path: string
}
export interface ViewEdge { id: string; source: string; target: string; kind: 'verified' | 'inferred'; weight: number; cyclic: boolean }
export interface View { nodes: ViewNode[]; edges: ViewEdge[] }

export interface ViewOptions {
  granularity: Granularity
  depth: number
  collapsed: string[]
  showInferred: boolean
  hiddenLanguages: string[]
  hideTests: boolean
  query: string
}

const folderAtDepth = (folder: string, depth: number) => folder.split('/').filter(Boolean).slice(0, depth).join('/') || '(root)'

function groupKey(n: GraphNode, o: ViewOptions): { key: string; type?: 'folder' | 'module' } | null {
  if (o.granularity === 'folders') return { key: folderAtDepth(n.folder, o.depth), type: 'folder' }
  if (o.granularity === 'modules') return { key: n.module || '(root)', type: 'module' }
  const collapsedAncestor = o.collapsed
    .filter((c) => n.id.startsWith(c + '/'))
    .sort((a, b) => a.length - b.length)[0]
  return collapsedAncestor ? { key: collapsedAncestor, type: 'folder' } : null
}

/** Applies filters and aggregates nodes into folder/module groups according to the options. */
export function buildView(data: GraphData, o: ViewOptions): View {
  const hidden = new Set(o.hiddenLanguages)
  const q = o.query.trim().toLowerCase()
  const nodes = data.nodes.filter((n) => !(o.hideTests && n.is_test) && !(n.language && hidden.has(n.language)) && (!q || n.id.toLowerCase().includes(q)))
  const keep = new Map<string, string>() // original id -> view id
  const out = new Map<string, ViewNode>()
  for (const n of nodes) {
    const g = groupKey(n, o)
    if (g) {
      keep.set(n.id, `group:${g.key}`)
      const cur = out.get(`group:${g.key}`) ?? {
        id: `group:${g.key}`, label: g.key.split('/').pop() || g.key, kind: 'group' as const, groupType: g.type, language: null,
        files: 0, loc: 0, in_degree: 0, out_degree: 0, members: [], path: g.key,
      }
      cur.files += 1; cur.loc += n.loc; cur.members.push(n.id)
      out.set(cur.id, cur)
    } else {
      keep.set(n.id, n.id)
      out.set(n.id, { id: n.id, label: n.label, kind: 'file', language: n.language, files: 1, loc: n.loc, in_degree: n.in_degree, out_degree: n.out_degree, members: [n.id], path: n.id })
    }
  }
  const agg = new Map<string, ViewEdge>()
  for (const e of data.edges as GraphEdge[]) {
    if (!o.showInferred && e.kind === 'inferred') continue
    const s = keep.get(e.source), t = keep.get(e.target)
    if (!s || !t || s === t) continue
    const id = `${s}->${t}`
    const cur = agg.get(id)
    if (cur) {
      cur.weight += e.weight
      if (e.kind === 'verified') cur.kind = 'verified'
    } else agg.set(id, { id, source: s, target: t, kind: e.kind, weight: e.weight, cyclic: false })
  }
  const edges = [...agg.values()]
  for (const e of edges) {
    const a = out.get(e.source), b = out.get(e.target)
    if (a) a.out_degree += 1
    if (b) b.in_degree += 1
  }
  const set = new Set(edges.map((e) => e.id))
  for (const e of edges) e.cyclic = e.kind === 'verified' && set.has(`${e.target}->${e.source}`)
  return { nodes: [...out.values()], edges }
}

export function connectedTo(view: View, id: string | null): { nodes: Set<string>; edges: Set<string> } {
  const nodes = new Set<string>(), edges = new Set<string>()
  if (!id) return { nodes, edges }
  nodes.add(id)
  for (const e of view.edges) if (e.source === id || e.target === id) { edges.add(e.id); nodes.add(e.source); nodes.add(e.target) }
  return { nodes, edges }
}

/** Distinct folders that contain at least one file node (for expand/collapse controls). */
export function foldersOf(data: GraphData, maxDepth = 3): string[] {
  const set = new Set<string>()
  for (const n of data.nodes) {
    const parts = n.folder.split('/').filter(Boolean)
    for (let i = 1; i <= Math.min(parts.length, maxDepth); i++) set.add(parts.slice(0, i).join('/'))
  }
  return [...set].sort()
}
