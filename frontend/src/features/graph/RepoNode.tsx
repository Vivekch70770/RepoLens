import { Handle, Position, type NodeProps } from '@xyflow/react'
import { Boxes, ChevronRight, FileCode2, Folder } from 'lucide-react'
import { memo } from 'react'
import { formatNumber, languageColor } from '../../utils/format'
import { NODE_H, NODE_W } from './layout'

export interface RepoNodeData extends Record<string, unknown> {
  label: string
  path: string
  kind: 'file' | 'group'
  groupType?: 'folder' | 'module'
  language: string | null
  files: number
  loc: number
  inDegree: number
  outDegree: number
  maxComplexity?: number
  languageCounts?: Record<string, number>
  dim: boolean
  selected: boolean
  match: boolean
  layout: 'LR' | 'TB' | 'GRID'
  onExpandGroup?: (path: string, groupType?: 'folder' | 'module') => void
}

function RepoNodeInner({ data }: NodeProps) {
  const d = data as RepoNodeData
  const isGroup = d.kind === 'group'
  const vertical = d.layout === 'TB'

  const langSegments = isGroup && d.languageCounts
    ? Object.entries(d.languageCounts).sort((a, b) => b[1] - a[1]).slice(0, 5)
    : []
  const langTotal = langSegments.reduce((s, [, v]) => s + v, 0)

  const folderHint = !isGroup && d.path.includes('/')
    ? d.path.split('/').slice(0, -1).join('/')
    : d.language ?? 'Text'

  return (
    <div
      style={{ width: NODE_W, height: NODE_H, opacity: d.dim ? 0.2 : 1 }}
      className={`group relative flex flex-col justify-between overflow-hidden rounded-lg border bg-panel px-3 py-2.5 text-[13px] transition-all duration-150 ${
        d.selected
          ? 'border-accent shadow-lg ring-2 ring-accent/30'
          : isGroup
            ? 'border-line border-dashed hover:border-teal/60'
            : 'border-line hover:border-fg/25'
      }`}
      title={d.path}
    >
      <Handle type="target" position={vertical ? Position.Top : Position.Left} className="!h-2 !w-2 !border-2 !border-panel !bg-muted" />

      <div className="flex items-start gap-2">
        <div
          className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-line bg-raised"
        >
          {isGroup ? (
            d.groupType === 'module'
              ? <Boxes className="h-3.5 w-3.5 text-violet" />
              : <Folder className="h-3.5 w-3.5 text-teal" />
          ) : (
            <FileCode2 className="h-3.5 w-3.5" style={{ color: languageColor(d.language) }} />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate font-semibold leading-tight text-fg" title={d.label}>{d.label}</span>
          </div>
          <div className="mt-0.5 truncate font-mono text-[10.5px] text-muted" title={d.path}>
            {isGroup ? `${d.files} file${d.files === 1 ? '' : 's'} · ${d.groupType ?? 'group'}` : folderHint}
          </div>
        </div>
        {isGroup && d.groupType === 'folder' && d.onExpandGroup && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              d.onExpandGroup?.(d.path, d.groupType)
            }}
            title="Expand folder group"
            aria-label={`Expand ${d.label}`}
            className="nodrag inline-flex h-5 items-center gap-0.5 rounded border border-line bg-raised px-1.5 text-[10px] font-medium text-muted transition-colors hover:border-teal/50 hover:text-fg"
          >
            <span>Open</span>
            <ChevronRight className="h-2.5 w-2.5" />
          </button>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 text-[10.5px] text-muted">
        <div className="flex items-center gap-2 font-mono tabular-nums">
          <span>{formatNumber(d.loc)} LOC</span>
          {!isGroup && (d.maxComplexity ?? 0) > 10 && (
            <span className="rounded bg-warn/15 px-1 py-0.2 text-[10px] font-medium text-warn" title="Max cyclomatic complexity">
              CC {d.maxComplexity}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 font-mono tabular-nums">
          <span title="Incoming dependencies">{d.inDegree} in</span>
          <span className="text-line">·</span>
          <span title="Outgoing dependencies">{d.outDegree} out</span>
        </div>
      </div>

      {/* Bottom accent bar: multi-language breakdown for groups, single language stripe for files */}
      <div className="absolute inset-x-0 bottom-0 flex h-[2.5px] bg-raised">
        {isGroup && langTotal > 0 ? (
          langSegments.map(([lang, val]) => (
            <div key={lang} style={{ width: `${(val / langTotal) * 100}%`, background: languageColor(lang) }} />
          ))
        ) : (
          <div className="w-full" style={{ background: isGroup ? 'rgb(var(--teal))' : languageColor(d.language), opacity: 0.85 }} />
        )}
      </div>

      <Handle type="source" position={vertical ? Position.Bottom : Position.Right} className="!h-2 !w-2 !border-2 !border-panel !bg-muted" />
    </div>
  )
}

export const RepoNode = memo(RepoNodeInner)
