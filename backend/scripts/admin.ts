import { connect, User, Session, transaction, AuditLog } from '../src/database/store.js'
import mongoose from 'mongoose'
import { z } from 'zod'
const email = z.email().parse(process.argv[2]?.toLowerCase())
await connect()
try {
  await transaction(async () => {
    const user = await User.findOneAndUpdate({ email, disabled: false }, { role: 'admin' }).orFail()
    await Session.deleteMany({ owner: user.id })
    await AuditLog.create({ actor: 'operator', action: 'promote', target: user.id })
  })
  console.log('Administrator role granted. Sign in again.')
} finally {
  await mongoose.disconnect()
}
