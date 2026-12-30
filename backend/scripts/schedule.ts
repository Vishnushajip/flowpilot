import 'dotenv/config'
import { Client } from '@upstash/qstash'
if (!process.env.QSTASH_TOKEN || !process.env.WORKER_URL?.startsWith('https://'))
  throw Error('Set QSTASH_TOKEN and HTTPS WORKER_URL')
const client = new Client({ token: process.env.QSTASH_TOKEN, baseUrl: process.env.QSTASH_URL })
await client.schedules.create({
  scheduleId: 'flowpilot-tick',
  destination: process.env.WORKER_URL,
  cron: '*/3 * * * *',
  body: '{}',
  retries: 1,
})
console.log('Worker schedule configured')
