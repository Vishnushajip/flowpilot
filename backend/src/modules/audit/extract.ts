import { parse, type DefaultTreeAdapterMap } from 'parse5'
// Use an explicit stack for deep or malformed third-party DOM trees.
export function extract(html: string) {
  const stack: DefaultTreeAdapterMap['node'][] = [parse(html)]
  let title = '',
    description = '',
    lang = '',
    h1 = 0,
    headings = 0,
    missingAlt = 0,
    images = 0,
    schema = false
  const anchors: string[] = []
  while (stack.length) {
    const node = stack.pop()!
    if ('childNodes' in node)
      for (let i = node.childNodes.length - 1; i >= 0; i--) stack.push(node.childNodes[i]!)
    if (!('tagName' in node)) continue
    const attr = (name: string) => node.attrs.find((a) => a.name === name)?.value
    const content = () =>
      node.childNodes
        .map((n) => ('value' in n ? n.value : ''))
        .join('')
        .trim()
    const tag = node.tagName
    if (tag === 'title' && !title) title = content().slice(0, 250)
    if (tag === 'html') lang = attr('lang') || ''
    if (tag === 'meta' && attr('name')?.toLowerCase() === 'description')
      description = attr('content')?.trim().slice(0, 500) || ''
    if (tag === 'a' && attr('href') && anchors.length < 2000) anchors.push(attr('href')!)
    if (tag === 'img') {
      images++
      if (attr('alt') === undefined) missingAlt++
    }
    if (/^h[1-6]$/.test(tag)) headings++
    if (tag === 'h1') h1++
    if (
      attr('itemtype')?.includes('schema.org') ||
      (tag === 'script' && attr('type') === 'application/ld+json' && /schema\.org/i.test(content()))
    )
      schema = true
  }
  return { title, description, h1, headings, missingAlt, schema, lang, anchors, images }
}
