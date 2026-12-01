import { beforeEach, describe, expect, it } from 'vitest'
import { useGraphUi } from './graph'
import { useToasts, useUi } from './ui'

describe('stores', () => {
  beforeEach(() => { sessionStorage.clear(); localStorage.clear() })
  it('keeps the token out of localStorage', () => {
    useUi.getState().setToken('ghp_secret')
    expect(useUi.getState().token).toBe('ghp_secret')
    expect(JSON.stringify(localStorage)).not.toContain('ghp_secret')
    expect(sessionStorage.getItem('repolens-token')).toBeNull()
  })
  it('only uses sessionStorage when the user opts in', () => {
    useUi.getState().setRememberToken(true)
    useUi.getState().setToken('ghp_x')
    expect(sessionStorage.getItem('repolens-token')).toBe('ghp_x')
    useUi.getState().setRememberToken(false)
    expect(sessionStorage.getItem('repolens-token')).toBeNull()
  })
  it('toggles graph filters and pushes toasts', () => {
    const g = useGraphUi.getState()
    g.toggleLanguage('Go'); expect(useGraphUi.getState().languages).toEqual(['Go'])
    g.toggleLanguage('Go'); expect(useGraphUi.getState().languages).toEqual([])
    g.toggleCollapse('a'); expect(useGraphUi.getState().collapsed).toEqual(['a'])
    useToasts.getState().push('info', 'hello'); expect(useToasts.getState().toasts.at(-1)?.message).toBe('hello')
  })
})
