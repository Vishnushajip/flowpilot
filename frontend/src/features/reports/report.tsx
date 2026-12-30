import {
  Gauge,
  Search,
  Accessibility,
  FileText,
  ShieldCheck,
  TriangleAlert,
  CheckCircle2,
} from 'lucide-react'
import type { Report } from '@/core/types/models'
import { AppBadge, AppCard } from '@/core/components/controls'
import { AppProgress } from '@/core/components/loader'
const metrics = [
  ['Performance', Gauge, 'brand'],
  ['SEO', Search, 'blue'],
  ['Accessibility', Accessibility, 'aqua'],
  ['Content', FileText, 'orange'],
] as const
export function Scores({ report }: { report: Report }) {
  return (
    <div className="scores">
      <div className="total">
        <div className="ring">
          <svg viewBox="0 0 110 110" aria-hidden="true">
            <circle cx="55" cy="55" r="48" fill="none" stroke="var(--lavender)" strokeWidth="9" />
            <circle
              cx="55"
              cy="55"
              r="48"
              pathLength="100"
              strokeDasharray={report.score + ' 100'}
              strokeLinecap="round"
              fill="none"
              stroke="var(--brand)"
              strokeWidth="9"
              transform="rotate(-90 55 55)"
            />
          </svg>
          <strong>{report.score}</strong>
        </div>
        <div>
          <b>Health score</b>
          <p>Out of 100</p>
        </div>
      </div>
      <div className="metrics">
        {metrics.map(([name, Icon, color]) => (
          <div key={name} style={{ '--metric': 'var(--' + color + ')' } as React.CSSProperties}>
            <div className="row">
              <span className="metric-icon">
                <Icon />
              </span>
              {name}
              <b className="ml-auto">{report.scores[name]}</b>
            </div>
            <AppProgress label={name} value={report.scores[name]} />
          </div>
        ))}
      </div>
    </div>
  )
}
export function Evidence({ report }: { report: Report }) {
  return (
    <>
      <AppCard>
        <div className="between">
          <h2>Findings</h2>
          <AppBadge tone={report.issues.length ? 'cream' : 'mint'}>
            {report.issues.length} issues
          </AppBadge>
        </div>
        {report.issues.length ? (
          report.issues.map((i, index) => (
            <div className="line" key={index}>
              <TriangleAlert className="warning" />
              <div className="grow">
                <b>{i.message}</b>
                <p>{i.page}</p>
              </div>
              <AppBadge>{i.category}</AppBadge>
            </div>
          ))
        ) : (
          <p>All checks passed.</p>
        )}
      </AppCard>
      <AppCard>
        <h2>Pages checked</h2>
        <div className="row wrap my-4">
          {[
            ['robots.txt', report.robots],
            ['sitemap.xml', report.sitemap],
          ].map(([key, value]) => (
            <AppBadge key={String(key)} tone={value ? 'mint' : 'cream'}>
              {key} {value ? 'found' : 'unavailable'}
            </AppBadge>
          ))}
        </div>
        {report.pages.map((p) => (
          <details key={p.url}>
            <summary>{p.url}</summary>
            <p className="mt-2">
              <strong>{p.title || 'No title'}</strong>
            </p>
            <p>{p.description || 'No meta description'}</p>
            <div className="row wrap mt-4">
              {[
                p.secure ? 'HTTPS' : 'HTTP',
                'Status ' + p.status,
                p.ms + ' ms',
                Math.ceil(p.bytes / 1024) + ' KB',
                p.h1 + ' H1',
                p.headings + ' headings',
                p.images + ' images',
                p.missingAlt + ' missing alt',
                p.schema ? 'Schema found' : 'No schema',
              ].map((value) => (
                <AppBadge key={value}>{value}</AppBadge>
              ))}
            </div>
          </details>
        ))}
      </AppCard>
      <AppCard>
        <h2 className="row">
          <ShieldCheck />
          Internal links
        </h2>
        {!report.links.length && <p>No eligible links found.</p>}
        {report.links.map((l) => (
          <div className="line" key={l.url}>
            {l.status === 200 ? <CheckCircle2 /> : <TriangleAlert />}
            <p className="grow">{l.url}</p>
            {l.status || l.error}
          </div>
        ))}
      </AppCard>
    </>
  )
}
