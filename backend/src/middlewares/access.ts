import type { RequestHandler, Response } from 'express'
import { User, Session, type Account } from '../database/store.js'
import { open } from '../security/tokens.js'
import { Fault } from '../core/errors.js'
import { effective } from '../core/plans.js'

export { limit } from '../lib/rate-limit.js'

export function actor(res: Response): Account {
  return res.locals.user
}
export const authorize: RequestHandler = async (req, res, next) => {
  const { sub, sid, tv } = await open('access', req.cookies.access)
  const session = await Session.exists({ _id: String(sid), owner: sub, expires: { $gt: new Date() } })
  if (!session) throw new Fault(401, 'Session ended', 'EXPIRED')
  const user = await User.findById(sub)
  if (!user || user.disabled) throw new Fault(403, 'Account disabled', 'FORBIDDEN')
  if (typeof tv === 'number' && tv !== (user.tokenVersion ?? 0))
    throw new Fault(401, 'Session ended', 'EXPIRED')
  user.plan = effective(user)
  res.locals.user = user
  res.locals.sid = sid
  next()
}
export const admin: RequestHandler = (_req, res, next) => {
  if (actor(res).role !== 'admin') throw new Fault(403, 'Administrator access required', 'FORBIDDEN')
  next()
}
