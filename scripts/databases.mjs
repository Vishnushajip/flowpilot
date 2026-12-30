import EmbeddedPostgres from 'embedded-postgres'
import { MongoMemoryReplSet } from 'mongodb-memory-server-core'
import { mkdirSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
process.loadEnvFile('backend/.env')
const url = new URL(process.env.DATABASE_URL)
if (
  url.hostname !== '127.0.0.1' ||
  url.port !== '55432' ||
  !process.env.MONGODB_URI.startsWith('mongodb://127.0.0.1:27027/')
)
  throw Error('Local helper requires the default loopback URLs')
const dbPath = resolve('.data/mongo')
mkdirSync(dbPath, { recursive: true })
const postgres = new EmbeddedPostgres({
  databaseDir: resolve('.data/postgres'),
  user: 'postgres',
  password: url.password,
  port: 55432,
  persistent: true,
  authMethod: 'scram-sha-256',
  postgresFlags: ['-c', 'listen_addresses=127.0.0.1'],
  onLog: () => {},
})
if (!existsSync('.data/postgres/PG_VERSION')) await postgres.initialise()
await postgres.start()
let mongo
async function stop() {
  await mongo?.stop({ doCleanup: false })
  await postgres.stop()
  process.exit()
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
try {
  mongo = await MongoMemoryReplSet.create({
    binary: { version: '7.0.24' },
    instanceOpts: [{ port: 27027, dbPath }],
    replSet: { name: 'flowpilot', count: 1, storageEngine: 'wiredTiger', ip: '127.0.0.1' },
  })
  console.log('MongoDB and PostgreSQL ready. Keep this terminal running.')
} catch (e) {
  await postgres.stop()
  throw e
}
