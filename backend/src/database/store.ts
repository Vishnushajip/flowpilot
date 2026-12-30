import mongoose, { Schema, model } from 'mongoose'
import { env } from '../config/env.js'

let pending: Promise<typeof mongoose> | undefined
export async function connect() {
  if (mongoose.connection.readyState === 1) return
  pending ??= mongoose
    .connect(env.MONGODB_URI, { maxPoolSize: 8, serverSelectionTimeoutMS: 8000 })
    .finally(() => {
      pending = undefined
    })
  await pending
}
export async function pingMongo() {
  await connect()
  const db = mongoose.connection.db
  if (!db) throw new Error('MongoDB connection handle unavailable')
  await db.admin().ping()
}
mongoose.set('transactionAsyncLocalStorage', true)
export const transaction = <T>(fn: () => Promise<T>) => mongoose.connection.transaction(fn)
const required = { type: String, required: true } as const
const owner = { ...required, index: true }
const now = { type: Date, default: Date.now }
const expiry = { type: Date, expires: 0, required: true } as const
export const User = model(
  'User',
  new Schema({
    email: { ...required, unique: true },
    name: required,
    password: required,
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    verified: { type: Boolean, default: false },
    disabled: { type: Boolean, default: false },
    plan: { type: String, enum: ['Free', 'Pro', 'Business'], default: 'Free' },
    until: Date,
    revision: { type: Number, default: 0 },
    tokenVersion: { type: Number, default: 0 },
    lastLoginAt: Date,
    lock: { type: Number, default: 0 },
    createdAt: now,
  }),
)
export type Account = ReturnType<typeof User.hydrate>
export const Session = model(
  'Session',
  new Schema({
    _id: required,
    owner,
    hash: required,
    expires: expiry,
    agent: String,
    createdAt: now,
    updated: now,
  }),
)
export const Challenge = model(
  'Challenge',
  new Schema({ _id: required, owner, kind: required, expires: expiry }).index(
    { owner: 1, kind: 1 },
    { unique: true },
  ),
)
export const Site = model(
  'Site',
  new Schema({
    owner,
    url: required,
    minutes: { type: Number, enum: [15, 60, 1440], required: true },
    paused: { type: Boolean, default: false },
    restricted: { type: Boolean, default: false },
    next: now,
    createdAt: now,
    lastScore: Number,
    lastRun: Date,
    lastStatus: String,
    version: { type: Number, default: 0 },
  })
    .index({ owner: 1, url: 1 }, { unique: true })
    .index({ paused: 1, restricted: 1, next: 1 })
    .index({ owner: 1, createdAt: -1 }),
)
export const Run = model(
  'Run',
  new Schema({
    _id: required,
    owner,
    site: required,
    url: required,
    createdAt: now,
    completed: Date,
    status: { type: String, default: 'queued' },
    error: String,
    report: Schema.Types.Mixed,
    aiStatus: String,
    aiError: String,
    advice: Schema.Types.Mixed,
    usage: Number,
  }).index({ site: 1, createdAt: -1 }),
)

export const Job = model(
  'Job',
  new Schema({
    _id: required,
    kind: required,
    ref: required,
    payload: String,
    priority: { type: Number, default: 0 },
    attempts: { type: Number, default: 0 },
    state: { type: String, default: 'waiting' },
    due: now,
    lease: String,
    error: String,
    expires: { type: Date, expires: 0 },
  }).index({ state: 1, due: 1, priority: -1 }),
)
export const Counter = model(
  'Counter',
  new Schema({ _id: required, count: { type: Number, default: 0 }, expires: expiry }),
)
export const AuditLog = model(
  'AuditLog',
  new Schema({
    actor: required,
    action: required,
    target: required,
    meta: Schema.Types.Mixed,
    date: now,
  }).index({ date: -1 }),
)

const paymentSchema = new Schema(
  {
    _id: required,
    owner,
    plan: required,
    amount: { type: Number, required: true },
    currency: { type: String, default: 'INR' },
    status: {
      type: String,
      enum: ['CREATED', 'PENDING', 'FAILED', 'PAID', 'REFUNDING', 'REFUNDED', 'VOID'],
      default: 'CREATED',
    },
    orderId: { type: String, unique: true, sparse: true },
    paymentId: { type: String, unique: true, sparse: true },
    refundId: { type: String, unique: true, sparse: true },
    activeKey: { type: String, unique: true, sparse: true },
    checkedAt: Date,
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      versionKey: false,
      transform: (_doc, ret: Record<string, unknown>) => {
        ret.id = ret._id
        delete ret._id
        return ret
      },
    },
  },
)
paymentSchema.index({ owner: 1, createdAt: -1 })
paymentSchema.index({ status: 1, checkedAt: 1 })
export const Payment = model('Payment', paymentSchema)

export const Subscription = model(
  'Subscription',
  new Schema({
    _id: required,
    plan: required,
    payment: String,
    until: Date,
    revision: { type: Number, default: 1 },
    synced: { type: Boolean, default: false },
  })
    .index({ synced: 1 })
    .index({ until: 1 }),
)

export const BillingEvent = model(
  'BillingEvent',
  new Schema({
    _id: required,
    kind: required,
    reference: { ...required, index: true },
    received: now,
  }),
)

export const PlanConfig = model(
  'PlanConfig',
  new Schema(
    {
      _id: { type: String, enum: ['Free', 'Pro', 'Business'], required: true },
      name: required,
      description: { type: String, default: '' },
      amount: { type: Number, required: true, min: 0 },
      limit: { type: Number, default: null },
      minimum: { type: Number, required: true },
      features: { type: [String], default: [] },
    },
    { timestamps: true },
  ),
)
