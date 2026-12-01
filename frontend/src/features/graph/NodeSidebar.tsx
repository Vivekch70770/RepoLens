import { Boxes, ChevronsDownUp, ChevronsUpDown, ExternalLink, FileCode2, Folder, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge, EdgeBadge, Spinner } from '../../components/ui'
import { useAsync } from '../../hooks/useAsync'
import { api } from '../../services/api'
import { useGraphUi } from '../../stores/graph'
import { formatBytes, formatNumber, languageColor } from '../../utils/format'
import type { ViewNode } from './view'

export function NodeSidebar({ analysisId, node, onClose, floating = false }: {
  analysisId: string
  node: ViewNode
  onClose: () => void
  floating?: boolean
}) {
  const { collapsed, expandedFolders, expandedModules, toggleCollapse, toggleExpandedFolder, toggleExpandedModule, granularity, depth, set } = useGraphUi()
  const isFile = node.kind === 'file'
  const folderKey = node.path.split('/').slice(0, -1).slice(0, depth).join('/') || '(root)'
  const file = useAsync(() => (isFile ? api.file(analysisId, node.path) : Promise.resolve(null)), [analysisId, node.id])
  const info = file.data?.info

  const selectDependency = (path: string) => {
    if (granularity === 'folders') {
      const folder = path.split('/').slice(0, -1).slice(0, depth).join('/') || '(root)'
      set({ expandedFolders: expandedFolders.includes(folder) ? expandedFolders : [...expandedFolders, folder], selected: path })
    } else {
      set({ selected: path })
    }
  }

  return (
    <aside
      className={`card flex h-full flex-col overflow-hidden ${
        floating ? 'w-full bg-panel/95 shadow-2xl backdrop-blur-md' : 'w-[336px] shrink-0'
      }`}
      aria-label="Node details"
    >
      <header className="flex items-start justify-between gap-2 border-b border-line px-3.5 py-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-line bg-raised">
            {isFile ? (
              <FileCode2 className="h-3.5 w-3.5" style={{ color: languageColor(node.language) }} />
            ) : node.groupType === 'module' ? (
              <Boxes className="h-3.5 w-3.5 text-muted" />
            ) : (
              <Folder className="h-3.5 w-3.5 text-muted" />
            )}
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-[13px] font-semibold text-fg" title={node.path}>{node.label}</h3>
            <p className="truncate font-mono text-[11px] text-muted" title={node.path}>{node.path}</p>
          </div>
        </div>
        <button className="btn btn-ghost px-1.5 py-1" onClick={onClose} aria-label="Close details"><X className="h-4 w-4" /></button>
      </header>

      <div className="flex-1 space-y-4 overflow-auto p-3.5 text-[13px]">
        {!isFile ? (
          <>
            <div className="surface-group grid grid-cols-2 divide-x divide-y divide-line">
              <Stat l="Files" v={node.files} />
              <Stat l="LOC" v={node.loc} />
              <Stat l="Incoming" v={node.in_degree} />
              <Stat l="Outgoing" v={node.out_degree} />
            </div>
            {node.groupType === 'folder' && (
              <button
                className="btn w-full"
                onClick={() => granularity === 'folders' ? toggleExpandedFolder(node.path) : toggleCollapse(node.path)}
              >
                <ChevronsUpDown className="h-3.5 w-3.5" />
                {granularity === 'folders' && expandedFolders.includes(node.path) ? 'Collapse folder' : 'Expand folder'}
              </button>
            )}
            {node.groupType === 'module' && (
              <button
                className="btn w-full"
                onClick={() => toggleExpandedModule(node.path)}
              >
                <ChevronsUpDown className="h-3.5 w-3.5" />
                {expandedModules.includes(node.path) ? 'Collapse module' : 'Expand module files'}
              </button>
            )}
            <div>
              <h4 className="label">Members ({node.members.length})</h4>
              <ul className="max-h-80 space-y-0.5 overflow-auto font-mono text-xs">
                {node.members.slice(0, 200).map((m) => (
                  <li key={m}>
                    <button
                      className="w-full truncate rounded px-2 py-1 text-left text-muted transition-colors hover:bg-raised hover:text-fg"
                      onClick={() => {
                        if (granularity === 'folders' && node.groupType === 'folder') {
                          set({ expandedFolders: expandedFolders.includes(node.path) ? expandedFolders : [...expandedFolders, node.path], selected: m })
                        } else {
                          set({ granularity: 'files', collapsed: collapsed.filter((c) => c !== node.path), selected: m })
                        }
                      }}
                    >
                      {m}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </>
        ) : file.loading ? (
          <div className="flex justify-center py-10"><Spinner /></div>
        ) : file.error ? (
          <p className="text-xs text-bad">{file.error}</p>
        ) : info && (
          <>
            <div className="flex flex-wrap gap-1.5">
              {info.language && <Badge tone="accent">{info.language}</Badge>}
              {info.is_test && <Badge>test</Badge>}
              {info.module && <Badge tone="teal" title="Detected module">{info.module}</Badge>}
              {info.parse_error && <Badge tone="warn" title={info.parse_error}>parse warning</Badge>}
            </div>

            <div className="surface-group grid grid-cols-3 divide-x divide-y divide-line">
              <Stat l="Incoming" v={node.in_degree} />
              <Stat l="Outgoing" v={node.out_degree} />
              <Stat l="LOC" v={info.loc} />
              <Stat l="Functions" v={info.functions.length} />
              <Stat l="Classes" v={info.classes.length} />
              <Stat l="Size" v={formatBytes(info.size)} />
            </div>

            <div className="flex items-center justify-between rounded-md border border-line bg-bg px-3 py-2 text-xs">
              <span className="text-muted">Max cyclomatic complexity</span>
              <span className="font-mono font-semibold tabular-nums text-fg">{info.max_complexity}</span>
            </div>

            <div className="flex flex-col gap-2">
              <Link className="btn btn-primary w-full text-xs" to={`../explorer?file=${encodeURIComponent(info.path)}`}>
                <ExternalLink className="h-3.5 w-3.5" /> Open in explorer
              </Link>
              {granularity === 'folders' ? (
                <button className="btn w-full text-xs" onClick={() => toggleExpandedFolder(folderKey)}>
                  <ChevronsDownUp className="h-3.5 w-3.5" /> Collapse folder
                </button>
              ) : info.path.includes('/') && (
                <button className="btn w-full text-xs" onClick={() => toggleCollapse(info.path.split('/').slice(0, -1).join('/'))}>
                  <ChevronsDownUp className="h-3.5 w-3.5" /> Collapse parent folder
                </button>
              )}
            </div>

            <DepList title="Imports (outgoing)" items={info.out_deps} onPick={selectDependency} />
            <DepList title="Imported by (incoming)" items={info.in_deps} onPick={selectDependency} />

            <div>
              <h4 className="label">Imported modules ({info.imports.length})</h4>
              <ul className="max-h-40 space-y-0.5 overflow-auto font-mono text-xs">
                {info.imports.map((i, k) => (
                  <li key={k} className="flex items-center gap-1.5 py-0.5">
                    <span className="truncate text-fg/90" title={i.raw}>{i.raw || '.'}</span>
                    <span className="ml-auto shrink-0 text-[11px] text-muted">
                      {i.external ? (i.stdlib ? 'builtin' : 'external') : i.resolved ? 'internal' : 'unresolved'}
                    </span>
                  </li>
                ))}
                {info.imports.length === 0 && <li className="text-muted">None</li>}
              </ul>
            </div>

            <div>
              <h4 className="label">Functions ({info.functions.length})</h4>
              <ul className="max-h-40 space-y-0.5 overflow-auto font-mono text-xs">
                {info.functions.slice(0, 100).map((f, k) => (
                  <li key={k} className="flex gap-2 py-0.5">
                    <span className="truncate" title={f.name}>{f.parent ? `${f.parent}.` : ''}{f.name}</span>
                    <span className="ml-auto shrink-0 text-muted">L{f.line} · CC {f.complexity}</span>
                  </li>
                ))}
                {info.functions.length === 0 && <li className="text-muted">None detected</li>}
              </ul>
            </div>

            <div>
              <h4 className="label">Classes &amp; types ({info.classes.length})</h4>
              <ul className="space-y-0.5 font-mono text-xs">
                {info.classes.slice(0, 50).map((c, k) => (
                  <li key={k} className="flex gap-2 py-0.5">
                    <span className="truncate">{c.name}</span>
                    <span className="ml-auto text-muted">{c.kind} · L{c.line}</span>
                  </li>
                ))}
                {info.classes.length === 0 && <li className="text-muted">None detected</li>}
              </ul>
            </div>
          </>
        )}
      </div>
    </aside>
  )
}

const Stat = ({ l, v }: { l: string; v: number | string }) => (
  <div className="px-2.5 py-2">
    <div className="text-[10px] uppercase tracking-wider text-muted">{l}</div>
    <div className="mt-0.5 font-mono text-[13px] font-semibold tabular-nums text-fg">
      {typeof v === 'number' ? formatNumber(v) : v}
    </div>
  </div>
)

function DepList({ title, items, onPick }: { title: string; items: { path: string; kind: string; reason: string | null }[]; onPick: (p: string) => void }) {
  return (
    <div>
      <h4 className="label">{title} ({items.length})</h4>
      <ul className="max-h-40 space-y-1 overflow-auto font-mono text-xs">
        {items.map((d) => (
          <li key={d.path} className="flex items-center gap-1.5">
            <button className="truncate text-left text-fg/90 transition-colors hover:text-accent" title={d.path} onClick={() => onPick(d.path)}>
              {d.path}
            </button>
            <span className="ml-auto shrink-0"><EdgeBadge kind={d.kind} reason={d.reason} /></span>
          </li>
        ))}
        {items.length === 0 && <li className="text-muted">None</li>}
      </ul>
    </div>
  )
}
