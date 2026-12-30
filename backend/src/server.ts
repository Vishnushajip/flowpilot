// Local development entrypoint; Vercel serves the Express app via api/index.js.
import app from './app.js'
import { connect } from './database/store.js'
import { env } from './config/env.js'
import cron from 'node-cron'
import { tick } from './jobs/worker.js'
import { log } from './core/errors.js'
await connect()
app.listen(env.PORT, '127.0.0.1', () => log.info({ port: env.PORT }, 'FlowPilot API ready'))
if (!process.env.VERCEL)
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
