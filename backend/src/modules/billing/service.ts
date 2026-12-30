import { z } from 'zod'
import { payment, razor, refund } from '../../integrations/razorpay.js'
import { Payment, Subscription, BillingEvent, AuditLog, User, transaction } from '../../database/store.js'
import { Fault } from '../../core/errors.js'
import { type Plan } from '../../core/plans.js'
import { getPlanAmount } from '../plans/service.js'
import { applyLimits } from '../sites/service.js'
import { mail } from '../../queues/enqueue.js'

const day = 86400000

export async function checkout(owner: string, plan: 'Pro' | 'Business') {
  const amount = await getPlanAmount(plan)
  let row = await Payment.findOne({ activeKey: owner })
  if (!row) {
    try {
      row = await Payment.create({
        _id: crypto.randomUUID(),
        owner,
        plan,
        amount,
        currency: 'INR',
        status: 'CREATED',
        activeKey: owner,
      })
    } catch (e: unknown) {
      if ((e as { code?: number })?.code === 11000) {
        row = await Payment.findOne({ activeKey: owner })
      } else {
        throw e
      }
    }
  }
  if (!row) throw new Fault(409, 'Order is already being prepared.')
  if (row.plan !== plan)
    throw new Fault(409, 'Finish or dismiss the pending order in billing first.')
  if (row.orderId) return row

  const claimed = await Payment.updateOne(
    { _id: row._id, status: 'CREATED' },
    { $set: { status: 'PENDING' } },
  )
  if (!claimed.modifiedCount) throw new Fault(409, 'Order is already being prepared.')
  try {
    const order = await razor('orders', z.object({ id: z.string().regex(/^order_\w+$/) }), {
      amount,
      currency: 'INR',
      receipt: String(row._id),
    })
    const updated = await Payment.findOneAndUpdate(
      { _id: row._id },
      { $set: { orderId: order.id } },
      { returnDocument: 'after' },
    )
    return updated ?? row
  } catch (e) {
    await Payment.updateOne(
      { _id: row._id, status: 'PENDING' },
      { $set: { status: 'VOID' }, $unset: { activeKey: 1 } },
    )
    throw e
  }
}

async function change(owner: string, plan: Plan, paymentId: string | null, until: Date | null) {
  await Subscription.findOneAndUpdate(
    { _id: owner },
    {
      $set: { plan, payment: paymentId, until, synced: false },
      $inc: { revision: 1 },
    },
    { upsert: true },
  )
}

export async function project(owner: string) {
  const state = await Subscription.findById(owner)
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
  await Subscription.updateOne(
    { _id: owner, revision: state.revision },
    { $set: { synced: true } },
  )
}

export async function cancel(owner: string, expired = false) {
  await transaction(async () => {
    const updated = await Subscription.updateOne(
      {
        _id: owner,
        plan: { $ne: 'Free' },
        ...(expired ? { until: { $lte: new Date() } } : {}),
      },
      {
        $set: { plan: 'Free', until: null, payment: null, synced: false },
        $inc: { revision: 1 },
      },
    )
    if (updated.modifiedCount)
      await BillingEvent.create({
        _id: crypto.randomUUID(),
        kind: expired ? 'expired' : 'cancelled',
        reference: owner,
      })
  })
  await project(owner)
}

