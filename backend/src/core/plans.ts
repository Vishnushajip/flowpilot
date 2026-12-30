export const plans = {
  Free: { amount: 0, limit: 1, minimum: 1440 },
  Pro: { amount: 49900, limit: 10, minimum: 60 },
  Business: { amount: 149900, limit: null, minimum: 15 },
}
export type Plan = keyof typeof plans
export const planOrder: Plan[] = ['Free', 'Pro', 'Business']

export type PlanDetail = {
  id: Plan
  name: string
  description: string
  amount: number
  limit: number | null
  minimum: number
  features: string[]
  updatedAt?: string
}

export const defaultPlanDetails: Record<Plan, Omit<PlanDetail, 'id'>> = {
  Free: {
    name: 'Free',
    description: 'Essential daily monitoring for a single website.',
    amount: 0,
    limit: 1,
    minimum: 1440,
    features: ['1 website', 'Daily audits', 'Detailed health reports'],
  },
  Pro: {
    name: 'Pro',
    description: 'Automated hourly audits with AI-powered fixes.',
    amount: 49900,
    limit: 10,
    minimum: 60,
    features: ['10 websites', 'Hourly audits', 'Detailed health reports', 'AI suggestions'],
  },
  Business: {
    name: 'Business',
    description: 'Unlimited monitoring with priority audit execution.',
    amount: 149900,
    limit: null,
    minimum: 15,
    features: [
      'Unlimited websites',
      'Audits every 15 minutes',
      'Detailed health reports',
      'AI suggestions',
      'Priority queue',
    ],
  },
}

export const effective = (u: { plan: Plan; until?: Date | null }): Plan =>
  u.until && u.until > new Date() ? u.plan : 'Free'
