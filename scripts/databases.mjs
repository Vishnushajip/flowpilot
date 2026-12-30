import { MongoMemoryReplSet } from 'mongodb-memory-server-core'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

process.loadEnvFile('backend/.env')
if (!process.env.MONGODB_URI?.startsWith('mongodb://127.0.0.1:27027/'))
  throw Error('Local helper requires the default loopback MongoDB URL')

const dbPath = resolve('.data/mongo')
mkdirSync(dbPath, { recursive: true })

let mongo
async function stop() {
  await mongo?.stop({ doCleanup: false })
  process.exit()
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)

mongo = await MongoMemoryReplSet.create({
  binary: { version: '7.0.24' },
  instanceOpts: [{ port: 27027, dbPath }],
  replSet: { name: 'flowpilot', count: 1, storageEngine: 'wiredTiger', ip: '127.0.0.1' },
})
console.log('MongoDB ready. Keep this terminal running.')
