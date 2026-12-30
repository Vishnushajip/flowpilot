import './local-env.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createHmac } from 'node:crypto'
import { env } from '../src/config/env.js'
import { Fault, reason } from '../src/core/errors.js'
import { open, seal, opaque } from '../src/security/tokens.js'
import { verify } from '../src/integrations/razorpay.js'
import { adviceSchema } from '../src/modules/audit/report.js'
import { crawler } from '../src/modules/audit/http.js'
import { effective } from '../src/core/plans.js'
import { advise } from '../src/integrations/ai.js'
import { connect, Counter } from '../src/database/store.js'
import mongoose from 'mongoose'
test('JWE tokens are confidential, audience bound, time limited and authenticated', async () => {
  const value = await seal('access', { sub: 'private-user' }, 60000)
  assert.ok(!value.includes('private-user'))
  assert.equal((await open('access', value)).sub, 'private-user')
  await assert.rejects(open('refresh', value), Fault)
  await assert.rejects(open('access', value.slice(0, -5) + 'AAAAA'), Fault)
  await assert.rejects(open('access', await seal('access', {}, -60000)), Fault)
})
test('checkout signature verification binds the stored order and the payment', () => {
  const key = opaque(),
    data = 'order_one|pay_two'
  const sig = createHmac('sha256', key).update(data).digest('hex')
  verify(data, sig, key)
  assert.throws(() => verify('order_other|pay_two', sig, key))
})
test('expired memberships lose paid permissions immediately', () => {
  assert.equal(effective({ plan: 'Business', until: new Date(1) }), 'Free')
  assert.equal(effective({ plan: 'Pro', until: new Date(Date.now() + 60000) }), 'Pro')
})
test('missing configuration, unreachable sites and raw service errors fail safely', async () => {
  env.AI_API_KEY = ''
  await assert.rejects(
    advise(
      { score: 0, scores: {}, issues: [], pages: [], links: [], robots: false, sitemap: false },
      'local',
    ),
    /not configured/,
  )
  await assert.rejects(crawler().home('http://127.0.0.1/'), Fault)
  assert.equal(reason(new Error('secret database URL')), 'Service temporarily unavailable')
  assert.equal(adviceSchema.safeParse([{ category: 'Performance', action: 'do it' }]).success, false)
})
test('AI connector validates responses, tracks usage and sends only the saved report', async (t) => {
  if (!env.MONGODB_URI.startsWith('mongodb://127.0.0.1:')) throw Error('Test database must be local')
  const name = 'flowpilot_test_' + opaque().slice(0, 16)
  const url = new URL(env.MONGODB_URI)
  url.pathname = '/' + name
  env.MONGODB_URI = url.href
  const report = {
    score: 80,
    scores: { SEO: 70 },
    issues: [],
    links: [],
    pages: [],
    robots: false,
    sitemap: false,
  }
  const captured: string[] = []
  const server = createServer(async (req, res) => {
    let data = ''
    for await (const chunk of req) data += chunk
    captured.push(JSON.parse(data).messages[1].content)
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(
      JSON.stringify({
        usage: { total_tokens: 12 },
        choices: [
          {
            message: {
              content:
                captured.length === 1
                  ? JSON.stringify([
                      {
                        category: 'SEO',
                        action: 'Publish an XML sitemap',
                        impact: 'Supports page discovery',
                      },
                    ])
                  : 'invalid',
            },
          },
        ],
      }),
    )
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  try {
    const addr = server.address()
    if (!addr || typeof addr === 'string') throw Error('Missing local listener')
    await connect()
    await Counter.init()
    env.AI_PROVIDER = 'http://127.0.0.1:' + addr.port
    env.AI_API_KEY = opaque()
    const result = await advise(report, 'test')
    assert.equal(result.usage, 12)
    assert.equal(result.advice.length, 1)
    assert.deepEqual(JSON.parse(captured[0]!), report)
    await assert.rejects(advise(report, 'test'), /invalid suggestions/)
    env.AI_PROVIDER = 'https://api.groq.com/openai/v1'
    env.AI_MODEL = 'openai/gpt-oss-120b'
    const groq = t.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
      const body = JSON.parse(String(options.body))
      assert.equal(body.response_format.json_schema.strict, true)
      assert.equal(body.response_format.json_schema.schema.additionalProperties, false)
      assert.equal(body.reasoning_effort, 'low')
      return Response.json({
        choices: [{ message: { content: JSON.stringify({ advice: result.advice }) } }],
      })
    })
    assert.deepEqual((await advise(report, 'groq')).advice, result.advice)
    groq.mock.mockImplementation(async () =>
      Response.json({ error: { code: 'json_validate_failed' } }, { status: 400 }),
    )
    await assert.rejects(advise(report, 'groq'), (e: unknown) => e instanceof Fault && e.status === 502)
  } finally {
    server.close()
    if (mongoose.connection.name === name) await mongoose.connection.dropDatabase()
    await mongoose.disconnect()
  }
})
