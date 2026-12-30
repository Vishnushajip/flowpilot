import Link from 'next/link'
export function Plane({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 56 50" className={className} aria-hidden="true" fill="none">
      <path
        d="M2 17.5 52 2q3-1 2 2L37 47q-1 2-3 .5L22 35 12 42l3-17-13-5q-3-1.5 0-2.5"
        fill="var(--brand)"
      />
      <path d="M1 19 53 2 15 25Z" fill="var(--accent)" />
      <path d="M15 25 53 2 20 30 12 42Z" fill="var(--lilac)" />
      <path d="M20 30 25 35 12 42Z" fill="var(--deep)" />
      <path d="m20 30 33-28-19 43Z" fill="var(--brand)" />
    </svg>
  )
}
export function Brand({ decorative = false, href = '/' }: { decorative?: boolean; href?: string }) {
  const mark = (
    <>
      <Plane />
      FlowPilot
    </>
  )
  return decorative ? (
    <span className="brand">{mark}</span>
  ) : (
    <Link href={href} className="brand">
      {mark}
    </Link>
  )
}
