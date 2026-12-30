import { Router } from 'express'
import { z } from 'zod'
import { Site, Run, User, AuditLog, transaction } from '../../database/store.js'
import { redis, redisPrefix } from '../../lib/redis.js'
import { actor, limit } from '../../middlewares/access.js'
import { Fault } from '../../core/errors.js'
import { effective } from '../../core/plans.js'
import { applyLimits, save } from './service.js'
export const sites = Router()
export const objectId = z.string().regex(/^[a-f0-9]{24}$/)
export const page = z.coerce.number().int().min(1).max(10000).default(1)
const data = z.object({
  url: z.string().trim().min(5).max(1024),
  minutes: z.union([z.literal(15), z.literal(60), z.literal(1440)]),
})
export const search = z
  .string()
  .max(100)
  .default('')
  .transform((s) => s.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
sites.get('/', async (req, res) => {
  const p = page.parse(req.query.page),
    q = search.parse(req.query.q)
  const filter = { owner: actor(res).id, ...(q ? { url: { $regex: q, $options: 'i' } } : {}) }
  const [items, total] = await Promise.all([
    Site.find(filter)
      .sort('-createdAt')
      .skip((p - 1) * 10)
      .limit(10)
      .lean(),
    Site.countDocuments(filter),
  ])
  res.json({ items, total })
})
sites.post('/', async (req, res) => {
  const id = actor(res).id
  await limit('probe:' + id, 12, 600)
  const site = await save(id, data.parse(req.body))
  await AuditLog.create({ actor: id, action: 'site_create', target: site.id, meta: { url: site.url } }).catch(() => null)
  res.status(201).json(site)
})
sites.patch('/:id', async (req, res) => {
  const edit = data.partial().extend({ paused: z.boolean().optional() }).strict().parse(req.body)
  if (!Object.keys(edit).length) throw new Fault(422, 'Provide at least one change')
  if (edit.url) await limit('probe:' + actor(res).id, 12, 600)
  res.json(await save(actor(res).id, edit, objectId.parse(req.params.id)))
})
sites.delete('/:id', async (req, res) => {
  const owner = actor(res).id,
    _id = objectId.parse(req.params.id)
  await transaction(async () => {
    const u = await User.findByIdAndUpdate(owner, { $inc: { lock: 1 } }).orFail()
    if (!(await Site.findOneAndDelete({ _id, owner }))) throw new Fault(404, 'Site not found')
    await Run.deleteMany({ site: _id, owner })
    await applyLimits(owner, effective(u))
  })
  await AuditLog.create({ actor: owner, action: 'site_delete', target: _id }).catch(() => null)
  res.json({ ok: true })
})
sites.get('/:id', async (req, res) => {
  const owner = actor(res).id,
    id = objectId.parse(req.params.id),
    p = page.parse(req.query.page)
  const site = await Site.findOne({ _id: id, owner })
  if (!site) throw new Fault(404, 'Site not found')
  const where = { site: id, owner }
  const [runs, total] = await Promise.all([
    Run.find(where)
      .sort('-createdAt')
      .skip((p - 1) * 10)
      .limit(10)
      .select('createdAt completed status error report.score aiStatus url'),
    Run.countDocuments(where),
  ])
  res.json({ site, runs, total })
})
sites.get('/:id/runs/:run', async (req, res) => {
  const owner = actor(res).id,
    site = objectId.parse(req.params.id),
    id = z.string().max(100).parse(req.params.run)
  const key = [redisPrefix, 'report', owner, site, id].join(':')
  if (!(await Site.exists({ _id: site, owner }))) throw new Fault(404, 'Website removed')
  const cached = await redis?.get(key).catch(() => null)
  if (cached) {
    res.json(cached)
    return
  }
  const item = await Run.findOne({ _id: id, site, owner }).lean()
  if (!item) throw new Fault(404, 'Report unavailable')
  if (item.status === 'completed' && ['ready', 'excluded'].includes(item.aiStatus || ''))
    await redis?.set(key, item, { ex: 600 }).catch(() => null)
  res.json(item)
})
