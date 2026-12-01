export type Status = 'queued' | 'running' | 'completed' | 'failed'

export interface Analysis {
  id: string
  name: string
  source_type: 'github' | 'zip'
  source: string
  branch: string | null
  commit_sha: string | null
  status: Status
  stage: string
  progress: number
  error: string | null
  created_at: string
  finished_at: string | null
  summary: { files: number; lines_of_code: number; functions: number; health_score: number | null; top_languages: string[] } | null
}

export interface LanguageStat { language: string; files: number; code: number; comment: number; blank: number; pct_code: number }
export interface Totals {
  files: number; directories: number; size_bytes: number; lines_of_code: number; comment_lines: number; blank_lines: number
  total_lines_all_text: number; functions: number; classes: number; source_files: number; test_files: number
}
export interface Analytics {
  totals: Totals
  languages: LanguageStat[]
  file_types: { ext: string; files: number; size: number }[]
  largest_files: { path: string; loc: number; size: number; language: string | null }[]
  most_connected: { path: string; in: number; out: number; total: number }[]
  complexity: {
    measured_functions: number; average: number | null; max: number | null
    distribution: { bucket: string; functions: number }[]
    top: { path: string; name: string; line: number; complexity: number }[]
    note: string
  }
  graph: {
    nodes: number; edges_verified: number; edges_inferred: number; density: number; avg_degree: number; weak_components: number
    circular_dependency_groups: number; external_packages: { name: string; files: number }[]; external_package_total: number
    stdlib_or_builtin_modules: { name: string; files: number }[]
  }
  circular_dependencies: string[][]
}
export interface Technology { name: string; category: string; confidence: 'high' | 'medium' | 'low'; heuristic: boolean; evidence: string[] }
export interface Insight { id: string; category: string; severity: 'info' | 'warning'; basis: string; title: string; description: string; evidence: string[] }
export interface HealthCriterion { key: string; category: string; name: string; max: number; points: number | null; measured: boolean; detail: string }
export interface Health {
  score: number | null; label: string | null; criteria: HealthCriterion[]; categories: { name: string; points: number; max: number }[]
  unmeasured: string[]; method: string; disclaimer: string
}
export interface LanguageSupport { language: string; level: 'full' | 'basic' | 'stats-only'; features: string[]; extensions: string[]; notes: string }
export interface Overview {
  analysis: Analysis
  meta: { name: string; source: Record<string, string | null>; analyzed_at: string; repolens_version: string; warnings: string[]; skipped: Record<string, number> }
  analytics: Analytics
  technologies: Technology[]
  patterns: { name: string; basis: string; evidence: string }[]
  insights: Insight[]
  health: Health
  external_dependencies: { name: string; files: number }[]
  language_support: LanguageSupport[]
}

export interface GraphNode {
  id: string; label: string; folder: string; language: string | null; loc: number; size: number; functions: number; classes: number
  max_complexity: number; in_degree: number; out_degree: number; module: string | null; is_test: boolean
}
export interface GraphEdge { source: string; target: string; kind: 'verified' | 'inferred'; reason: string | null; weight: number }
export interface GraphData { nodes: GraphNode[]; edges: GraphEdge[]; truncated: boolean; total_nodes: number }

export interface TreeNode {
  name: string; path: string; type: 'dir' | 'file'; children?: TreeNode[]; files?: number; loc: number
  language?: string | null; size?: number; functions?: number; classes?: number; in_degree?: number; out_degree?: number
}
export interface FileRow { path: string; language: string | null; category: string; size: number; loc: number; n_functions: number; n_classes: number; in_degree: number; out_degree: number }
export interface FilePage { total: number; offset: number; limit: number; items: FileRow[] }
export interface ImportRow { raw: string; line: number; kind: string; resolved: string | null; targets: string[]; external: string | null; stdlib: boolean; edge: string | null }
export interface FileDetail {
  info: {
    path: string; name: string; language: string | null; category: string; size: number; total_lines: number; loc: number
    comment_lines: number; blank_lines: number; functions: { name: string; line: number; end_line: number; complexity: number; kind: string; parent: string | null }[]
    classes: { name: string; line: number; kind: string; methods: number }[]; imports: ImportRow[]
    in_deps: { path: string; kind: string; reason: string | null }[]; out_deps: { path: string; kind: string; reason: string | null }[]
    module: string | null; parser: string | null; parse_error: string | null; is_test: boolean; max_complexity: number; redactions: number
  }
  content: string | null; content_truncated: boolean; content_hidden: string | null
}
export interface Comparison {
  a: CompareSide; b: CompareSide; languages: { language: string; a: number; b: number }[]
}
export interface CompareSide {
  id: string; name: string; files: number; directories: number; lines_of_code: number; comment_lines: number; functions: number; classes: number
  avg_complexity: number | null; max_complexity: number | null; dependency_edges: number; circular_groups: number; external_packages: number
  has_readme: boolean; has_docs: boolean; has_license: boolean; test_files: number; test_ratio: number | null; health_score: number | null
  languages: Record<string, number>
}
export interface AppConfig {
  version: string; max_upload_mb: number; max_repo_mb: number; max_files: number; max_graph_nodes: number; analysis_timeout_sec: number; server_token_configured: boolean
}
export interface RepoInfo { full_name: string; description: string | null; default_branch: string; size_kb: number; private: boolean; branches: string[] }
