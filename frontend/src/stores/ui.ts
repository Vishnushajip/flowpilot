import { create } from 'zustand'
type Notice = { message: string; bad: boolean; id: number }
type UI = { notice?: Notice; notify: (message: string, bad?: boolean) => void; clear: () => void }
export const useUI = create<UI>((set) => ({
  notify: (message, bad = false) => set({ notice: { message, bad, id: Date.now() } }),
  clear: () => set({ notice: undefined }),
}))
export const toast = (message: string, bad = false) => useUI.getState().notify(message, bad)
