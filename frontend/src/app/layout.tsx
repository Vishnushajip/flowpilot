import type { Metadata } from 'next'
import { fonts } from '@/core/theme/app-fonts'
import { theme } from '@/core/theme/app-theme'
import Providers from '@/core/providers/providers'
import './globals.css'
import './workspace.css'
export const metadata: Metadata = {
  title: 'FlowPilot — Automated website audits',
  description:
    'Monitor website health, catch performance and SEO issues and get practical AI recommendations.',
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={fonts} style={theme}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
