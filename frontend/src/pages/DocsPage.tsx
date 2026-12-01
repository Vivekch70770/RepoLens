import { Badge, ErrorState, PageLoader, Section } from '../components/ui'
import { useAsync } from '../hooks/useAsync'
import { api } from '../services/api'

export default function DocsPage() {
  const langs = useAsync(() => api.languages(), [])
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6">
      <div><h1 className="text-lg font-semibold">About RepoLens</h1>
        <p className="mt-2 text-[13px] text-muted">RepoLens is an open-source (MIT) tool that statically analyses repositories and presents them as interactive architecture maps, metrics and rule-based insights. It never runs analysed code.</p></div>
      <Section title="Supported languages">
        {langs.loading ? <PageLoader /> : langs.error ? <ErrorState message={langs.error} onRetry={langs.reload} /> : (
          <table className="w-full text-[13px]"><thead><tr><th className="th">Language</th><th className="th">Level</th><th className="th">Details</th></tr></thead>
            <tbody>{langs.data?.map((l) => (
              <tr key={l.language} className="border-t border-line"><td className="td font-medium">{l.language}</td>
                <td className="td"><Badge tone={l.level === 'full' ? 'ok' : l.level === 'basic' ? 'warn' : 'neutral'}>{l.level}</Badge></td>
                <td className="td text-muted">{l.features.join(', ')}.<br />{l.notes}</td></tr>
            ))}</tbody></table>
        )}
      </Section>
      <Section title="Verified vs inferred">
        <p className="text-[13px] text-muted"><strong className="text-fg">Verified</strong> edges come from an import statement that RepoLens resolved to a specific file. <strong className="text-fg">Inferred</strong> edges rely on heuristics (for example test-to-source naming conventions, Go package imports or C include searches) and are drawn dashed. Technology detection and “potentially unused module” findings are heuristics and are labelled accordingly.</p>
      </Section>
      <Section title="Health indicators">
        <p className="text-[13px] text-muted">The health score is a transparent checklist: documentation (25), testing (25), dependency complexity (20), maintainability (20) and organisation (10) points. Criteria that cannot be measured for a repository are excluded and the score is normalised. The Health page shows every criterion with its points. The score does not guarantee quality, correctness or security.</p>
      </Section>
      <Section title="Security model">
        <ul className="list-disc space-y-1 pl-5 text-[13px] text-muted">
          <li>Repositories are untrusted input: no analysed code is executed and no dependencies are installed.</li>
          <li>Only https://github.com URLs are accepted. ZIP uploads are protected against ZIP-slip, symlinks and zip bombs.</li>
          <li>Binary, generated and vendored files are skipped; credential-like content is redacted from previews.</li>
          <li>GitHub tokens are used per request and never stored. See SECURITY.md for assumptions and limitations.</li>
        </ul>
      </Section>
      <Section title="API"><p className="text-[13px] text-muted">The REST API is documented with OpenAPI: <a className="text-accent hover:underline" href={api.docsUrl} target="_blank" rel="noreferrer">open the interactive docs</a>.</p></Section>
    </div>
  )
}
