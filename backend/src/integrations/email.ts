import nodemailer from 'nodemailer'
import { env } from '../config/env.js'
import { Fault } from '../core/errors.js'
import { open } from '../security/tokens.js'
import type { Letter } from '../queues/enqueue.js'
export const configured = Boolean(env.SMTP_USER && env.SMTP_APP_PASSWORD)
const escape = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
export async function send(payload: string, id: string) {
  if (!configured) throw new Fault(503, 'Configure Gmail SMTP for email delivery')
  const { to, subject, body, link } = (await open('mail', payload)).letter as Letter
  const smtp = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    requireTLS: true,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 15000,
    auth: { user: env.SMTP_USER, pass: env.SMTP_APP_PASSWORD },
  })
  await smtp.sendMail({
    to,
    from: { name: env.SMTP_FROM_NAME, address: env.SMTP_FROM_EMAIL || env.SMTP_USER! },
    subject,
    messageId: '<' + id + '@flowpilot.local>',
    text: body + ' ' + (link || ''),
    html:
      '<main style="max-width:520px;margin:auto;padding:28px;font:16px/1.6 Arial;color:#20213f"><b style="color:#5844dd">✈ FlowPilot</b><h2>' +
      escape(subject) +
      '</h2><p>' +
      escape(body) +
      '</p>' +
      (link
        ? '<a style="background:#5844dd;color:white;padding:12px 20px;border-radius:10px;display:inline-block" href="' +
          escape(link) +
          '">' +
          escape(subject) +
          '</a>'
        : '') +
      '</main>',
  })
}
