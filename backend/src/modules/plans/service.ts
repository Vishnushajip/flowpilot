import { PlanConfig } from '../../database/store.js'
import { defaultPlanDetails, planOrder, type Plan, type PlanDetail } from '../../core/plans.js'
import { redis, redisPrefix } from '../../lib/redis.js'

const CACHE_KEY = `${redisPrefix}:plans:v1`

export async function invalidatePlansCache() {
  await redis?.del(CACHE_KEY).catch(() => null)
}

export async function ensureDefaultPlans() {
  for (const id of planOrder) {
    await PlanConfig.updateOne(
      { _id: id },
      { $setOnInsert: { _id: id, ...defaultPlanDetails[id] } },
      { upsert: true },
    )
  }
}

export async function getPlans(skipCache = false): Promise<PlanDetail[]> {
  if (!skipCache) {
    const cached = await redis?.get<PlanDetail[]>(CACHE_KEY).catch(() => null)
    if (Array.isArray(cached) && cached.length === 3) return cached
  }
  await ensureDefaultPlans()
  const rows = await PlanConfig.find({ _id: { $in: planOrder } }).lean()
  const map = new Map(rows.map((r) => [String(r._id) as Plan, r]))
  const list: PlanDetail[] = planOrder.map((id) => {
    const r = map.get(id)
    const fallback = defaultPlanDetails[id]
    return {
      id,
      name: r?.name || fallback.name,
      description: r?.description ?? fallback.description,
      amount: typeof r?.amount === 'number' ? r.amount : fallback.amount,
      limit: r?.limit === null || typeof r?.limit === 'number' ? r.limit : fallback.limit,
      minimum: typeof r?.minimum === 'number' ? r.minimum : fallback.minimum,
      features: Array.isArray(r?.features) && r.features.length ? r.features : fallback.features,
      updatedAt: r?.updatedAt ? new Date(r.updatedAt).toISOString() : undefined,
    }
  })
  await redis?.set(CACHE_KEY, list, { ex: 3600 }).catch(() => null)
  return list
}

export async function getPlanAmount(plan: Plan): Promise<number> {
  const list = await getPlans()
  return list.find((p) => p.id === plan)?.amount ?? defaultPlanDetails[plan].amount
}
