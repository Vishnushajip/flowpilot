'use client'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { MotionConfig } from 'motion/react'
import { useSyncExternalStore, useState, type ReactNode } from 'react'
import { AppToast, AppState } from '../components/feedback'
import { Brand } from '../components/brand'
import { ApiError } from '../services/api'
const subscribe = (notify: () => void) => onlineManager.subscribe(notify)
function AppSplashScreen() {
  return (
    <div aria-hidden="true" className="splash">
      <Brand decorative />
    </div>
  )
}
export default function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 20000,
            gcTime: 300000,
            retry: (n, e) => n < 2 && (!(e instanceof ApiError) || e.status >= 500),
          },
          mutations: { retry: false, networkMode: 'always' },
        },
      }),
  )
  const online = useSyncExternalStore(
    subscribe,
    () => onlineManager.isOnline(),
    () => true,
  )
  return (
    <QueryClientProvider client={client}>
      <MotionConfig reducedMotion="user">
        <AppSplashScreen />
        {children}
        <AppToast />
        {!online && (
          <div className="offline">
            <AppState
              state="offline"
              detail="Reconnect to continue. Your saved reports are safe."
              retry={() => location.reload()}
            />
          </div>
        )}
      </MotionConfig>
    </QueryClientProvider>
  )
}
