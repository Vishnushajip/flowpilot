'use client'
import { AppState } from '@/core/components/feedback'
export default function ErrorBoundary({ reset }: { reset: () => void }) {
  return (
    <main className="center">
      <AppState detail="We couldn’t load this page." retry={reset} />
    </main>
  )
}
