import { DM_Sans, Instrument_Serif } from 'next/font/google'
const body = DM_Sans({ subsets: ['latin'], display: 'swap', variable: '--font-body' })
const display = Instrument_Serif({
  weight: '400',
  style: 'italic',
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-display',
})
export const fonts = body.variable + ' ' + display.variable
