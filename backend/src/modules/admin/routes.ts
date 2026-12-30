import { Router } from 'express'
import { z } from 'zod'
import {
  AuditLog,
  User,
  Session,
  Site,
  Run,
  Job,
  PlanConfig,
  transaction,
} from '../../database/store.js'
import { actor } from '../../middlewares/access.js'
import { Fault } from '../../core/errors.js'
import { applyLimits } from '../sites/service.js'
import { getPlans, invalidatePlansCache } from '../plans/service.js'
import { objectId, page, search } from '../sites/routes.js'

export const panel = Router()

panel.get('/overview', async (_req, res) => {
  const [totalUsers, activeUsers, disabledUsers, planCounts, totalSites, recentRuns] =
    await Promise.all([
      User.countDocuments({}),
      User.countDocuments({ disabled: false }),
      User.countDocuments({ disabled: true }),
      User.aggregate<{ _id: string; total: number }>([
        { $group: { _id: '$plan', total: { $sum: 1 } } },
      ]),
      Site.countDocuments({}),
      Run.find({})
        .sort('-createdAt')
        .limit(8)
        .select('url status error report.score aiStatus createdAt completed')
        .lean(),
    ])
  const plans: Record<string, number> = { Free: 0, Pro: 0, Business: 0 }
  for (const row of planCounts) plans[row._id] = row.total
  res.json({ totalUsers, activeUsers, disabledUsers, plans, totalSites, recentRuns })
})

panel.get('/users', async (req, res) => {
  const q = search.parse(req.query.q),
    p = page.parse(req.query.page),
    roleFilter = z.enum(['all', 'user', 'admin']).catch('all').parse(req.query.role),
    planFilter = z.enum(['all', 'Free', 'Pro', 'Business']).catch('all').parse(req.query.plan),
    statusFilter = z.enum(['all', 'active', 'disabled']).catch('all').parse(req.query.status)

  const where: Record<string, unknown> = {}
  if (q) where.$or = [{ email: { $regex: q, $options: 'i' } }, { name: { $regex: q, $options: 'i' } }]
  if (roleFilter !== 'all') where.role = roleFilter
  if (planFilter !== 'all') where.plan = planFilter
  if (statusFilter === 'active') where.disabled = false
  if (statusFilter === 'disabled') where.disabled = true

  const [users, total] = await Promise.all([
    User.find(where)
      .select('email name role plan until disabled verified lastLoginAt createdAt')
      .sort('-createdAt')
      .limit(10)
      .skip((p - 1) * 10)
      .lean(),
    User.countDocuments(where),
  ])

  const ids = users.map((u) => String(u._id))
  const [siteCounts, sessionStats] = await Promise.all([
    Site.aggregate<{ _id: string; total: number }>([
      { $match: { owner: { $in: ids } } },
      { $group: { _id: '$owner', total: { $sum: 1 } } },
    ]),
    Session.aggregate<{ _id: string; total: number; latest: Date }>([
      { $match: { owner: { $in: ids }, expires: { $gt: new Date() } } },
      { $group: { _id: '$owner', total: { $sum: 1 }, latest: { $max: '$updated' } } },
    ]),
  ])
  const siteMap = new Map(siteCounts.map((s) => [s._id, s.total]))
  const sessionMap = new Map(sessionStats.map((s) => [s._id, s]))

  const items = users.map((u) => {
    const stat = sessionMap.get(String(u._id))
    return {
      ...u,
      _id: String(u._id),
      siteCount: siteMap.get(String(u._id)) || 0,
      activeSessions: stat?.total || 0,
      lastLoginAt: u.lastLoginAt || stat?.latest || u.createdAt,
    }
  })
  res.json({ items, total })
})

