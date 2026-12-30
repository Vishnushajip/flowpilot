import {
  ArrowRight,
  ArrowUpRight,
  Sparkles,
  ChartNoAxesCombined,
  Globe2,
  CalendarClock,
  Lightbulb,
} from 'lucide-react'
import { AppButton } from '@/core/components/controls'
import { Brand, Plane } from '@/core/components/brand'
import { Preview } from '@/features/landing/preview'
import { Plans } from '@/features/billing/plans'
const repo = process.env.NEXT_PUBLIC_GITHUB_URL
export default function Home() {
  return (
    <main className="home">
      <div className="skyline" />
      <header className="topbar between">
        <Brand />
        <nav className="row">
          <a href="#overview">Overview</a>
          <a href="#how">How it works</a>
          <a href="#pricing">Pricing</a>
          {repo && (
            <a className="row" href={repo} target="_blank" rel="noopener noreferrer">
              GitHub <ArrowUpRight />
            </a>
          )}
        </nav>
        <div className="row">
          <AppButton variant="plain" href="/login">
            Sign in
          </AppButton>
          <AppButton href="/signup">
            Get started <ArrowRight />
          </AppButton>
        </div>
      </header>
      <section className="hero" id="overview">
        <div className="flight-path" aria-hidden="true">
          <svg viewBox="0 0 410 240">
            <path d="M-20 226 C145 204 220 28 158 76 S211 193 359 41" />
          </svg>
          <Plane />
        </div>
        <div className="flight-path right-path" aria-hidden="true">
          <svg viewBox="0 0 410 240">
            <path d="M-20 226 C124 199 301 101 245 76 S157 192 357 48" />
          </svg>
          <Plane />
        </div>
        <div className="eyebrow">
          <Sparkles /> AI-powered website audits
        </div>
        <h1>
          Website health,
          <br />
          <em>on autopilot.</em>
        </h1>
        <p>
          FlowPilot audits your website on a schedule and turns
          <br className="desktop" /> performance, SEO, and accessibility issues into clear fixes.
        </p>
        <div className="row actions">
          <AppButton href="/signup">
            Start for free <ArrowRight />
          </AppButton>
          <AppButton href="/sample" variant="outline">
            <ChartNoAxesCombined /> Sample report
          </AppButton>
        </div>
      </section>
      <Preview />
      <section id="how" className="explain">
        <h2>How it works</h2>
        <div className="columns">
          {[
            [
              Globe2,
              'Add your website',
              'Enter a public URL. FlowPilot checks that it’s live and allows our crawler.',
            ],
            [
              CalendarClock,
              'Choose a schedule',
              'Run audits daily, hourly, or every 15 minutes. Keep every report in your history.',
            ],
            [
              Lightbulb,
              'Plan your fixes',
              'Inspect each finding by page. Paid plans add AI recommendations based on your report.',
            ],
          ].map(([Icon, title, copy]) => (
            <article key={String(title)}>
              <Icon />
              <h3>{String(title)}</h3>
              <p>{String(copy)}</p>
            </article>
          ))}
        </div>
      </section>
      <section id="pricing" className="explain">
        <h2>Plans and pricing</h2>
        <Plans />
      </section>
      <footer className="between">
        <Brand />
        <a href="#overview">Back to top ↑</a>
      </footer>
    </main>
  )
}
