'use client'
import { useEffect, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  CircleCheck,
  AlertCircle,
  X,
  CloudOff,
  Search,
  Globe,
  LockKeyhole,
  Wrench,
  ScanSearch,
} from 'lucide-react'
import { AppButton, AppIconButton } from './controls'
import { AppLoader, AppSkeleton } from './loader'
import { useUI } from '@/stores/ui'
import { ApiError } from '../services/api'
const messages = {
  initial: 'Add your first website',
  loading: 'Loading…',
  error: 'Something went wrong',
  empty: 'Nothing here yet',
  offline: 'You’re offline',
  searching: 'Searching…',
  noResults: 'No results found',
  suggestion: 'Try a shorter search',
  success: 'All set',
  paid: 'Payment verified',
  failed: 'Payment not confirmed',
  unauthorized: 'Sign in to continue',
  expired: 'Your session has expired',
  denied: 'Access denied',
  maintenance: 'Service unavailable',
  missing: 'Page not found',
}
export type State = keyof typeof messages
export function AppState({
  state = 'error',
  title,
  detail,
  children,
  retry,
  error,
}: {
  state?: State
  title?: string
  detail?: string
  children?: ReactNode
  retry?: () => void
  error?: Error | null
}) {
  if (error instanceof ApiError)
    state =
      error.status === 401
        ? 'expired'
        : error.status === 403
          ? 'denied'
          : error.status === 503
            ? 'maintenance'
            : error.status === 404
              ? 'missing'
              : state
  const wait = state === 'loading' || state === 'searching'
  const login = state === 'unauthorized' || state === 'expired'
  const Icon =
    state === 'offline'
      ? CloudOff
      : state === 'maintenance'
        ? Wrench
        : login || state === 'denied'
          ? LockKeyhole
          : state === 'success' || state === 'paid'
            ? CircleCheck
            : state === 'noResults'
              ? Search
              : state === 'suggestion'
                ? ScanSearch
                : state === 'initial' || state === 'empty'
                  ? Globe
                  : AlertCircle
  return (
    <div className="state" role={error ? 'alert' : 'status'}>
      {wait ? <AppLoader /> : <Icon />}
      <h2>{title || messages[state]}</h2>
      {wait ? <AppSkeleton /> : <p>{detail || error?.message}</p>}
      {state === 'noResults' && <p>{messages.suggestion}</p>}
      {login ? (
        <AppButton href="/login">Sign in</AppButton>
      ) : (
        !wait &&
        retry && (
          <AppButton variant="outline" onClick={retry}>
            Try again
          </AppButton>
        )
      )}
      {children}
    </div>
  )
}
export function AppToast() {
  const { notice, clear } = useUI()
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(clear, 4500)
    return () => clearTimeout(id)
  }, [notice, clear])
  return (
    <AnimatePresence>
      {notice && (
        <motion.div
          role="status"
          className="toast"
          key={notice.id}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
        >
          {notice.bad ? <AlertCircle /> : <CircleCheck />}
          {notice.message}
          <AppIconButton label="Dismiss" onClick={clear}>
            <X />
          </AppIconButton>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
