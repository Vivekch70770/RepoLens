import { describe, expect, it } from 'vitest'
import { highlightLines, splitHighlightedLines } from './highlight'

describe('highlight', () => {
  it('keeps spans balanced across line breaks', () => {
    const lines = splitHighlightedLines('<span class="c">/* a\nb */</span>\nx')
    expect(lines).toEqual(['<span class="c">/* a</span>', '<span class="c">b */</span>', 'x'])
  })
  it('highlights python and escapes unknown languages', () => {
    const py = highlightLines('def f():\n    return 1', 'Python')
    expect(py).toHaveLength(2)
    expect(py[0]).toContain('hljs-keyword')
    expect(highlightLines('<b>&', null)).toEqual(['&lt;b&gt;&amp;'])
  })
})
