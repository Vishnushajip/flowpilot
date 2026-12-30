import { randomUUID } from 'node:crypto'
import { redis, redisPrefix } from '../src/lib/redis.js'

if (!redis) throw new Error('Set the Upstash Redis REST URL and token before running this check.')
const key = redisPrefix + ':check:' + randomUUID()
try {
  if ((await redis.ping()) !== 'PONG') throw Error()
  await redis.set(key, { ok: true }, { ex: 30 })
  const value = await redis.get<{ ok: boolean }>(key)
  if (!value?.ok || (await redis.ttl(key)) <= 0) throw Error()
  await redis.del(key)
  console.log('Upstash Redis verified. Ping, write, read, TTL and delete passed.')
} catch {
  console.error('Redis verification failed. Check the endpoint, network and write access.')
  process.exitCode = 1
}
