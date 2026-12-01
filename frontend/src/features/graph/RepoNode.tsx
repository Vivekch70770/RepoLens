import { Handle, Position, type NodeProps } from '@xyflow/react'
import { Folder, FileCode2 } from 'lucide-react'
import { memo } from 'react'
import { languageColor } from '../../utils/format'
import { NODE_H, NODE_W } from './layout'

export interface RepoNodeData extends Record<string, unknown> {
  label: string; kind: 'file' | 'group'; language: string | null; files: number; loc: number; dim: boolean; selected: boolean; match: boolean
  layout: 'LR' | 'TB' | 'GRID'
}

function RepoNodeInner({ data }: NodeProps) {
  const d = data as RepoNodeData
  const isGroup = d.kind === 'group'
  const vertical = d.layout === 'TB'
  return (
    <div
      style={{ width: NODE_W, height: NODE_H, opacity: d.dim ? 0.22 : 1, borderLeft: `4px solid ${isGroup ? 'rgb(var(--teal))' : languageColor(d.language)}` }}
      className={`flex flex-col justify-center gap-1 rounded-lg border bg-panel px-3.5 text-[13px] shadow-sm transition-opacity ${d.selected ? 'border-accent ring-2 ring-accent/40' : 'border-line'}`}
      title={d.label}
    >
      <Handle type="target" position={vertical ? Position.Top : Position.Left} className="!h-2 !w-2 !border-2 !border-panel !bg-muted" />
      <div className="flex items-center gap-1.5">
        {isGroup
          ? <Folder className="h-4 w-4 shrink-0 text-teal" />
          : <FileCode2 className="h-4 w-4 shrink-0" style={{ color: languageColor(d.language) }} />}
        <span className="truncate font-semibold" title={d.label}>{d.label}</span>
      </div>
      <div className="truncate pl-6 text-[11px] text-muted">
        {isGroup ? `${d.files} files · ${d.loc.toLocaleString()} LOC` : `${d.language ?? 'Text'} · ${d.loc.toLocaleString()} LOC`}
      </div>
      <Handle type="source" position={vertical ? Position.Bottom : Position.Right} className="!h-2 !w-2 !border-2 !border-panel !bg-muted" />
    </div>
  )
}
export const RepoNode = memo(RepoNodeInner)
