import type { RequestHandler, Response } from 'express'
import { User, Session, Counter, redis, type Account } from '../database/store.js'
import { open, hash } from '../security/tokens.js'
import { Fault } from '../core/errors.js'
import { effective } from '../core/plans.js'
export function actor(res: Response): Account {
  return res.locals.user
}
export const authorize: RequestHandler = async (req, res, next) => {
  const { sub, sid } = await open('access', req.cookies.access)
  const session = await Session.exists({ _id: String(sid), owner: sub, expires: { $gt: new Date() } })
  if (!session) throw new Fault(401, 'Session ended', 'EXPIRED')
  const user = await User.findById(sub)
  if (!user || user.disabled) throw new Fault(403, 'Account disabled', 'FORBIDDEN')
  user.plan = effective(user)
  res.locals.user = user
  res.locals.sid = sid
  next()
}
export const admin: RequestHandler = (_req, res, next) => {
  if (actor(res).role !== 'admin') throw new Fault(403, 'Administrator access required', 'FORBIDDEN')
  next()
}
export async function limit(bucket: string, max: number, seconds = 60) {
  const id = 'fp:' + hash(bucket) + ':' + Math.floor(Date.now() / (seconds * 1000))
  let count: number
  if (redis) {
    const p = redis.pipeline()
    p.incr(id)
    p.expire(id, seconds + 2)
    count = Number((await p.exec())[0])
  } else {
    const row = await Counter.findByIdAndUpdate(
      id,
      { $inc: { count: 1 }, $setOnInsert: { expires: new Date(Date.now() + seconds * 1000) } },
      { upsert: true, returnDocument: 'after' },
    )
    count = row.count
  }
  if (count > max) throw new Fault(429, 'Too many requests. Try again later.', 'LIMIT')
}
