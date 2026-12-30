'use client'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useData } from '@/core/hooks/data'
import {
  AppCard,
  AppButton,
  AppConfirmationDialog,
  AppPagination,
  AppBadge,
} from '@/core/components/controls'
import { AppState } from '@/core/components/feedback'
import type { Payment, List } from '@/core/types/models'
import { api } from '@/core/services/api'
import { toast } from '@/stores/ui'
export function History({ all = false }: { all?: boolean }) {
  const [page, setPage] = useState(1),
    [selected, select] = useState<Payment>()
  const q = useData<List<Payment>>('billing?page=' + page + (all ? '&all=1' : ''), 30000)
  const client = useQueryClient()
  const action = useMutation({
    mutationFn: () => api('billing/' + (all ? 'refund' : 'dismiss'), 'POST', { id: selected?.id }),
    onSuccess: () => {
      toast(all ? 'Refund submitted' : 'Order dismissed')
      select(undefined)
      client.invalidateQueries({ queryKey: ['billing'] })
    },
    onError: (e) => {
      select(undefined)
      toast(e.message, true)
    },
  })
  return (
    <AppCard>
      <h2 className="mb-4">{all ? 'All payments' : 'Payment history'}</h2>
      {!q.data ? (
        <AppState state={q.error ? 'error' : 'loading'} error={q.error} retry={q.refetch} />
      ) : !q.data.items.length ? (
        <AppState state="empty" title="No payments yet" />
      ) : (
        q.data.items.map((p) => (
          <div className="line" key={p.id}>
            <div className="grow">
              <b>
                {p.plan} · ₹{p.amount / 100}
              </b>
              <p>
                {new Date(p.createdAt).toLocaleDateString()} · {p.orderId || p.id}
              </p>
            </div>
            <AppBadge tone={p.status === 'PAID' ? 'mint' : p.status === 'FAILED' ? 'rose' : 'lavender'}>
              {p.status}
            </AppBadge>
            {(all ? p.status === 'PAID' : p.status === 'PENDING') && (
              <AppButton variant="outline" onClick={() => select(p)}>
                {all ? 'Refund' : 'Dismiss'}
              </AppButton>
            )}
          </div>
        ))
      )}
      <AppPagination page={page} total={q.data?.total || 0} change={setPage} />
      {selected && (
        <AppConfirmationDialog
          title={all ? 'Refund this payment?' : 'Dismiss pending order?'}
          detail={
            all
              ? 'Refund the full amount and end the associated subscription.'
              : 'Close this order in FlowPilot. Captured payments will still be reconciled.'
          }
          action={all ? 'Refund' : 'Dismiss'}
          busy={action.isPending}
          confirm={() => action.mutate()}
          close={() => select(undefined)}
        />
      )}
    </AppCard>
  )
}
