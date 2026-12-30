import { Redis } from '@upstash/redis'
import { env, production } from '../config/env.js'

// Keep local scheduler locks and development test traffic out of production keys.
export const redisPrefix = production ? 'flowpilot:prod' : 'flowpilot:dev'

const { UPSTASH_REDIS_REST_URL: url, UPSTASH_REDIS_REST_TOKEN: token } = env
export const redis =
  url && token
    ? new Redis({
        url,
        token,
        // Do not replay a quota increment after an ambiguous response.
        retry: false,
        signal: () => AbortSignal.timeout(2500),
      })
    : null
