'use client'
import { usePathname, useRouter } from 'next/navigation'
import { useQueryClient, useMutation } from '@tanstack/react-query'
import { Globe, Wallet, UserRound, ShieldCheck, LogOut } from 'lucide-react'
import { Brand } from '@/core/components/brand'
import { AppButton, AppIconButton, AppBadge } from '@/core/components/controls'
import { AppState } from '@/core/components/feedback'
import { useMe } from '@/core/hooks/data'
import { api } from '@/core/services/api'
import { toast } from '@/stores/ui'
export default function Workspace({ children }: { children: React.ReactNode }) {
  const me = useMe(),
    router = useRouter(),
    client = useQueryClient(),
    path = usePathname()
  const logout = useMutation({
    mutationFn: () => api('auth/logout', 'POST'),
    onSuccess: () => {
      client.clear()
      router.replace('/login')
    },
    onError: (e) => toast(e.message, true),
  })
  const nav = [
    ['/websites', 'Websites', Globe],
    ['/billing', 'Billing', Wallet],
    ['/account', 'Account', UserRound],
    ['/admin', 'Admin', ShieldCheck],
  ] as const
  if (!me.data || me.error)
    return (
      <main className="center">
        <AppState
          state={me.isPending ? 'loading' : 'error'}
          error={me.error}
          retry={() => me.refetch()}
        />
      </main>
    )
  return (
    <>
      <div className="workspace">
        <header className="between">
          <Brand />
          <nav className="row">
            {nav.map(([href, label, Icon]) =>
              href === '/admin' && me.data.role !== 'admin' ? null : (
                <AppButton
                  key={href}
                  href={href}
                  variant="quiet"
                  className={path.startsWith(href) ? 'selected' : ''}
                >
                  <Icon />
                  {label}
                </AppButton>
              ),
            )}
          </nav>
          <div className="row">
            <AppBadge>{me.data.plan}</AppBadge>
            <AppIconButton label="Sign out" onClick={() => logout.mutate()} busy={logout.isPending}>
              <LogOut />
            </AppIconButton>
          </div>
        </header>
      </div>
      <main key={path} className="content stack enter">
        {path === '/admin' && me.data.role !== 'admin' ? <AppState state="denied" /> : children}
      </main>
    </>
  )
}
