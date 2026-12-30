'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Users,
  ShieldCheck,
  Globe,
  Activity,
  LogOut,
  UserX,
  RefreshCw,
} from 'lucide-react'
import {
  AppBadge,
  AppCard,
  AppButton,
  AppDropdown,
  AppSearchField,
  AppPagination,
  AppConfirmationDialog,
} from '@/core/components/controls'
import { AppState } from '@/core/components/feedback'
import { useData, useSearch, useOptimistic, useMe } from '@/core/hooks/data'
import { api } from '@/core/services/api'
import { toast } from '@/stores/ui'
import type { List, Plan } from '@/core/types/models'
import { History } from '@/features/billing/history'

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

function fmtDate(value?: string) {
  if (!value) return 'Never'
  const d = new Date(value)
  return d.toLocaleString('en-IN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function fmtMeta(meta?: Record<string, unknown>) {
  if (!meta) return ''
  if (meta.oldPlan && meta.newPlan) return `${String(meta.oldPlan)} → ${String(meta.newPlan)}`
  if (typeof meta.revokedSessions === 'number') return `${meta.revokedSessions} session(s) revoked`
  if (meta.url) return String(meta.url)
  if (meta.email) return String(meta.email)
  return ''
}

export default function Admin() {
  const me = useMe()
  const router = useRouter()
  const client = useQueryClient()
  const f = useSearch()
  const [roleFilter, setRoleFilter] = useState('all')
  const [planFilter, setPlanFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [logPage, setLogPage] = useState(1)
  const [logAction, setLogAction] = useState('all')
  const [confirm, setConfirm] = useState<ConfirmAction | null>(null)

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
    allowed ? 25000 : undefined,
  )
  const jobs = useData<Jobs>('admin/jobs', allowed ? 20000 : undefined)

  const invalidateAll = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ['admin'] }),
    ])

  const selfLogout = useMutation({
    mutationFn: () => api('auth/logout', 'POST'),
    onSuccess: () => {
      client.clear()
      router.replace('/admin/login')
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
      invalidateAll()
      toast(`Logged out ${user.email} (${res.revokedSessions} session(s) revoked)`)
    },
    onError: (e) => toast(e.message, true),
  })

  const runConfirm = () => {
    if (!confirm) return
    if (confirm.kind === 'toggle') toggleUser.mutate(confirm.user)
    if (confirm.kind === 'logout') forceLogout.mutate(confirm.user)
    if (confirm.kind === 'plan') changePlan.mutate({ user: confirm.user, plan: confirm.plan })
    setConfirm(null)
  }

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

  if (me.data.role !== 'admin')
    return (
      <main className="center">
        <AppState state="denied" detail="Administrator access required." />
      </main>
    )

  return (
    <main className="content stack enter">
      <div className="between gap-3">
        <div>
          <h1>Administration</h1>
          <p className="text-sm">Manage users, plans, sessions, background jobs, and audit activity.</p>
        </div>
        <div className="row wrap">
          <AppButton
            variant="outline"
            onClick={() => invalidateAll()}
          >
            <RefreshCw /> Refresh
          </AppButton>
          <AppButton
            variant="danger"
            busy={selfLogout.isPending}
            onClick={() => selfLogout.mutate()}
          >
            <LogOut /> Logout
          </AppButton>
        </div>
      </div>

      {/* Overview KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AppCard>
          <div className="between">
            <p className="text-xs font-semibold uppercase tracking-wide">Total users</p>
            <Users />
          </div>
          <h2 className="mt-2 text-2xl">{overview.data?.totalUsers ?? '—'}</h2>
          <p className="mt-1 text-xs">
            {overview.data
              ? `${overview.data.activeUsers} active · ${overview.data.disabledUsers} disabled`
              : 'Loading…'}
          </p>
        </AppCard>
        <AppCard>
          <div className="between">
            <p className="text-xs font-semibold uppercase tracking-wide">By plan</p>
            <ShieldCheck />
          </div>
          <div className="row wrap mt-3">
            <AppBadge>Free · {overview.data?.plans.Free ?? 0}</AppBadge>
            <AppBadge tone="cream">Pro · {overview.data?.plans.Pro ?? 0}</AppBadge>
            <AppBadge tone="mint">Business · {overview.data?.plans.Business ?? 0}</AppBadge>
          </div>
        </AppCard>
        <AppCard>
          <div className="between">
            <p className="text-xs font-semibold uppercase tracking-wide">Tracked websites</p>
            <Globe />
          </div>
          <h2 className="mt-2 text-2xl">{overview.data?.totalSites ?? '—'}</h2>
          <p className="mt-1 text-xs">Across all accounts</p>
        </AppCard>
        <AppCard>
          <div className="between">
            <p className="text-xs font-semibold uppercase tracking-wide">Recent runs</p>
            <Activity />
          </div>
          <h2 className="mt-2 text-2xl">{overview.data?.recentRuns.length ?? '—'}</h2>
          <p className="mt-1 text-xs">Latest audit executions</p>
        </AppCard>
      </div>

      {/* User Management */}
      <AppCard>
        <div className="between mb-4 gap-3">
          <h2>Users ({users.data?.total ?? 0})</h2>
          <div className="row wrap">
            <AppSearchField label="Search name or email" value={f.text} change={f.setText} />
            <div className="w-32">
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
            </div>
            <div className="w-36">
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
            </div>
            <div className="w-36">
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
          </div>
        </div>

        {!users.data ? (
          <AppState
            state={users.error ? 'error' : 'searching'}
            error={users.error}
            retry={users.refetch}
          />
        ) : users.data.items.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--line)] text-xs uppercase text-[var(--muted)]">
                  <th className="py-2.5 pr-3">User</th>
                  <th className="py-2.5 pr-3">Role</th>
                  <th className="py-2.5 pr-3">Plan</th>
                  <th className="py-2.5 pr-3">Sites</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 pr-3">Last active</th>
                  <th className="py-2.5 pr-3">Joined</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.data.items.map((u) => (
                  <tr key={u._id} className="border-b border-[var(--line)] last:border-b-0">
                    <td className="py-3 pr-3">
                      <b className="block">{u.name}</b>
                      <span className="text-xs text-[var(--muted)]">{u.email}</span>
                    </td>
                    <td className="py-3 pr-3">
                      <AppBadge tone={u.role === 'admin' ? 'cream' : 'lavender'}>{u.role}</AppBadge>
                    </td>
                    <td className="py-3 pr-3">
                      <div className="w-32">
                        <AppDropdown
                          label={'Plan for ' + u.email}
                          value={u.plan}
                          onChange={(e) => {
                            const next = e.target.value
                            if (next !== u.plan)
                              setConfirm({ kind: 'plan', user: u, plan: next as Plan })
                          }}
                          options={[
                            { value: 'Free', label: 'Free' },
                            { value: 'Pro', label: 'Pro' },
                            { value: 'Business', label: 'Business' },
                          ]}
                        />
                      </div>
                    </td>
                    <td className="py-3 pr-3">{u.siteCount}</td>
                    <td className="py-3 pr-3">
                      <AppBadge tone={u.disabled ? 'rose' : 'mint'}>
                        {u.disabled ? 'Disabled' : 'Active'}
                      </AppBadge>
                      <span className="block text-[11px] text-[var(--muted)]">
                        {u.activeSessions} session(s)
                      </span>
                    </td>
                    <td className="py-3 pr-3 text-xs">{fmtDate(u.lastLoginAt)}</td>
                    <td className="py-3 pr-3 text-xs">{fmtDate(u.createdAt)}</td>
                    <td className="py-3 text-right">
                      <div className="row justify-end gap-2">
                        <AppButton
                          variant="outline"
                          disabled={forceLogout.isPending || u.activeSessions === 0}
                          onClick={() => setConfirm({ kind: 'logout', user: u })}
                        >
                          <UserX /> Log Out User
                        </AppButton>
                        {u.role !== 'admin' && (
                          <AppButton
                            variant={u.disabled ? 'outline' : 'danger'}
                            disabled={toggleUser.isPending}
                            onClick={() => setConfirm({ kind: 'toggle', user: u })}
                          >
                            {u.disabled ? 'Enable' : 'Disable'}
                          </AppButton>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <AppState state="noResults" />
        )}
        <AppPagination page={f.page} total={users.data?.total || 0} change={f.setPage} />
      </AppCard>

      {/* Activity & Audit Log */}
      <AppCard>
        <div className="between mb-4 gap-3">
          <h2>Activity & audit log</h2>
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
                { value: 'force_logout', label: 'Forced logouts' },
                { value: 'plan_change', label: 'Plan changes' },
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
              <div className="grow">
                <div className="row wrap gap-2">
                  <AppBadge>{entry.action.replaceAll('_', ' ')}</AppBadge>
                  <b className="text-sm">{entry.actorEmail}</b>
                  {entry.targetEmail !== entry.actorEmail && (
                    <span className="text-xs text-[var(--muted)]">→ {entry.targetEmail}</span>
                  )}
                </div>
                {fmtMeta(entry.meta) && (
                  <p className="mt-1 text-xs">{fmtMeta(entry.meta)}</p>
                )}
              </div>
              <span className="text-xs text-[var(--muted)]">{fmtDate(entry.date)}</span>
            </div>
          ))
        ) : (
          <AppState state="empty" detail="No activity recorded yet." />
        )}
        <AppPagination page={logPage} total={logs.data?.total || 0} change={setLogPage} />
      </AppCard>

      {/* Recent Audit Runs */}
      <AppCard>
        <h2>Recent audit runs</h2>
        {!overview.data ? (
          <AppState
            state={overview.error ? 'error' : 'loading'}
            error={overview.error}
            retry={overview.refetch}
          />
        ) : overview.data.recentRuns.length ? (
          overview.data.recentRuns.map((run) => (
            <div className="line" key={run._id}>
              <div className="grow">
                <b>{run.url}</b>
                <p className="text-xs">{run.error || fmtDate(run.createdAt)}</p>
              </div>
              {typeof run.report?.score === 'number' && (
                <AppBadge tone={run.report.score >= 80 ? 'mint' : 'cream'}>
                  {run.report.score}/100
                </AppBadge>
              )}
              <AppBadge tone={run.status === 'failed' ? 'rose' : undefined}>{run.status}</AppBadge>
            </div>
          ))
        ) : (
          <AppState state="empty" detail="No audit runs yet." />
        )}
      </AppCard>

      {/* Background Jobs */}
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
            {jobs.data.failed.map((j) => (
              <div className="line" key={j._id}>
                <div className="grow">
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
            ))}
          </>
        ) : (
          <AppState state={jobs.error ? 'error' : 'loading'} error={jobs.error} retry={jobs.refetch} />
        )}
      </AppCard>

      <History all />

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
    </main>
  )
}
