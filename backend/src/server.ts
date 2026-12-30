import app from './app.js'
import { connect } from './database/store.js'
import { env } from './config/env.js'
import cron from 'node-cron'
import { tick } from './jobs/worker.js'
import { log } from './core/errors.js'

await connect()
app.listen(env.PORT, env.HOST, () =>
  log.info({ port: env.PORT, host: env.HOST }, 'FlowPilot API ready'),
)

if (env.ENABLE_CRON)
  cron.schedule(
    '*/5 * * * * *',
    async () => {
      try {
        await tick()
      } catch {
        log.error('Background tick failed')
      }
    },
    { noOverlap: true },
  )
