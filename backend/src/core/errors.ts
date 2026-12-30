import type { ErrorRequestHandler } from 'express'
import { ZodError } from 'zod'
import pino from 'pino'
export const log = pino({ base: undefined, redact: ['password', 'token', 'cookie', 'authorization'] })
export class Fault extends Error {
  constructor(
    public status: number,
    message: string,
    public code = 'ERROR',
  ) {
    super(message)
  }
}
export const reason = (e: unknown) =>
  e instanceof Fault ? e.message : 'Service temporarily unavailable'
export const handle: ErrorRequestHandler = (e, req, res, _next) => {
  const known =
    e instanceof Fault
      ? e
      : e?.name === 'MongoServerSelectionError' || e?.name === 'MongooseServerSelectionError'
        ? new Fault(503, 'Database temporarily unavailable. Please try again.', 'MAINTENANCE')
        : e instanceof ZodError
          ? new Fault(422, e.issues[0]?.message || 'Check your details', 'INVALID')
          : e.code === 11000
            ? new Fault(409, 'This record already exists')
            : e.type === 'entity.too.large'
              ? new Fault(413, 'Request too large')
              : e.type === 'entity.parse.failed'
                ? new Fault(400, 'Invalid JSON')
                : new Fault(503, reason(e))
  const requestId = res.locals.requestId
  if (known.status >= 500)
    log.error({ requestId, type: e.name, code: known.code, route: req.route?.path }, 'Request failed')
  res.status(known.status).json({ message: known.message, code: known.code, requestId })
}
