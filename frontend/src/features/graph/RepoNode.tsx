import { Handle, Position, type NodeProps } from '@xyflow/react'
import { Folder, FileCode2 } from 'lucide-react'
import { memo } from 'react'
import { languageColor } from '../../utils/format'
import { NODE_H, NODE_W } from './layout'

export interface RepoNodeData extends Record<string, unknown> {
  label: string; kind: 'file' | 'group'; language: string | null; files: number; loc: number; dim: boolean; selected: boolean; match: boolean
}

function RepoNodeInner({ data }: NodeProps) {
  const d = data as RepoNodeData
  const isGroup = d.kind === 'group'
  return (
    <div
      style={{ width: NODE_W, height: NODE_H, opacity: d.dim ? 0.25 : 1, borderLeft: `3px solid ${isGroup ? 'rgb(var(--teal))' : languageColor(d.language)}` }}
      className={`flex flex-col justify-center rounded-md border bg-panel px-2.5 text-xs transition-opacity ${d.selected ? 'border-accent ring-2 ring-accent/40' : 'border-line'}`}
      title={d.label}
    >
      <Handle type="target" position={Position.Left} className="!h-1.5 !w-1.5 !border-0 !bg-muted" />
      <div className="flex items-center gap-1.5">
        {isGroup ? <Folder className="h-3.5 w-3.5 shrink-0 text-teal" /> : <FileCode2 className="h-3.5 w-3.5 shrink-0 text-muted" />}
        <span className="truncate font-medium">{d.label}</span>
      </div>
      <div className="truncate pl-5 text-[10px] text-muted">{isGroup ? `${d.files} files · ${d.loc} LOC` : `${d.language ?? 'text'} · ${d.loc} LOC`}</div>
      <Handle type="source" position={Position.Right} className="!h-1.5 !w-1.5 !border-0 !bg-muted" />
    </div>
  )
}
export const RepoNode = memo(RepoNodeInner)
