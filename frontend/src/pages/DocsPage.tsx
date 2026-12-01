import { ArrowUpRight } from 'lucide-react'
import { Badge, ErrorState, PageLoader, Section } from '../components/ui'
import { useAsync } from '../hooks/useAsync'
import { api } from '../services/api'

export default function DocsPage() {
  const langs = useAsync(() => api.languages(), [])

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-fg">Documentation</h1>
        <p className="mt-1 text-[13px] leading-relaxed text-muted">
          RepoLens is an open-source (MIT) tool that statically analyses repositories and presents them as interactive architecture maps, metrics, and rule-based insights. Analysed repository code is never executed.
        </p>
      </div>

      <Section title="Supported languages" subtitle="Analysis depth per language family" noPadding>
        {langs.loading ? (
          <div className="p-4"><PageLoader /></div>
        ) : langs.error ? (
          <div className="p-4"><ErrorState message={langs.error} onRetry={langs.reload} /></div>
        ) : (
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-line">
                <th className="th">Language</th>
                <th className="th">Level</th>
                <th className="th">Capabilities &amp; notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {langs.data?.map((l) => (
                <tr key={l.language}>
                  <td className="td font-medium text-fg">{l.language}</td>
                  <td className="td">
                    <Badge tone={l.level === 'full' ? 'ok' : l.level === 'basic' ? 'warn' : 'neutral'}>{l.level}</Badge>
                  </td>
                  <td className="td text-muted">
                    <span className="text-fg/90">{l.features.join(', ')}.</span>
                    {l.notes && <span className="mt-0.5 block text-xs text-muted">{l.notes}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <div className="grid gap-5 md:grid-cols-2">
        <Section title="Verified vs inferred edges">
          <p className="text-[13px] leading-relaxed text-muted">
            <strong className="text-fg">Verified</strong> edges come from a static import statement that RepoLens resolved to a specific file.{' '}
            <strong className="text-fg">Inferred</strong> edges rely on heuristics (for example test-to-source naming conventions, Go package imports, or C include searches) and are drawn dashed. Technology detection and “potentially unused module” findings are also heuristics and are labelled accordingly.
          </p>
        </Section>

        <Section title="Health indicators">
          <p className="text-[13px] leading-relaxed text-muted">
            The health score is a transparent checklist across documentation (25), testing (25), dependency complexity (20), maintainability (20), and organisation (10) points. Criteria that cannot be measured for a repository are excluded and the score is normalised. It does not guarantee code correctness or security.
          </p>
        </Section>
      </div>

      <Section title="Security model">
        <ul className="list-disc space-y-1.5 pl-5 text-[13px] text-muted">
          <li>Repositories are untrusted input: no analysed code is executed and no dependencies are installed.</li>
          <li>Only <code className="font-mono text-xs text-fg">https://github.com</code> URLs are accepted. ZIP uploads are guarded against ZIP-slip, symlinks, and zip bombs.</li>
          <li>Binary, generated, and vendored files are skipped; credential-like tokens are redacted from source previews.</li>
          <li>GitHub tokens are used per request and never stored. See <code className="font-mono text-xs text-fg">SECURITY.md</code> for full assumptions and limits.</li>
        </ul>
      </Section>

      <Section title="REST API">
        <p className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
          <span>The backend exposes an OpenAPI specification and interactive reference:</span>
          <a
            className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
            href={api.docsUrl}
            target="_blank"
            rel="noreferrer"
          >
            Open interactive API docs <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </p>
      </Section>
    </div>
  )
}
