import 'dotenv/config'
import argon2 from 'argon2'
import mongoose from 'mongoose'
import { connect, User, AuditLog } from '../src/database/store.js'

const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase()
const password = process.env.ADMIN_PASSWORD || ''
const name = process.env.ADMIN_NAME || 'Administrator'
if (!email || !password)
  throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env before running seed:admin')

await connect()
try {
  const digest = await argon2.hash(password, { type: argon2.argon2id })
  const existing = await User.findOne({ email })
  if (existing) {
    await User.updateOne(
      { _id: existing._id },
      {
        $set: {
          name,
          password: digest,
          role: 'admin',
          verified: true,
          disabled: false,
          plan: 'Business',
          until: new Date(Date.now() + 3650 * 86400000),
        },
      },
    )
    await AuditLog.create({ actor: 'seed', action: 'admin_seed_update', target: existing.id })
    console.log(`Updated seeded admin account: ${email}`)
  } else {
    const created = await User.create({
      email,
      name,
      password: digest,
      role: 'admin',
      verified: true,
      disabled: false,
      plan: 'Business',
      until: new Date(Date.now() + 3650 * 86400000),
    })
    await AuditLog.create({ actor: 'seed', action: 'admin_seed_create', target: created.id })
    console.log(`Created seeded admin account: ${email}`)
  }
} finally {
  await mongoose.disconnect()
}
