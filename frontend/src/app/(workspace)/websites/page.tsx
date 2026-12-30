'use client'
import { useState } from 'react'
import Link from 'next/link'
import { Plus, Pencil, Trash2, Globe2, ArrowUpRight, Clock } from 'lucide-react'
import {
  AppButton,
  AppCard,
  AppIconButton,
  AppSwitch,
  AppSearchField,
  AppConfirmationDialog,
  AppBadge,
  AppPagination,
} from '@/core/components/controls'
import { AppState } from '@/core/components/feedback'
import { useMe, useSearch, useData, useOptimistic } from '@/core/hooks/data'
import { api } from '@/core/services/api'
import type { Site, List } from '@/core/types/models'
import { Editor, schedules, type Draft } from '@/features/websites/editor'
type Edit = { id?: string; data: Draft | { paused: boolean } | null }
export default function Sites() {
  const me = useMe().data!,
    filter = useSearch()
  const [editor, setEditor] = useState<Site | 'new'>(),
    [remove, setRemove] = useState<Site>()
  const path = 'sites' + filter.suffix
  const sites = useData<List<Site>>(path, 10000)
  const update = useOptimistic<List<Site>, Edit>(
    ['sites', path],
    ({ id, data }) =>
      api('sites' + (id ? '/' + id : ''), !id ? 'POST' : data ? 'PATCH' : 'DELETE', data ?? undefined),
    ({ items, total }, { id, data }) => {
      if (!data) return { items: items.filter((i) => i._id !== id), total: total - 1 }
      if (!id)
        return {
          items: [
            {
              ...(data as Draft),
              _id: 'pending',
              restricted: false,
              paused: false,
              next: '',
              lastStatus: 'Checking URL',
            },
            ...items,
          ],
          total: total + 1,
        }
      return { items: items.map((i) => (i._id === id ? { ...i, ...data } : i)), total }
    },
    'Websites updated',
  )
  const create = (
    <AppButton disabled={update.isPending} onClick={() => setEditor('new')}>
      <Plus />
      Add website
    </AppButton>
  )
  const rows = sites.data?.items
  return (
    <>
      <div className="flex flex-nowrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1>Websites</h1>
          <p className="mt-1 hidden text-sm sm:block">Monitor your sites and review past audits.</p>
        </div>
        <div className="shrink-0">{create}</div>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full sm:max-w-sm">
          <AppSearchField label="Search websites" value={filter.text} change={filter.setText} />
        </div>
        {sites.data && (
          <p className="shrink-0 text-xs sm:text-sm">
            {sites.data.total} {filter.query ? 'matching' : 'saved'} ·{' '}
            {me.plans[me.plan].limit || 'Unlimited'} allowed
          </p>
        )}
      </div>
      {sites.isPending ? (
        <AppState state={filter.query ? 'searching' : 'loading'} />
      ) : sites.error ? (
        <AppState error={sites.error} retry={() => sites.refetch()} />
      ) : !rows?.length ? (
        <AppCard>
          <AppState
            state={filter.query ? 'noResults' : filter.page > 1 ? 'empty' : 'initial'}
            detail={
              !filter.query ? 'Your audit history and health scores will appear here.' : undefined
            }
          >
            {!filter.query && filter.page === 1 && (
              <AppButton onClick={() => setEditor('new')} variant="outline">
                Connect your site
              </AppButton>
            )}
          </AppState>
        </AppCard>
      ) : (
        rows.map((site) => {
          const pending = site._id === 'pending',
            paused = site.paused || site.restricted
          return (
            <AppCard key={site._id} className="between site">
              <div className="row min-w-0">
                <div className="site-logo">{site.lastScore ?? <Globe2 />}</div>
                <div className="min-w-0">
                  {pending ? (
                    <b className="break-all">{site.url}</b>
                  ) : (
                    <Link className="site-link" href={'/websites/' + site._id}>
                      {site.url.replace(/^https?:\/\//, '')}
                      <ArrowUpRight />
                    </Link>
                  )}
                  <p className="row mt-1 text-sm">
                    <Clock />
                    {schedules.find((s) => s.value === site.minutes)?.label} ·{' '}
                    {site.lastRun ? new Date(site.lastRun).toLocaleDateString() : 'First audit pending'}
                  </p>
                </div>
              </div>
              <div className="row wrap">
                <AppBadge tone={paused ? 'cream' : site.lastStatus === 'failed' ? 'rose' : 'mint'}>
                  {site.restricted ? 'Plan limit' : paused ? 'Paused' : site.lastStatus || 'Scheduled'}
                </AppBadge>
                <AppSwitch
                  label={'Monitor ' + site.url}
                  checked={!paused}
                  disabled={site.restricted || update.isPending}
                  change={() => update.mutate({ id: site._id, data: { paused: !site.paused } })}
                />
                <AppIconButton
                  label="Edit website"
                  disabled={site.restricted || update.isPending}
                  onClick={() => setEditor(site)}
                >
                  <Pencil />
                </AppIconButton>
                <AppIconButton
                  label="Delete website"
                  disabled={update.isPending}
                  onClick={() => setRemove(site)}
                >
                  <Trash2 />
                </AppIconButton>
              </div>
            </AppCard>
          )
        })
      )}
      <AppPagination page={filter.page} total={sites.data?.total || 0} change={filter.setPage} />
      {editor && (
        <Editor
          site={editor === 'new' ? undefined : editor}
          minimum={me.plans[me.plan].minimum}
          close={() => setEditor(undefined)}
          submit={(data) => {
            update.mutate(
              { id: editor === 'new' ? undefined : editor._id, data },
              {
                onSuccess: () => {
                  if (editor === 'new') {
                    filter.setText('')
                    filter.setPage(1)
                  }
                },
              },
            )
            setEditor(undefined)
          }}
        />
      )}
      {remove && (
        <AppConfirmationDialog
          title="Remove website?"
          detail={'Delete ' + remove.url + ' and all saved reports? This cannot be undone.'}
          close={() => setRemove(undefined)}
          action="Delete website"
          confirm={() => {
            update.mutate({ id: remove._id, data: null })
            setRemove(undefined)
          }}
        />
      )}
    </>
  )
}
