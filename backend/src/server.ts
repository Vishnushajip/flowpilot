// Standalone server entrypoint (local development & Render); Vercel serves the Express app via api/index.js.
import app from './app.js'
import { connect } from './database/store.js'
import { env } from './config/env.js'
import cron from 'node-cron'
import { tick } from './jobs/worker.js'
import { log } from './core/errors.js'
await connect()
const host = process.env.RENDER ? '0.0.0.0' : '127.0.0.1'
app.listen(env.PORT, host, () => log.info({ port: env.PORT, host }, 'FlowPilot API ready'))
if (!process.env.VERCEL && !process.env.RENDER)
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
