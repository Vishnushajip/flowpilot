import { Router, type RequestHandler } from 'express'
import { z } from 'zod'
import { connect, Payment, AuditLog } from '../../database/store.js'
import { actor, admin, limit } from '../../middlewares/access.js'
import { Fault } from '../../core/errors.js'
import { payment, refund, razor, verify } from '../../integrations/razorpay.js'
import { env } from '../../config/env.js'
import { hash } from '../../security/tokens.js'
import { checkout, checkOrder, cancel, syncPayment, processRefund } from './service.js'
import { page } from '../sites/routes.js'

export const billing = Router()

billing.get('/', async (req, res) => {
  const p = page.parse(req.query.page)
  const where = actor(res).role === 'admin' && req.query.all === '1' ? {} : { owner: actor(res).id }
  const [items, total] = await Promise.all([
    Payment.find(where)
      .sort({ createdAt: -1 })
      .limit(10)
      .skip((p - 1) * 10),
    Payment.countDocuments(where),
  ])
  res.json({ items, total })
})

billing.post('/orders', async (req, res) => {
  const user = actor(res)
  await limit('order:' + user.id, 8, 600)
  const plan = z.enum(['Pro', 'Business']).parse(req.body?.plan)
  if (user.plan === plan) throw new Fault(409, 'This plan is active')
  const row = await checkout(user.id, plan)
  await AuditLog.create({
    actor: user.id,
    action: 'payment_order_created',
    target: user.id,
    meta: { plan, amount: row.amount, orderId: row.orderId },
  }).catch(() => null)
  res.json({
    key: env.RAZORPAY_KEY_ID,
    order_id: row.orderId,
    amount: row.amount,
    currency: row.currency,
  })
})

billing.post('/verify', async (req, res) => {
  const body = z
    .object({
      razorpay_order_id: z.string(),
      razorpay_payment_id: z.string().regex(/^pay_\w+$/),
      razorpay_signature: z.string(),
    })
    .parse(req.body)
  const row = await Payment.findOne({ orderId: body.razorpay_order_id, owner: actor(res).id })
  if (!row) throw new Fault(404, 'Order not found')
  verify(row.orderId + '|' + body.razorpay_payment_id, body.razorpay_signature, env.RAZORPAY_KEY_SECRET)
  const p = await razor('payments/' + body.razorpay_payment_id, payment)
  if (
    p.order_id !== row.orderId ||
    p.id !== body.razorpay_payment_id ||
    p.status !== 'captured' ||
    p.amount_refunded
  )
    throw new Fault(409, 'Payment has not been confirmed. Check billing history.')
  await syncPayment(p, 'checkout:' + p.id)
  await AuditLog.create({
    actor: actor(res).id,
    action: 'payment_verified',
    target: actor(res).id,
    meta: { plan: row.plan, amount: row.amount, orderId: row.orderId },
  }).catch(() => null)
  res.json({ ok: true })
})

billing.post('/cancel', async (_req, res) => {
  const uid = actor(res).id
  await cancel(uid)
  await AuditLog.create({ actor: uid, action: 'subscription_cancelled', target: uid }).catch(() => null)
  res.json({ ok: true })
})

billing.post('/check', async (req, res) => {
  const owner = actor(res).id
  const orderId = z
    .string()
    .regex(/^order_\w+$/)
    .parse(req.body?.orderId)
  await limit('check-order:' + owner, 12, 600)
  const row = await Payment.findOne({ orderId, owner })
  if (!row) throw new Fault(404, 'Order not found')
  if (row.status === 'PENDING' || row.status === 'FAILED') await checkOrder(orderId)
  const fresh = await Payment.findById(row._id).orFail()
  await AuditLog.create({
    actor: owner,
    action: 'payment_retry_check',
    target: owner,
    meta: { orderId, status: fresh.status, amount: fresh.amount },
  }).catch(() => null)
  res.json({ status: fresh.status })
})

billing.post('/dismiss', async (req, res) => {
  const id = z.uuid().parse(req.body?.id)
  const result = await Payment.updateOne(
    { _id: id, activeKey: actor(res).id, status: 'PENDING', orderId: { $ne: null } },
    { $set: { status: 'VOID' }, $unset: { activeKey: 1 } },
  )
  if (!result.modifiedCount)
    throw new Fault(409, 'Order is no longer pending. Refresh payment history.')
  await AuditLog.create({
    actor: actor(res).id,
    action: 'payment_dismissed',
    target: actor(res).id,
    meta: { paymentId: id },
  }).catch(() => null)
  res.json({ ok: true })
})

billing.post('/refund', admin, async (req, res) => {
  const id = z.uuid().parse(req.body?.id)
  const result = await Payment.updateOne({ _id: id, status: 'PAID' }, { $set: { status: 'REFUNDING' } })
  if (!result.modifiedCount) throw new Fault(409, 'Payment is not eligible for a refund')
  await processRefund(id)
  res.json({ ok: true })
})

export const webhook: RequestHandler = async (req, res) => {
  if (!Buffer.isBuffer(req.body)) throw new Fault(400, 'Expected a JSON webhook')
  verify(req.body, req.get('x-razorpay-signature') || '', env.RAZORPAY_WEBHOOK_SECRET)
  await connect()
  const id = 'event:' + hash(req.body)
  const { event, payload } = JSON.parse(req.body.toString('utf8'))
  if (['payment.captured', 'payment.failed', 'order.paid', 'payment.refunded'].includes(event)) {
    const entity = payload?.payment?.entity
    // The merchant may also receive payments for other applications.
    if (!entity?.order_id) return void res.json({ ok: true })
    const reported = payment.parse(entity)
    if (env.RAZORPAY_MODE === 'live') {
      const known = await Payment.findOne({ orderId: reported.order_id })
      if (!known) return void res.json({ ok: true })
      const confirmed = await razor('payments/' + reported.id, payment)
      if (confirmed.id !== reported.id || confirmed.order_id !== reported.order_id)
        throw new Fault(409, 'Payment does not match the webhook order')
      await syncPayment(confirmed, id)
    } else await syncPayment(reported, id)
  }
  if (event === 'refund.processed') {
    if (!payload?.refund?.entity) return void res.json({ ok: true })
    const item = refund.parse(payload.refund.entity)
    const row = await Payment.findOne({ paymentId: item.payment_id })
    if (row && row.amount === item.amount)
      await syncPayment(await razor('payments/' + row.paymentId, payment), id)
  }
  res.json({ ok: true })
}
