/** Efectos de sonido de batalla naval (CC0). */

export type BnSfxKind = 'miss' | 'hit' | 'sunk'

const SRC: Record<BnSfxKind, string> = {
  // CC0 Thimras (OpenGameArt): chapuzón, cañonazo, barco hundido
  miss: '/bn/sfx/agua.ogg?v=2',
  hit: '/bn/sfx/impacto.ogg?v=2',
  sunk: '/bn/sfx/explosion.ogg?v=2',
}

/** Volumen interno al nivel 10 (antes de la ganancia extra). */
const BASE_AT_MAX: Record<BnSfxKind, number> = {
  miss: 0.85,
  hit: 0.85,
  sunk: 0.75,
}

/** Ganancia Web Audio por efecto. */
const EXTRA_GAIN: Record<BnSfxKind, number> = {
  miss: 1.2,
  hit: 1.15,
  sunk: 1.05,
}

const STORAGE_KEY = 'bn-sfx-levels-v4'
const DEFAULT_LEVELS: Record<BnSfxKind, number> = {
  miss: 7,
  hit: 7,
  sunk: 7,
}

const cache = new Map<BnSfxKind, HTMLAudioElement>()
const bufferCache = new Map<BnSfxKind, AudioBuffer>()
let unlocked = false
let levels: Record<BnSfxKind, number> = loadLevels()
let audioCtx: AudioContext | null = null

function clampLevel(n: number): number {
  if (!Number.isFinite(n)) return 6
  return Math.min(10, Math.max(1, Math.round(n)))
}

function loadLevels(): Record<BnSfxKind, number> {
  if (typeof window === 'undefined') return { ...DEFAULT_LEVELS }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULT_LEVELS }
    const parsed = JSON.parse(raw) as Partial<Record<BnSfxKind, number>>
    return {
      miss: clampLevel(parsed.miss ?? DEFAULT_LEVELS.miss),
      hit: clampLevel(parsed.hit ?? DEFAULT_LEVELS.hit),
      sunk: clampLevel(parsed.sunk ?? DEFAULT_LEVELS.sunk),
    }
  } catch {
    return { ...DEFAULT_LEVELS }
  }
}

function persistLevels() {
  if (typeof window === 'undefined') return
  localStorage.setItem(STORAGE_KEY, JSON.stringify(levels))
}

function levelFactor(kind: BnSfxKind): number {
  return levels[kind] / 10
}

function getHtmlAudio(kind: BnSfxKind): HTMLAudioElement {
  let a = cache.get(kind)
  if (!a) {
    a = new Audio(SRC[kind])
    a.preload = 'auto'
    cache.set(kind, a)
  }
  return a
}

function ensureCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  if (!audioCtx) audioCtx = new AC()
  return audioCtx
}

async function getBuffer(kind: BnSfxKind): Promise<AudioBuffer | null> {
  const cached = bufferCache.get(kind)
  if (cached) return cached
  const ctx = ensureCtx()
  if (!ctx) return null
  try {
    const res = await fetch(SRC[kind])
    const arr = await res.arrayBuffer()
    const buf = await ctx.decodeAudioData(arr.slice(0))
    bufferCache.set(kind, buf)
    return buf
  } catch {
    return null
  }
}

/** Nivel 1–10 de un efecto. */
export function getBnSfxLevel(kind: BnSfxKind): number {
  return levels[kind]
}

export function setBnSfxLevel(kind: BnSfxKind, next: number) {
  levels = { ...levels, [kind]: clampLevel(next) }
  persistLevels()
}

export function getBnSfxLevels(): Record<BnSfxKind, number> {
  return { ...levels }
}

/** Desbloquea audio tras el primer gesto del usuario (política del navegador). */
export function unlockBnSfx() {
  if (typeof window === 'undefined') return
  const ctx = ensureCtx()
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume()
  }
  if (unlocked) return
  unlocked = true
  for (const kind of Object.keys(SRC) as BnSfxKind[]) {
    void getBuffer(kind)
    const a = getHtmlAudio(kind)
    a.volume = 0
    void a
      .play()
      .then(() => {
        a.pause()
        a.currentTime = 0
      })
      .catch(() => {
        unlocked = false
      })
  }
}

/** Tope de duración (s) — el hundimiento completo dura demasiado para un turno rápido. */
const MAX_PLAY_SEC: Partial<Record<BnSfxKind, number>> = {
  hit: 2,
  sunk: 2,
}

async function playWithWebAudio(kind: BnSfxKind): Promise<boolean> {
  const ctx = ensureCtx()
  if (!ctx) return false
  if (ctx.state === 'suspended') await ctx.resume()
  const buf = await getBuffer(kind)
  if (!buf) return false
  const src = ctx.createBufferSource()
  src.buffer = buf
  const gain = ctx.createGain()
  const vol = Math.min(4, Math.max(0.05, BASE_AT_MAX[kind] * levelFactor(kind) * EXTRA_GAIN[kind]))
  const t0 = ctx.currentTime
  const maxSec = MAX_PLAY_SEC[kind]
  gain.gain.setValueAtTime(vol, t0)
  if (maxSec != null) {
    // Fundido corto al final para que no corte a seco
    const fade = Math.min(0.22, maxSec * 0.2)
    gain.gain.setValueAtTime(vol, t0 + maxSec - fade)
    gain.gain.linearRampToValueAtTime(0.001, t0 + maxSec)
    src.start(t0)
    src.stop(t0 + maxSec + 0.02)
  } else {
    gain.gain.value = vol
    src.start(t0)
  }
  src.connect(gain)
  gain.connect(ctx.destination)
  return true
}

export function playBnSfx(kind: BnSfxKind) {
  if (typeof window === 'undefined') return
  unlockBnSfx()
  void playWithWebAudio(kind).then((ok) => {
    if (ok) return
    // Fallback HTMLAudio si Web Audio falla
    try {
      const base = getHtmlAudio(kind)
      const a = base.cloneNode(true) as HTMLAudioElement
      a.volume = Math.min(1, BASE_AT_MAX[kind] * levelFactor(kind))
      void a.play().catch(() => {
        unlocked = false
      })
      const maxSec = MAX_PLAY_SEC[kind]
      if (maxSec != null) {
        window.setTimeout(() => {
          try {
            a.pause()
            a.currentTime = 0
          } catch {
            /* ignore */
          }
        }, Math.round(maxSec * 1000))
      }
    } catch {
      /* sin audio */
    }
  })
}

export function playBnShotResult(result: 'miss' | 'hit' | 'sunk') {
  playBnSfx(result)
}