export async function syncPayment(p: z.infer<typeof payment>, eventId: string) {
  const row = await Payment.findOne({ orderId: p.order_id })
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
    await transaction(async () => {
      await BillingEvent.create({
        _id: eventId,
        kind: refunded ? 'refunded' : p.status,
        reference: String(row._id),
      })
      if (refunded) {
        const changed = await Payment.updateOne(
          { _id: row._id, status: { $ne: 'REFUNDED' } },
          { $set: { status: 'REFUNDED', paymentId: p.id }, $unset: { activeKey: 1 } },
        )
        if (changed.modifiedCount) {
          await Subscription.updateOne(
            { _id: row.owner, payment: String(row._id) },
            {
              $set: { plan: 'Free', payment: null, until: null, synced: false },
              $inc: { revision: 1 },
            },
          )
          await AuditLog.create({
            actor: 'razorpay',
            action: 'payment_refunded',
            target: row.owner,
            meta: { plan: row.plan, amount: row.amount, orderId: row.orderId },
          })
        }
      } else if (failed) {
        const failedRes = await Payment.updateOne(
          { _id: row._id, status: 'PENDING' },
          { $set: { status: 'FAILED' }, $unset: { activeKey: 1 } },
        )
        if (failedRes.modifiedCount)
          await AuditLog.create({
            actor: 'razorpay',
            action: 'payment_failed',
            target: row.owner,
            meta: { plan: row.plan, amount: row.amount, orderId: row.orderId },
          })
      } else {
        const updated = await Payment.updateOne(
          { _id: row._id, status: { $in: ['PENDING', 'FAILED', 'VOID'] } },
          { $set: { status: 'PAID', paymentId: p.id }, $unset: { activeKey: 1 } },
        )
        if (!updated.modifiedCount) return
        await AuditLog.create({
          actor: 'razorpay',
          action: 'payment_captured',
          target: row.owner,
          meta: { plan: row.plan, amount: row.amount, orderId: row.orderId },
        })
        const later = await Payment.findOne({
          owner: row.owner,
          createdAt: { $gt: row.createdAt },
          status: { $in: ['PAID', 'REFUNDING', 'REFUNDED'] },
        })
        if (!later)
          await change(row.owner, row.plan as Plan, String(row._id), new Date(Date.now() + 30 * day))
      }
    })
  } catch (e: unknown) {
    if (
      !(
        (e as { code?: number })?.code === 11000 &&
        (await BillingEvent.exists({ _id: eventId }))
      )
    )
      throw e
  }
  await project(row.owner)
  if (failed && (await Payment.exists({ _id: row._id, status: 'FAILED' }))) {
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
  const row = await Payment.findById(id).orFail()
  if (!row.paymentId || row.status !== 'REFUNDING') return
  const path = 'payments/' + row.paymentId + '/refund'
  const list = await razor(path, z.object({ items: z.array(refund) }))
  const existing = list.items.find((r) => r.amount === row.amount)
  const result = existing ?? (await razor(path, refund, { amount: row.amount, receipt: id }))
  await Payment.updateOne(
    { _id: id, status: 'REFUNDING' },
    {
      $set: {
        refundId: result.id,
        ...(result.status === 'failed' ? { status: 'PAID' } : {}),
      },
    },
  )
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
  for (const s of await Subscription.find({
    $or: [{ synced: false }, { until: { $lte: now } }],
  }).limit(20)) {
    if (s.until && s.until <= now) await cancel(String(s._id), true)
    else await project(String(s._id))
  }
  const rows = await Payment.find({
    status: { $in: ['PENDING', 'REFUNDING', 'FAILED', 'PAID', 'VOID'] },
    orderId: { $ne: null },
    createdAt: { $gt: new Date(Date.now() - 31 * day) },
    $or: [{ checkedAt: null }, { checkedAt: { $lt: new Date(Date.now() - 600000) } }],
  })
    .sort({ checkedAt: 1 })
    .limit(3)
  for (const r of rows) {
    await Payment.updateOne({ _id: r._id }, { $set: { checkedAt: now } })
    if (r.status === 'REFUNDING') {
      await processRefund(String(r._id))
      continue
    }
    if (r.orderId) await checkOrder(r.orderId)
  }
  await Payment.updateMany(
    {
      status: { $in: ['CREATED', 'PENDING'] },
      createdAt: { $lt: new Date(Date.now() - 1800000) },
    },
    { $set: { status: 'VOID' }, $unset: { activeKey: 1 } },
  )
}
