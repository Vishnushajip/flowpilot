import { Router } from 'express'
import { z } from 'zod'
import { AuditLog, User, Session, Job, transaction } from '../../database/store.js'
import { actor } from '../../middlewares/access.js'
import { Fault } from '../../core/errors.js'
import { objectId, page, search } from '../sites/routes.js'
export const panel = Router()
panel.get('/users', async (req, res) => {
  const q = search.parse(req.query.q),
    p = page.parse(req.query.page)
  const where = q ? { email: { $regex: q, $options: 'i' } } : {}
  const [items, total] = await Promise.all([
    User.find(where)
      .select('email name role plan disabled verified')
      .sort('-createdAt')
      .limit(10)
      .skip((p - 1) * 10),
    User.countDocuments(where),
  ])
  res.json({ items, total })
})
panel.patch('/users/:id', async (req, res) => {
  const id = objectId.parse(req.params.id),
    disabled = z.boolean().parse(req.body?.disabled)
  await transaction(async () => {
    if (!(await User.findOneAndUpdate({ _id: id, role: 'user' }, { disabled })))
      throw new Fault(403, 'Cannot modify this account')
    if (disabled) await Session.deleteMany({ owner: id })
    await AuditLog.create({ actor: actor(res).id, action: disabled ? 'disable' : 'enable', target: id })
  })
  res.json({ ok: true })
})
panel.get('/jobs', async (_req, res) => {
  const counts = await Job.aggregate([{ $group: { _id: '$state', total: { $sum: 1 } } }])
  const failed = await Job.find({ state: 'failed' })
    .sort('-due')
    .limit(30)
    .select('kind attempts error')
  res.json({ counts, failed })
})
panel.post('/retry', async (req, res) => {
  const id = z.string().max(200).parse(req.body?.id)
  if (
    !(await Job.findOneAndUpdate(
      { _id: id, state: 'failed' },
      { $set: { attempts: 0, due: new Date(), state: 'waiting' }, $unset: { expires: 1 } },
    ))
  )
    throw new Fault(409, 'Job is no longer failed')
  res.json({ ok: true })
})
