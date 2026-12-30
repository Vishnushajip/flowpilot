import mongoose, { Schema, model } from 'mongoose'
import { PrismaClient } from '@prisma/client'
import { Redis } from '@upstash/redis'
import { env } from '../config/env.js'

export const sql = new PrismaClient()
export const redis =
  env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN
    ? new Redis({ url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN })
    : null
let pending: Promise<typeof mongoose> | undefined
export async function connect() {
  if (mongoose.connection.readyState === 1) return
  pending ??= mongoose
    .connect(env.MONGODB_URI, { maxPoolSize: 8, serverSelectionTimeoutMS: 5000 })
    .finally(() => {
      pending = undefined
    })
  await pending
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
  new Schema({ actor: required, action: required, target: required, date: now }),
)
