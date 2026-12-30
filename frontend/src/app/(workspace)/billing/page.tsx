'use client'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { AppButton, AppBadge, AppConfirmationDialog, AppCard } from '@/core/components/controls'
import { AppState } from '@/core/components/feedback'
import { useMe } from '@/core/hooks/data'
import type { Plan } from '@/core/types/models'
import { Plans } from '@/features/billing/plans'
import { History } from '@/features/billing/history'
import { pay } from '@/features/billing/checkout'
export default function Billing() {
  const me = useMe().data!,
    client = useQueryClient()
  const [plan, setPlan] = useState<Plan>()
  const purchase = useMutation({
    mutationFn: (p: Plan) => pay(p, me),
    onSettled: async () => {
      await Promise.all(
        ['auth', 'sites', 'billing'].map((key) => client.invalidateQueries({ queryKey: [key] })),
      )
    },
  })
  return (
    <>
      <div className="between">
        <h1>Billing & plans</h1>
        <AppBadge>
          {me.paymentMode === 'live' ? 'Razorpay · Live payments' : 'Razorpay test mode'}
        </AppBadge>
      </div>
      <p>
        Paid plans last 30 days. Renew manually after expiry.{' '}
        {me.until && me.plan !== 'Free'
          ? 'Current plan ends ' + new Date(me.until).toLocaleDateString() + '.'
          : ''}
      </p>
      {(purchase.isSuccess || purchase.error) && (
        <AppCard>
          <AppState
            state={purchase.error ? 'failed' : purchase.variables === 'Free' ? 'success' : 'paid'}
            detail={purchase.error?.message || 'Your plan was updated.'}
          >
            <AppButton variant="outline" onClick={() => purchase.reset()}>
              Dismiss
            </AppButton>
          </AppState>
        </AppCard>
      )}
      {me.billingReady === false && (
        <AppCard>Checkout is currently unavailable. You can still manage your websites.</AppCard>
      )}
      <Plans me={me} choose={setPlan} busy={purchase.isPending ? purchase.variables : undefined} />
      {me.billingReady !== false && <History />}
      {plan && (
        <AppConfirmationDialog
          title={'Switch to ' + plan + '?'}
          detail={
            plan === 'Free'
              ? 'The change is immediate. Extra websites will pause and faster schedules will become daily. No automatic refund.'
              : (me.paymentMode === 'live'
                  ? 'You will pay ₹' +
                    (me.plans[plan].amount / 100).toLocaleString('en-IN') +
                    ' once through Razorpay. '
                  : 'This is a test payment. ') +
                'A new 30-day term replaces your current plan. Extra sites will pause if you exceed the new limit.'
          }
          action={plan === 'Free' ? 'Switch to Free' : 'Continue to checkout'}
          confirm={() => {
            purchase.mutate(plan)
            setPlan(undefined)
          }}
          close={() => setPlan(undefined)}
        />
      )}
    </>
  )
}
