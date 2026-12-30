'use client'
import { useMutation } from '@tanstack/react-query'
import {
  AppBadge,
  AppCard,
  AppButton,
  AppSwitch,
  AppSearchField,
  AppPagination,
} from '@/core/components/controls'
import { AppState } from '@/core/components/feedback'
import { useData, useSearch, useOptimistic } from '@/core/hooks/data'
import { api } from '@/core/services/api'
import { toast } from '@/stores/ui'
import type { List, Me } from '@/core/types/models'
import { History } from '@/features/billing/history'
type Row = Me & { _id: string; disabled: boolean }
type Jobs = {
  counts: { _id: string; total: number }[]
  failed: { _id: string; kind: string; error: string; attempts: number }[]
}
export default function Admin() {
  const f = useSearch(),
    path = 'admin/users' + f.suffix,
    users = useData<List<Row>>(path)
  const jobs = useData<Jobs>('admin/jobs', 20000)
  const retry = useMutation({
    mutationFn: (id: string) => api('admin/retry', 'POST', { id }),
    onSuccess: () => {
      jobs.refetch()
      toast('Job queued')
    },
    onError: (e) => toast(e.message, true),
  })
  const change = useOptimistic<List<Row>, Row>(
    ['admin', path],
    (u) => api('admin/users/' + u._id, 'PATCH', { disabled: !u.disabled }),
    (old, v) => ({
      ...old,
      items: old.items.map((u) => (u._id === v._id ? { ...u, disabled: !u.disabled } : u)),
    }),
    'Account updated',
  )
  return (
    <>
      <h1>Administration</h1>
      <AppCard>
        <div className="between mb-5">
          <h2>Accounts</h2>
          <AppSearchField label="Search by email" value={f.text} change={f.setText} />
        </div>
        {!users.data ? (
          <AppState
            state={users.error ? 'error' : 'searching'}
            error={users.error}
            retry={users.refetch}
          />
        ) : users.data.items.length ? (
          users.data.items.map((u) => (
            <div className="line" key={u._id}>
              <div className="grow">
                <b>{u.name}</b>
                <p>{u.email}</p>
              </div>
              <AppBadge>{u.plan}</AppBadge>
              {u.role === 'admin' ? (
                <AppBadge>Admin</AppBadge>
              ) : (
                <>
                  <span>{u.disabled ? 'Disabled' : 'Active'}</span>
                  <AppSwitch
                    disabled={change.isPending}
                    label={'Enable ' + u.email}
                    checked={!u.disabled}
                    change={() => change.mutate(u)}
                  />
                </>
              )}
            </div>
          ))
        ) : (
          <AppState state="noResults" />
        )}
        <AppPagination page={f.page} total={users.data?.total || 0} change={f.setPage} />
      </AppCard>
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
    </>
  )
}
