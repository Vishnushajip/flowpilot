import { env, production } from '../config/env.js'
import { Job, Run, Site, User, Session, transaction } from '../database/store.js'
import { redis, redisPrefix } from '../lib/redis.js'
import { effective, plans } from '../core/plans.js'
import { enqueue, mail } from '../queues/enqueue.js'
import { audit, type Report } from '../modules/audit/report.js'
import { reconcile } from '../modules/billing/service.js'
import { advise } from '../integrations/ai.js'
import { send } from '../integrations/email.js'
import { hash, opaque } from '../security/tokens.js'
import { Fault, reason, log } from '../core/errors.js'
const day = 86400000
type Task = ReturnType<typeof Job.hydrate>
export async function schedule() {
  const now = new Date()
  const filter = { paused: false, restricted: false, next: { $lte: now } }
  const due = await Site.find(filter).sort('next').limit(40).select('_id')
  for (const item of due)
    await transaction(async () => {
      const site = await Site.findOne({ ...filter, _id: item._id })
      if (!site) return
      const user = await User.findById(site.owner).orFail()
      const plan = effective(user)
      if (user.disabled || plan !== user.plan) {
        site.next = new Date(Date.now() + 300000)
        await site.save()
        return
      }
      const id = hash(site.id + ':' + site.next.getTime())
      site.minutes = Math.max(plans[plan].minimum, site.minutes)
      site.next = new Date(Date.now() + site.minutes * 60000)
      site.lastStatus = 'queued'
      await site.save()
      await Run.create({ _id: id, site: site.id, url: site.url, owner: site.owner })
      await enqueue('audit', id, plan === 'Business' ? 2 : 1)
    })
  if (env.DATABASE_URL) await enqueue('billing', String(Math.floor(Date.now() / 300000)), 3)
  await Session.deleteMany({ expires: { $lte: now } })
}
async function execute(job: Task) {
  if (job.kind === 'billing') {
    await reconcile()
    return
  }
  if (job.kind === 'mail') {
    await send(job.payload!, hash(job.ref))
    return
  }
  const run = await Run.findById(job.ref)
  if (!run) return
  const owner = await User.findById(run.owner)
  const site = await Site.findById(run.site)
  if (
    !owner ||
    owner.disabled ||
    !site ||
    site.paused ||
    site.restricted ||
    site.url !== run.url ||
    effective(owner) !== owner.plan
  )
    throw new Fault(422, 'Monitoring is no longer active')
  const paid = effective(owner) !== 'Free'
  if (job.kind === 'ai') {
    if (!paid) throw new Fault(422, 'AI requires a paid plan')
    if (run.aiStatus === 'ready') return
    const result = await advise(run.report as Report, owner.id)
    await Run.updateOne({ _id: job.ref }, { ...result, aiStatus: 'ready', aiError: null })
    return
  }
  if (run.report) return
  await Run.updateOne({ _id: job.ref }, { status: 'running', error: null })
  const report = await audit(run.url)
  await transaction(async () => {
    if (!(await Job.exists({ _id: job.id, lease: job.lease }))) return
    const saved = await Run.updateOne(
      { _id: job.ref, status: { $ne: 'completed' } },
      { report, status: 'completed', completed: new Date(), aiStatus: paid ? 'pending' : 'excluded' },
    )
    if (!saved.modifiedCount) return
    await Site.updateOne(
      { _id: run.site, url: run.url },
      { lastRun: new Date(), lastScore: report.score, lastStatus: 'completed' },
    )
    if (paid) await enqueue('ai', job.ref, job.priority)
    if (owner.verified)
      await mail('report:' + job.ref, {
        to: owner.email,
        subject: 'Your website audit is ready',
        body:
          'Your latest health score is ' +
          report.score +
          '/100. Review ' +
          report.issues.length +
          ' findings in FlowPilot.',
        link: env.APP_URL + '/websites/' + run.site,
      })
  })
}
export async function work() {
  const lease = opaque()
  // A crashed worker leaves the job eligible again once its lease expires.
  const job = await Job.findOneAndUpdate(
    { state: { $in: ['waiting', 'running'] }, due: { $lte: new Date() } },
    { $set: { state: 'running', lease, due: new Date(Date.now() + 90000) }, $inc: { attempts: 1 } },
    { sort: { priority: -1, due: 1 }, returnDocument: 'after' },
  )
  if (!job) return false
  const claim = { _id: job.id, lease }
  try {
    await execute(job)
    await Job.updateOne(claim, {
      $set: { state: 'done', expires: new Date(Date.now() + 7 * day) },
      $unset: { payload: 1, error: 1 },
    })
  } catch (e) {
    const retry = job.attempts < 4 && (!(e instanceof Fault) || e.status >= 500 || e.status === 429)
    const error = reason(e)
    await transaction(async () => {
      const changed = await Job.updateOne(claim, {
        state: retry ? 'waiting' : 'failed',
        error,
        due: new Date(Date.now() + 15000 * 2 ** job.attempts),
        expires: new Date(Date.now() + 14 * day),
      })
      if (!changed.modifiedCount) return
      if (job.kind === 'audit') {
        const run = await Run.findOneAndUpdate(
          { _id: job.ref, status: { $ne: 'completed' } },
          { status: retry ? 'retrying' : 'failed', error },
        )
        if (run)
          await Site.updateOne(
            { _id: run.site, url: run.url },
            { lastStatus: retry ? 'retrying' : 'failed' },
          )
      }
      if (job.kind === 'ai')
        await Run.updateOne(
          { _id: job.ref },
          { aiStatus: retry ? 'retrying' : 'failed', aiError: error },
        )
    })
    log.warn({ kind: job.kind, attempt: job.attempts, retry, error }, 'Job error')
  }
  return true
}
export async function tick() {
  const start = Date.now()
  // The single local cron already prevents overlap. Reserve the shared gate for hosted workers.
  if (
    !production ||
    !redis ||
    (await redis.set(redisPrefix + ':schedule', 1, { nx: true, ex: 10 }).catch(() => true))
  )
    await schedule()
  const batch = async () => {
    for (let i = 0; i < 6 && Date.now() - start < 32000; i++) if (!(await work())) break
  }
  await Promise.all([batch(), batch(), batch()])
}
