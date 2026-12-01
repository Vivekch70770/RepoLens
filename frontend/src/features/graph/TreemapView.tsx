import { ArrowDownToLine, ArrowUpFromLine, ChevronRight, FileCode2, Folder, Home, Layers } from 'lucide-react'
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { toPng } from 'html-to-image'
import type { TreemapColorBy, TreemapMetric } from '../../stores/graph'
import type { GraphNode } from '../../types/api'
import { complexityColor, formatBytes, formatNumber, languageColor } from '../../utils/format'
import { buildTreemapTree, findTreemapItem, findTreemapNode, squarifyTreemap, type TreemapItem, type TreemapRect } from './treemap'

export interface TreemapViewHandle {
  exportPng: (filename: string) => Promise<void>
  exportSvg: (filename: string) => void
  exportJson: (filename: string) => void
}

interface TreemapViewProps {
  nodes: GraphNode[]
  metric: TreemapMetric
  colorBy: TreemapColorBy
  path: string
  selectedId: string | null
  onPathChange: (path: string) => void
  onSelectFile: (id: string) => void
}

function tileColor(item: TreemapItem, colorBy: TreemapColorBy): string {
  if (colorBy === 'complexity') return complexityColor(item.maxComplexity)
  if (colorBy === 'language') return languageColor(item.language)
  return item.kind === 'dir' ? 'rgb(var(--fg))' : 'rgb(var(--muted))'
}

function collectFiles(item: TreemapItem, files: TreemapItem[] = []): TreemapItem[] {
  for (const child of item.children) {
    if (child.kind === 'file') files.push(child)
    else collectFiles(child, files)
  }
  return files
}

function countDirectories(item: TreemapItem): number {
  return item.children.reduce((count, child) =>
    count + (child.kind === 'dir' ? 1 + countDirectories(child) : 0), 0)
}

