import { create } from 'zustand'
import { signOut as supabaseSignOut } from '../lib/supabase'

export interface AuthState {
  user: any | null
  loadingAuth: boolean
  isDemoMode: boolean
  telegramChatId: string | null
  telegramUsername: string | null
  googleSheetsId: string | null

  setUser: (user: any | null) => void
  setLoadingAuth: (loading: boolean) => void
  setIsDemoMode: (isDemo: boolean) => void
  setTelegramChatId: (chatId: string | null) => void
  setTelegramUsername: (username: string | null) => void
  setGoogleSheetsId: (sheetsId: string | null) => void
  signOut: () => Promise<void>
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  loadingAuth: true,
  isDemoMode: false,
  telegramChatId: null,
  telegramUsername: null,
  googleSheetsId: null,

  setUser: (user) => set({ user }),
  setLoadingAuth: (loadingAuth) => set({ loadingAuth }),
  setIsDemoMode: (isDemoMode) => set({ isDemoMode }),
  setTelegramChatId: (telegramChatId) => set({ telegramChatId }),
  setTelegramUsername: (telegramUsername) => set({ telegramUsername }),
  setGoogleSheetsId: (googleSheetsId) => set({ googleSheetsId }),

  signOut: async () => {
    try {
      await supabaseSignOut()
    } catch (e) {
      console.error('[AuthStore] Sign out error:', e)
    }
    localStorage.removeItem('meyker_demo_mode')
    set({
      user: null,
      isDemoMode: false,
      telegramChatId: null,
      telegramUsername: null,
      googleSheetsId: null,
    })
  },
}))
