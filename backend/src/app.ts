import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import { Receiver } from '@upstash/qstash'
import { env, production } from './config/env.js'
import { handle, Fault, log } from './core/errors.js'
import { connect, pingMongo } from './database/store.js'
import { matches } from './security/tokens.js'
import { limit, authorize, admin } from './middlewares/access.js'
import { tick } from './jobs/worker.js'
import { auth } from './modules/auth/routes.js'
import { sites } from './modules/sites/routes.js'
import { panel } from './modules/admin/routes.js'
import { billing, webhook } from './modules/billing/routes.js'
import { getPlans } from './modules/plans/service.js'
import swagger from 'swagger-ui-express'
import { spec } from './core/openapi.js'
const app = express()
const allowedOrigins = [env.APP_URL, ...(env.ADMIN_URL ? [env.ADMIN_URL] : [])]
app.use(helmet(), cors({ origin: allowedOrigins, credentials: true }), cookieParser())
app.use((req, res, next) => {
  const id = crypto.randomUUID()
  res.locals.requestId = id
  res.set('X-Request-ID', id).set('Cache-Control', 'private, no-store')
  res.on('finish', () => {
    if (req.method !== 'GET' || res.statusCode >= 400)
      log.info({ id, method: req.method, status: res.statusCode, route: req.route?.path })
  })
  next()
})
app.get('/health', (_req, res) => {
  res.json({ ok: true })
})
app.get('/health/ready', async (_req, res) => {
  await pingMongo()
  res.json({ ok: true, mongo: 'connected', billingDb: true })
})
if (!production) app.use('/docs', swagger.serve, swagger.setup(spec))
app.post('/webhooks/razorpay', express.raw({ type: 'application/json', limit: '128kb' }), webhook)
app.post('/jobs/tick', express.text({ type: '*/*', limit: '1kb' }), async (req, res) => {
  const {
    QSTASH_CURRENT_SIGNING_KEY: currentSigningKey,
    QSTASH_NEXT_SIGNING_KEY: nextSigningKey,
    WORKER_URL: url,
  } = env
  if (!currentSigningKey || !nextSigningKey || !url) throw new Fault(503, 'Worker is not configured')
  const valid = await new Receiver({ currentSigningKey, nextSigningKey })
    .verify({ signature: req.get('upstash-signature') || '', body: req.body || '', url })
    .catch(() => false)
  if (!valid) throw new Fault(401, 'Invalid worker signature')
  await connect()
  await tick()
  res.json({ ok: true })
})
app.use(
  '/v1',
  async (req, res, next) => {
    if (!matches(req.get('x-proxy-secret') || '', env.PROXY_SECRET))
      throw new Fault(403, 'Invalid proxy')
    if (
      req.method !== 'GET' &&
      (!allowedOrigins.includes(req.get('origin') || '') || req.get('x-flowpilot') !== '1')
    )
      throw new Fault(403, 'Invalid request origin')
    await connect()
    const ip = req.get('x-client-ip') || req.ip
    await limit('api:' + ip, 180)
    if (req.path.startsWith('/auth/') && req.method === 'POST') await limit('auth:' + ip, 35)
    next()
  },
  express.json({ limit: '16kb' }),
)
app.get('/v1/plans', async (_req, res) => {
  await connect()
  res.json({ items: await getPlans() })
})
app.use('/v1/auth', auth)
app.use('/v1/sites', authorize, sites)
app.use('/v1/billing', authorize, billing)
app.use('/v1/admin', authorize, admin, panel)
app.use((_req, _res, next) => next(new Fault(404, 'Resource not found')))
app.use(handle)
export default app
