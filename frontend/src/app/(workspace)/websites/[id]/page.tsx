'use client'
import { useParams } from 'next/navigation'
import { useState } from 'react'
import { ArrowLeft, Sparkles } from 'lucide-react'
import { useData } from '@/core/hooks/data'
import { AppButton, AppCard, AppBadge, AppPagination } from '@/core/components/controls'
import { AppState } from '@/core/components/feedback'
import { Scores, Evidence } from '@/features/reports/report'
import type { Site, Run } from '@/core/types/models'
export default function Detail() {
  const { id } = useParams<{ id: string }>()
  const [page, setPage] = useState(1),
    [choice, select] = useState('')
  const path = 'sites/' + id
  const { data, error, refetch } = useData<{ site: Site; runs: Run[]; total: number }>(
    path + '?page=' + page,
    7000,
  )
  const selected = choice || data?.runs[0]?._id
  const active = data?.runs.find((r) => r._id === selected)
  const poll =
    active &&
    (!['completed', 'failed'].includes(active.status) ||
      ['pending', 'retrying'].includes(active.aiStatus || ''))
  const report = useData<Run>(selected ? path + '/runs/' + selected : '', poll ? 4000 : 15000)
  if (!data) return <AppState state={error ? 'error' : 'loading'} error={error} retry={refetch} />
  const { site, runs, total } = data
  const run = report.data
  return (
    <>
      <div>
        <AppButton variant="plain" href="/websites">
          <ArrowLeft />
          Websites
        </AppButton>
        <h1 className="break-all">{site.url}</h1>
        <p className="mt-2">
          {site.paused || site.restricted
            ? 'Monitoring paused'
            : 'Next scheduled audit · ' + new Date(site.next).toLocaleString()}
        </p>
      </div>
      <AppCard>
        <h2>Run history</h2>
        {runs.length ? (
          <>
            <div className="row wrap mt-4">
              {runs.map((r) => (
                <AppButton
                  key={r._id}
                  variant={r._id === selected ? 'primary' : 'outline'}
                  onClick={() => select(r._id)}
                >
                  {new Date(r.createdAt).toLocaleString()} · {r.report?.score ?? r.status}
                </AppButton>
              ))}
            </div>
            <AppPagination
              page={page}
              total={total}
              change={(v) => {
                setPage(v)
                select('')
              }}
            />
          </>
        ) : (
          <AppState
            state={site.paused || site.restricted ? 'empty' : 'loading'}
            title={site.paused || site.restricted ? 'No audits yet' : 'Waiting for the next worker'}
          />
        )}
      </AppCard>
      {selected &&
        (report.error ? (
          <AppState error={report.error} retry={report.refetch} />
        ) : !run?.report ? (
          <AppCard>
            <AppState
              state={run?.status === 'failed' ? 'error' : 'loading'}
              title={run ? 'Audit ' + run.status : undefined}
              detail={run?.error}
            />
          </AppCard>
        ) : (
          <>
            <AppCard>
              <div className="between">
                <h2>Audit report</h2>
                <AppBadge tone="mint">{run.report.pages.length} pages checked</AppBadge>
              </div>
              <p className="mt-2">{run.url}</p>
              <Scores report={run.report} />
            </AppCard>
            <AppCard>
              <h2 className="row">
                <Sparkles />
                AI suggestions
              </h2>
              {run.advice?.map((a) => (
                <div className="line" key={a.action}>
                  <div>
                    <AppBadge>{a.category}</AppBadge>
                    <h3 className="mt-3 mb-1">{a.action}</h3>
                    <p>{a.impact}</p>
                  </div>
                </div>
              ))}
              {run.aiStatus === 'excluded' ? (
                <div className="between mt-3">
                  <p>Pro and Business include AI suggestions on new audits.</p>
                  <AppButton variant="outline" href="/billing">
                    See plans
                  </AppButton>
                </div>
              ) : (
                !run.advice && (
                  <AppState
                    state={run.aiStatus === 'failed' ? 'error' : 'loading'}
                    title={run.aiError || 'Analyzing your report'}
                  />
                )
              )}
            </AppCard>
            <Evidence report={run.report} />
          </>
        ))}
    </>
  )
}
