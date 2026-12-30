'use client'

import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'motion/react'
import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  Globe,
  Activity,
  Cpu,
  Wallet,
  LogOut,
  UserX,
  RefreshCw,
  ChevronRight,
  Menu,
  X,
  Pencil,
  Tag,
  Check,
} from 'lucide-react'
import {
  AppBadge,
  AppCard,
  AppButton,
  AppDropdown,
  AppTextField,
  AppSearchField,
  AppPagination,
  AppDialog,
  AppConfirmationDialog,
  AppIconButton,
} from '@/core/components/controls'
import { AppState } from '@/core/components/feedback'
import { Brand } from '@/core/components/brand'
import { AppTooltip } from '@/core/components/tooltip'
import { useData, useSearch, useOptimistic, useMe } from '@/core/hooks/data'
import { api } from '@/core/services/api'
import { toast } from '@/stores/ui'
import type { List, Plan } from '@/core/types/models'
import { History } from '@/features/billing/history'

type Tab = 'overview' | 'users' | 'plans' | 'activity' | 'jobs' | 'payments'

type PlanDetail = {
  id: Plan
  name: string
  description: string
  amount: number
  limit: number | null
  minimum: number
  features: string[]
  updatedAt?: string
}

type UserRow = {
  _id: string
  name: string
  email: string
  role: 'user' | 'admin'
  plan: Plan
  disabled: boolean
  verified: boolean
  siteCount: number
  activeSessions: number
  lastLoginAt?: string
  createdAt?: string
}

type Overview = {
  totalUsers: number
  activeUsers: number
  disabledUsers: number
  plans: Record<Plan, number>
  totalSites: number
  recentRuns: {
    _id: string
    url: string
    status: string
    error?: string
    aiStatus?: string
    createdAt: string
    report?: { score?: number }
  }[]
}

type LogRow = {
  _id: string
  actorEmail: string
  targetEmail: string
  action: string
  meta?: Record<string, unknown>
  date: string
}

type Jobs = {
  counts: { _id: string; total: number }[]
  failed: { _id: string; kind: string; error: string; attempts: number }[]
}

type ConfirmAction =
  | { kind: 'toggle'; user: UserRow }
  | { kind: 'logout'; user: UserRow }
  | { kind: 'plan'; user: UserRow; plan: Plan }

const NAV_ITEMS: { id: Tab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'plans', label: 'Plans', icon: Tag },
  { id: 'activity', label: 'Activity log', icon: Activity },
  { id: 'jobs', label: 'Background jobs', icon: Cpu },
  { id: 'payments', label: 'Payments', icon: Wallet },
]

function initials(name?: string, email?: string) {
  const source = (name || email || 'U').trim()
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return (parts[0]![0]! + parts[1]![0]!).toUpperCase()
  return source.slice(0, 2).toUpperCase()
}

