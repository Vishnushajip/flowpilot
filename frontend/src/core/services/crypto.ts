/**
 * Shared AES-256-GCM envelope helper (Web Crypto API — works in Browser and Node 22).
 * Note: Real transport security comes from HTTPS/TLS + HttpOnly JWE cookies.
 * This envelope ensures request and response bodies sent through /api/* are
 * encrypted ciphertext rather than readable plaintext JSON in DevTools.
 */

export type CipherEnvelope = { fp: 1; iv: string; d: string }

const KEY_HEX = process.env.NEXT_PUBLIC_PAYLOAD_KEY || ''
let cachedKey: Promise<CryptoKey> | undefined

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const buf = new ArrayBuffer(hex.length / 2)
  const out = new Uint8Array(buf)
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return out
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!)
  return btoa(bin)
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64)
  const buf = new ArrayBuffer(bin.length)
  const out = new Uint8Array(buf)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

export function hasEnvelopeKey(): boolean {
  return /^[0-9a-f]{64}$/i.test(KEY_HEX)
}

function getKey(): Promise<CryptoKey> {
  if (!hasEnvelopeKey()) throw new Error('Payload encryption key is not configured')
  cachedKey ??= crypto.subtle.importKey('raw', hexToBytes(KEY_HEX), 'AES-GCM', false, [
    'encrypt',
    'decrypt',
  ])
  return cachedKey
}

export function isEnvelope(value: unknown): value is CipherEnvelope {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as CipherEnvelope).fp === 1 &&
    typeof (value as CipherEnvelope).iv === 'string' &&
    typeof (value as CipherEnvelope).d === 'string'
  )
}

export async function sealPayload(data: unknown): Promise<CipherEnvelope> {
  const key = await getKey()
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encoded = new TextEncoder().encode(JSON.stringify(data))
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded),
  )
  return { fp: 1, iv: bytesToBase64(iv), d: bytesToBase64(cipher) }
}

export async function openPayload<T = unknown>(envelope: CipherEnvelope): Promise<T> {
  const key = await getKey()
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(envelope.iv) },
    key,
    base64ToBytes(envelope.d),
  )
  return JSON.parse(new TextDecoder().decode(plain)) as T
}
