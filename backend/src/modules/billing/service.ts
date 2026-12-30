import { z } from 'zod'
import { type Prisma, Prisma as DB } from '@prisma/client'
import { payment, razor, refund } from '../../integrations/razorpay.js'
import { sql, User, transaction } from '../../database/store.js'
import { Fault } from '../../core/errors.js'
import { plans, type Plan } from '../../core/plans.js'
import { applyLimits } from '../sites/service.js'
import { mail } from '../../queues/enqueue.js'
type Tx = Prisma.TransactionClient
const day = 86400000
export async function checkout(owner: string, plan: 'Pro' | 'Business') {
  const amount = plans[plan].amount
  const row = await sql.payment.upsert({
    where: { activeKey: owner },
    create: { owner, plan, amount, activeKey: owner },
    update: {},
  })
  if (row.plan !== plan) throw new Fault(409, 'Finish or dismiss the pending order in billing first.')
  if (row.orderId) return row
  const claimed = await sql.payment.updateMany({
    where: { id: row.id, status: 'CREATED' },
    data: { status: 'PENDING' },
  })
  if (!claimed.count) throw new Fault(409, 'Order is already being prepared.')
  try {
    const order = await razor('orders', z.object({ id: z.string().regex(/^order_\w+$/) }), {
      amount,
      currency: 'INR',
      receipt: row.id,
    })
    return await sql.payment.update({ where: { id: row.id }, data: { orderId: order.id } })
  } catch (e) {
    await sql.payment.updateMany({
      where: { id: row.id, status: 'PENDING' },
      data: { status: 'VOID', activeKey: null },
    })
    throw e
  }
}
async function change(tx: Tx, owner: string, plan: Plan, payment: string | null, until: Date | null) {
  const state = { plan, payment, until, synced: false }
  await tx.subscription.upsert({
    where: { owner },
    create: { owner, ...state },
    update: { ...state, revision: { increment: 1 } },
  })
}
export async function project(owner: string) {
  const state = await sql.subscription.findUnique({ where: { owner } })
  if (!state || state.synced) return
  const plan = z.enum(['Free', 'Pro', 'Business']).parse(state.plan)
  await transaction(async () => {
    const u = await User.findOneAndUpdate(
      { _id: owner, revision: { $lt: state.revision } },
      { plan, revision: state.revision, until: state.until },
      { returnDocument: 'after' },
    )
    if (!u) return
    await applyLimits(owner, plan)
    await mail('subscription:' + owner + ':' + state.revision, {
      to: u.email,
      subject: plan === 'Free' ? 'Subscription ended' : 'Payment confirmed',
      body:
        plan === 'Free'
          ? 'Your account has moved to Free. Extra sites are paused.'
          : 'Your ' + plan + ' plan is active until ' + state.until?.toISOString().slice(0, 10) + '.',
    })
  })
  await sql.subscription.updateMany({
    where: { owner, revision: state.revision },
    data: { synced: true },
  })
}
export async function cancel(owner: string, expired = false) {
  await sql.$transaction(async (tx) => {
    const updated = await tx.subscription.updateMany({
      where: { owner, plan: { not: 'Free' }, ...(expired ? { until: { lte: new Date() } } : {}) },
      data: { plan: 'Free', until: null, payment: null, synced: false, revision: { increment: 1 } },
    })
    if (updated.count)
      await tx.event.create({
        data: { id: crypto.randomUUID(), kind: expired ? 'expired' : 'cancelled', reference: owner },
      })
  })
  await project(owner)
}
export async function syncPayment(p: z.infer<typeof payment>, eventId: string) {
  const row = await sql.payment.findUnique({ where: { orderId: p.order_id } })
  if (!row) return
  if (row.amount !== p.amount || row.currency !== p.currency)
    throw new Fault(409, 'Payment does not match the original order')
  const failed = p.status === 'failed',
    refunded = p.amount_refunded === p.amount
  if (row.paymentId && row.paymentId !== p.id) {
    if (failed) return
    throw new Fault(409, 'Payment identifier mismatch')
  }
  if (!failed && !refunded && p.status !== 'captured') return
  try {
    await sql.$transaction(
      async (tx) => {
        await tx.event.create({
          data: { id: eventId, kind: refunded ? 'refunded' : p.status, reference: row.id },
        })
        if (refunded) {
          const changed = await tx.payment.updateMany({
            where: { id: row.id, status: { not: 'REFUNDED' } },
            data: { status: 'REFUNDED', activeKey: null, paymentId: p.id },
          })
          if (changed.count)
            await tx.subscription.updateMany({
              where: { owner: row.owner, payment: row.id },
              data: {
                plan: 'Free',
                payment: null,
                until: null,
                synced: false,
                revision: { increment: 1 },
              },
            })
        } else if (failed) {
          await tx.payment.updateMany({
            where: { id: row.id, status: 'PENDING' },
            data: { status: 'FAILED', activeKey: null },
          })
        } else {
          const updated = await tx.payment.updateMany({
            where: { id: row.id, status: { in: ['PENDING', 'FAILED', 'VOID'] } },
            data: { status: 'PAID', paymentId: p.id, activeKey: null },
          })
          if (!updated.count) return
          const later = await tx.payment.findFirst({
            where: {
              owner: row.owner,
              createdAt: { gt: row.createdAt },
              status: { in: ['PAID', 'REFUNDING', 'REFUNDED'] },
            },
          })
          if (!later)
            await change(tx, row.owner, row.plan as Plan, row.id, new Date(Date.now() + 30 * day))
        }
      },
      { isolationLevel: 'Serializable' },
    )
  } catch (e) {
    if (!(
      e instanceof DB.PrismaClientKnownRequestError &&
      e.code === 'P2002' &&
      (await sql.event.findUnique({ where: { id: eventId } }))
    ))
      throw e
  }
  await project(row.owner)
  if (failed && (await sql.payment.findFirst({ where: { id: row.id, status: 'FAILED' } }))) {
    const u = await User.findById(row.owner)
    if (u)
      await mail('failed:' + p.id, {
        to: u.email,
        subject: 'Payment failed',
        body: 'Razorpay could not complete your payment. Review your billing history before retrying.',
      })
  }
}
export async function processRefund(id: string) {
  const row = await sql.payment.findUniqueOrThrow({ where: { id } })
  if (!row.paymentId || row.status !== 'REFUNDING') return
  const path = 'payments/' + row.paymentId + '/refund'
  const list = await razor(path, z.object({ items: z.array(refund) }))
  const existing = list.items.find((r) => r.amount === row.amount)
  const result = existing ?? (await razor(path, refund, { amount: row.amount, receipt: id }))
  await sql.payment.updateMany({
    where: { id, status: 'REFUNDING' },
    data: { refundId: result.id, ...(result.status === 'failed' ? { status: 'PAID' } : {}) },
  })
  if (result.status === 'processed')
    await syncPayment(await razor('payments/' + row.paymentId, payment), 'refund:' + result.id)
}
export async function checkOrder(orderId: string) {
  const result = await razor(
    'orders/' + orderId + '/payments',
    z.object({ items: z.array(payment) }),
  )
  for (const p of result.items) {
    if (p.order_id !== orderId) throw new Fault(409, 'Unexpected payment order')
    await syncPayment(p, 'check:' + p.id + ':' + p.status + ':' + p.amount_refunded)
  }
}
export async function reconcile() {
  const now = new Date()
  for (const s of await sql.subscription.findMany({
    where: { OR: [{ synced: false }, { until: { lte: now } }] },
    take: 20,
  })) {
    if (s.until && s.until <= now) await cancel(s.owner, true)
    else await project(s.owner)
  }
  const rows = await sql.payment.findMany({
    where: {
      status: { in: ['PENDING', 'REFUNDING', 'FAILED', 'PAID', 'VOID'] },
      orderId: { not: null },
      createdAt: { gt: new Date(Date.now() - 31 * day) },
      OR: [{ checkedAt: null }, { checkedAt: { lt: new Date(Date.now() - 600000) } }],
    },
    orderBy: { checkedAt: { sort: 'asc', nulls: 'first' } },
    take: 3,
  })
  for (const r of rows) {
    await sql.payment.update({ where: { id: r.id }, data: { checkedAt: now } })
    if (r.status === 'REFUNDING') {
      await processRefund(r.id)
      continue
    }
    if(r.orderId) await checkOrder(r.orderId)
  }
  await sql.payment.updateMany({
    where: {
      status: { in: ['CREATED', 'PENDING'] },
      createdAt: { lt: new Date(Date.now() - 1800000) },
    },
    data: { activeKey: null, status: 'VOID' },
  })
}
