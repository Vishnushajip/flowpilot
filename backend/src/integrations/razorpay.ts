import { createHmac } from 'node:crypto'
import { z } from 'zod'
import { env } from '../config/env.js'
import { Fault } from '../core/errors.js'
import { matches } from '../security/tokens.js'
export function verify(input: string | Buffer, signature: string, secret?: string) {
  if (!secret) throw new Fault(503, 'Razorpay signing secret is missing')
  if (!matches(createHmac('sha256', secret).update(input).digest('hex'), signature))
    throw new Fault(400, 'Invalid payment signature')
}
export const payment = z.object({
  id: z.string().regex(/^pay_\w+$/),
  order_id: z.string(),
  status: z.string(),
  currency: z.string(),
  amount: z.number().int(),
  amount_refunded: z.number().int().default(0),
})
export const refund = z.object({
  id: z.string(),
  payment_id: z.string(),
  status: z.string(),
  amount: z.number(),
})
export async function razor<T>(path: string, schema: z.ZodType<T>, body?: object) {
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET)
    throw new Fault(503, 'Configure Razorpay test credentials')
  const authorization =
    'Basic ' + Buffer.from(env.RAZORPAY_KEY_ID + ':' + env.RAZORPAY_KEY_SECRET).toString('base64')
  const response = await fetch('https://api.razorpay.com/v1/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { authorization, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok)
    throw new Fault(
      502,
      'Razorpay could not process this request. Check the payment history before retrying.',
    )
  const result = schema.safeParse(await response.json())
  if (!result.success) throw new Fault(502, 'Unexpected Razorpay response')
  return result.data
}
