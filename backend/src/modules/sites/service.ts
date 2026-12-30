import { User, Site, transaction } from '../../database/store.js'
import { plans, effective, type Plan } from '../../core/plans.js'
import { Fault } from '../../core/errors.js'
import { crawler, publicUrl } from '../audit/http.js'
export async function applyLimits(owner: string, plan: Plan) {
  const { minimum, limit } = plans[plan]
  await Site.updateMany(
    { owner, minutes: { $lt: minimum } },
    { minutes: minimum, next: new Date(Date.now() + minimum * 60000) },
  )
  if (limit === null) {
    await Site.updateMany({ owner }, { restricted: false })
    return
  }
  const allowed = await Site.find({ owner }).sort({ createdAt: 1, _id: 1 }).limit(limit).select('_id')
  await Site.updateMany({ owner, _id: { $nin: allowed.map((a) => a._id) } }, { restricted: true })
  await Site.updateMany({ owner, _id: { $in: allowed.map((a) => a._id) } }, { restricted: false })
}
type Edit = { url?: string; minutes?: number; paused?: boolean }
export async function save(owner: string, edit: Edit, id?: string) {
  const existing = id ? await Site.findOne({ _id: id, owner }) : null
  if (id && !existing) throw new Fault(404, 'Website not found')
  const url = publicUrl(edit.url || existing?.url || '').href
  const changed = url !== existing?.url
  if (changed) await crawler(16000).home(url)
  return transaction(async () => {
    // Serialize quota checks with other writes for the same account.
    const u = await User.findOneAndUpdate(
      { _id: owner, disabled: false },
      { $inc: { lock: 1 } },
    ).orFail()
    const plan = effective(u),
      { minimum, limit } = plans[plan]
    const minutes = edit.minutes ?? existing?.minutes ?? 1440
    if (minutes < minimum) throw new Fault(403, 'Choose a slower schedule or upgrade your plan.')
    if (!id) {
      if (limit !== null && (await Site.countDocuments({ owner })) >= limit)
        throw new Fault(403, 'Website limit reached. Upgrade your plan to add another.')
      return new Site({ owner, url, minutes }).save()
    }
    const current = await Site.findOne({ _id: id, owner, version: existing?.version })
    if (!current) throw new Fault(409, 'This site has changed. Refresh to try again.')
    if (current.restricted) throw new Fault(403, 'Website paused by your plan limit')
    if (changed) {
      current.url = url
      current.lastRun = undefined
      current.lastScore = undefined
      current.lastStatus = undefined
      current.next = new Date()
    }
    if (edit.paused !== undefined) current.paused = edit.paused
    current.minutes = minutes
    current.version++
    return current.save()
  })
}