function fmtDate(value?: string) {
  if (!value) return 'Never'
  return new Date(value).toLocaleString('en-IN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function fmtRelative(value?: string) {
  if (!value) return 'Never'
  const diff = Math.max(0, Date.now() - new Date(value).getTime())
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  return `${Math.floor(hrs / 24)}d ago`
}

function fmtMeta(meta?: Record<string, unknown>) {
  if (!meta) return ''
  if (meta.oldPlan && meta.newPlan) return `${String(meta.oldPlan)} → ${String(meta.newPlan)}`
  if (typeof meta.oldAmount === 'number' && typeof meta.newAmount === 'number')
    return `${String(meta.plan || '')}: ₹${meta.oldAmount / 100} → ₹${meta.newAmount / 100}`
  if (typeof meta.amount === 'number' && meta.plan)
    return `${String(meta.plan)} · ₹${meta.amount / 100}${meta.orderId ? ' · ' + String(meta.orderId) : ''}`
  if (meta.orderId && meta.status) return `${String(meta.orderId)} · ${String(meta.status)}`
  if (typeof meta.revokedSessions === 'number') return `${meta.revokedSessions} session(s) revoked`
  if (meta.url) return String(meta.url)
  if (meta.email) return String(meta.email)
  return ''
}

export default function Admin() {
  const me = useMe()
  const client = useQueryClient()
  const f = useSearch()
  const [tab, setTab] = useState<Tab>('overview')
  const [mobileMenu, setMobileMenu] = useState(false)
  const [roleFilter, setRoleFilter] = useState('all')
  const [planFilter, setPlanFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [logPage, setLogPage] = useState(1)
  const [logAction, setLogAction] = useState('all')
  const [selectedUser, setSelectedUser] = useState<UserRow | null>(null)
  const [confirm, setConfirm] = useState<ConfirmAction | null>(null)
  const [editingPlan, setEditingPlan] = useState<PlanDetail | null>(null)
  const [planName, setPlanName] = useState('')
  const [planPrice, setPlanPrice] = useState('')
  const [planDesc, setPlanDesc] = useState('')
  const [planFeatures, setPlanFeatures] = useState('')

  const query = new URLSearchParams()
  if (f.text.trim()) query.set('q', f.text.trim())
  query.set('page', String(f.page))
  if (roleFilter !== 'all') query.set('role', roleFilter)
  if (planFilter !== 'all') query.set('plan', planFilter)
  if (statusFilter !== 'all') query.set('status', statusFilter)
  const userPath = 'admin/users?' + query.toString()

  const allowed = me.data?.role === 'admin'
  const overview = useData<Overview>('admin/overview', allowed ? 30000 : undefined)
  const users = useData<List<UserRow>>(userPath)
  const logs = useData<List<LogRow>>(
    `admin/logs?page=${logPage}&action=${encodeURIComponent(logAction)}`,
    allowed ? 30000 : undefined,
  )
  const jobs = useData<Jobs>('admin/jobs', allowed ? 30000 : undefined)
  const planList = useData<{ items: PlanDetail[] }>('admin/plans', allowed ? 60000 : undefined)

  const savePlan = useMutation({
    mutationFn: (payload: { id: Plan; name: string; description: string; amount: number; features: string[] }) =>
      api(`admin/plans/${payload.id}`, 'PATCH', {
        name: payload.name,
        description: payload.description,
        amount: payload.amount,
        features: payload.features,
      }),
    onSuccess: async () => {
      setEditingPlan(null)
      await Promise.all([
        client.invalidateQueries({ queryKey: ['admin'] }),
        client.invalidateQueries({ queryKey: ['plans'] }),
      ])
      toast('Plan updated and cache refreshed')
    },
    onError: (e) => toast(e.message, true),
  })

  const openEditPlan = (p: PlanDetail) => {
    setEditingPlan(p)
    setPlanName(p.name)
    setPlanPrice(String(p.amount / 100))
    setPlanDesc(p.description)
    setPlanFeatures(p.features.join('\n'))
  }

  const invalidateAll = () => client.invalidateQueries({ queryKey: ['admin'] })

  const selfLogout = useMutation({
    mutationFn: () => api('auth/logout', 'POST'),
    onSuccess: () => {
      client.clear()
      window.location.replace('/admin/login')
    },
    onError: (e) => toast(e.message, true),
  })

  const retry = useMutation({
    mutationFn: (id: string) => api('admin/retry', 'POST', { id }),
    onSuccess: () => {
      jobs.refetch()
      logs.refetch()
      toast('Job queued')
    },
    onError: (e) => toast(e.message, true),
  })

  const toggleUser = useOptimistic<List<UserRow>, UserRow>(
    ['admin', userPath],
    (u) => api('admin/users/' + u._id, 'PATCH', { disabled: !u.disabled }),
    (old, v) => ({
      ...old,
      items: old.items.map((u) =>
        u._id === v._id
          ? { ...u, disabled: !u.disabled, activeSessions: !u.disabled ? 0 : u.activeSessions }
          : u,
      ),
    }),
    'Account status updated',
  )

  const changePlan = useOptimistic<List<UserRow>, { user: UserRow; plan: Plan }>(
    ['admin', userPath],
    ({ user, plan }) => api('admin/users/' + user._id, 'PATCH', { plan }),
    (old, v) => ({
      ...old,
      items: old.items.map((u) => (u._id === v.user._id ? { ...u, plan: v.plan } : u)),
    }),
    'Plan updated',
  )

  const forceLogout = useMutation({
    mutationFn: (user: UserRow) =>
      api<{ ok: boolean; revokedSessions: number }>(`admin/users/${user._id}/logout`, 'POST'),
    onSuccess: (res, user) => {
      setSelectedUser((curr) => (curr?._id === user._id ? { ...curr, activeSessions: 0 } : curr))
      invalidateAll()
      toast(`Logged out ${user.email} (${res.revokedSessions} session(s) revoked)`)
    },
    onError: (e) => toast(e.message, true),
  })

  const runConfirm = () => {
    if (!confirm) return
    if (confirm.kind === 'toggle') {
      toggleUser.mutate(confirm.user)
      setSelectedUser((curr) =>
        curr?._id === confirm.user._id
          ? {
              ...curr,
              disabled: !curr.disabled,
              activeSessions: !curr.disabled ? 0 : curr.activeSessions,
            }
          : curr,
      )
    }
    if (confirm.kind === 'logout') forceLogout.mutate(confirm.user)
    if (confirm.kind === 'plan') {
      changePlan.mutate({ user: confirm.user, plan: confirm.plan })
      setSelectedUser((curr) =>
        curr?._id === confirm.user._id ? { ...curr, plan: confirm.plan } : curr,
      )
    }
    setConfirm(null)
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="flex flex-col gap-6">
        <div className="between px-2 pt-1">
          <div className="row gap-2">
            <Brand decorative />
            <AppBadge tone="cream">Admin</AppBadge>
          </div>
          <span className="lg:hidden">
            <AppIconButton label="Close sidebar" onClick={() => setMobileMenu(false)}>
              <X />
            </AppIconButton>
          </span>
        </div>

        <nav className="flex flex-col gap-1.5" aria-label="Admin sections">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = tab === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id)
                  setMobileMenu(false)
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors"
                style={{
                  background: active ? 'var(--lavender)' : 'transparent',
                  color: active ? 'var(--brand)' : 'var(--ink)',
                }}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </button>
            )
          })}
        </nav>
      </div>

      <div
        className="flex flex-col gap-2 border-t pt-4"
        style={{ borderColor: 'var(--line)' }}
      >
        <div className="px-2 pb-1">
          <b className="block truncate text-xs">{me.data?.name || 'Administrator'}</b>
          <span className="block truncate text-[11px]" style={{ color: 'var(--muted)' }}>
            {me.data?.email}
          </span>
        </div>
        <AppTooltip content="Reload admin dashboard data" side="right" className="w-full">
          <AppButton variant="outline" className="w-full" onClick={() => invalidateAll()}>
            <RefreshCw /> Refresh
          </AppButton>
        </AppTooltip>
        <AppTooltip content="Sign out from every device" side="right" className="w-full">
          <AppButton
            variant="danger"
            className="w-full"
            busy={selfLogout.isPending}
            onClick={() => selfLogout.mutate()}
          >
            <LogOut /> Logout
          </AppButton>
        </AppTooltip>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen" style={{ background: 'var(--canvas)' }}>
      {/* Desktop Sticky Sidebar */}
      <aside
        className="sticky top-0 hidden h-screen w-64 shrink-0 border-r lg:block"
        style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      <AnimatePresence>
        {mobileMenu && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              className="absolute inset-0"
              style={{ background: 'rgba(24, 25, 50, 0.36)' }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenu(false)}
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

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Bar */}
        <header
          className="sticky top-0 z-30 flex items-center justify-between border-b px-4 py-3 lg:hidden"
          style={{ background: 'var(--paper)', borderColor: 'var(--line)' }}
        >
          <div className="row gap-2">
            <AppIconButton label="Open menu" onClick={() => setMobileMenu(true)}>
              <Menu />
            </AppIconButton>
            <Brand decorative />
          </div>
          <AppBadge tone="cream">Admin</AppBadge>
        </header>

        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 sm:p-6 lg:p-8">
          <div className="between gap-3">
            <div>
              <h1>{NAV_ITEMS.find((n) => n.id === tab)?.label}</h1>
              <p className="text-sm">
                {tab === 'overview' && 'Platform summary and recent audit activity.'}
                {tab === 'users' && 'Search, filter, inspect, and manage customer accounts.'}
                {tab === 'plans' && 'Edit plan names, pricing, descriptions, and features.'}
                {tab === 'activity' && 'Complete audit trail of user, payment, and admin actions.'}
                {tab === 'jobs' && 'Queue health and failed background job retries.'}
                {tab === 'payments' && 'All orders, captures, failures, and refunds.'}
              </p>
            </div>
          </div>

          {/* OVERVIEW TAB */}
          {tab === 'overview' && (
            <>
              {!overview.data ? (
                <AppCard>
                  <AppState
                    state={overview.error ? 'error' : 'loading'}
                    error={overview.error}
                    retry={overview.refetch}
                  />
                </AppCard>
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <AppCard>
                      <div className="between">
                        <p className="text-xs font-semibold uppercase tracking-wide">Total users</p>
                        <Users />
                      </div>
                      <h2 className="mt-2 text-2xl">{overview.data.totalUsers}</h2>
                      <p className="mt-1 text-xs">
                        {overview.data.activeUsers} active · {overview.data.disabledUsers} disabled
                      </p>
                    </AppCard>
                    <AppCard>
                      <div className="between">
                        <p className="text-xs font-semibold uppercase tracking-wide">By plan</p>
                        <ShieldCheck />
                      </div>
                      <div className="row wrap mt-3">
                        <AppBadge>Free · {overview.data.plans.Free ?? 0}</AppBadge>
                        <AppBadge tone="cream">Pro · {overview.data.plans.Pro ?? 0}</AppBadge>
                        <AppBadge tone="mint">
                          Business · {overview.data.plans.Business ?? 0}
                        </AppBadge>
                      </div>
                    </AppCard>
                    <AppCard>
                      <div className="between">
                        <p className="text-xs font-semibold uppercase tracking-wide">
                          Tracked websites
                        </p>
                        <Globe />
                      </div>
                      <h2 className="mt-2 text-2xl">{overview.data.totalSites}</h2>
                      <p className="mt-1 text-xs">Across all accounts</p>
                    </AppCard>
                    <AppCard>
                      <div className="between">
                        <p className="text-xs font-semibold uppercase tracking-wide">Recent runs</p>
                        <Activity />
                      </div>
                      <h2 className="mt-2 text-2xl">{overview.data.recentRuns.length}</h2>
                      <p className="mt-1 text-xs">Latest audit executions</p>
                    </AppCard>
                  </div>

                  <AppCard>
                    <h2 className="mb-3">Recent audit runs</h2>
                    {overview.data.recentRuns.length ? (
                      overview.data.recentRuns.map((run) => (
                        <div className="line" key={run._id}>
                          <div className="min-w-0 grow">
                            <b className="block truncate">{run.url}</b>
                            <p className="truncate text-xs">
                              {run.error || fmtDate(run.createdAt)}
                            </p>
                          </div>
                          {typeof run.report?.score === 'number' && (
                            <AppBadge tone={run.report.score >= 80 ? 'mint' : 'cream'}>
                              {run.report.score}/100
                            </AppBadge>
                          )}
                          <AppBadge tone={run.status === 'failed' ? 'rose' : undefined}>
                            {run.status}
                          </AppBadge>
                        </div>
                      ))
                    ) : (
                      <AppState state="empty" detail="No audit runs yet." />
                    )}
                  </AppCard>
                </>
              )}
            </>
          )}

          {/* USERS TAB */}
          {tab === 'users' && (
            <AppCard>
              <div className="between mb-4">
                <h2>Users ({users.data?.total ?? 0})</h2>
                <p className="text-xs">Click any row to inspect & manage</p>
              </div>
              <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="flex flex-col justify-end">
                  <AppSearchField label="Search name or email" value={f.text} change={f.setText} />
                </div>
                <AppDropdown
                  label="Role"
                  value={roleFilter}
                  onChange={(e) => {
                    setRoleFilter(e.target.value)
                    f.setPage(1)
                  }}
                  options={[
                    { value: 'all', label: 'All roles' },
                    { value: 'user', label: 'User' },
                    { value: 'admin', label: 'Admin' },
                  ]}
                />
                <AppDropdown
                  label="Plan"
                  value={planFilter}
                  onChange={(e) => {
                    setPlanFilter(e.target.value)
                    f.setPage(1)
                  }}
                  options={[
                    { value: 'all', label: 'All plans' },
                    { value: 'Free', label: 'Free' },
                    { value: 'Pro', label: 'Pro' },
                    { value: 'Business', label: 'Business' },
                  ]}
                />
                <AppDropdown
                  label="Status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value)
                    f.setPage(1)
                  }}
                  options={[
                    { value: 'all', label: 'All statuses' },
                    { value: 'active', label: 'Active' },
                    { value: 'disabled', label: 'Disabled' },
                  ]}
                />
              </div>

              {!users.data ? (
                <AppState
                  state={users.error ? 'error' : 'searching'}
                  error={users.error}
                  retry={users.refetch}
                />
              ) : users.data.items.length ? (
                <div className="flex flex-col gap-2.5">
                  {users.data.items.map((u) => (
                    <button
                      key={u._id}
                      type="button"
                      onClick={() => setSelectedUser(u)}
                      className="flex w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-colors hover:border-[var(--accent)]"
                      style={{ background: 'var(--canvas)', borderColor: 'var(--line)' }}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold"
                          style={{
                            background: u.role === 'admin' ? 'var(--ink)' : 'var(--lavender)',
                            color: u.role === 'admin' ? 'var(--paper)' : 'var(--brand)',
                          }}
                        >
                          {initials(u.name, u.email)}
                        </div>
                        <div className="min-w-0">
                          <b className="block truncate text-sm">{u.name}</b>
                          <span
                            className="block truncate text-xs"
                            style={{ color: 'var(--muted)' }}
                          >
                            {u.email}
                          </span>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="hidden sm:inline-flex">
                          <AppBadge tone={u.role === 'admin' ? 'cream' : 'lavender'}>
                            {u.role}
                          </AppBadge>
                        </span>
                        <AppBadge tone={u.disabled ? 'rose' : 'mint'}>
                          {u.disabled ? 'Disabled' : u.plan}
                        </AppBadge>
                        <ChevronRight
                          className="h-4 w-4 shrink-0"
                          style={{ color: 'var(--muted)' }}
                        />
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <AppState state="noResults" />
              )}
              <AppPagination page={f.page} total={users.data?.total || 0} change={f.setPage} />
            </AppCard>
          )}

          {/* PLANS TAB */}
          {tab === 'plans' && (
            <>
              {!planList.data ? (
                <AppCard>
                  <AppState
                    state={planList.error ? 'error' : 'loading'}
                    error={planList.error}
                    retry={planList.refetch}
                  />
                </AppCard>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {planList.data.items.map((p) => (
                    <AppCard key={p.id} className="flex flex-col gap-3">
                      <div className="between">
                        <div>
                          <h2>{p.name}</h2>
                          <span className="text-xs" style={{ color: 'var(--muted)' }}>
                            ID: {p.id}
                          </span>
                        </div>
                        <AppIconButton label={'Edit ' + p.name} onClick={() => openEditPlan(p)}>
                          <Pencil />
                        </AppIconButton>
                      </div>
                      <p className="text-sm">{p.description}</p>
                      <p className="price">
                        <strong>₹{p.amount / 100}</strong> / 30 days
                      </p>
                      <div className="flex flex-col gap-1.5">
                        {p.features.map((feat) => (
                          <p className="row text-sm" key={feat}>
                            <Check />
                            {feat}
                          </p>
                        ))}
                      </div>
                    </AppCard>
                  ))}
                </div>
              )}
            </>
          )}

          {/* ACTIVITY LOG TAB */}
          {tab === 'activity' && (
            <AppCard>
              <div className="between mb-4 gap-3">
                <h2>Activity ({logs.data?.total ?? 0})</h2>
                <div className="w-44">
                  <AppDropdown
                    label="Filter action"
                    value={logAction}
                    onChange={(e) => {
                      setLogAction(e.target.value)
                      setLogPage(1)
                    }}
                    options={[
                      { value: 'all', label: 'All actions' },
                      { value: 'signup', label: 'Sign ups' },
                      { value: 'login', label: 'Logins' },
                      { value: 'logout', label: 'Logouts' },
                      { value: 'logout_all_devices', label: 'Admin logout all' },
                      { value: 'force_logout', label: 'Forced logouts' },
                      { value: 'plan_change', label: 'User plan changes' },
                      { value: 'plan_config_update', label: 'Plan edited' },
                      { value: 'payment_order_created', label: 'Order created' },
                      { value: 'payment_verified', label: 'Payment verified' },
                      { value: 'payment_captured', label: 'Payment captured' },
                      { value: 'payment_failed', label: 'Payment failed' },
                      { value: 'payment_refunded', label: 'Payment refunded' },
                      { value: 'payment_dismissed', label: 'Payment dismissed' },
                      { value: 'payment_retry_check', label: 'Payment retry check' },
                      { value: 'subscription_cancelled', label: 'Subscription cancelled' },
                      { value: 'disable', label: 'Disables' },
                      { value: 'enable', label: 'Enables' },
                      { value: 'site_create', label: 'Site added' },
                      { value: 'site_delete', label: 'Site deleted' },
                    ]}
                  />
                </div>
              </div>
              {!logs.data ? (
                <AppState
                  state={logs.error ? 'error' : 'loading'}
                  error={logs.error}
                  retry={logs.refetch}
                />
              ) : logs.data.items.length ? (
                logs.data.items.map((entry) => (
                  <div className="line" key={entry._id}>
                    <div className="min-w-0 grow">
                      <div className="row wrap gap-2">
                        <AppBadge>{entry.action.replaceAll('_', ' ')}</AppBadge>
                        <b className="truncate text-sm">{entry.actorEmail}</b>
                        {entry.targetEmail !== entry.actorEmail && (
                          <span className="truncate text-xs" style={{ color: 'var(--muted)' }}>
                            → {entry.targetEmail}
                          </span>
                        )}
                      </div>
                      {fmtMeta(entry.meta) && (
                        <p className="mt-1 truncate text-xs">{fmtMeta(entry.meta)}</p>
                      )}
                    </div>
                    <span className="shrink-0 text-xs" style={{ color: 'var(--muted)' }}>
                      {fmtDate(entry.date)}
                    </span>
                  </div>
                ))
              ) : (
                <AppState state="empty" detail="No activity recorded yet." />
              )}
              <AppPagination page={logPage} total={logs.data?.total || 0} change={setLogPage} />
            </AppCard>
          )}

          {/* JOBS TAB */}
          {tab === 'jobs' && (
            <AppCard>
              <h2>Background jobs</h2>
              {jobs.data ? (
                <>
                  <div className="row wrap my-4">
                    {jobs.data.counts.map((c) => (
                      <AppBadge key={c._id}>
                        {c._id} · {c.total}
                      </AppBadge>
                    ))}
                  </div>
                  {jobs.data.failed.length ? (
                    jobs.data.failed.map((j) => (
                      <div className="line" key={j._id}>
                        <div className="min-w-0 grow">
                          <b>
                            {j.kind} · {j.attempts} attempts
                          </b>
                          <p>{j.error}</p>
                        </div>
                        <AppButton
                          variant="outline"
                          onClick={() => retry.mutate(j._id)}
                          disabled={retry.isPending}
                        >
                          Retry
                        </AppButton>
                      </div>
                    ))
                  ) : (
                    <AppState state="empty" detail="No failed jobs in the queue." />
                  )}
                </>
              ) : (
                <AppState
                  state={jobs.error ? 'error' : 'loading'}
                  error={jobs.error}
                  retry={jobs.refetch}
                />
              )}
            </AppCard>
          )}

          {/* PAYMENTS TAB */}
          {tab === 'payments' && <History all />}
        </main>
      </div>

      {/* User Detail Side Sheet / Drawer */}
      <AnimatePresence>
        {selectedUser && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <motion.div
              className="absolute inset-0"
              style={{ background: 'rgba(24, 25, 50, 0.36)' }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedUser(null)}
            />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="User details"
              className="relative flex h-full w-full max-w-md flex-col justify-between overflow-y-auto p-6 shadow-2xl"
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
                  <h2>User details</h2>
                  <AppIconButton label="Close details" onClick={() => setSelectedUser(null)}>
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
                    {initials(selectedUser.name, selectedUser.email)}
                  </div>
                  <div className="min-w-0">
                    <b className="block truncate">{selectedUser.name}</b>
                    <p className="truncate text-xs">{selectedUser.email}</p>
                    <div className="row mt-1.5 flex-wrap gap-2">
                      <AppBadge tone={selectedUser.role === 'admin' ? 'cream' : 'lavender'}>
                        {selectedUser.role}
                      </AppBadge>
                      <AppBadge tone={selectedUser.disabled ? 'rose' : 'mint'}>
                        {selectedUser.disabled ? 'Disabled' : 'Active'}
                      </AppBadge>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div
                    className="rounded-2xl p-3.5"
                    style={{ background: 'var(--canvas)', border: '1px solid var(--line)' }}
                  >
                    <p className="text-[11px] font-medium uppercase tracking-wide">Websites</p>
                    <b className="mt-1 block text-xl">{selectedUser.siteCount}</b>
                  </div>
                  <div
                    className="rounded-2xl p-3.5"
                    style={{ background: 'var(--canvas)', border: '1px solid var(--line)' }}
                  >
                    <p className="text-[11px] font-medium uppercase tracking-wide">Sessions</p>
                    <b className="mt-1 block text-xl">{selectedUser.activeSessions}</b>
                  </div>
                  <div
                    className="rounded-2xl p-3.5"
                    style={{ background: 'var(--canvas)', border: '1px solid var(--line)' }}
                  >
                    <p className="text-[11px] font-medium uppercase tracking-wide">Last active</p>
                    <b className="mt-1 block text-sm">{fmtRelative(selectedUser.lastLoginAt)}</b>
                    <span className="block text-[11px]" style={{ color: 'var(--muted)' }}>
                      {fmtDate(selectedUser.lastLoginAt)}
                    </span>
                  </div>
                  <div
                    className="rounded-2xl p-3.5"
                    style={{ background: 'var(--canvas)', border: '1px solid var(--line)' }}
                  >
                    <p className="text-[11px] font-medium uppercase tracking-wide">Joined</p>
                    <b className="mt-1 block text-sm">{fmtRelative(selectedUser.createdAt)}</b>
                    <span className="block text-[11px]" style={{ color: 'var(--muted)' }}>
                      {fmtDate(selectedUser.createdAt)}
                    </span>
                  </div>
                </div>

                <div
                  className="rounded-2xl p-4"
                  style={{ background: 'var(--canvas)', border: '1px solid var(--line)' }}
                >
                  <AppDropdown
                    label="Subscription plan"
                    value={selectedUser.plan}
                    onChange={(e) => {
                      const next = e.target.value as Plan
                      if (next !== selectedUser.plan)
                        setConfirm({ kind: 'plan', user: selectedUser, plan: next })
                    }}
                    options={[
                      { value: 'Free', label: 'Free (1 site · Daily)' },
                      { value: 'Pro', label: 'Pro (10 sites · Hourly)' },
                      { value: 'Business', label: 'Business (Unlimited · 15 min)' },
                    ]}
                  />
                  <p className="mt-2 text-xs">
                    Server-side limits and schedule minimums apply immediately on change.
                  </p>
                </div>
              </div>

              <div
                className="mt-6 flex flex-col gap-2.5 border-t pt-4"
                style={{ borderColor: 'var(--line)' }}
              >
                <AppButton
                  variant="outline"
                  className="w-full"
                  disabled={forceLogout.isPending || selectedUser.activeSessions === 0}
                  onClick={() => setConfirm({ kind: 'logout', user: selectedUser })}
                >
                  <UserX /> Log Out User
                </AppButton>
                {selectedUser.role !== 'admin' && (
                  <AppButton
                    variant={selectedUser.disabled ? 'outline' : 'danger'}
                    className="w-full"
                    disabled={toggleUser.isPending}
                    onClick={() => setConfirm({ kind: 'toggle', user: selectedUser })}
                  >
                    {selectedUser.disabled ? 'Enable account' : 'Disable account'}
                  </AppButton>
                )}
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {editingPlan && (
        <AppDialog title={`Edit ${editingPlan.id} plan`} close={() => setEditingPlan(null)}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              const rupees = Number(planPrice)
              if (Number.isNaN(rupees) || rupees < 0) return toast('Enter a valid price', true)
              const features = planFeatures
                .split('\n')
                .map((s) => s.trim())
                .filter(Boolean)
              if (!features.length) return toast('Add at least one bullet point', true)
              savePlan.mutate({
                id: editingPlan.id,
                name: planName.trim(),
                description: planDesc.trim(),
                amount: Math.round(rupees * 100),
                features,
              })
            }}
          >
            <AppTextField
              label="Plan name"
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
              required
            />
            <AppTextField
              label="Price (₹ / 30 days)"
              type="number"
              min="0"
              step="1"
              value={planPrice}
              onChange={(e) => setPlanPrice(e.target.value)}
              required
            />
            <AppTextField
              label="Description"
              value={planDesc}
              onChange={(e) => setPlanDesc(e.target.value)}
            />
            <div className="field">
              <label htmlFor="plan-features">Bullet points (one per line)</label>
              <div className="input" style={{ height: 'auto', padding: '10px 12px' }}>
                <textarea
                  id="plan-features"
                  rows={5}
                  value={planFeatures}
                  onChange={(e) => setPlanFeatures(e.target.value)}
                  className="w-full resize-y bg-transparent text-sm outline-none"
                />
              </div>
            </div>
            <div className="row justify-end gap-2">
              <AppButton variant="outline" onClick={() => setEditingPlan(null)}>
                Cancel
              </AppButton>
              <AppButton type="submit" busy={savePlan.isPending}>
                Save plan
              </AppButton>
            </div>
          </form>
        </AppDialog>
      )}

      {confirm && (
        <AppConfirmationDialog
          title={
            confirm.kind === 'logout'
              ? `Force logout ${confirm.user.name}?`
              : confirm.kind === 'toggle'
                ? `${confirm.user.disabled ? 'Enable' : 'Disable'} ${confirm.user.name}?`
                : `Change plan for ${confirm.user.name}?`
          }
          detail={
            confirm.kind === 'logout'
              ? `All active sessions and refresh tokens for ${confirm.user.email} will be revoked immediately.`
              : confirm.kind === 'toggle'
                ? confirm.user.disabled
                  ? `${confirm.user.email} will be able to sign in again.`
                  : `${confirm.user.email} will be disabled and immediately logged out of all sessions.`
                : `Move ${confirm.user.email} from ${confirm.user.plan} to ${confirm.plan}. Server-side site limits and schedule minimums will apply immediately.`
          }
          action={
            confirm.kind === 'logout'
              ? 'Log Out User'
              : confirm.kind === 'toggle'
                ? confirm.user.disabled
                  ? 'Enable account'
                  : 'Disable account'
                : `Set plan to ${confirm.plan}`
          }
          confirm={runConfirm}
          close={() => setConfirm(null)}
        />
      )}
    </div>
  )
}
