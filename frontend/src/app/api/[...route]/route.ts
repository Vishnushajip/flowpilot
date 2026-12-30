import { NextRequest, NextResponse } from 'next/server'
import { hasEnvelopeKey, isEnvelope, openPayload, sealPayload } from '@/core/services/crypto'

async function proxy(req: NextRequest, ctx: { params: Promise<{ route: string[] }> }) {
  const { route } = await ctx.params
  const { BACKEND_INTERNAL_URL: base, PROXY_SECRET: secret } = process.env
  if (!base || !secret)
    return NextResponse.json({ message: 'API proxy configuration missing' }, { status: 503 })
  if (route.some((s) => !/^[-a-zA-Z0-9_]+$/.test(s))) return new Response(null, { status: 404 })
  const wantsEncrypted = hasEnvelopeKey() && req.headers.get('x-fp-enc') === '1'
  const tooLarge = () => NextResponse.json({ message: 'Request too large' }, { status: 413 })
  if (Number(req.headers.get('content-length')) > 32768) return tooLarge()

  const reader = req.body?.getReader()
  let body: string | undefined
  if (reader) {
    const chunks: Uint8Array[] = []
    let size = 0
    for (;;) {
      const part = await reader.read()
      if (part.done) break
      size += part.value.byteLength
      if (size > 32768) {
        await reader.cancel()
        return tooLarge()
      }
      chunks.push(part.value)
    }
    const rawBody = Buffer.concat(chunks).toString('utf8')
    if (wantsEncrypted && rawBody) {
      try {
        const parsed = JSON.parse(rawBody)
        body = isEnvelope(parsed) ? JSON.stringify(await openPayload(parsed)) : rawBody
      } catch {
        return NextResponse.json({ message: 'Invalid encrypted payload' }, { status: 400 })
      }
    } else {
      body = rawBody
    }
  }

  const headers = new Headers({
    'x-proxy-secret': secret,
    'x-client-ip': process.env.VERCEL
      ? req.headers.get('x-vercel-forwarded-for')?.split(',')[0] || 'unknown'
      : '127.0.0.1',
    'content-type': 'application/json',
  })
  for (const name of ['origin', 'cookie', 'x-flowpilot']) headers.set(name, req.headers.get(name) || '')

  try {
    const response = await fetch(base + '/v1/' + route.join('/') + req.nextUrl.search, {
      headers,
      method: req.method,
      body,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(32000),
    })
    if (!response.headers.get('content-type')?.includes('application/json')) throw Error()

    let outBody: BodyInit | null = response.body
    const outHeaders = new Headers({
      'content-type': 'application/json',
      'cache-control': 'private, no-store',
      'x-request-id': response.headers.get('x-request-id') || '',
    })

    if (wantsEncrypted) {
      const json = await response.json()
      outBody = JSON.stringify(await sealPayload(json))
      outHeaders.set('x-fp-enc', '1')
    }

    const result = new NextResponse(outBody, { status: response.status, headers: outHeaders })
    for (const value of response.headers.getSetCookie()) result.headers.append('set-cookie', value)
    return result
  } catch {
    return NextResponse.json(
      { message: 'FlowPilot is temporarily unavailable. Please try again.', code: 'MAINTENANCE' },
      { status: 503 },
    )
  }
}

export { proxy as GET, proxy as POST, proxy as PATCH, proxy as DELETE }
