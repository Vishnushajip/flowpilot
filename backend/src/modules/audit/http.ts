import { lookup } from 'node:dns/promises'
import http from 'node:http'
import https from 'node:https'
import ip from 'ipaddr.js'
import robots from 'robots-parser'
import { Fault } from '../../core/errors.js'
const agent = 'FlowPilot'
const invalid = () =>
  new Fault(422, 'Enter a live public website using HTTP or HTTPS on a standard port.')
export function publicUrl(raw: string) {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw invalid()
  }
  if (
    !['https:', 'http:'].includes(url.protocol) ||
    url.port ||
    url.username ||
    url.password ||
    !url.hostname.includes('.') ||
    ip.isValid(url.hostname) ||
    /\.(local|internal|localhost|home|arpa)\.?$/i.test(url.hostname)
  )
    throw invalid()
  url.hash = ''
  return url
}
export async function resolvePublic(host: string) {
  const records = await lookup(host, { all: true, verbatim: true }).catch(() => {
    throw new Fault(422, 'Domain could not be resolved. Check the spelling.')
  })
  const record = records.find((a) => a.family === 4) ?? records[0]
  if (!record || records.some((r) => ip.process(r.address).range() !== 'unicast')) throw invalid()
  return record
}
type Page = {
  url: string
  status: number
  ms: number
  bytes: number
  text: string
  location?: string
  type: string
}
async function request(url: URL, deadline: number): Promise<Page> {
  const started = Date.now()
  const { address, family } = await resolvePublic(url.hostname)
  if (deadline <= Date.now()) throw new Fault(504, 'The site took too long to respond')
  // Connect to the checked address. Preserve the hostname for Host, SNI and certificate validation.
  return new Promise((resolve, reject) => {
    const client = url.protocol === 'https:' ? https : http
    const req = client.get(
      url,
      {
        agent: false,
        family,
        lookup: (_host, _opts, cb) => cb(null, address, family),
        signal: AbortSignal.timeout(Math.min(7500, Math.max(1, deadline - Date.now()))),
        headers: {
          'User-Agent': agent + '/1.0 (website health audit)',
          Accept: 'text/html,application/xhtml+xml,application/xml,text/plain',
          'Accept-Encoding': 'identity',
        },
      },
      (res) => {
        let bytes = 0
        const chunks: Buffer[] = []
        res.on('data', (chunk: Buffer) => {
          bytes += chunk.length
          if (bytes > 3 * 1024 * 1024) res.destroy(new Fault(422, 'Page exceeds the 3 MB audit limit'))
          else chunks.push(chunk)
        })
        res.on('error', fail)
        res.on('end', () =>
          resolve({
            url: url.href,
            status: res.statusCode ?? 0,
            ms: Date.now() - started,
            bytes,
            text: Buffer.concat(chunks).toString('utf8'),
            location: res.headers.location,
            type: res.headers['content-type'] || '',
          }),
        )
      },
    )
    function fail(err: Error) {
      reject(
        err instanceof Fault
          ? err
          : new Fault(
              504,
              err.name === 'AbortError'
                ? 'The site timed out'
                : 'Could not connect securely to this site',
            ),
      )
    }
    req.on('error', fail)
  })
}
export function crawler(timeout = 45000) {
  const deadline = Date.now() + timeout
  const lastHit = new Map<string, number>()
  const policies = new Map<string, ReturnType<typeof rules>>()
  async function rules(origin: string) {
    let target = publicUrl(origin + '/robots.txt')
    for (let n = 0; n < 5; n++) {
      const file = await request(target, deadline)
      if (file.status >= 300 && file.status < 400 && file.location) {
        target = publicUrl(new URL(file.location, target).href)
        continue
      }
      if ([401, 403, 429].includes(file.status) || file.status >= 500)
        throw new Fault(
          file.status === 429 || file.status >= 500 ? 503 : 422,
          'Website blocked access to robots.txt or is unavailable',
        )
      const found = file.status === 200 && !file.type.includes('html')
      return { found, policy: robots(origin + '/robots.txt', found ? file.text : '') }
    }
    throw new Fault(422, 'Too many robots.txt redirects')
  }
  async function get(raw: string, onlyOrigin?: string): Promise<Page> {
    let target = publicUrl(raw)
    for (let n = 0; n < 6; n++) {
      if (onlyOrigin && target.origin !== onlyOrigin) throw new Fault(422, 'External redirect skipped')
      if (!policies.has(target.origin)) policies.set(target.origin, rules(target.origin))
      const policy = (await policies.get(target.origin))!.policy
      if (policy.isAllowed(target.href, agent) === false)
        throw new Fault(422, 'This site does not allow FlowPilot to crawl this URL')
      const wait =
        (lastHit.get(target.origin) || 0) + (policy.getCrawlDelay(agent) || 0) * 1000 - Date.now()
      if (wait > 0) {
        if (Date.now() + wait >= deadline) throw new Fault(422, 'Crawl delay exceeds the audit window')
        await new Promise((resolve) => setTimeout(resolve, wait))
      }
      lastHit.set(target.origin, Date.now())
      const file = await request(target, deadline)
      if (file.status >= 300 && file.status < 400 && file.location) {
        target = publicUrl(new URL(file.location, target).href)
        continue
      }
      return file
    }
    throw new Fault(422, 'Too many redirects')
  }
  async function home(raw: string) {
    const page = await get(raw)
    if (page.status < 200 || page.status >= 300)
      throw new Fault(
        page.status >= 500 || page.status === 429 ? 503 : 422,
        'Website returned HTTP ' + page.status,
      )
    if (!page.type.match(/(html|xhtml)/i))
      throw new Fault(422, 'This address does not serve an HTML page')
    const rule = (await policies.get(new URL(page.url).origin))!
    return { page, ...rule }
  }
  return { get, home }
}
