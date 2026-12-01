import hljs from 'highlight.js/lib/core'
import bash from 'highlight.js/lib/languages/bash'
import c from 'highlight.js/lib/languages/c'
import cpp from 'highlight.js/lib/languages/cpp'
import css from 'highlight.js/lib/languages/css'
import dockerfile from 'highlight.js/lib/languages/dockerfile'
import go from 'highlight.js/lib/languages/go'
import java from 'highlight.js/lib/languages/java'
import javascript from 'highlight.js/lib/languages/javascript'
import json from 'highlight.js/lib/languages/json'
import markdown from 'highlight.js/lib/languages/markdown'
import python from 'highlight.js/lib/languages/python'
import rust from 'highlight.js/lib/languages/rust'
import sql from 'highlight.js/lib/languages/sql'
import typescript from 'highlight.js/lib/languages/typescript'
import xml from 'highlight.js/lib/languages/xml'
import yaml from 'highlight.js/lib/languages/yaml'

const registry: Record<string, Parameters<typeof hljs.registerLanguage>[1]> = {
  bash, c, cpp, css, dockerfile, go, java, javascript, json, markdown, python, rust, sql, typescript, xml, yaml,
}
Object.entries(registry).forEach(([k, v]) => hljs.registerLanguage(k, v))

const MAP: Record<string, string> = {
  Python: 'python', JavaScript: 'javascript', TypeScript: 'typescript', Java: 'java', C: 'c', 'C++': 'cpp', Go: 'go', Rust: 'rust',
  HTML: 'xml', XML: 'xml', SVG: 'xml', Vue: 'xml', Svelte: 'xml', CSS: 'css', SCSS: 'css', JSON: 'json', YAML: 'yaml', Markdown: 'markdown',
  Shell: 'bash', SQL: 'sql', Dockerfile: 'dockerfile',
}

/** Splits highlighted HTML into per-line HTML, closing and reopening spans that cross line breaks. */
export function splitHighlightedLines(html: string): string[] {
  const lines: string[] = []
  const open: string[] = []
  let current = ''
  const re = /(<span[^>]*>)|(<\/span>)|(\n)|([^<\n]+|<)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(html))) {
    if (m[1]) { open.push(m[1]); current += m[1] }
    else if (m[2]) { open.pop(); current += m[2] }
    else if (m[3]) { current += '</span>'.repeat(open.length); lines.push(current); current = open.join('') }
    else current += m[4]
  }
  lines.push(current)
  return lines
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export function highlightLines(code: string, language: string | null): string[] {
  const lang = language ? MAP[language] : undefined
  if (!lang || code.length > 400_000) return code.split('\n').map(escapeHtml)
  try { return splitHighlightedLines(hljs.highlight(code, { language: lang, ignoreIllegals: true }).value) } catch { return code.split('\n').map(escapeHtml) }
}
