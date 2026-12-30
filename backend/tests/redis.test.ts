import assert from 'node:assert/strict'
import { test } from 'node:test'

// Use the real SDK with isolated command responses and no connection to a live account.
process.env.UPSTASH_REDIS_REST_URL = 'https://redis.invalid'
process.env.UPSTASH_REDIS_REST_TOKEN = 'test-only'
const { redis, redisPrefix } = await import('../src/lib/redis.js')
const { limit } = await import('../src/lib/rate-limit.js')
const { Counter } = await import('../src/database/store.js')
const { Fault } = await import('../src/core/errors.js')
assert.ok(redis)

test('Upstash enforces independent windows without storing email addresses or granting a second quota', async (t) => {
  const calls: string[] = []
  t.mock.method(Date, 'now', () => 1_800_000_000_000)
  t.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    const [[, , , key, maximum]] = JSON.parse(String(options.body))
    calls.push(key)
    return Response.json([{ result: [calls.length, maximum] }])
  })
  const fallback = t.mock.method(Counter, 'findByIdAndUpdate', async () => ({ count: 1 }))
  const bucket = 'login:test@example.org'
  await limit(bucket, 1, 600)
  await assert.rejects(limit(bucket, 1, 600), (e: unknown) => e instanceof Fault && e.status === 429)
  await limit(bucket, 10, 60)
  assert.equal(fallback.mock.callCount(), 0)
  assert.equal(calls[0], calls[1])
  assert.notEqual(calls[0], calls[2])
  assert.ok(
    calls.every((key) => key.startsWith(redisPrefix + ':limit:') && !key.includes('example.org')),
  )
})

test('Redis outage uses the MongoDB quota and still rejects excess requests', async (t) => {
  const network = t.mock.method(globalThis, 'fetch', async () => {
    throw Error('service unavailable')
  })
  let count = 0
  const fallback = t.mock.method(Counter, 'findByIdAndUpdate', async () => ({ count: ++count }))
  await limit('offline', 1)
  await assert.rejects(limit('offline', 1), (e: unknown) => e instanceof Fault && e.status === 429)
  assert.equal(fallback.mock.callCount(), 2)
  assert.equal(network.mock.callCount(), 2)
})
