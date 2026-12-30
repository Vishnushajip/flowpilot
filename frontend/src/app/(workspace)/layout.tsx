'use client'

import { useState } from 'react'
import { usePathname } from 'next/navigation'
import { useQueryClient, useMutation } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'motion/react'
import { Globe, Wallet, UserRound, LogOut, ShieldCheck, Menu, X } from 'lucide-react'
import { Brand } from '@/core/components/brand'
import {
  AppButton,
  AppBadge,
  AppConfirmationDialog,
  AppIconButton,
} from '@/core/components/controls'
import { AppState } from '@/core/components/feedback'
import { AppLoader } from '@/core/components/loader'
import { AppTooltip } from '@/core/components/tooltip'
import { useMe } from '@/core/hooks/data'
import { api } from '@/core/services/api'
import { toast } from '@/stores/ui'

function initials(name?: string, email?: string) {
  const source = (name || email || 'U').trim()
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return (parts[0]![0]! + parts[1]![0]!).toUpperCase()
  return source.slice(0, 2).toUpperCase()
}

export default function Workspace({ children }: { children: React.ReactNode }) {
  const me = useMe()
  const client = useQueryClient()
  const path = usePathname()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)

  const logout = useMutation({
    mutationFn: () => api('auth/logout', 'POST'),
    onMutate: () => {
      setConfirmLogout(false)
      setDrawerOpen(false)
      setSidebarOpen(false)
      setLoggingOut(true)
    },
    onSuccess: () => {
      client.clear()
      window.location.replace('/login')
    },
    onError: (e) => {
      setLoggingOut(false)
      toast(e.message, true)
    },
  })

  if (loggingOut)
    return (
      <main className="center">
        <div className="flex flex-col items-center gap-4">
          <AppLoader />
          <p className="text-sm">Signing you out…</p>
        </div>
      </main>
    )

  if (!me.data || me.error)
    return (
      <main className="center">
        <AppState
          state={me.isPending ? 'loading' : 'error'}
          error={me.error}
          retry={() => me.refetch()}
        />
      </main>
    )

  const user = me.data
  const nav = [
    ['/websites', 'Websites', Globe],
    ['/billing', 'Billing', Wallet],
    ['/account', 'Account', UserRound],
    ...(user.role === 'admin' ? ([['/admin', 'Admin', ShieldCheck]] as const) : []),
  ] as const

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="flex flex-col gap-6">
        <div className="between px-2 pt-1">
          <Brand href="/websites" />
          <span className="lg:hidden">
            <AppIconButton label="Close menu" onClick={() => setSidebarOpen(false)}>
              <X />
            </AppIconButton>
          </span>
        </div>

        <nav className="flex flex-col gap-1.5" aria-label="Workspace navigation">
          {nav.map(([href, label, Icon]) => {
            const active = path.startsWith(href)
            return (
              <AppButton
                key={href}
                href={href}
                variant="quiet"
                onClick={() => setSidebarOpen(false)}
                className="w-full justify-start rounded-xl px-3 py-2.5"
                style={{
                  background: active ? 'var(--lavender)' : 'transparent',
                  color: active ? 'var(--brand)' : 'var(--ink)',
                }}
              >
                <Icon />
                {label}
              </AppButton>
            )
          })}
        </nav>
      </div>

      <div
        className="flex items-center justify-between gap-2 border-t pt-4"
        style={{ borderColor: 'var(--line)' }}
      >
        <AppTooltip content="Account & logout" side="top">
          <button
            type="button"
            aria-label="Open account menu"
            onClick={() => {
              setSidebarOpen(false)
              setDrawerOpen(true)
            }}
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-1.5 text-left transition-colors hover:bg-[var(--canvas)]"
          >
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold"
              style={{
                background: 'var(--brand)',
                color: 'var(--paper)',
                border: '2px solid var(--lavender)',
              }}
            >
              {initials(user.name, user.email)}
            </span>
            <span className="min-w-0">
              <b className="block truncate text-xs">{user.name}</b>
              <span className="block truncate text-[11px]" style={{ color: 'var(--muted)' }}>
                {user.plan} plan
              </span>
            </span>
          </button>
        </AppTooltip>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen" style={{ background: 'var(--canvas)' }}>
      {/* Desktop Sticky Left Sidebar */}
      <aside
        className="sticky top-0 hidden h-screen w-64 shrink-0 border-r lg:block"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      <AnimatePresence>
        {sidebarOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              className="absolute inset-0"
              style={{ background: 'rgba(24, 25, 50, 0.36)' }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSidebarOpen(false)}
            />
            <motion.aside
              className="relative h-full w-64 border-r shadow-2xl"
              style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              {sidebarContent}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact Single-Row Mobile Top Bar */}
        <header
          className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b px-4 py-2.5 lg:hidden"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <div className="flex items-center gap-2">
            <AppIconButton label="Open menu" onClick={() => setSidebarOpen(true)}>
              <Menu />
            </AppIconButton>
            <Brand href="/websites" />
          </div>
          <div className="flex items-center gap-2">
            <AppTooltip content={'Current plan: ' + user.plan} side="bottom">
              <AppBadge>{user.plan}</AppBadge>
            </AppTooltip>
            <AppTooltip content="Account & logout" side="bottom">
              <button
                type="button"
                aria-label="Open account menu"
                onClick={() => setDrawerOpen(true)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-transform hover:scale-105 active:scale-95"
                style={{
                  background: 'var(--brand)',
                  color: 'var(--paper)',
                  border: '2px solid var(--lavender)',
                }}
              >
                {initials(user.name, user.email)}
              </button>
            </AppTooltip>
          </div>
        </header>

        <main
          key={path}
          className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 p-4 sm:p-6 lg:p-8"
        >
          {children}
        </main>
      </div>

      {/* Account Side Sheet / Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <motion.div
              className="absolute inset-0"
              style={{ background: 'rgba(24, 25, 50, 0.36)' }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawerOpen(false)}
            />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Account details"
              className="relative flex h-full w-full max-w-sm flex-col justify-between p-6 shadow-2xl"
              style={{
                background: 'var(--paper)',
                color: 'var(--ink)',
                borderLeft: '1px solid var(--line)',
              }}
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="stack">
                <div className="between">
                  <h2>Account</h2>
                  <AppIconButton label="Close menu" onClick={() => setDrawerOpen(false)}>
                    <X />
                  </AppIconButton>
                </div>

                <div
                  className="flex items-center gap-3 rounded-2xl p-4"
                  style={{ background: 'var(--canvas)', border: '1px solid var(--line)' }}
                >
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-sm font-bold"
                    style={{ background: 'var(--brand)', color: 'var(--paper)' }}
                  >
                    {initials(user.name, user.email)}
                  </div>
                  <div className="min-w-0">
                    <b className="block truncate">{user.name}</b>
                    <p className="truncate text-xs">{user.email}</p>
                    <div className="row mt-1.5 gap-2">
                      <AppBadge tone={user.role === 'admin' ? 'cream' : 'lavender'}>
                        {user.role}
                      </AppBadge>
                      <AppBadge tone={user.verified ? 'mint' : 'rose'}>
                        {user.verified ? 'Verified' : 'Unverified'}
                      </AppBadge>
                    </div>
                  </div>
                </div>

                <div
                  className="rounded-2xl p-4"
                  style={{ background: 'var(--canvas)', border: '1px solid var(--line)' }}
                >
                  <p className="text-xs font-semibold uppercase tracking-wide">Plan & billing</p>
                  <div className="between mt-2">
                    <b className="text-lg">{user.plan}</b>
                    <AppBadge tone={user.plan === 'Free' ? 'lavender' : 'mint'}>
                      {user.paymentMode === 'live' ? 'Live' : 'Test'}
                    </AppBadge>
                  </div>
                  <p className="mt-1 text-xs">
                    {user.plan === 'Free'
                      ? '1 website · Daily audits · Report only'
                      : user.until
                        ? 'Active until ' + new Date(user.until).toLocaleDateString()
                        : 'Active subscription'}
                  </p>
                </div>

                <div className="flex flex-col gap-2">
                  <AppButton
                    href="/billing"
                    variant="outline"
                    onClick={() => setDrawerOpen(false)}
                  >
                    <Wallet /> Billing & plans
                  </AppButton>
                  <AppButton
                    href="/account"
                    variant="outline"
                    onClick={() => setDrawerOpen(false)}
                  >
                    <UserRound /> Account & sessions
                  </AppButton>
                  {user.role === 'admin' && (
                    <AppButton
                      href="/admin"
                      variant="outline"
                      onClick={() => setDrawerOpen(false)}
                    >
                      <ShieldCheck /> Admin panel
                    </AppButton>
                  )}
                </div>
              </div>

              <div className="border-t pt-4" style={{ borderColor: 'var(--line)' }}>
                <AppButton
                  variant="danger"
                  className="w-full"
                  onClick={() => setConfirmLogout(true)}
                >
                  <LogOut /> Log out
                </AppButton>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {confirmLogout && (
        <AppConfirmationDialog
          title="Log out of FlowPilot?"
          detail="Your current session will be revoked securely and you will be returned to the sign-in screen."
          action="Log out"
          confirm={() => logout.mutate()}
          close={() => setConfirmLogout(false)}
        />
      )}
    </div>
  )
}
