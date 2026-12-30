import type { Metadata } from 'next'
import { fonts } from '@/core/theme/app-fonts'
import { theme } from '@/core/theme/app-theme'
import Providers from '@/core/providers/providers'
import './globals.css'
import './workspace.css'
const SITE_URL = 'https://flowpilot-vs.vercel.app'

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'FlowPilot — Automated Website Health & SEO Audits',
  description:
    'Monitor website health, catch performance, SEO, and accessibility issues on a schedule, and get practical AI recommendations.',
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    url: SITE_URL,
    siteName: 'FlowPilot',
    title: 'FlowPilot — Automated Website Health & SEO Audits',
    description:
      'Monitor website health, catch performance, SEO, and accessibility issues on a schedule, and get practical AI recommendations.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'FlowPilot — Automated Website Health & SEO Audits',
    description:
      'Monitor website health, catch performance, SEO, and accessibility issues on a schedule, and get practical AI recommendations.',
  },
}
const splashInitScript = `(function(){try{var p=new URLSearchParams(location.search);var r=window.matchMedia('(prefers-reduced-motion: reduce)').matches;var s=sessionStorage.getItem('flowpilot_splash_seen')==='1';document.documentElement.dataset.splash=(p.get('splash')==='1'||(!s&&!r))?'play':'skip';}catch(e){document.documentElement.dataset.splash='skip';}})();`

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={fonts}
      style={theme}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: splashInitScript }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
