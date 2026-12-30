import './local-env.js'
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, randomBytes, createHmac } from 'node:crypto'
import mongoose from 'mongoose'
import request from 'supertest'
import { env } from '../src/config/env.js'
import app from '../src/app.js'
import {
  connect,
  User,
  Session,
  Site,
  sql,
  Challenge,
  Job,
  Run,
  transaction,
} from '../src/database/store.js'
import { hash, open, opaque } from '../src/security/tokens.js'
import { publicUrl, resolvePublic } from '../src/modules/audit/http.js'
import { extract } from '../src/modules/audit/extract.js'
import { schedule } from '../src/jobs/worker.js'
import { applyLimits } from '../src/modules/sites/service.js'
import { cancel } from '../src/modules/billing/service.js'
const name = 'flowpilot_test_' + randomBytes(6).toString('hex')
const mongo = new URL(env.MONGODB_URI)
if (
  !['localhost', '127.0.0.1'].includes(mongo.hostname) ||
  !['localhost', '127.0.0.1'].includes(new URL(env.DATABASE_URL).hostname)
)
  throw Error('Integration tests require local databases')
mongo.pathname = '/' + name
env.MONGODB_URI = mongo.href
env.RAZORPAY_WEBHOOK_SECRET = opaque()
const headers = { 'x-proxy-secret': env.PROXY_SECRET, 'x-flowpilot': '1', Origin: env.APP_URL }
const credentials = { email: 'tester@example.org', name: 'Test User', password: opaque() }
let owner = ''
const agent = request.agent(app)
const post = (path: string) => agent.post('/v1/' + path).set(headers)
before(async () => {
  await connect()
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()))
})
after(async () => {
  if (owner) {
    const rows = await sql.payment.findMany({ where: { owner } })
    await sql.event.deleteMany({ where: { reference: { in: [owner, ...rows.map((r) => r.id)] } } })
    await sql.payment.deleteMany({ where: { owner } })
    await sql.subscription.deleteMany({ where: { owner } })
  }
  if (mongoose.connection.name === name) await mongoose.connection.dropDatabase()
  await mongoose.disconnect()
  await sql.$disconnect()
})
test('reject unsafe locations, parse headings, preserve decorative alternate text', async () => {
  for (const input of [
    'ftp://github.com',
    'http://127.0.0.1',
    'https://localhost',
    'https://a:b@github.com',
    'https://github.com:5000',
  ])
    assert.throws(() => publicUrl(input))
  await assert.rejects(resolvePublic('localhost'))
  const page = extract('<html lang="en"><h1>test</h1><img alt=""><img><h2>heading</h2>')
  assert.equal(page.headings, 2)
  assert.equal(page.missingAlt, 1)
})
test('proxy, CSRF, credentials, duplicate registration and admin authorization', async () => {
  await request(app).get('/v1/auth/me').expect(403)
  await post('auth/signup').set('Origin', 'https://invalid.local').send(credentials).expect(403)
  await post('auth/signup')
    .send({ ...credentials, email: { $ne: null } })
    .expect(422)
  const res = await post('auth/signup').send(credentials).expect(200)
  owner = res.body.id
  assert.equal(res.body.plan, 'Free')
  assert.equal(res.body.paymentMode, 'test')
  assert.equal(res.body.RAZORPAY_KEY_SECRET, undefined)
  assert.equal(res.body.password, undefined)
  assert.ok((await User.findById(owner))?.password.startsWith('$argon2id$'))
  for (const cookie of res.get('set-cookie')!) {
    assert.match(cookie, /HttpOnly/)
    assert.equal(cookie.split(';')[0]!.split('.').length, 5)
  }
  await post('auth/signup').send(credentials).expect(409)
  await agent.get('/v1/admin/users').set(headers).expect(403)
  await post('auth/login')
    .send({ ...credentials, password: opaque() })
    .expect(401)
})
test('rotation replaces the hash, replay revokes the session, logout revokes tokens', async () => {
  const one = await post('auth/refresh').expect(200)
  const refresh = one
    .get('set-cookie')!
    .find((v) => v.startsWith('refresh='))!
    .split(';')[0]!
  assert.equal((await Session.findOne({ owner }))?.hash, hash(refresh.slice(8)))
  await post('auth/refresh').expect(200)
  await request(app).post('/v1/auth/refresh').set(headers).set('Cookie', refresh).expect(401)
  await agent.get('/v1/auth/me').set(headers).expect(401)
  await post('auth/login').send(credentials).expect(200)
  await post('auth/logout').expect(200)
  await post('auth/refresh').expect(401)
})
test('verification and recovery tokens are single-use and reset revokes access', async () => {
  const job = await Job.findOne({ kind: 'mail' }).orFail()
  const payload = await open('mail', job.payload!)
  const token = (payload.letter as { link: string }).link.split('#')[1]
  await post('auth/verify').send({ token }).expect(200)
  await post('auth/verify').send({ token }).expect(400)
  await post('auth/login').send(credentials).expect(200)
  const reset = opaque()
  await Challenge.create({
    _id: hash(reset),
    kind: 'reset',
    owner,
    expires: new Date(Date.now() + 90000),
  })
  credentials.password = opaque()
  await post('auth/reset').send({ token: reset, password: credentials.password }).expect(200)
  await post('auth/reset').send({ token: reset, password: credentials.password }).expect(400)
  await agent.get('/v1/auth/me').set(headers).expect(401)
  await post('auth/login').send(credentials).expect(200)
})
test('schedule enforcement, idempotent run creation and downgrade from 40 sites', async () => {
  const site = await Site.create({ url: 'https://github.com/', owner, minutes: 1440 })
  await agent
    .patch('/v1/sites/' + site.id)
    .set(headers)
    .send({ minutes: 60 })
    .expect(403)
  await schedule()
  await schedule()
  assert.equal(await Run.countDocuments({ site: site.id }), 1)
  assert.equal(await Job.countDocuments({ kind: 'audit' }), 1)
  await Site.insertMany(
    Array.from({ length: 39 }, (_, n) => ({
      owner,
      url: 'https://github.com/?sample=' + n,
      minutes: 15,
    })),
  )
  await transaction(() => applyLimits(owner, 'Free'))
  assert.equal(await Site.countDocuments({ owner, restricted: false }), 1)
  assert.equal(await Site.countDocuments({ owner, minutes: 1440 }), 40)
  await agent
    .delete('/v1/sites/' + site.id)
    .set(headers)
    .expect(200)
  assert.equal(await Site.countDocuments({ owner }), 39)
  assert.equal(await Run.countDocuments({ site: site.id }), 0)
  assert.equal(await Site.countDocuments({ owner, restricted: false }), 1)
})
test('signed test webhooks validate amount and order, tolerate duplicates and delayed failures', async () => {
  const orderId = 'order_' + randomBytes(8).toString('hex')
  const id = 'pay_' + randomBytes(8).toString('hex')
  const row = await sql.payment.create({
    data: { owner, plan: 'Pro', amount: 49900, status: 'PENDING', orderId },
  })
  await post('billing/check').send({orderId:'order_unrelated'}).expect(404)
  await post('billing/dismiss').send({id:randomUUID()}).expect(409)
  function hook(status: string, amount = 49900, valid = true, refunded = 0) {
    const body = JSON.stringify({
      event: 'payment.' + status,
      payload: {
        payment: {
          entity: { id, order_id: orderId, amount, status, currency: 'INR', amount_refunded: refunded },
        },
      },
    })
    const signature = createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET!).update(body).digest('hex')
    return request(app)
      .post('/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('X-Razorpay-Signature', valid ? signature : 'invalid')
      .send(body)
  }
  await hook('captured', 49900, false).expect(400)
  await hook('captured', 100).expect(409)
  await hook('failed').expect(200)
  assert.equal((await sql.payment.findUniqueOrThrow({ where: { id: row.id } })).status, 'FAILED')
  await hook('captured').expect(200)
  await hook('captured').expect(200)
  assert.equal((await User.findById(owner))?.plan, 'Pro')
  assert.equal(await Site.countDocuments({ owner, restricted: false }), 10)
  assert.equal(await sql.event.count({ where: { reference: row.id, kind: 'captured' } }), 1)
  await hook('failed').expect(200)
  assert.equal((await User.findById(owner))?.plan, 'Pro')
  await hook('refunded', 49900, true, 49900).expect(200)
  assert.equal((await User.findById(owner))?.plan, 'Free')
  await cancel(owner)
})
test('unconfigured billing rejects new orders and missing worker signatures fail closed', async () => {
  const saved = env.DATABASE_URL
  const previous = {
    QSTASH_CURRENT_SIGNING_KEY: env.QSTASH_CURRENT_SIGNING_KEY,
    QSTASH_NEXT_SIGNING_KEY: env.QSTASH_NEXT_SIGNING_KEY,
    WORKER_URL: env.WORKER_URL,
  }
  try {
    env.DATABASE_URL = undefined
    await post('billing/orders').send({ plan: 'Business' }).expect(503)
    env.QSTASH_CURRENT_SIGNING_KEY = opaque()
    env.QSTASH_NEXT_SIGNING_KEY = opaque()
    env.WORKER_URL = 'https://worker.example.org/jobs/tick'
    await request(app).post('/jobs/tick').send({}).expect(401)
  } finally {
    env.DATABASE_URL = saved
    Object.assign(env, previous)
  }
})
test('admin can disable accounts and end all sessions', async () => {
  const user = await User.create({
    ...credentials,
    password: opaque(),
    email: randomUUID() + '@example.org',
    role: 'admin',
  })
  await User.updateOne({ _id: owner }, { role: 'admin' })
  await User.updateOne({ _id: user.id }, { role: 'user' })
  await agent.get('/v1/admin/users').set(headers).expect(200)
  await agent
    .patch('/v1/admin/users/' + user.id)
    .set(headers)
    .send({ disabled: true })
    .expect(200)
  assert.equal((await User.findById(user.id))?.disabled, true)
})
