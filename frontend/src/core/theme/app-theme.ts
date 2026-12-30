import type { CSSProperties } from 'react'
import { colors } from './app-colors'
const tokens = {
  ...colors,
  radius: '18px',
  control: '11px',
  space: '1rem',
  shadow: '0 8px 36px color-mix(in srgb, var(--ink) 6%, transparent)',
  float: '0 18px 62px color-mix(in srgb, var(--deep) 14%, transparent)',
}
export const theme = Object.fromEntries(
  Object.entries(tokens).map(([key, value]) => ['--' + key, value]),
) as CSSProperties
