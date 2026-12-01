import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type Theme = 'dark' | 'light'

interface UiState {
  theme: Theme
  setTheme: (t: Theme) => void
  showInferredByDefault: boolean
  setShowInferredByDefault: (v: boolean) => void
  /** GitHub token: kept in memory only unless "remember for this session" is enabled (sessionStorage). Never sent to localStorage. */
  token: string
  setToken: (t: string) => void
  rememberToken: boolean
  setRememberToken: (v: boolean) => void
}

const SESSION_KEY = 'repolens-token'
const readSession = () => { try { return sessionStorage.getItem(SESSION_KEY) ?? '' } catch { return '' } }
const writeSession = (v: string | null) => { try { if (v) sessionStorage.setItem(SESSION_KEY, v); else sessionStorage.removeItem(SESSION_KEY) } catch { /* ignore */ } }

export const useUi = create<UiState>()(
  persist(
    (set, get) => ({
      theme: 'dark',
      setTheme: (theme) => { document.documentElement.dataset.theme = theme; set({ theme }) },
      showInferredByDefault: true,
      setShowInferredByDefault: (showInferredByDefault) => set({ showInferredByDefault }),
      token: readSession(),
      setToken: (token) => { if (get().rememberToken) writeSession(token || null); set({ token }) },
      rememberToken: readSession() !== '',
      setRememberToken: (rememberToken) => { writeSession(rememberToken ? get().token || null : null); set({ rememberToken }) },
    }),
    { name: 'repolens-ui', partialize: (s) => ({ theme: s.theme, showInferredByDefault: s.showInferredByDefault }) },
  ),
)

export interface Toast { id: number; kind: 'error' | 'success' | 'info'; message: string }
interface ToastState { toasts: Toast[]; push: (kind: Toast['kind'], message: string) => void; dismiss: (id: number) => void }
let nextId = 1
export const useToasts = create<ToastState>((set) => ({
  toasts: [],
  push: (kind, message) => {
    const id = nextId++
    set((s) => ({ toasts: [...s.toasts, { id, kind, message }].slice(-4) }))
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), kind === 'error' ? 7000 : 4000)
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}))
