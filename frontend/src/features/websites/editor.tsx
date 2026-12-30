'use client'
import type { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AppButton, AppDialog, AppDropdown, AppTextField } from '@/core/components/controls'
import type { Site } from '@/core/types/models'
import { siteSchema } from '@/core/validations/forms'
export const schedules = [
  { label: 'Daily', value: 1440 },
  { label: 'Hourly', value: 60 },
  { label: 'Every 15 minutes', value: 15 },
]
export type Draft = Pick<Site, 'url' | 'minutes'>
export function Editor({
  site,
  close,
  submit,
  minimum,
}: {
  site?: Site
  close: () => void
  submit: (draft: Draft) => void
  minimum: number
}) {
  const {
    handleSubmit,
    register,
    formState: { errors },
  } = useForm<z.infer<typeof siteSchema>>({
    resolver: zodResolver(siteSchema),
    defaultValues: {
      url: site?.url || '',
      minutes: site?.minutes === 15 ? '15' : site?.minutes === 60 ? '60' : '1440',
    },
  })
  return (
    <AppDialog title={site ? 'Edit website' : 'Add website'} close={close}>
      <form noValidate onSubmit={handleSubmit((d) => submit({ ...d, minutes: Number(d.minutes) }))}>
        <AppTextField
          label="Website URL"
          autoComplete="url"
          placeholder="https://yourwebsite.com"
          type="url"
          {...register('url')}
          error={errors.url?.message}
        />
        <AppDropdown
          label="Audit schedule"
          {...register('minutes')}
          error={errors.minutes?.message}
          options={schedules.map((o) => ({
            ...o,
            disabled: o.value < minimum,
            label: o.label + (o.value < minimum ? ' · Upgrade required' : ''),
          }))}
        />
        <p className="text-sm">
          We check the public URL before saving. The first audit starts automatically.
        </p>
        <AppButton type="submit">{site ? 'Save changes' : 'Add website'}</AppButton>
      </form>
    </AppDialog>
  )
}
