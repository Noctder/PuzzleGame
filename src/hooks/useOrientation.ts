import { useEffect, useState } from 'react'

export type OrientationMode = 'portrait' | 'landscape'

function readOrientation(): OrientationMode {
  if (typeof window === 'undefined') return 'landscape'
  return window.innerHeight >= window.innerWidth ? 'portrait' : 'landscape'
}

/** true en pantallas táctiles / angostas donde el puzzle sufre en vertical */
export function isCompactDevice(): boolean {
  if (typeof window === 'undefined') return false
  const narrow = window.matchMedia('(max-width: 900px)').matches
  const coarse = window.matchMedia('(pointer: coarse)').matches
  return narrow || coarse
}

export function useOrientation() {
  const [orientation, setOrientation] = useState<OrientationMode>(() => readOrientation())
  const [compact, setCompact] = useState(() => isCompactDevice())

  useEffect(() => {
    const sync = () => {
      setOrientation(readOrientation())
      setCompact(isCompactDevice())
    }
    sync()
    window.addEventListener('resize', sync)
    window.addEventListener('orientationchange', sync)
    return () => {
      window.removeEventListener('resize', sync)
      window.removeEventListener('orientationchange', sync)
    }
  }, [])

  return { orientation, compact, isPortraitMobile: compact && orientation === 'portrait' }
}
