export const plans = {
  Free: { amount: 0, limit: 1, minimum: 1440 },
  Pro: { amount: 49900, limit: 10, minimum: 60 },
  Business: { amount: 149900, limit: null, minimum: 15 },
}
export type Plan = keyof typeof plans
export const effective = (u: { plan: Plan; until?: Date | null }): Plan =>
  u.until && u.until > new Date() ? u.plan : 'Free'
