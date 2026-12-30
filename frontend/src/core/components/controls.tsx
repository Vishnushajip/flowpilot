'use client'
import Link from 'next/link'
import { useId, useState, useEffect, useRef, type ComponentProps, type ReactNode } from 'react'
import { Eye, EyeOff, ChevronDown, Search, X, ArrowLeft, ArrowRight } from 'lucide-react'
import { AppLoader } from './loader'
import { AppTooltip } from './tooltip'
type ButtonProps = ComponentProps<'button'> & {
  variant?: 'primary' | 'quiet' | 'outline' | 'danger' | 'plain'
  busy?: boolean
  href?: string
  external?: boolean
}
export function AppButton({
  variant = 'primary',
  busy = false,
  children,
  className = '',
  href,
  external,
  disabled,
  type = 'button',
  ...props
}: ButtonProps) {
  const style = 'btn ' + variant + ' ' + className
  if (href && !disabled && !busy)
    return (
      <Link
        className={style}
        href={href}
        aria-label={props['aria-label']}
        target={external ? '_blank' : undefined}
        rel={external ? 'noopener noreferrer' : undefined}
      >
        {children}
      </Link>
    )
  return (
    <button {...props} type={type} className={style} disabled={busy || disabled} aria-busy={busy}>
      {busy ? <AppLoader small /> : children}
    </button>
  )
}
export function AppIconButton({ label, ...props }: ButtonProps & { label: string }) {
  return (
    <AppTooltip content={label}>
      <AppButton
        variant="quiet"
        {...props}
        aria-label={label}
        className={'icon ' + (props.className || '')}
      />
    </AppTooltip>
  )
}
type Field = ComponentProps<'input'> & {
  label: string
  error?: string
  leading?: ReactNode
  end?: ReactNode
  hiddenLabel?: boolean
}
export function AppTextField({ label, error, leading, end, hiddenLabel, id, ...rest }: Field) {
  const uid = useId(),
    key = id || uid
  return (
    <div className="field">
      <label className={hiddenLabel ? 'sr-only' : ''} htmlFor={key}>
        {label}
      </label>
      <div className="input" data-invalid={!!error}>
        {leading}
        <input
          {...rest}
          id={key}
          aria-invalid={!!error}
          aria-describedby={error ? uid + '-error' : undefined}
        />
        {end}
      </div>
      {error && (
        <small role="alert" id={uid + '-error'}>
          {error}
        </small>
      )}
    </div>
  )
}
export function AppPasswordField(props: Field) {
  const [visible, toggle] = useState(false)
  return (
    <AppTextField
      {...props}
      type={visible ? 'text' : 'password'}
      end={
        <AppIconButton
          label={visible ? 'Hide password' : 'Show password'}
          onClick={() => toggle(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </AppIconButton>
      }
    />
  )
}
export function AppSearchField({
  label,
  value,
  change,
}: {
  label: string
  value: string
  change: (s: string) => void
}) {
  return (
    <AppTextField
      hiddenLabel
      type="search"
      label={label}
      placeholder={label}
      leading={<Search />}
      value={value}
      maxLength={100}
      onChange={(e) => change(e.target.value)}
      end={
        value ? (
          <AppIconButton label="Clear search" onClick={() => change('')}>
            <X />
          </AppIconButton>
        ) : null
      }
    />
  )
}
export function AppDropdown({
  label,
  options,
  error,
  ...props
}: ComponentProps<'select'> & {
  label: string
  error?: string
  options: { value: string | number; label: string; disabled?: boolean }[]
}) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="input">
        <select {...props} id={id} aria-invalid={!!error}>
          {options.map((o) => (
            <option key={o.value} value={o.value} disabled={o.disabled}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3" />
      </div>
      {error && <small role="alert">{error}</small>}
    </div>
  )
}
export function AppSwitch({
  checked,
  change,
  label,
  disabled,
}: {
  checked: boolean
  change: () => void
  label: string
  disabled?: boolean
}) {
  return (
    <AppTooltip content={label}>
      <AppButton
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        className="toggle"
        onClick={change}
      >
        <span />
      </AppButton>
    </AppTooltip>
  )
}
export function AppCard({ className = '', ...rest }: ComponentProps<'section'>) {
  return <section {...rest} className={'card ' + className} />
}
export function AppBadge({
  children,
  tone = 'lavender',
}: {
  children: ReactNode
  tone?: 'lavender' | 'mint' | 'rose' | 'cream'
}) {
  return <span className={'badge ' + tone}>{children}</span>
}
export function AppDialog({
  close,
  title,
  children,
}: {
  close: () => void
  title: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null),
    id = useId()
  useEffect(() => {
    const el = ref.current
    el?.showModal()
    return () => el?.close()
  }, [])
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={close}>
      <div className="between mb-5">
        <h2 id={id}>{title}</h2>
        <AppIconButton label="Close" onClick={close}>
          <X />
        </AppIconButton>
      </div>
      {children}
    </dialog>
  )
}
export function AppConfirmationDialog({
  close,
  confirm,
  title,
  detail,
  action,
  busy,
}: {
  close: () => void
  confirm: () => void
  title: string
  detail: string
  action: string
  busy?: boolean
}) {
  return (
    <AppDialog title={title} close={close}>
      <p>{detail}</p>
      <div className="row mt-6 justify-end">
        <AppButton variant="outline" onClick={close}>
          Back
        </AppButton>
        <AppButton variant="danger" onClick={confirm} busy={busy}>
          {action}
        </AppButton>
      </div>
    </AppDialog>
  )
}
export function AppPagination({
  page,
  total,
  change,
}: {
  page: number
  total: number
  change: (n: number) => void
}) {
  if (total <= 10 && page === 1) return null
  return (
    <nav className="row justify-center mt-6" aria-label="Pages">
      <AppIconButton label="Previous page" disabled={page === 1} onClick={() => change(page - 1)}>
        <ArrowLeft />
      </AppIconButton>{' '}
      {page} / {Math.ceil(total / 10)}{' '}
      <AppIconButton label="Next page" disabled={page * 10 >= total} onClick={() => change(page + 1)}>
        <ArrowRight />
      </AppIconButton>
    </nav>
  )
}
