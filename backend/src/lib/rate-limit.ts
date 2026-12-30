import { Ratelimit } from '@upstash/ratelimit'
import { Fault, log } from '../core/errors.js'
import { Counter } from '../database/store.js'
import { hash } from '../security/tokens.js'
import { redis, redisPrefix } from './redis.js'

// Only server-defined policies belong in this map. User identifiers stay in expiring keys.
const policies = new Map<string, Ratelimit>()

function policy(max: number, seconds: number) {
  if (!redis) return null
  const key = max + ':' + seconds
  let limiter = policies.get(key)
  if (!limiter) {
    limiter = new Ratelimit({
      redis,
      prefix: redisPrefix + ':limit:' + key,
      limiter: Ratelimit.fixedWindow(max, `${seconds} s`),
      // Let the Redis client's abort signal trigger the fallback instead of allowing on timeout.
      timeout: 0,
      analytics: false,
    })
    policies.set(key, limiter)
  }
  return limiter
}

async function withinFallbackLimit(identity: string, max: number, seconds: number) {
  const interval = seconds * 1000
  const window = Math.floor(Date.now() / interval)
  const id = [redisPrefix, max, seconds, identity, window].join(':')
  const row = await Counter.findByIdAndUpdate(
    id,
    { $inc: { count: 1 }, $setOnInsert: { expires: new Date((window + 1) * interval) } },
    { upsert: true, returnDocument: 'after' },
  )
  return row.count <= max
}

export async function limit(bucket: string, max: number, seconds = 60) {
  const identity = hash(bucket)
  const limiter = policy(max, seconds)
  let allowed: boolean | undefined
  if (limiter) {
    try {
      const result = await limiter.limit(identity)
      allowed = result.success
    } catch {
      log.warn('Redis rate limiter unavailable, using MongoDB counters')
    }
  }
  // A real denial must never fall through to a second quota.
  allowed ??= await withinFallbackLimit(identity, max, seconds)
  if (!allowed) throw new Fault(429, 'Too many requests. Try again later.', 'LIMIT')
}
