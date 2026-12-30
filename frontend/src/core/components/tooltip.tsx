'use client'

import { useState, useId, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'

type Side = 'top' | 'bottom' | 'left' | 'right'

const positionClass: Record<Side, string> = {
  top: 'bottom-full left-1/2 mb-2 -translate-x-1/2',
  bottom: 'top-full left-1/2 mt-2 -translate-x-1/2',
  left: 'right-full top-1/2 mr-2 -translate-y-1/2',
  right: 'left-full top-1/2 ml-2 -translate-y-1/2',
}

/**
 * Single reusable tooltip component for the entire FlowPilot app.
 * Styled from theme CSS variables, accessible on hover and keyboard focus.
 */
export function AppTooltip({
  content,
  side = 'top',
  children,
  className = '',
}: {
  content?: string
  side?: Side
  children: ReactNode
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const id = useId()

  if (!content) return children

  return (
    <span
      className={'relative inline-flex ' + className}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false)
      }}
      aria-describedby={open ? id : undefined}
    >
      {children}
      <AnimatePresence>
        {open && (
          <motion.span
            id={id}
            role="tooltip"
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className={
              'pointer-events-none absolute z-[90] whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium shadow-lg ' +
              positionClass[side]
            }
            style={{
              background: 'var(--ink)',
              color: 'var(--paper)',
              border: '1px solid rgba(255,255,255,0.08)',
            }}
          >
            {content}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  )
}
