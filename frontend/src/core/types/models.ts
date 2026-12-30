export type Plan = 'Free' | 'Pro' | 'Business'
export type Me = {
  id: string
  name: string
  email: string
  plan: Plan
  until?: string
  verified: boolean
  mailReady: boolean
  paymentMode: 'test' | 'live'
  billingReady: boolean
  role: 'user' | 'admin'
  plans: Record<Plan, { limit: number | null; amount: number; minimum: number }>
}
export type Site = {
  _id: string
  url: string
  minutes: number
  next: string
  paused: boolean
  restricted: boolean
  lastRun?: string
  lastScore?: number
  lastStatus?: string
}
export type List<T> = { items: T[]; total: number }
export type Advice = { category: string; action: string; impact: string }
export type Report = {
  score: number
  scores: Record<string, number>
  issues: { category: string; page: string; message: string }[]
  pages: {
    url: string
    status: number
    ms: number
    bytes: number
    title: string
    description: string
    h1: number
    headings: number
    images: number
    missingAlt: number
    schema: boolean
    secure: boolean
  }[]
  robots: boolean
  sitemap: boolean
  links: { url: string; status?: number; error?: string }[]
}
export type Run = {
  _id: string
  url: string
  createdAt: string
  status: string
  error?: string
  report?: Report
  aiStatus?: string
  aiError?: string
  advice?: Advice[]
}
export type Payment = {
  id: string
  createdAt: string
  plan: Plan
  status: string
  amount: number
  orderId?: string
}
