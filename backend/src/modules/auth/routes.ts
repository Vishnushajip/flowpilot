import { Router, type Request, type Response } from 'express'
import { z } from 'zod'
import argon2 from 'argon2'
import { env, production } from '../../config/env.js'
import { User, Session, Challenge, AuditLog, transaction, type Account } from '../../database/store.js'
import { actor, authorize, limit } from '../../middlewares/access.js'
import { hash, opaque, seal, open } from '../../security/tokens.js'
import { Fault } from '../../core/errors.js'
import { effective, plans } from '../../core/plans.js'
import { mail } from '../../queues/enqueue.js'
import { configured } from '../../integrations/email.js'
export const auth = Router()
const email = z.string().trim().toLowerCase().max(254).pipe(z.email())
const password = z.string().min(10, 'Use at least 10 characters').max(128)
const credentials = z.object({ email, password })
const token = z.string().regex(/^[a-f0-9]{64}$/)
const accessMs = env.JWT_ACCESS_MINUTES * 60000,
  refreshMs = env.JWT_REFRESH_DAYS * 86400000,
  adminRefreshMs = 24 * 3600000
const cookie = { httpOnly: true, sameSite: 'lax' as const, secure: production, path: '/' }
function clear(res: Response) {
  res.clearCookie('access', cookie)
  res.clearCookie('refresh', cookie)
}
function profile(user: Account) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    verified: user.verified,
    plan: effective(user),
    until: user.until,
    plans,
    mailReady: configured,
    paymentMode: env.RAZORPAY_MODE,
    billingReady: true,
  }
}
async function issue(req: Request, res: Response, user: Account, sid = opaque(), previous?: string) {
  const ttl = user.role === 'admin' ? adminRefreshMs : refreshMs
  const data = { sid, sub: user.id, tv: user.tokenVersion ?? 0 }
  const refresh = await seal('refresh', data, ttl)
  const update = { hash: hash(refresh), updated: new Date(), expires: new Date(Date.now() + ttl) }
  if (previous) {
    const changed = await Session.updateOne(
      { _id: sid, owner: user.id, hash: hash(previous), expires: { $gt: new Date() } },
      update,
    )
    if (!changed.modifiedCount) {
      await Session.deleteOne({ _id: sid, owner: user.id })
      clear(res)
      throw new Fault(401, 'Session expired. Please sign in again.', 'EXPIRED')
    }
  } else
    await Session.create({
      _id: sid,
      owner: user.id,
      ...update,
      agent: req.get('user-agent')?.slice(0, 150),
    })
  res.cookie('access', await seal('access', data, accessMs), { ...cookie, maxAge: accessMs })
  res.cookie('refresh', refresh, { ...cookie, maxAge: ttl }).json(profile(user))
}
async function challenge(user: Account, kind: 'verify' | 'reset') {
  const raw = opaque(),
    id = hash(raw),
    minutes = kind === 'reset' ? 30 : 1440
  await Challenge.deleteMany({ owner: user.id, kind })
  await Challenge.create({
    _id: id,
    owner: user.id,
    kind,
    expires: new Date(Date.now() + minutes * 60000),
  })
  await mail(id, {
    to: user.email,
    subject: kind === 'verify' ? 'Verify your email' : 'Reset your password',
    body:
      'This single-use link expires in ' +
      (kind === 'verify' ? '24 hours.' : '30 minutes.') +
      ' If you did not request it, you can ignore this email.',
    link: env.APP_URL + '/' + kind + '#' + raw,
  })
}
auth.post('/signup', async (req, res) => {
  const data = credentials.extend({ name: z.string().trim().min(2).max(64) }).parse(req.body)
  const digest = await argon2.hash(data.password, { type: argon2.argon2id })
  const user = await transaction(async () => {
    const u = await new User({ ...data, password: digest, lastLoginAt: new Date() }).save()
    await challenge(u, 'verify')
    return u
  })
  await AuditLog.create({ actor: user.id, action: 'signup', target: user.id, meta: { email: user.email } }).catch(() => null)
  await issue(req, res, user)
})
const dummy = argon2.hash(opaque())
const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .transform((v) => (v === 'admin' ? 'admin@flowpilot.local' : v))
    .pipe(z.email()),
  password: z.string().min(1, 'Enter your password').max(128),
})
auth.post('/login', async (req, res) => {
  const data = loginSchema.parse(req.body)
  await limit('login:' + data.email, 10, 600)
  const user = await User.findOne({ email: data.email })
  const valid = await argon2.verify(user?.password ?? (await dummy), data.password)
  if (!valid || !user) throw new Fault(401, 'Incorrect email or password', 'CREDENTIALS')
  if (user.disabled) throw new Fault(403, 'Your account has been disabled')
  user.lastLoginAt = new Date()
  await User.updateOne({ _id: user.id }, { $set: { lastLoginAt: user.lastLoginAt } })
  await AuditLog.create({ actor: user.id, action: 'login', target: user.id }).catch(() => null)
  await issue(req, res, user)
})
auth.post('/refresh', async (req, res) => {
  const { sub, sid, tv } = await open('refresh', req.cookies.refresh)
  const user = await User.findById(sub)
  if (!user || user.disabled || (typeof tv === 'number' && tv !== (user.tokenVersion ?? 0))) {
    clear(res)
    throw new Fault(401, 'Session no longer available', 'EXPIRED')
  }
  await issue(req, res, user, String(sid), req.cookies.refresh)
})
auth.post('/logout', async (req, res) => {
  const seen = new Set<string>()
  for (const name of ['access', 'refresh']) {
    const payload = await open(name, req.cookies[name]).catch(() => null)
    if (!payload) continue
    const uid = String(payload.sub)
    if (seen.has(uid)) continue
    seen.add(uid)
    const user = await User.findById(uid).select('role')
    if (user?.role === 'admin') {
      // Admin logout revokes every active device session immediately
      await Session.deleteMany({ owner: uid })
      await User.updateOne({ _id: uid }, { $inc: { tokenVersion: 1 } })
      await AuditLog.create({ actor: uid, action: 'logout_all_devices', target: uid }).catch(() => null)
    } else {
      await Session.deleteOne({ _id: String(payload.sid), owner: uid })
      await AuditLog.create({ actor: uid, action: 'logout', target: uid }).catch(() => null)
    }
  }
  clear(res)
  res.json({ ok: true })
})
auth.post('/forgot', async (req, res) => {
  const address = email.parse(req.body?.email)
  if (!configured) throw new Fault(503, 'Password recovery requires Gmail SMTP configuration')
  await limit('forgot:' + address, 3, 1800)
  const user = await User.findOne({ email: address, disabled: false })
  if (user) await transaction(() => challenge(user, 'reset'))
  res.json({ ok: true })
})
auth.post('/resend', authorize, async (_req, res) => {
  if (!configured) throw new Fault(503, 'Configure Gmail SMTP before sending verification emails')
  await limit('verify:' + actor(res).id, 3, 1800)
  await transaction(() => challenge(actor(res), 'verify'))
  res.json({ ok: true })
})
for (const kind of ['verify', 'reset'] as const)
  auth.post('/' + kind, async (req, res) => {
    const key = hash(token.parse(req.body?.token))
    const digest = kind === 'reset' ? await argon2.hash(password.parse(req.body?.password)) : undefined
    await transaction(async () => {
      const entry = await Challenge.findOneAndDelete({ _id: key, kind, expires: { $gt: new Date() } })
      if (!entry) throw new Fault(400, 'Link is invalid or has expired. Request another email.')
      if (kind === 'reset') {
        await User.updateOne({ _id: entry.owner }, { password: digest })
        await Session.deleteMany({ owner: entry.owner })
      } else {
        const user = await User.findByIdAndUpdate(entry.owner, { verified: true }).orFail()
        await mail('welcome:' + user.id, {
          to: user.email,
          subject: 'Welcome to FlowPilot',
          body: 'Add your first website to start daily audits.',
          link: env.APP_URL + '/websites',
        })
      }
    })
    res.json({ ok: true })
  })
auth.get('/me', authorize, (_req, res) => {
  res.json(profile(actor(res)))
})
auth.get('/sessions', authorize, async (_req, res) => {
  const rows = await Session.find({ owner: actor(res).id, expires: { $gt: new Date() } })
    .select('agent updated')
    .sort('-updated')
    .limit(50)
  res.json(rows.map((s) => ({ ...s.toObject(), current: s.id === res.locals.sid })))
})
auth.delete('/sessions/:id', authorize, async (req, res) => {
  const id = req.params.id
  await Session.deleteMany({ owner: actor(res).id, ...(id === 'all' ? {} : { _id: id }) })
  if (id === 'all' || id === res.locals.sid) clear(res)
  res.json({ ok: true })
})
