'use client'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { Monitor } from 'lucide-react'
import { AppButton, AppCard, AppBadge } from '@/core/components/controls'
import { AppState } from '@/core/components/feedback'
import { useMe, useData } from '@/core/hooks/data'
import { api } from '@/core/services/api'
import { toast } from '@/stores/ui'
type Session = { _id: string; agent: string; updated: string; current: boolean }
export default function Account() {
  const me = useMe().data!,
    client = useQueryClient(),
    router = useRouter()
  const sessions = useData<Session[]>('auth/sessions')
  const revoke = useMutation({
    mutationFn: (id: string) => api('auth/sessions/' + id, 'DELETE'),
    onSuccess: (_, id) => {
      if (id === 'all') {
        client.clear()
        router.replace('/login')
      } else {
        sessions.refetch()
        toast('Session revoked')
      }
    },
    onError: (e) => toast(e.message, true),
  })
  const resend = useMutation({
    mutationFn: () => api('auth/resend', 'POST'),
    onSuccess: () => toast('Verification email queued'),
    onError: (e) => toast(e.message, true),
  })
  return (
    <>
      <h1>Account</h1>
      <AppCard className="stack">
        <div className="between">
          <div>
            <h2>{me.name}</h2>
            <p>{me.email}</p>
          </div>
          <AppBadge tone={me.verified ? 'mint' : 'cream'}>
            {me.verified ? 'Verified' : 'Unverified'}
          </AppBadge>
        </div>
        {!me.verified && (
          <div className="between">
            <p>
              {me.mailReady
                ? 'Check your inbox to enable audit emails.'
                : 'Email delivery is unavailable until Gmail is configured.'}
            </p>
            <AppButton
              variant="outline"
              onClick={() => resend.mutate()}
              disabled={!me.mailReady}
              busy={resend.isPending}
            >
              Resend verification
            </AppButton>
          </div>
        )}
        <div>
          <AppButton href="/forgot" variant="outline">
            Reset password
          </AppButton>
        </div>
      </AppCard>
      <AppCard>
        <div className="between mb-4">
          <h2>Active sessions</h2>
          <AppButton variant="danger" onClick={() => revoke.mutate('all')} busy={revoke.isPending}>
            Sign out everywhere
          </AppButton>
        </div>
        {sessions.data ? (
          sessions.data.map((s) => (
            <div className="line" key={s._id}>
              <Monitor />
              <div className="grow">
                <b>{s.agent}</b>
                <p>{new Date(s.updated).toLocaleString()}</p>
              </div>
              {s.current ? (
                <AppBadge tone="mint">This device</AppBadge>
              ) : (
                <AppButton
                  variant="outline"
                  disabled={revoke.isPending}
                  onClick={() => revoke.mutate(s._id)}
                >
                  Revoke
                </AppButton>
              )}
            </div>
          ))
        ) : (
          <AppState
            state={sessions.error ? 'error' : 'loading'}
            error={sessions.error}
            retry={sessions.refetch}
          />
        )}
      </AppCard>
    </>
  )
}
