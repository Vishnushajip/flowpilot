import 'dotenv/config'
import { z } from 'zod'
export const production = process.env.NODE_ENV === 'production'
export const env = z
  .object({
    PORT: z.coerce.number().default(5000),
    HOST: z.string().min(1).default('127.0.0.1'),
    ENABLE_CRON: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    APP_URL: z.url().transform((v) => new URL(v).origin),
    ADMIN_URL: z
      .url()
      .transform((v) => new URL(v).origin)
      .optional(),
    MONGODB_URI: z.string().regex(/^mongodb(\+srv)?:\/\//),
    JWE_ENCRYPTION_KEY: z.string().regex(/^[0-9a-f]{64}$/i),
    PROXY_SECRET: z.string().min(32),
    JWT_ACCESS_MINUTES: z.coerce.number().int().min(1).max(30).default(15),
    JWT_REFRESH_DAYS: z.coerce.number().int().min(1).max(30).default(7),
    RAZORPAY_MODE: z.enum(['test', 'live']).default('test'),
    RAZORPAY_KEY_ID: z
      .string()
      .regex(/^rzp_(test|live)_\w+$/)
      .or(z.literal(''))
      .optional(),
    RAZORPAY_KEY_SECRET: z.string().optional(),
    RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
    UPSTASH_REDIS_REST_URL: z
      .url({ protocol: /^https$/ })
      .or(z.literal(''))
      .optional(),
    UPSTASH_REDIS_REST_TOKEN: z.string().trim().optional(),
    QSTASH_CURRENT_SIGNING_KEY: z.string().optional(),
    QSTASH_NEXT_SIGNING_KEY: z.string().optional(),
    WORKER_URL: z.string().optional(),
    SMTP_HOST: z.string().default('smtp.gmail.com'),
    SMTP_PORT: z.coerce.number().default(587),
    SMTP_USER: z.string().optional(),
    SMTP_APP_PASSWORD: z.string().optional(),
    SMTP_FROM_NAME: z.string().default('FlowPilot'),
    SMTP_FROM_EMAIL: z.string().optional(),
    AI_PROVIDER: z.url().default('https://openrouter.ai/api/v1'),
    AI_MODEL: z.string().default('openrouter/free'),
    AI_API_KEY: z.string().optional(),
  })
  .refine(
    (settings) =>
      Boolean(settings.UPSTASH_REDIS_REST_URL) === Boolean(settings.UPSTASH_REDIS_REST_TOKEN),
    'Set both Upstash Redis REST variables or leave both empty',
  )
  .refine(
    (s) => !s.RAZORPAY_KEY_ID || s.RAZORPAY_KEY_ID.startsWith('rzp_' + s.RAZORPAY_MODE + '_'),
    'Razorpay key and payment mode must match',
  )
  .refine(
    (s) =>
      s.RAZORPAY_MODE !== 'live' ||
      Boolean(
        s.RAZORPAY_KEY_ID &&
        s.RAZORPAY_KEY_SECRET &&
        s.RAZORPAY_WEBHOOK_SECRET &&
        s.APP_URL.startsWith('https://'),
      ),
    'Live checkout requires HTTPS, a live key pair and a webhook secret',
  )
  .parse(process.env)
if (production && !env.APP_URL.startsWith('https://')) throw Error('APP_URL must use HTTPS')
