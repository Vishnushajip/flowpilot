'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { motion } from 'motion/react'
import { Plane } from './brand'

const SPLASH_KEY = 'flowpilot_splash_seen'
const EASE_CRISP: [number, number, number, number] = [0.22, 1, 0.36, 1]
const TOTAL_DURATION_MS = 2050
const EXIT_START_MS = 1560
const FAILSAFE_MS = 3500

// Clean horizontal midline split for the whip-cut slice illusion
const UPPER_CLIP = 'polygon(0% 0%, 100% 0%, 100% 50%, 0% 50%)'
const LOWER_CLIP = 'polygon(0% 50%, 100% 50%, 100% 100%, 0% 100%)'

type Phase = 'checking' | 'playing' | 'exiting' | 'done'

function shouldPlaySplash(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const params = new URLSearchParams(window.location.search)
    if (params.get('splash') === '1') return true
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false
    return window.sessionStorage.getItem(SPLASH_KEY) !== '1'
  } catch {
    return !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  }
}

function markSplashSeen() {
  try {
    window.sessionStorage.setItem(SPLASH_KEY, '1')
  } catch {
    // Ignore storage errors in restricted / incognito contexts.
  }
  document.documentElement.dataset.splash = 'skip'
}

/**
 * Full-viewport "Horizon Whip-Cut" brand intro:
 * High-contrast dark ink stage, razor horizontal midline rule, kite diving
 * from top-right through a horizontal whip-cut slice, docking into the brand
 * lockup, then parting cleanly from the center out and unmounting.
 */
