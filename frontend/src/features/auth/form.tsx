'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useQueryClient } from '@tanstack/react-query'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { ArrowRight } from 'lucide-react'
import { AppButton, AppTextField, AppPasswordField, AppCard } from '@/core/components/controls'
import { Brand } from '@/core/components/brand'
import { AppState } from '@/core/components/feedback'
import { AppLoader } from '@/core/components/loader'
import { authSchema, type Mode } from '@/core/validations/forms'
import { api } from '@/core/services/api'
import { toast } from '@/stores/ui'
const copy = {
  signup: ['Create your account', 'Start with one website and free daily audits.', 'Create account'],
  login: ['Welcome back', 'Sign in to your FlowPilot workspace.', 'Sign in'],
  forgot: ['Forgot your password?', 'We’ll send a link to your email address.', 'Send reset link'],
  verify: ['Verify your email', 'Confirm your email to receive audit updates.', 'Verify email'],
  reset: [
    'Set a new password',
    'Use at least 10 characters. This will end all current sessions.',
    'Reset password',
  ],
}
export default function AuthForm({ mode }: { mode: Mode }) {
  const [title, body, action] = copy[mode],
    router = useRouter(),
    client = useQueryClient()
  const [done, setDone] = useState('')
  const [signingIn, setSigningIn] = useState(false)

  useEffect(() => {
    if (mode !== 'login' && mode !== 'signup') return
    let active = true
    api<{ role?: string }>('auth/me')
      .then((user) => {
        if (!active || !user) return
        router.replace(user.role === 'admin' ? '/admin' : '/websites')
      })
      .catch(() => null)
    return () => {
      active = false
    }
  }, [mode, router])
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(authSchema(mode)) })
  const submit = handleSubmit(async (values) => {
    try {
      const token = location.hash.slice(1)
      if ((mode === 'verify' || mode === 'reset') && !token)
        throw new Error('Follow the link sent to your email.')
      const result = await api('auth/' + mode, 'POST', { ...values, token })
      if (mode === 'signup' || mode === 'login') {
        setSigningIn(true)
        client.clear()
        client.setQueryData(['auth', 'auth/me'], result)
        const plan = new URLSearchParams(location.search).get('plan')
        toast(mode === 'signup' ? 'Account created' : 'Signed in')
        router.replace(
          plan === 'Pro' || plan === 'Business'
            ? '/billing'
            : (result as { role?: string })?.role === 'admin'
              ? '/admin'
              : '/websites',
        )
      } else {
        client.clear()
        history.replaceState(null, '', location.pathname)
        setDone(
          mode === 'forgot'
            ? 'If this account exists, a reset link is on its way.'
            : mode === 'verify'
              ? 'Your email has been verified.'
              : 'Password changed. Sign in to continue.',
        )
      }
    } catch (e) {
      setError('root', { message: (e as Error).message })
    }
  })
  if (signingIn)
    return (
      <main className="center">
        <div className="flex flex-col items-center gap-4">
          <AppLoader />
          <p className="text-sm">{mode === 'signup' ? 'Setting up your workspace…' : 'Signing you in…'}</p>
        </div>
      </main>
    )
  return (
    <main className="center">
      <AppCard className="auth">
        <Brand />
        {done ? (
          <AppState state="success" detail={done}>
            <AppButton href={mode === 'verify' ? '/websites' : '/login'}>Continue</AppButton>
          </AppState>
        ) : (
          <>
            <h1>{title}</h1>
            <p>{body}</p>
            <form noValidate onSubmit={submit}>
              {mode === 'signup' && (
                <AppTextField
                  label="Full name"
                  autoComplete="name"
                  {...register('name')}
                  error={errors.name?.message}
                />
              )}
              {['login', 'signup', 'forgot'].includes(mode) && (
                <AppTextField
                  label={mode === 'login' ? 'Email or username' : 'Email address'}
                  type={mode === 'login' ? 'text' : 'email'}
                  placeholder={mode === 'login' ? 'you@company.com or admin' : 'you@company.com'}
                  autoComplete={mode === 'login' ? 'username' : 'email'}
                  {...register('email')}
                  error={errors.email?.message}
                />
              )}
              {['login', 'signup', 'reset'].includes(mode) && (
                <AppPasswordField
                  label="Password"
                  placeholder="At least 10 characters"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  {...register('password')}
                  error={errors.password?.message}
                />
              )}
              {mode === 'login' && (
                <Link className="self-end text-sm" href="/forgot">
                  Forgot password?
                </Link>
              )}
              {errors.root && <small role="alert">{errors.root.message}</small>}
              <AppButton type="submit" busy={isSubmitting}>
                {action}
                <ArrowRight />
              </AppButton>
            </form>
            <p className="mt-6 text-center text-sm">
              {mode === 'login' ? (
                <>
                  New to FlowPilot? <Link href="/signup">Create an account</Link>
                </>
              ) : (
                <>
                  {mode === 'signup' ? 'Already have an account? ' : ''}
                  <Link href="/login">Sign in</Link>
                </>
              )}
            </p>
          </>
        )}
      </AppCard>
    </main>
  )
}
