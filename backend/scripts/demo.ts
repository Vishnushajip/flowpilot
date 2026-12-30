import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import argon2 from 'argon2'
import mongoose from 'mongoose'
import { env } from '../src/config/env.js'
import { connect, Site, User } from '../src/database/store.js'
import { save } from '../src/modules/sites/service.js'
if (
  !env.MONGODB_URI.startsWith('mongodb://127.0.0.1:27027/flowpilot?') ||
  process.env.NODE_ENV === 'production'
)
  throw Error('Only available for the local demo database')
mkdirSync('../.data', { recursive: true })
const path = '../.data/demo.txt'
const email = 'demo@flowpilot.example'
await connect()
try {
  let user = await User.findOne({ email })
  if (!user) {
    const password = randomBytes(20).toString('base64url')
    const digest = await argon2.hash(password)
    writeFileSync(path, 'Email ' + email + '\nPassword ' + password + '\n', { flag: 'wx', mode: 0o600 })
    user = await User.create({ name: 'FlowPilot Demo', email, password: digest })
  } else if (
    !existsSync(path) ||
    !(await argon2.verify(user.password, readFileSync(path, 'utf8').trim().split(' ').at(-1)!))
  ) {
    throw Error('Demo account already exists with different credentials')
  }
  if (!(await Site.exists({ owner: user.id })))
    await save(user.id, { url: 'https://github.com/', minutes: 1440 })
  console.log('Demo ready. Local credentials are stored in .data/demo.txt.')
} finally {
  await mongoose.disconnect()
}