function downloadUrl(url: string, filename: string, revoke = false) {
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  if (revoke) setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const TreemapView = forwardRef<TreemapViewHandle, TreemapViewProps>(function TreemapView(
  { nodes, metric, colorBy, path, selectedId, onPathChange, onSelectFile },
  ref,
) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const [size, setSize] = useState({ width: 900, height: 520 })
  const [hover, setHover] = useState<{ item: TreemapItem; x: number; y: number } | null>(null)

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const update = () => {
      const r = el.getBoundingClientRect()
      if (r.width > 0 && r.height > 0) setSize({ width: Math.floor(r.width), height: Math.floor(r.height) })
    }
    update()
    const obs = new ResizeObserver(update)
    obs.observe(el)
    return () => obs.disconnect()
  }, [])

  const tree = useMemo(() => buildTreemapTree(nodes, metric), [nodes, metric])
  const currentRoot = useMemo(() => findTreemapNode(tree, path), [tree, path])

  // If currentRoot has only 1 child which is a dir and path is non-empty, still display cleanly
  const rects = useMemo(
    () => squarifyTreemap(currentRoot.children, 8, 8, Math.max(100, size.width - 16), Math.max(100, size.height - 16), 2),
    [currentRoot, size.width, size.height],
  )
  const selectedItem = useMemo(
    () => selectedId ? findTreemapItem(tree, selectedId) : null,
    [tree, selectedId],
  )
  const inspectorItem = selectedItem?.kind === 'file' ? selectedItem : currentRoot
  const inspectorFiles = useMemo(
    () => (inspectorItem.kind === 'file' ? [inspectorItem] : collectFiles(inspectorItem))
      .sort((a, b) => b.value - a.value)
      .slice(0, 5),
    [inspectorItem],
  )

  useImperativeHandle(ref, () => ({
    exportPng: async (filename: string) => {
      if (!wrapRef.current) return
      const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim().split(/\s+/).join(', ')
      const url = await toPng(wrapRef.current, { backgroundColor: `rgb(${bg})` })
      downloadUrl(url, filename)
    },
    exportSvg: (filename: string) => {
      if (!svgRef.current) return
      const serializer = new XMLSerializer()
      const svgStr = serializer.serializeToString(svgRef.current)
      const url = URL.createObjectURL(new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' }))
      downloadUrl(url, filename, true)
    },
    exportJson: (filename: string) => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(currentRoot, null, 2)], { type: 'application/json' }))
      downloadUrl(url, filename, true)
    },
  }), [currentRoot])

  const breadcrumbs = path ? path.split('/').filter(Boolean) : []

  const renderRect = (rect: TreemapRect, isNested = false) => {
    const { item, x, y, w, h, children } = rect
    if (w < 2 || h < 2) return null

    if (item.kind === 'dir' && children.length > 0) {
      return (
        <g key={item.id}>
          <rect
            x={x}
            y={y}
            width={w}
            height={h}
            rx={4}
            fill="rgb(var(--panel))"
            stroke="rgb(var(--line))"
            strokeWidth={1}
            className="cursor-pointer transition-colors duration-150 hover:stroke-fg/60"
            role="button"
            tabIndex={0}
            aria-label={`Open ${item.path}, ${item.files} files, ${formatNumber(item.loc)} lines of code`}
            onClick={() => onPathChange(item.path)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onPathChange(item.path)
              }
            }}
          />
          {w > 48 && (
            <g
              className="cursor-pointer"
              onClick={() => onPathChange(item.path)}
              onMouseMove={(e) => setHover({ item, x: e.clientX, y: e.clientY })}
              onMouseLeave={() => setHover(null)}
            >
              <rect x={x + 1} y={y + 1} width={Math.max(0, w - 2)} height={18} rx={3} fill="rgb(var(--raised))" />
              <text
                x={x + 7}
                y={y + 13}
                fontSize={10}
                fontWeight={600}
                fontFamily="JetBrains Mono, monospace"
                fill="rgb(var(--fg))"
              >
                {(() => {
                  const detail = w > 210
                    ? `${item.name} · ${formatNumber(item.files)} files · ${formatNumber(item.loc)} LOC · ${Math.round((item.value / Math.max(1, currentRoot.value)) * 100)}%`
                    : item.name
                  const maxChars = Math.max(3, Math.floor((w - 16) / 5.7))
                  return detail.length > maxChars ? `${detail.slice(0, Math.max(2, maxChars - 1))}…` : detail
                })()}
              </text>
            </g>
          )}
          {children.map((c) => renderRect(c, true))}
        </g>
      )
    }

    const fill = tileColor(item, colorBy)
    const selected = item.kind === 'file' && item.id === selectedId
    const showLabel = w > 54 && h > 22
    const showSub = w > 72 && h > 38

    return (
      <g
        key={item.id}
        className="cursor-pointer"
        role="button"
        tabIndex={0}
        aria-label={item.kind === 'dir'
          ? `Open directory ${item.path}`
          : `Select file ${item.path}, ${formatNumber(item.loc)} lines of code`}
        onClick={() => {
          if (item.kind === 'dir') onPathChange(item.path)
          else onSelectFile(item.id)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            if (item.kind === 'dir') onPathChange(item.path)
            else onSelectFile(item.id)
          }
        }}
        onMouseMove={(e) => setHover({ item, x: e.clientX, y: e.clientY })}
        onMouseLeave={() => setHover(null)}
      >
        <rect
          x={x + (isNested ? 1 : 0.5)}
          y={y + (isNested ? 1 : 0.5)}
          width={Math.max(1, w - (isNested ? 2 : 1))}
          height={Math.max(1, h - (isNested ? 2 : 1))}
          rx={3}
          fill={fill}
          fillOpacity={selected ? 0.42 : item.kind === 'dir' ? 0.08 : colorBy === 'monochrome' ? 0.26 : 0.24}
          stroke={selected ? 'rgb(var(--fg))' : item.kind === 'dir' ? 'rgb(var(--line))' : fill}
          strokeOpacity={selected ? 0.95 : item.kind === 'dir' ? 1 : 0.65}
          strokeWidth={selected ? 1.8 : 1}
          className="transition-[fill,stroke,fill-opacity] duration-150"
        />
        {showLabel && (
          <text
            x={x + 6}
            y={y + 15}
            fontSize={11}
            fontWeight={500}
            fontFamily="Inter Variable, system-ui, sans-serif"
            fill="rgb(var(--fg))"
            style={{ pointerEvents: 'none' }}
          >
            {item.name.length > Math.floor((w - 12) / 6.5)
              ? `${item.name.slice(0, Math.max(3, Math.floor((w - 12) / 6.5) - 1))}…`
              : item.name}
          </text>
        )}
        {showSub && (
          <text
            x={x + 6}
            y={y + 29}
            fontSize={9.5}
            fontFamily="JetBrains Mono, monospace"
            fill="rgb(var(--muted))"
            style={{ pointerEvents: 'none' }}
          >
            {metric === 'size' ? formatBytes(item.size) : `${formatNumber(item.loc)} LOC`}
          </text>
        )}
      </g>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-bg">
      <div className="flex min-h-9 items-center gap-1 overflow-x-auto border-b border-line bg-panel/60 px-3 py-1.5 text-xs">
        <button
          type="button"
          onClick={() => onPathChange('')}
          className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 font-medium transition-colors ${
            path === '' ? 'bg-raised text-fg' : 'text-muted hover:bg-raised hover:text-fg'
          }`}
        >
          <Home className="h-3 w-3" />
          <span>Repository</span>
        </button>
        {breadcrumbs.map((seg, idx) => {
          const target = breadcrumbs.slice(0, idx + 1).join('/')
          const active = idx === breadcrumbs.length - 1
          return (
            <span key={target} className="inline-flex shrink-0 items-center gap-1">
              <ChevronRight className="h-3 w-3 text-muted" />
              <button
                type="button"
                onClick={() => onPathChange(target)}
                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono transition-colors ${
                  active ? 'bg-raised font-medium text-fg' : 'text-muted hover:bg-raised hover:text-fg'
                }`}
              >
                <Folder className="h-3 w-3 text-muted" />
                <span>{seg}</span>
              </button>
            </span>
          )
        })}
        <span className="ml-auto shrink-0 font-mono text-[10px] text-muted">
          {formatNumber(currentRoot.files)} files · {metric === 'size' ? formatBytes(currentRoot.size) : `${formatNumber(currentRoot.loc)} LOC`}
        </span>
      </div>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <div ref={wrapRef} className="relative min-h-[260px] min-w-0 flex-1 overflow-hidden">
          <svg
            ref={svgRef}
            width={size.width}
            height={size.height}
            viewBox={`0 0 ${size.width} ${size.height}`}
            className="block h-full w-full select-none"
            role="group"
            aria-label={`Repository treemap visualization at ${currentRoot.path || 'root'}`}
          >
            {rects.map((r) => renderRect(r))}
          </svg>

          {hover && (
            <div
              className="card pointer-events-none fixed z-50 max-w-xs px-3 py-2 text-xs shadow-2xl"
              style={{
                left: Math.min(hover.x + 14, window.innerWidth - 260),
                top: Math.min(hover.y + 14, window.innerHeight - 130),
              }}
            >
              <div className="flex items-center gap-1.5 font-semibold text-fg">
                {hover.item.kind === 'dir' ? <Folder className="h-3.5 w-3.5 text-muted" /> : <FileCode2 className="h-3.5 w-3.5 text-muted" />}
                <span className="truncate">{hover.item.name}</span>
              </div>
              <div className="mt-0.5 truncate font-mono text-[10px] text-muted">{hover.item.path || 'Repository root'}</div>
              <div className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-0.5 text-[11px] text-muted">
                <span>{hover.item.kind === 'dir' ? `${hover.item.files} files` : (hover.item.language ?? 'Text')}</span>
                <span className="text-right font-mono">{formatNumber(hover.item.loc)} LOC</span>
                <span>{formatBytes(hover.item.size)}</span>
                <span className="text-right font-mono">Max CC {hover.item.maxComplexity}</span>
              </div>
              {hover.item.kind === 'dir' && (
                <div className="mt-1 border-t border-line pt-1 text-[10px] text-muted">Click to drill down</div>
              )}
            </div>
          )}
        </div>

        <aside
          className="flex h-[178px] shrink-0 flex-col border-t border-line bg-panel/60 md:h-auto md:w-[250px] md:border-l md:border-t-0"
          aria-label="Treemap details"
        >
          <header className="flex min-w-0 items-center gap-2 border-b border-line px-3 py-2.5">
            {inspectorItem.kind === 'dir'
              ? <Folder className="h-4 w-4 shrink-0 text-muted" />
              : <FileCode2 className="h-4 w-4 shrink-0 text-muted" />}
            <div className="min-w-0">
              <h3 className="truncate text-xs font-semibold text-fg">{inspectorItem.name}</h3>
              <p className="truncate font-mono text-[10px] text-muted">{inspectorItem.path || 'Repository root'}</p>
            </div>
          </header>
          <div className="min-h-0 flex-1 space-y-3 overflow-auto p-3 text-[11px]">
            <div className="grid grid-cols-2 gap-1.5">
              {inspectorItem.kind === 'dir' ? (
                <>
                  <InspectorStat label="Files" value={formatNumber(inspectorItem.files)} />
                  <InspectorStat label="Directories" value={formatNumber(countDirectories(inspectorItem))} />
                </>
              ) : (
                <>
                  <InspectorStat label="Language" value={inspectorItem.language ?? 'Text'} />
                  <InspectorStat label="Size" value={formatBytes(inspectorItem.size)} />
                </>
              )}
              <InspectorStat label="LOC" value={formatNumber(inspectorItem.loc)} />
              <InspectorStat label="Max CC" value={formatNumber(inspectorItem.maxComplexity)} />
              <InspectorStat label="Incoming" value={formatNumber(inspectorItem.inDegree)} icon="incoming" />
              <InspectorStat label="Outgoing" value={formatNumber(inspectorItem.outDegree)} icon="outgoing" />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] text-muted">
                <span>Repository LOC share</span>
                <span className="font-mono tabular-nums">{tree.loc ? `${((inspectorItem.loc / tree.loc) * 100).toFixed(1)}%` : '0%'}</span>
              </div>
              <div className="h-1 overflow-hidden rounded-full bg-raised">
                <div
                  className="h-full bg-fg transition-[width] duration-200"
                  style={{ width: `${tree.loc ? Math.min(100, (inspectorItem.loc / tree.loc) * 100) : 0}%` }}
                />
              </div>
            </div>
            <div>
              <h4 className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
                {inspectorItem.kind === 'dir' ? `Largest files (${inspectorFiles.length})` : 'Selected file'}
              </h4>
              <ul className="space-y-1">
                {inspectorFiles.map((file) => (
                  <li key={file.id}>
                    <button
                      type="button"
                      onClick={() => onSelectFile(file.path)}
                      className={`flex w-full min-w-0 items-center gap-1.5 rounded px-1.5 py-1 text-left transition-colors ${
                        file.id === selectedId ? 'bg-raised text-fg' : 'text-muted hover:bg-raised hover:text-fg'
                      }`}
                      title={file.path}
                    >
                      <FileCode2 className="h-3 w-3 shrink-0" />
                      <span className="min-w-0 flex-1 truncate font-mono">{file.name}</span>
                      <span className="shrink-0 font-mono text-[9px] tabular-nums">
                        {metric === 'size' ? formatBytes(file.size) : `${formatNumber(file.loc)} LOC`}
                      </span>
                    </button>
                  </li>
                ))}
                {inspectorFiles.length === 0 && <li className="text-[10px] text-muted">No files in this directory.</li>}
              </ul>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
})

function InspectorStat({ label, value, icon }: { label: string; value: string; icon?: 'incoming' | 'outgoing' }) {
  const Icon = icon === 'incoming' ? ArrowDownToLine : icon === 'outgoing' ? ArrowUpFromLine : Layers
  return (
    <div className="min-w-0 rounded border border-line bg-bg px-2 py-1.5">
      <div className="flex items-center gap-1 text-[9px] uppercase tracking-wide text-muted">
        {icon && <Icon className="h-2.5 w-2.5" />}
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-0.5 truncate font-mono text-[11px] font-semibold tabular-nums text-fg">{value}</div>
    </div>
  )
}
