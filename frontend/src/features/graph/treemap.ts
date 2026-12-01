import type { GraphNode } from '../../types/api'

export interface TreemapItem {
  id: string
  name: string
  path: string
  kind: 'dir' | 'file'
  value: number
  loc: number
  size: number
  files: number
  language: string | null
  maxComplexity: number
  inDegree: number
  outDegree: number
  functions: number
  children: TreemapItem[]
}

export interface TreemapRect {
  item: TreemapItem
  x: number
  y: number
  w: number
  h: number
  children: TreemapRect[]
}

/** Builds a nested directory/file tree from filtered graph nodes. */
export function buildTreemapTree(
  nodes: GraphNode[],
  metric: 'loc' | 'size',
): TreemapItem {
  const root: TreemapItem = {
    id: '',
    name: 'Repository',
    path: '',
    kind: 'dir',
    value: 0,
    loc: 0,
    size: 0,
    files: 0,
    language: null,
    maxComplexity: 0,
    inDegree: 0,
    outDegree: 0,
    functions: 0,
    children: [],
  }

  const dirIndex = new Map<string, TreemapItem>([['', root]])

  const ensureDir = (dirPath: string): TreemapItem => {
    const existing = dirIndex.get(dirPath)
    if (existing) return existing
    const parts = dirPath.split('/').filter(Boolean)
    const parentPath = parts.slice(0, -1).join('/')
    const parent = ensureDir(parentPath)
    const dir: TreemapItem = {
      id: `dir:${dirPath}`,
      name: parts[parts.length - 1] || 'root',
      path: dirPath,
      kind: 'dir',
      value: 0,
      loc: 0,
      size: 0,
      files: 0,
      language: null,
      maxComplexity: 0,
      inDegree: 0,
      outDegree: 0,
      functions: 0,
      children: [],
    }
    parent.children.push(dir)
    dirIndex.set(dirPath, dir)
    return dir
  }

  for (const n of nodes) {
    const parts = n.id.split('/').filter(Boolean)
    const dirPath = parts.slice(0, -1).join('/')
    const parent = ensureDir(dirPath)
    const weight = metric === 'size' ? Math.max(1, n.size) : Math.max(1, n.loc)
    const fileItem: TreemapItem = {
      id: n.id,
      name: n.label,
      path: n.id,
      kind: 'file',
      value: weight,
      loc: n.loc,
      size: n.size,
      files: 1,
      language: n.language,
      maxComplexity: n.max_complexity,
      inDegree: n.in_degree,
      outDegree: n.out_degree,
      functions: n.functions,
      children: [],
    }
    parent.children.push(fileItem)
  }

  // Collapse single-child directory chains? No, keep exact paths so drill-down breadcrumbs stay accurate,
  // and roll up aggregate stats recursively.
  const rollup = (item: TreemapItem): void => {
    if (item.kind === 'file') return
    let val = 0
    let loc = 0
    let size = 0
    let files = 0
    let maxCc = 0
    let funcs = 0
    let inDegree = 0
    let outDegree = 0
    const langWeights = new Map<string, number>()

    for (const c of item.children) {
      rollup(c)
      val += c.value
      loc += c.loc
      size += c.size
      files += c.files
      maxCc = Math.max(maxCc, c.maxComplexity)
      funcs += c.functions
      inDegree += c.inDegree
      outDegree += c.outDegree
      if (c.language) langWeights.set(c.language, (langWeights.get(c.language) ?? 0) + c.value)
    }
    item.value = val
    item.loc = loc
    item.size = size
    item.files = files
    item.maxComplexity = maxCc
    item.functions = funcs
    item.inDegree = inDegree
    item.outDegree = outDegree
    let topLang: string | null = null
    let topW = -1
    for (const [lang, w] of langWeights) {
      if (w > topW) { topW = w; topLang = lang }
    }
    item.language = topLang
    item.children.sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
  }

  rollup(root)
  return root
}

export function findTreemapItem(root: TreemapItem, path: string): TreemapItem | null {
  if (root.path === path) return root
  for (const child of root.children) {
    const found = findTreemapItem(child, path)
    if (found) return found
  }
  return null
}

export function findTreemapNode(root: TreemapItem, path: string): TreemapItem {
  const found = findTreemapItem(root, path)
  return found?.kind === 'dir' ? found : root
}

function worstAspect(row: { area: number }[], sideLength: number): number {
  if (row.length === 0 || sideLength <= 0) return Infinity
  let sum = 0
  let minA = Infinity
  let maxA = 0
  for (const r of row) {
    sum += r.area
    if (r.area < minA) minA = r.area
    if (r.area > maxA) maxA = r.area
  }
  if (minA <= 0 || sum <= 0) return Infinity
  const s2 = sideLength * sideLength
  const sum2 = sum * sum
  return Math.max((s2 * maxA) / sum2, sum2 / (s2 * minA))
}

/** Bruls-Huizing-van Wijk squarified treemap layout for a bounding rectangle. */
export function squarifyTreemap(
  items: TreemapItem[],
  x: number,
  y: number,
  w: number,
  h: number,
  nestDepth = 1,
): TreemapRect[] {
  if (items.length === 0 || w <= 1 || h <= 1) return []
  const positive = items.filter((i) => i.value > 0).sort((a, b) => b.value - a.value)
  if (positive.length === 0) return []

  const totalValue = positive.reduce((s, i) => s + i.value, 0)
  const totalArea = w * h
  const scaled = positive.map((item) => ({
    item,
    area: (item.value / totalValue) * totalArea,
  }))

  const rects: TreemapRect[] = []
  let rx = x
  let ry = y
  let rw = w
  let rh = h

  let row: typeof scaled = []
  let idx = 0

  const flushRow = () => {
    if (row.length === 0) return
    const horizontal = rw >= rh
    const side = horizontal ? rh : rw
    const rowArea = row.reduce((s, r) => s + r.area, 0)
    const thickness = side > 0 ? rowArea / side : 0

    let offset = 0
    for (const r of row) {
      const length = thickness > 0 ? r.area / thickness : 0
      const bx = horizontal ? rx : rx + offset
      const by = horizontal ? ry + offset : ry
      const bw = horizontal ? thickness : length
      const bh = horizontal ? length : thickness

      let children: TreemapRect[] = []
      if (nestDepth > 0 && r.item.kind === 'dir' && r.item.children.length > 0 && bw > 24 && bh > 28) {
        const headerH = 20
        const pad = 3
        children = squarifyTreemap(
          r.item.children,
          bx + pad,
          by + headerH,
          Math.max(0, bw - pad * 2),
          Math.max(0, bh - headerH - pad),
          nestDepth - 1,
        )
      }

      rects.push({ item: r.item, x: bx, y: by, w: bw, h: bh, children })
      offset += length
    }

    if (horizontal) {
      rx += thickness
      rw = Math.max(0, rw - thickness)
    } else {
      ry += thickness
      rh = Math.max(0, rh - thickness)
    }
    row = []
  }

  while (idx < scaled.length) {
    const next = scaled[idx]
    const side = Math.min(rw, rh)
    if (row.length === 0 || worstAspect([...row, next], side) <= worstAspect(row, side)) {
      row.push(next)
      idx += 1
    } else {
      flushRow()
    }
  }
  flushRow()
  return rects
}