panel.patch('/users/:id', async (req, res) => {
  const id = objectId.parse(req.params.id)
  const body = z
    .object({
      disabled: z.boolean().optional(),
      plan: z.enum(['Free', 'Pro', 'Business']).optional(),
    })
    .refine((v) => v.disabled !== undefined || v.plan !== undefined, 'Provide a change')
    .parse(req.body)

  const me = actor(res)
  await transaction(async () => {
    const target = await User.findById(id)
    if (!target) throw new Fault(404, 'Account not found')

    if (body.disabled !== undefined) {
      if (target.role === 'admin') throw new Fault(403, 'Cannot disable an administrator account')
      await User.updateOne(
        { _id: id },
        {
          $set: { disabled: body.disabled },
          ...(body.disabled ? { $inc: { tokenVersion: 1 } } : {}),
        },
      )
      if (body.disabled) await Session.deleteMany({ owner: id })
      await AuditLog.create({
        actor: me.id,
        action: body.disabled ? 'disable' : 'enable',
        target: id,
        meta: { email: target.email },
      })
    }

    if (body.plan !== undefined && body.plan !== target.plan) {
      const oldPlan = target.plan
      const until =
        body.plan === 'Free' ? null : new Date(Date.now() + 30 * 86400000)
      await User.updateOne(
        { _id: id },
        { $set: { plan: body.plan, until }, $inc: { revision: 1 } },
      )
      await applyLimits(id, body.plan)
      await AuditLog.create({
        actor: me.id,
        action: 'plan_change',
        target: id,
        meta: { email: target.email, oldPlan, newPlan: body.plan },
      })
    }
  })
  res.json({ ok: true })
})

panel.post('/users/:id/logout', async (req, res) => {
  const id = objectId.parse(req.params.id)
  const me = actor(res)
  let revokedSessions = 0
  await transaction(async () => {
    const target = await User.findById(id)
    if (!target) throw new Fault(404, 'Account not found')
    const deleted = await Session.deleteMany({ owner: id })
    revokedSessions = deleted.deletedCount || 0
    await User.updateOne({ _id: id }, { $inc: { tokenVersion: 1 } })
    await AuditLog.create({
      actor: me.id,
      action: 'force_logout',
      target: id,
      meta: { email: target.email, revokedSessions },
    })
  })
  res.json({ ok: true, revokedSessions })
})

panel.get('/logs', async (req, res) => {
  const p = page.parse(req.query.page)
  const action = z.string().max(40).optional().parse(req.query.action)
  const where = action && action !== 'all' ? { action } : {}
  const [logs, total] = await Promise.all([
    AuditLog.find(where)
      .sort('-date')
      .limit(15)
      .skip((p - 1) * 15)
      .lean(),
    AuditLog.countDocuments(where),
  ])
  const userIds = Array.from(
    new Set(logs.flatMap((l) => [l.actor, l.target]).filter((v) => /^[a-f0-9]{24}$/.test(v))),
  )
  const users = await User.find({ _id: { $in: userIds } })
    .select('email name')
    .lean()
  const map = new Map(users.map((u) => [String(u._id), u.email]))
  const items = logs.map((l) => ({
    ...l,
    _id: String(l._id),
    actorEmail: map.get(l.actor) || l.actor,
    targetEmail: map.get(l.target) || l.target,
  }))
  res.json({ items, total })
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
  await AuditLog.create({ actor: actor(res).id, action: 'job_retry', target: id }).catch(() => null)
  res.json({ ok: true })
})

panel.get('/plans', async (_req, res) => {
  res.json({ items: await getPlans(true) })
})

panel.patch('/plans/:id', async (req, res) => {
  const id = z.enum(['Free', 'Pro', 'Business']).parse(req.params.id)
  const body = z
    .object({
      name: z.string().trim().min(2).max(40).optional(),
      description: z.string().trim().max(200).optional(),
      amount: z.number().int().min(0).max(100000000).optional(),
      features: z.array(z.string().trim().min(1).max(120)).min(1).max(12).optional(),
    })
    .refine((v) => Object.keys(v).length > 0, 'Provide at least one change')
    .parse(req.body)

  await getPlans(true)
  const existing = await PlanConfig.findById(id).lean()
  const updated = await PlanConfig.findOneAndUpdate(
    { _id: id },
    { $set: body },
    { returnDocument: 'after' },
  ).lean()
  await invalidatePlansCache()
  await AuditLog.create({
    actor: actor(res).id,
    action: 'plan_config_update',
    target: id,
    meta: {
      plan: id,
      oldAmount: existing?.amount ?? 0,
      newAmount: updated?.amount ?? 0,
      name: updated?.name ?? id,
    },
  }).catch(() => null)
  res.json({ ok: true, plan: updated })
})
