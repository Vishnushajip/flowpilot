import type { MetadataRoute } from 'next'

const BASE = 'https://flowpilot-vs.vercel.app'

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date()
  return [
    { url: `${BASE}/`, lastModified: now, changeFrequency: 'weekly', priority: 1.0 },
    { url: `${BASE}/login`, lastModified: now, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${BASE}/signup`, lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${BASE}/forgot`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
  ]
}
