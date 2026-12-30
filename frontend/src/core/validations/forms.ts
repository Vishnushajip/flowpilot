import { z } from 'zod'
export type Mode = 'signup' | 'login' | 'verify' | 'forgot' | 'reset'
export function authSchema(mode: Mode) {
  return z.object({
    name:
      mode === 'signup' ? z.string().trim().min(2, 'Enter your name').max(64) : z.string().optional(),
    email:
      mode === 'login'
        ? z
            .string()
            .trim()
            .refine(
              (v) => v.toLowerCase() === 'admin' || z.email().safeParse(v).success,
              'Enter a valid email address',
            )
        : ['signup', 'forgot'].includes(mode)
          ? z.string().trim().pipe(z.email('Enter a valid email address'))
          : z.string().optional(),
    password:
      mode === 'login'
        ? z.string().min(1, 'Enter your password').max(128)
        : ['signup', 'reset'].includes(mode)
          ? z.string().min(10, 'Use at least 10 characters').max(128)
          : z.string().optional(),
  })
}
export const siteSchema = z.object({
  url: z
    .string()
    .trim()
    .max(1024)
    .refine(
      (v) => /^https?:\/\//i.test(v) && URL.canParse(v),
      'Include https:// and a valid website address',
    ),
  minutes: z.enum(['15', '60', '1440']),
})
