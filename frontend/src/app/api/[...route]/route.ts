import { NextRequest, NextResponse } from 'next/server'
async function proxy(req: NextRequest, ctx: { params: Promise<{ route: string[] }> }) {
  const { route } = await ctx.params
  const { BACKEND_INTERNAL_URL: base, PROXY_SECRET: secret } = process.env
  if (!base || !secret)
    return NextResponse.json({ message: 'API proxy configuration missing' }, { status: 503 })
  if (route.some((s) => !/^[-a-zA-Z0-9_]+$/.test(s))) return new Response(null, { status: 404 })
  const tooLarge = () => NextResponse.json({ message: 'Request too large' }, { status: 413 })
  if (Number(req.headers.get('content-length')) > 16384) return tooLarge()
  const reader = req.body?.getReader()
  let body: string | undefined
  if (reader) {
    const chunks: Uint8Array[] = []
    let size = 0
    for (;;) {
      const part = await reader.read()
      if (part.done) break
      size += part.value.byteLength
      if (size > 16384) {
        await reader.cancel()
        return tooLarge()
      }
      chunks.push(part.value)
    }
    body = Buffer.concat(chunks).toString('utf8')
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
    const result = new NextResponse(response.body, {
      status: response.status,
      headers: {
        'content-type': 'application/json',
        'cache-control': 'private, no-store',
        'x-request-id': response.headers.get('x-request-id') || '',
      },
    })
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
