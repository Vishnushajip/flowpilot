import { Router, type RequestHandler } from 'express'
import { z } from 'zod'
import { sql } from '../../database/store.js'
import { actor, admin, limit } from '../../middlewares/access.js'
import { Fault } from '../../core/errors.js'
import { payment, refund, razor, verify } from '../../integrations/razorpay.js'
import { env } from '../../config/env.js'
import { hash } from '../../security/tokens.js'
import { checkout, cancel, syncPayment, processRefund } from './service.js'
import { page } from '../sites/routes.js'
export const billing = Router()
billing.get('/', async (req, res) => {
  const p = page.parse(req.query.page)
  const where = actor(res).role === 'admin' && req.query.all === '1' ? {} : { owner: actor(res).id }
  const [items, total] = await Promise.all([
    sql.payment.findMany({ where, orderBy: { createdAt: 'desc' }, take: 10, skip: (p - 1) * 10 }),
    sql.payment.count({ where }),
  ])
  res.json({ items, total })
})
billing.post('/orders', async (req, res) => {
  const user = actor(res)
  await limit('order:' + user.id, 8, 600)
  const plan = z.enum(['Pro', 'Business']).parse(req.body?.plan)
  if (user.plan === plan) throw new Fault(409, 'This plan is active')
  const row = await checkout(user.id, plan)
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
  const row = await sql.payment.findFirst({
    where: { orderId: body.razorpay_order_id, owner: actor(res).id },
  })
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
  res.json({ ok: true })
})
billing.post('/cancel', async (_req, res) => {
  await cancel(actor(res).id)
  res.json({ ok: true })
})
billing.post('/dismiss', async (_req, res) => {
  await sql.payment.updateMany({
    where: { activeKey: actor(res).id, status: 'PENDING' },
    data: { status: 'VOID', activeKey: null },
  })
  res.json({ ok: true })
})
billing.post('/refund', admin, async (req, res) => {
  const id = z.uuid().parse(req.body?.id)
  const result = await sql.payment.updateMany({
    where: { id, status: 'PAID' },
    data: { status: 'REFUNDING' },
  })
  if (!result.count) throw new Fault(409, 'Payment is not eligible for a refund')
  await processRefund(id)
  res.json({ ok: true })
})
export const webhook: RequestHandler = async (req, res) => {
  if (!Buffer.isBuffer(req.body)) throw new Fault(400, 'Expected a JSON webhook')
  verify(req.body, req.get('x-razorpay-signature') || '', env.RAZORPAY_WEBHOOK_SECRET)
  const id = 'event:' + hash(req.body)
  const { event, payload } = JSON.parse(req.body.toString('utf8'))
  if (['payment.captured', 'payment.failed', 'order.paid', 'payment.refunded'].includes(event))
    await syncPayment(payment.parse(payload.payment.entity), id)
  if (event === 'refund.processed') {
    const item = refund.parse(payload.refund.entity)
    const row = await sql.payment.findFirst({ where: { paymentId: item.payment_id } })
    if (row && row.amount === item.amount)
      await syncPayment(await razor('payments/' + row.paymentId, payment), id)
  }
  res.json({ ok: true })
}