export function SplashScreen() {
  const [phase, setPhase] = useState<Phase>('checking')
  const finishedRef = useRef(false)
  const prevOverflowRef = useRef<string | null>(null)

  const restoreScroll = useCallback(() => {
    if (prevOverflowRef.current !== null) {
      document.body.style.overflow = prevOverflowRef.current
      prevOverflowRef.current = null
    }
  }, [])

  const finish = useCallback(() => {
    if (finishedRef.current) return
    finishedRef.current = true
    markSplashSeen()
    restoreScroll()
    setPhase('done')
  }, [restoreScroll])

  useEffect(() => {
    const play =
      document.documentElement.dataset.splash === 'play' || shouldPlaySplash()

    if (!play) {
      markSplashSeen()
      const skipTimer = window.setTimeout(() => setPhase('done'), 0)
      return () => window.clearTimeout(skipTimer)
    }

    prevOverflowRef.current = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const playTimer = window.setTimeout(() => setPhase('playing'), 0)

    const exitTimer = window.setTimeout(() => {
      setPhase((current) => (current === 'done' ? 'done' : 'exiting'))
    }, EXIT_START_MS)

    const doneTimer = window.setTimeout(finish, TOTAL_DURATION_MS)
    const failsafeTimer = window.setTimeout(finish, FAILSAFE_MS)

    return () => {
      window.clearTimeout(playTimer)
      window.clearTimeout(exitTimer)
      window.clearTimeout(doneTimer)
      window.clearTimeout(failsafeTimer)
      restoreScroll()
    }
  }, [finish, restoreScroll])

  if (phase === 'done') return null

  const isExiting = phase === 'exiting'
  const isPlaying = phase === 'playing' || isExiting

  return (
    <motion.div
      className="fp-splash"
      aria-hidden="true"
      initial={false}
      animate={
        isExiting
          ? { clipPath: 'inset(50% 0% 50% 0%)', opacity: 0.96 }
          : { clipPath: 'inset(0% 0% 0% 0%)', opacity: 1 }
      }
      transition={{ duration: 0.46, ease: EASE_CRISP }}
      style={{ pointerEvents: isExiting ? 'none' : 'auto' }}
    >
      {/* Razor-thin horizontal horizon line expanding from center */}
      <motion.div
        className="fp-splash-baseline"
        initial={{ scaleX: 0, opacity: 0 }}
        animate={isPlaying ? { scaleX: [0, 1, 1], opacity: [0, 0.32, 0.14] } : { scaleX: 0, opacity: 0 }}
        transition={{ duration: 0.72, ease: EASE_CRISP }}
      />

      {/* Right-to-left curved dive & whip trail */}
      <svg
        className="fp-splash-trail"
        viewBox="0 0 1200 700"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        aria-hidden="true"
      >
        <motion.path
          d="M 1280 90 C 980 120, 860 320, 620 350 C 420 375, 290 342, 160 350"
          stroke="var(--lilac)"
          strokeWidth="2.5"
          strokeLinecap="round"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={
            isPlaying
              ? {
                  pathLength: [0, 0.55, 1],
                  pathOffset: [0, 0.25, 1],
                  opacity: [0, 0.75, 0],
                }
              : { pathLength: 0, opacity: 0 }
          }
          transition={{
            duration: 1.05,
            delay: 0.26,
            times: [0, 0.45, 1],
            ease: EASE_CRISP,
          }}
        />
      </svg>

      {/* Centered kinetic lockup with horizontal split-clip wordmark */}
      <div className="fp-splash-stage">
        <div className="fp-splash-lockup">
          {/* Kite icon docks cleanly beside the wordmark after its whip-cut */}
          <motion.div
            className="fp-splash-kite"
            initial={{ x: '52vw', y: '-34vh', rotate: 165, scale: 1.15, opacity: 0 }}
            animate={
              isPlaying
                ? {
                    x: ['52vw', '16vw', '-10vw', '0vw', '0vw'],
                    y: ['-34vh', '-6vh', '1vh', '0vh', '0vh'],
                    rotate: [165, 190, 180, 0, 0],
                    scale: [1.15, 1.08, 1.18, 1, 1],
                    opacity: [0, 1, 1, 1, 1],
                  }
                : { x: '52vw', y: '-34vh', rotate: 165, scale: 1.15, opacity: 0 }
            }
            transition={{
              duration: 1.28,
              delay: 0.22,
              times: [0, 0.28, 0.52, 0.78, 1],
              ease: EASE_CRISP,
            }}
          >
            <Plane className="fp-splash-kite-svg" />
          </motion.div>

          <div className="fp-splash-wordmark-wrap">
            {/* Upper horizontal slice */}
            <motion.span
              className="fp-splash-wordmark fp-splash-half"
              style={{ clipPath: UPPER_CLIP }}
              initial={{ opacity: 0, y: 18 }}
              animate={
                isPlaying
                  ? {
                      opacity: [0, 1, 1, 1, 1],
                      y: [18, 0, 0, 0, 0],
                      x: [0, 0, -16, 0, 0],
                    }
                  : { opacity: 0, y: 18 }
              }
              transition={{
                duration: 1.18,
                times: [0, 0.26, 0.62, 0.8, 1],
                ease: EASE_CRISP,
              }}
            >
              FlowPilot
            </motion.span>

            {/* Lower horizontal slice */}
            <motion.span
              className="fp-splash-wordmark fp-splash-half"
              style={{ clipPath: LOWER_CLIP }}
              initial={{ opacity: 0, y: 18 }}
              animate={
                isPlaying
                  ? {
                      opacity: [0, 1, 1, 1, 1],
                      y: [18, 0, 0, 0, 0],
                      x: [0, 0, 16, 0, 0],
                    }
                  : { opacity: 0, y: 18 }
              }
              transition={{
                duration: 1.18,
                times: [0, 0.26, 0.62, 0.8, 1],
                ease: EASE_CRISP,
              }}
            >
              FlowPilot
            </motion.span>

            {/* Crisp horizontal laser flash along the cut line */}
            <motion.div
              className="fp-splash-slash"
              initial={{ scaleX: 0, opacity: 0 }}
              animate={
                isPlaying
                  ? {
                      scaleX: [0, 1, 1, 0],
                      opacity: [0, 1, 0.9, 0],
                    }
                  : { scaleX: 0, opacity: 0 }
              }
              transition={{
                duration: 0.42,
                delay: 0.64,
                times: [0, 0.3, 0.58, 1],
                ease: EASE_CRISP,
              }}
            />
          </div>
        </div>

        <motion.p
          className="fp-splash-tagline"
          initial={{ opacity: 0, y: 8 }}
          animate={
            isPlaying
              ? { opacity: [0, 0, 0.72, 0.72], y: [8, 8, 0, 0] }
              : { opacity: 0, y: 8 }
          }
          transition={{
            duration: 1.32,
            times: [0, 0.72, 0.9, 1],
            ease: EASE_CRISP,
          }}
        >
          Automated website audits
        </motion.p>
      </div>
    </motion.div>
  )
}
