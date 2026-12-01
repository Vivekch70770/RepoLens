import { describe, expect, it } from 'vitest'
import { basename, formatBytes, formatNumber, languageColor, looksLikeGithubUrl, timeAgo } from './format'

describe('format utils', () => {
  it('formats numbers and bytes', () => {
    expect(formatNumber(12345)).toBe('12,345')
    expect(formatNumber(null)).toBe('—')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(2048)).toBe('2.0 KB')
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB')
  })
  it('formats relative time', () => {
    const now = Date.parse('2025-01-01T12:00:00Z')
    expect(timeAgo('2025-01-01T11:59:50Z', now)).toBe('just now')
    expect(timeAgo('2025-01-01T11:30:00Z', now)).toBe('30 min ago')
    expect(timeAgo('2024-12-30T12:00:00Z', now)).toBe('2 d ago')
  })
  it('recognises github urls', () => {
    expect(looksLikeGithubUrl('https://github.com/pallets/flask')).toBe(true)
    expect(looksLikeGithubUrl('github.com/pallets/flask.git')).toBe(true)
    expect(looksLikeGithubUrl('https://evil.com/pallets/flask')).toBe(false)
    expect(looksLikeGithubUrl('https://github.com/pallets')).toBe(false)
  })
  it('basename and colors', () => {
    expect(basename('a/b/c.ts')).toBe('c.ts')
    expect(languageColor('Python')).toMatch(/^#/)
    expect(languageColor(null)).toBe('#6b7280')
  })
})
