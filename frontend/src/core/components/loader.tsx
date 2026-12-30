'use client'
import dynamic from 'next/dynamic'
import { useReducedMotion } from 'motion/react'
import { Plane } from './brand'
const Animation = dynamic(() => import('../animations/flight'), {
  ssr: false,
  loading: () => <Plane />,
})
export function AppLoader({ small = false }: { small?: boolean }) {
  const reduced = useReducedMotion()
  return (
    <span className={'loader ' + (small ? 'small' : '')} role="status" aria-label="Loading">
      {reduced ? <Plane /> : <Animation />}
    </span>
  )
}
export function AppProgress({ value, label }: { value: number; label: string }) {
  return (
    <div
      className="track"
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <span style={{ width: value + '%' }} />
    </div>
  )
}
export function AppSkeleton() {
  return <div aria-hidden="true" className="skeleton" />
}
