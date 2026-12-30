'use client'

import { useQuery } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { AppButton, AppCard, AppBadge } from '@/core/components/controls'
import { api } from '@/core/services/api'
import type { Plan, Me } from '@/core/types/models'

export type PlanDetail = {
  id: Plan
  name: string
  description: string
  amount: number
  limit: number | null
  minimum: number
  features: string[]
}

const defaults: PlanDetail[] = [
  {
    id: 'Free',
    name: 'Free',
    description: 'Essential daily monitoring for a single website.',
    amount: 0,
    minimum: 1440,
    limit: 1,
    features: ['1 website', 'Daily audits', 'Detailed health reports'],
  },
  {
    id: 'Pro',
    name: 'Pro',
    description: 'Automated hourly audits with AI-powered fixes.',
    amount: 49900,
    minimum: 60,
    limit: 10,
    features: ['10 websites', 'Hourly audits', 'Detailed health reports', 'AI suggestions'],
  },
  {
    id: 'Business',
    name: 'Business',
    description: 'Unlimited monitoring with priority audit execution.',
    amount: 149900,
    minimum: 15,
    limit: null,
    features: [
      'Unlimited websites',
      'Audits every 15 minutes',
      'Detailed health reports',
      'AI suggestions',
      'Priority queue',
    ],
  },
]

export function Plans({ me, choose, busy }: { me?: Me; choose?: (plan: Plan) => void; busy?: Plan }) {
  const remote = useQuery({
    queryKey: ['plans'],
    queryFn: () => api<{ items: PlanDetail[] }>('plans'),
    staleTime: 60000,
  })
  const list = remote.data?.items?.length ? remote.data.items : defaults

  return (
    <div className="columns">
      {list.map((p) => {
        const plan = p.id
        return (
          <AppCard key={plan} className={'plan ' + (plan === 'Pro' ? 'popular' : '')}>
            <div className="between">
              <h2>{p.name}</h2>
              {me?.plan === plan ? (
                <AppBadge tone="mint">Current</AppBadge>
              ) : (
                plan === 'Pro' && <AppBadge>Popular</AppBadge>
              )}
            </div>
            {p.description && <p className="text-sm">{p.description}</p>}
            <p className="price">
              <strong>₹{p.amount / 100}</strong> / 30 days
            </p>
            {p.features.map((item) => (
              <p className="row" key={item}>
                <Check />
                {item}
              </p>
            ))}
            <div className="grow" />
            <AppButton
              href={me ? undefined : '/signup?plan=' + plan}
              disabled={!!busy || me?.plan === plan || me?.billingReady === false}
              busy={busy === plan}
              onClick={choose ? () => choose(plan) : undefined}
              variant={plan === 'Pro' ? 'primary' : 'outline'}
            >
              {me?.plan === plan
                ? 'Your plan'
                : me
                  ? 'Switch to ' + p.name
                  : plan === 'Free'
                    ? 'Start free'
                    : 'Choose ' + p.name}
            </AppButton>
          </AppCard>
        )
      })}
    </div>
  )
}
