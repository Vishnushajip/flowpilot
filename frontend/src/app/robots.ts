import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/login', '/signup', '/forgot'],
        disallow: ['/api/', '/admin/', '/websites/', '/billing/', '/account/', '/reset', '/verify'],
      },
    ],
    sitemap: 'https://flowpilot-vs.vercel.app/sitemap.xml',
  }
}
