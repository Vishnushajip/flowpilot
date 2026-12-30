'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { motion } from 'motion/react'
import { Plane } from './brand'

const SPLASH_KEY = 'flowpilot_splash_seen'
const EASE_CRISP: [number, number, number, number] = [0.22, 1, 0.36, 1]
const TOTAL_DURATION_MS = 2050
const EXIT_START_MS = 1520
const FAILSAFE_MS = 3500

// Diagonal cut line coordinates aligned with the kite's center strike angle (~ -16deg)
const TOP_HALF_CLIP = 'polygon(0% 0%, 100% 0%, 100% 34%, 0% 66%)'
const BOTTOM_HALF_CLIP = 'polygon(0% 66%, 100% 34%, 100% 100%, 0% 100%)'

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
 * Full-viewport kinetic brand intro featuring the FlowPilot kite icon
 * slicing through the wordmark along a curved Bezier path, then wiping
 * away cleanly and unmounting from the DOM.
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

    // Lock background scroll while keeping previous overflow value exact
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
          ? { clipPath: 'inset(0% 0% 100% 0%)' }
          : { clipPath: 'inset(0% 0% 0% 0%)' }
      }
      transition={{ duration: 0.48, ease: EASE_CRISP }}
      style={{ pointerEvents: isExiting ? 'none' : 'auto' }}
    >
      {/* Crisp subtle geometric horizon line behind the wordmark */}
      <motion.div
        className="fp-splash-baseline"
        initial={{ scaleX: 0, opacity: 0 }}
        animate={isPlaying ? { scaleX: 1, opacity: 0.14 } : { scaleX: 0, opacity: 0 }}
        transition={{ duration: 0.55, ease: EASE_CRISP }}
      />

      {/* Curved aerodynamic kite flight trail (GPU-composited SVG stroke) */}
      <svg
        className="fp-splash-trail"
        viewBox="0 0 1200 700"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        aria-hidden="true"
      >
        <motion.path
          d="M -60 560 C 260 500, 420 405, 600 350 C 790 292, 950 205, 1280 95"
          stroke="var(--brand)"
          strokeWidth="2.5"
          strokeLinecap="round"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={
            isPlaying
              ? {
                  pathLength: [0, 0.58, 1],
                  pathOffset: [0, 0.18, 1],
                  opacity: [0, 0.55, 0],
                }
              : { pathLength: 0, opacity: 0 }
          }
          transition={{
            duration: 1.25,
            delay: 0.24,
            times: [0, 0.48, 1],
            ease: EASE_CRISP,
          }}
        />
        <motion.path
          d="M -60 572 C 260 512, 422 414, 602 358 C 792 300, 952 214, 1280 105"
          stroke="var(--lilac)"
          strokeWidth="1.5"
          strokeLinecap="round"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={
            isPlaying
              ? {
                  pathLength: [0, 0.42, 1],
                  pathOffset: [0, 0.24, 1],
                  opacity: [0, 0.45, 0],
                }
              : { pathLength: 0, opacity: 0 }
          }
          transition={{
            duration: 1.25,
            delay: 0.28,
            times: [0, 0.48, 1],
            ease: EASE_CRISP,
          }}
        />
      </svg>

      {/* Centered kinetic wordmark with split-clip slice layers */}
      <div className="fp-splash-stage">
        <div className="fp-splash-wordmark-wrap">
          {/* Upper diagonal slice */}
          <motion.span
            className="fp-splash-wordmark fp-splash-half"
            style={{ clipPath: TOP_HALF_CLIP }}
            initial={{ opacity: 0, y: 22 }}
            animate={
              isPlaying
                ? {
                    opacity: [0, 1, 1, 1, 1],
                    y: [22, 0, -7, 0, 0],
                    x: [0, 0, -11, 0, 0],
                  }
                : { opacity: 0, y: 22 }
            }
            transition={{
              duration: 1.18,
              times: [0, 0.28, 0.68, 0.84, 1],
              ease: EASE_CRISP,
            }}
          >
            FlowPilot
          </motion.span>

          {/* Lower diagonal slice */}
          <motion.span
            className="fp-splash-wordmark fp-splash-half"
            style={{ clipPath: BOTTOM_HALF_CLIP }}
            initial={{ opacity: 0, y: 22 }}
            animate={
              isPlaying
                ? {
                    opacity: [0, 1, 1, 1, 1],
                    y: [22, 0, 7, 0, 0],
                    x: [0, 0, 11, 0, 0],
                  }
                : { opacity: 0, y: 22 }
            }
            transition={{
              duration: 1.18,
              times: [0, 0.28, 0.68, 0.84, 1],
              ease: EASE_CRISP,
            }}
          >
            FlowPilot
          </motion.span>

          {/* Razor-thin accent flash along the diagonal cut axis */}
          <motion.div
            className="fp-splash-slash"
            initial={{ scaleX: 0, opacity: 0 }}
            animate={
              isPlaying
                ? {
                    scaleX: [0, 1, 1, 0],
                    opacity: [0, 1, 0.85, 0],
                  }
                : { scaleX: 0, opacity: 0 }
            }
            transition={{
              duration: 0.44,
              delay: 0.72,
              times: [0, 0.28, 0.55, 1],
              ease: EASE_CRISP,
            }}
          />
        </div>

        {/* Crisp sublabel lockup */}
        <motion.p
          className="fp-splash-tagline"
          initial={{ opacity: 0, y: 10 }}
          animate={
            isPlaying
              ? { opacity: [0, 0, 0.72, 0.72], y: [10, 10, 0, 0] }
              : { opacity: 0, y: 10 }
          }
          transition={{
            duration: 1.25,
            times: [0, 0.66, 0.88, 1],
            ease: EASE_CRISP,
          }}
        >
          Automated website audits
        </motion.p>
      </div>

      {/* The Kite — enters bottom-left, banks tangent to curve, strikes center, exits top-right */}
      <motion.div
        className="fp-splash-kite"
        initial={{ x: '-58vw', y: '34vh', rotate: -14, scale: 0.82, opacity: 0 }}
        animate={
          isPlaying
            ? {
                x: ['-58vw', '-18vw', '0vw', '22vw', '62vw'],
                y: ['34vh', '10vh', '0vh', '-12vh', '-38vh'],
                rotate: [-14, -8, -12, -16, -24],
                scale: [0.82, 1.02, 1.18, 1.02, 0.86],
                opacity: [0, 1, 1, 1, 0],
              }
            : { x: '-58vw', y: '34vh', rotate: -14, scale: 0.82, opacity: 0 }
        }
        transition={{
          duration: 1.22,
          delay: 0.26,
          times: [0, 0.26, 0.45, 0.72, 1],
          ease: EASE_CRISP,
        }}
      >
        <Plane className="fp-splash-kite-svg" />
      </motion.div>
    </motion.div>
  )
}
