import { api } from '@/core/services/api'
import type { Me, Plan } from '@/core/types/models'
type Checkout = new (options: Record<string, unknown>) => {
  open: () => void
  on: (name: string, handle: () => void) => void
}
declare global {
  interface Window {
    Razorpay?: Checkout
  }
}
async function loadCheckout() {
  if (window.Razorpay) return window.Razorpay
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Unable to load Razorpay Checkout'))
    document.head.appendChild(script)
  })
  if (!window.Razorpay) throw new Error('Razorpay Checkout unavailable')
  return window.Razorpay
}
export async function pay(plan: Plan, me: Me) {
  if (plan === 'Free') return api('billing/cancel', 'POST')
  const Razorpay = await loadCheckout()
  const order = await api<{ order_id: string; key: string; amount: number; currency: string }>(
    'billing/orders',
    'POST',
    { plan },
  )
  return new Promise((resolve, reject) => {
    let verifying = false,
      failed = false
    const checkout = new Razorpay({
      ...order,
      name: 'FlowPilot',
      description: plan + ' · 30 days' + (order.key.startsWith('rzp_test_') ? ' (test)' : ''),
      prefill: { email: me.email, name: me.name },
      theme: { color: getComputedStyle(document.documentElement).getPropertyValue('--brand').trim() },
      handler: (result: unknown) => {
        verifying = true
        api('billing/verify', 'POST', result).then(resolve, reject)
      },
      modal: {
        ondismiss: () => {
          if (!verifying)
            reject(
              new Error(
                failed
                  ? 'Payment failed. Review payment history before trying again.'
                  : 'Checkout closed. You can resume the order in billing.',
              ),
            )
        },
      },
    })
    checkout.on('payment.failed', () => {
      failed = true
    })
    checkout.open()
  })
}
