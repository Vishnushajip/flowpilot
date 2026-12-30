'use client'
import { Player } from '@remotion/player'
import { useCurrentFrame, interpolate } from 'remotion'
import { Plane } from '../components/brand'
function Journey() {
  const frame = useCurrentFrame()
  const x = interpolate(frame, [0, 16, 29, 45], [-42, 30, 42, 110])
  return (
    <div
      style={{
        position: 'absolute',
        width: 38,
        left: x,
        top: 6 + 6 * Math.cos(frame / 7),
        transform: 'rotate(' + (35 - 15 * Math.sin(frame / 7)) + 'deg)',
      }}
    >
      <Plane />
    </div>
  )
}
export default function Flight() {
  return (
    <Player
      component={Journey}
      durationInFrames={46}
      fps={30}
      compositionWidth={108}
      compositionHeight={58}
      style={{ width: '100%', height: '100%', pointerEvents: 'none' }}
      controls={false}
      autoPlay
      loop
      initiallyMuted
    />
  )
}
