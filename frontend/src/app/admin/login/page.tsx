'use client'

import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import { AppButton, AppTextField, AppPasswordField, AppCard } from '@/core/components/controls'
import { Brand } from '@/core/components/brand'
import { AppLoader } from '@/core/components/loader'
import { authSchema } from '@/core/validations/forms'
import { api } from '@/core/services/api'
import { toast } from '@/stores/ui'

export default function AdminLoginPage() {
  const client = useQueryClient()
  const [redirecting, setRedirecting] = useState(false)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(authSchema('login')) })

  const submit = handleSubmit(async (values) => {
    try {
      const result = await api<{ role: string }>('auth/login', 'POST', values)
      if (result.role !== 'admin') {
        await api('auth/logout', 'POST').catch(() => null)
        throw new Error('Administrator access required.')
      }
      setRedirecting(true)
      client.clear()
      toast('Signed in as administrator (24-hour session)')
      // Full navigation ensures fresh HttpOnly JWE cookies are sent immediately with zero cache race
      window.location.replace('/admin')
    } catch (e) {
      setRedirecting(false)
      setError('root', { message: (e as Error).message })
    }
  })

  if (redirecting)
    return (
      <main className="center">
        <div className="flex flex-col items-center gap-4">
          <AppLoader />
          <p className="text-sm">Opening admin console…</p>
        </div>
      </main>
    )

  return (
    <main className="center">
      <AppCard className="auth">
        <div className="row between">
          <Brand decorative />
          <ShieldCheck />
        </div>
        <h1>Admin sign in</h1>
        <p>Protected section. Sessions last 24 hours and logout ends every device.</p>
        <form noValidate onSubmit={submit}>
          <AppTextField
            label="Email or username"
            type="text"
            placeholder="admin or admin@flowpilot.local"
            autoComplete="username"
            {...register('email')}
            error={errors.email?.message}
          />
          <AppPasswordField
            label="Password"
            placeholder="Enter password"
            autoComplete="current-password"
            {...register('password')}
            error={errors.password?.message}
          />
          {errors.root && <small role="alert">{errors.root.message}</small>}
          <AppButton type="submit" busy={isSubmitting}>
            Sign in <ArrowRight />
          </AppButton>
        </form>
      </AppCard>
    </main>
  )
}
