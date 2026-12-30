import { Check } from 'lucide-react'
import { AppButton, AppCard, AppBadge } from '@/core/components/controls'
import type { Plan, Me } from '@/core/types/models'
const defaults = {
  Free: { amount: 0, minimum: 1440, limit: 1 },
  Pro: { amount: 49900, minimum: 60, limit: 10 },
  Business: { amount: 149900, minimum: 15, limit: null },
}
export function Plans({ me, choose, busy }: { me?: Me; choose?: (plan: Plan) => void; busy?: Plan }) {
  const plans = me?.plans || defaults
  return (
    <div className="columns">
      {(Object.keys(plans) as Plan[]).map((plan) => {
        const { amount, minimum, limit } = plans[plan]
        return (
          <AppCard key={plan} className={'plan ' + (plan === 'Pro' ? 'popular' : '')}>
            <div className="between">
              <h2>{plan}</h2>
              {me?.plan === plan ? (
                <AppBadge tone="mint">Current</AppBadge>
              ) : (
                plan === 'Pro' && <AppBadge>Popular</AppBadge>
              )}
            </div>
            <p className="price">
              <strong>₹{amount / 100}</strong> / 30 days
            </p>
            {[
              limit ? limit + ' website' + (limit > 1 ? 's' : '') : 'Unlimited websites',
              minimum === 1440
                ? 'Daily audits'
                : minimum === 60
                  ? 'Hourly audits'
                  : 'Audits every 15 minutes',
              'Detailed health reports',
              ...(amount ? ['AI suggestions'] : []),
              ...(plan === 'Business' ? ['Priority queue'] : []),
            ].map((item) => (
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
                  ? 'Switch to ' + plan
                  : plan === 'Free'
                    ? 'Start free'
                    : 'Choose ' + plan}
            </AppButton>
          </AppCard>
        )
      })}
    </div>
  )
}
