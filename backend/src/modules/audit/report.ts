import { extract } from './extract.js'
import { z } from 'zod'
import { crawler } from './http.js'
import { reason } from '../../core/errors.js'
export const adviceSchema = z
  .array(
    z.object({
      category: z.enum(['SEO', 'Speed', 'Accessibility', 'Content']),
      action: z.string().min(5).max(450),
      impact: z.string().min(3).max(250),
    }),
  )
  .min(1)
  .max(8)
export type Advice = z.infer<typeof adviceSchema>
export type Report = Awaited<ReturnType<typeof audit>>
type Category = 'SEO' | 'Performance' | 'Accessibility' | 'Content'
type Issue = { category: Category; page: string; message: string }
export async function audit(raw: string) {
  const client = crawler()
  const { page, found, policy } = await client.home(raw)
  const origin = new URL(page.url).origin
  const issues: Issue[] = []
  const checks: Record<Category, boolean[]> = {
    SEO: [],
    Performance: [],
    Accessibility: [],
    Content: [],
  }
  function check(category: Category, url: string, ok: boolean, message: string) {
    checks[category].push(ok)
    if (!ok) issues.push({ category, page: url, message })
  }
  const links = new Set<string>()
  function inspect(p: typeof page) {
    const { title, description, h1, headings, missingAlt, schema, lang, anchors, images } = extract(
      p.text,
    )
    const secure = p.url.startsWith('https:')
    check('Performance', p.url, secure, 'Serve this page over HTTPS')
    check('Performance', p.url, p.ms < 1500, 'Reduce HTML response time below 1.5 seconds')
    check('Performance', p.url, p.bytes <= 512000, 'Reduce HTML size below 500 KB')
    check('SEO', p.url, !!title, 'Add a descriptive page title')
    check('SEO', p.url, !!description, 'Write a meta description')
    check('SEO', p.url, schema, 'Add schema.org structured data')
    check('Content', p.url, h1 === 1, 'Use a single H1 heading')
    check('Content', p.url, headings > 1, 'Organize content with subheadings')
    check('Accessibility', p.url, missingAlt === 0, missingAlt + ' images need alt attributes')
    check('Accessibility', p.url, !!lang, 'Set a language on the HTML element')
    if (p === page)
      for (const href of anchors) {
        try {
          const u = new URL(href, page.url)
          u.hash = ''
          u.search = ''
          if (
            u.origin === origin &&
            u.href !== page.url &&
            !u.username &&
            !u.password &&
            u.href.length < 500 &&
            !/\.(pdf|zip|xml|png|jpe?g|webp|svg|mp4)$/i.test(u.pathname) &&
            policy.isAllowed(u.href, 'FlowPilot') !== false
          )
            links.add(u.href)
        } catch {
          /* Ignore malformed links in third-party markup. */
        }
        if (links.size >= 5) break
      }
    return {
      url: p.url,
      status: p.status,
      secure,
      ms: p.ms,
      bytes: p.bytes,
      title,
      description,
      h1,
      headings,
      images,
      missingAlt,
      schema,
    }
  }
  const pages = [inspect(page)]
  const sample: { url: string; status?: number; error?: string }[] = []
  const sitemap = await client
    .get(origin + '/sitemap.xml', origin)
    .then((p) => p.status === 200 && /<(urlset|sitemapindex)\b/i.test(p.text))
    .catch(() => false)
  check('SEO', page.url, found, 'Publish a robots.txt file')
  check('SEO', page.url, sitemap, 'Publish an XML sitemap at /sitemap.xml')
  for (const url of links) {
    try {
      const p = await client.get(url, origin)
      sample.push({ url, status: p.status })
      check('SEO', url, p.status === 200, 'Review this internal link (HTTP ' + p.status + ')')
      if (p.status === 200 && p.type.includes('html') && !pages.some((v) => v.url === p.url))
        pages.push(inspect(p))
    } catch (e) {
      sample.push({ url, error: reason(e) })
      check('SEO', url, false, 'Check this unreachable link')
    }
  }
  const scores = Object.fromEntries(
    Object.entries(checks).map(([name, items]) => [
      name,
      Math.round((100 * items.filter(Boolean).length) / items.length),
    ]),
  )
  const score = Math.round(Object.values(scores).reduce((a, b) => a + b, 0) / 4)
  return { score, scores, issues, pages, links: sample, robots: found, sitemap }
}
