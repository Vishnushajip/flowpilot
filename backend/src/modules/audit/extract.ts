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
    schema = false,
    canonical = false,
    ogTitle = false,
    viewport = false
  let textBytes = 0
  const anchors: string[] = []
  while (stack.length) {
    const node = stack.pop()!
    if ('childNodes' in node)
      for (let i = node.childNodes.length - 1; i >= 0; i--) stack.push(node.childNodes[i]!)
    if (!('tagName' in node)) {
      if ('value' in node && typeof node.value === 'string') {
        const trimmed = node.value.trim()
        if (trimmed) textBytes += trimmed.split(/\s+/).length
      }
      continue
    }
    const attr = (name: string) => node.attrs.find((a) => a.name === name)?.value
    const content = () =>
      node.childNodes
        .map((n) => ('value' in n ? n.value : ''))
        .join('')
        .trim()
    const tag = node.tagName
    if (tag === 'title' && !title) title = content().slice(0, 250)
    if (tag === 'html') lang = attr('lang') || ''
    if (tag === 'meta') {
      const name = attr('name')?.toLowerCase()
      const property = attr('property')?.toLowerCase()
      if (name === 'description') description = attr('content')?.trim().slice(0, 500) || ''
      if (name === 'viewport') viewport = Boolean(attr('content')?.trim())
      if (property === 'og:title') ogTitle = Boolean(attr('content')?.trim())
    }
    if (tag === 'link' && attr('rel')?.toLowerCase() === 'canonical' && attr('href')) {
      canonical = true
    }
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
  return {
    title,
    description,
    h1,
    headings,
    missingAlt,
    schema,
    lang,
    anchors,
    images,
    canonical,
    ogTitle,
    viewport,
    words: textBytes,
  }
}
