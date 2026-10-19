/** Efectos de sonido de batalla naval (CC0). */

export type BnSfxKind = 'miss' | 'hit' | 'sunk'

const SRC: Record<BnSfxKind, string> = {
  miss: '/bn/sfx/agua.ogg',
  hit: '/bn/sfx/impacto.ogg',
  sunk: '/bn/sfx/explosion.ogg',
}

const VOL: Record<BnSfxKind, number> = {
  miss: 0.45,
  hit: 0.42,
  sunk: 0.32,
}

const cache = new Map<BnSfxKind, HTMLAudioElement>()
let unlocked = false

function getAudio(kind: BnSfxKind): HTMLAudioElement {
  let a = cache.get(kind)
  if (!a) {
    a = new Audio(SRC[kind])
    a.preload = 'auto'
    cache.set(kind, a)
  }
  return a
}

/** Desbloquea audio tras el primer gesto del usuario (política del navegador). */
export function unlockBnSfx() {
  if (unlocked || typeof window === 'undefined') return
  unlocked = true
  for (const kind of Object.keys(SRC) as BnSfxKind[]) {
    const a = getAudio(kind)
    a.volume = 0
    void a
      .play()
      .then(() => {
        a.pause()
        a.currentTime = 0
        a.volume = VOL[kind]
      })
      .catch(() => {
        /* ignorar hasta el siguiente gesto */
        unlocked = false
      })
  }
}

export function playBnSfx(kind: BnSfxKind) {
  if (typeof window === 'undefined') return
  try {
    const a = getAudio(kind)
    a.volume = VOL[kind]
    a.currentTime = 0
    void a.play().catch(() => {
      unlocked = false
    })
  } catch {
    /* sin audio */
  }
}

export function playBnShotResult(result: 'miss' | 'hit' | 'sunk') {
  playBnSfx(result)
}
