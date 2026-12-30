'use client'

import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useMe } from '@/core/hooks/data'
import { AppButton } from '@/core/components/controls'
import { AppState } from '@/core/components/feedback'

/**
 * Strict protected route guard for /admin and all /admin/* sub-routes.
 * - /admin/login is accessible without an admin session.
 * - Unauthenticated visitors are redirected to /admin/login.
 * - Signed-in non-admin users are blocked with Access Denied and never enter /admin.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname()
  if (path === '/admin/login') return children
  return <AdminGuard>{children}</AdminGuard>
}

function AdminGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const me = useMe()

  useEffect(() => {
    if (!me.isPending && (me.error || !me.data)) {
      router.replace('/admin/login')
    }
  }, [me.isPending, me.error, me.data, router])

  if (me.isPending)
    return (
      <main className="center">
        <AppState state="loading" />
      </main>
    )

  if (me.error || !me.data)
    return (
      <main className="center">
        <AppState state="unauthorized" detail="Redirecting to admin sign in…" />
      </main>
    )

  if (me.data.role !== 'admin')
    return (
      <main className="center">
        <AppState state="denied" detail="Administrator access is required for this section.">
          <AppButton href="/websites" variant="outline">
            Back to workspace
          </AppButton>
        </AppState>
      </main>
    )

  return children
}
