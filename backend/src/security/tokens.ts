import { EncryptJWT, jwtDecrypt, type JWTPayload } from 'jose'
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto'
import { env } from '../config/env.js'
import { Fault } from '../core/errors.js'
const key = Buffer.from(env.JWE_ENCRYPTION_KEY, 'hex')
export const opaque = () => randomBytes(32).toString('hex')
export const hash = (s: string | Buffer) => createHash('sha256').update(s).digest('hex')
export const matches = (a: string, b: string) =>
  timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)))
export function seal(aud: string, data: JWTPayload, life: number) {
  return new EncryptJWT(data)
    .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
    .setIssuer('flowpilot')
    .setAudience(aud)
    .setJti(opaque())
    .setIssuedAt()
    .setExpirationTime(Math.floor((Date.now() + life) / 1000))
    .encrypt(key)
}
export async function open(aud: string, value: string) {
  try {
    return (
      await jwtDecrypt(value, key, {
        issuer: 'flowpilot',
        audience: aud,
        keyManagementAlgorithms: ['dir'],
        contentEncryptionAlgorithms: ['A256GCM'],
      })
    ).payload
  } catch {
    throw new Fault(401, 'Please sign in again', 'EXPIRED')
  }
}
