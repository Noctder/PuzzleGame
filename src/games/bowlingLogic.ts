/** Boliche estilo Plato: 10 frames, strikes/spares, swipe de potencia/puntería. */

export const BOWL_FRAMES = 10
export const BOWL_PINS = 10

export type BowlFrame = {
  /** Pinos derribados en cada tiro (no acumulado) */
  throws: number[]
}

export type BowlSheet = BowlFrame[]

export type BowlLastThrow = {
  playerId: string
  knocked: number
  standingAfter: boolean[]
  pinsBefore?: boolean[]
  aim: number
  power: number
  isStrike: boolean
  isSpare: boolean
  gutter: boolean
  /** Parámetros del lanzamiento 3D (para replay del rival). */
  releasePosition?: number
  releaseVelocity?: number
  releaseAngle?: number
}

export type BowlState = {
  phase: 'playing' | 'finished'
  frameCount: number
  /** Frame actual 0..frameCount-1 */
  frameIndex: number
  turnPlayerId: string | null
  /** Quiénes ya terminaron el frame actual (para turnos por frame) */
  frameDone: Record<string, boolean>
  sheets: Record<string, BowlSheet>
  /** Pinos en pie para el tiro en curso (true = en pie) */
  pins: boolean[]
  /** Índice de tiro dentro del frame del jugador actual (0,1,2) */
  ballIndex: number
  winnerId: string | null
  /** Partidas ganadas (marcador de sesión) */
  scores: Record<string, number>
  lastThrow: BowlLastThrow | null
  lastAction: string | null
}

/** Marcador oficial listo para sockets / HUD (cuadro/tiro 1-based). */
export type BowlScoreSnapshot = {
  scorePorCuadro: (number | null)[]
  scoreTotal: number
  cuadroActual: number
  tiroActual: number
  esFinDePartida: boolean
}

export type BowlPublicState = BowlState & {
  /** Marcador oficial por jugador (sockets). */
  scoreByPlayer?: Record<string, BowlScoreSnapshot>
}

/** Posiciones normalizadas de los 10 pinos (vista desde arriba, bola viene desde z negativo). */
export const PIN_LAYOUT: { x: number; z: number }[] = [
  { x: 0, z: 0 },
  { x: -0.17, z: 0.2 },
  { x: 0.17, z: 0.2 },
  { x: -0.34, z: 0.4 },
  { x: 0, z: 0.4 },
  { x: 0.34, z: 0.4 },
  { x: -0.51, z: 0.6 },
  { x: -0.17, z: 0.6 },
  { x: 0.17, z: 0.6 },
  { x: 0.51, z: 0.6 },
]

export function fullPins(): boolean[] {
  return Array.from({ length: BOWL_PINS }, () => true)
}

export function emptySheet(frames = BOWL_FRAMES): BowlSheet {
  return Array.from({ length: frames }, () => ({ throws: [] }))
}

export function standingCount(pins: boolean[]): number {
  return pins.reduce((n, up) => n + (up ? 1 : 0), 0)
}

/**
 * Simula un tiro. aim ∈ [-1,1], power ∈ [0.25,1], hook ∈ [-1,1] (efecto).
 * Determinista salvo un poco de “ruido” derivado de los inputs (sin Math.random del cliente).
 */
export function resolveBowlThrow(
  pins: boolean[],
  aim: number,
  power: number,
  hook = 0,
): { nextPins: boolean[]; knocked: number; gutter: boolean } {
  const a = clamp(aim, -1, 1)
  const p = clamp(power, 0.25, 1)
  const h = clamp(hook, -1, 1)

  // Semilla estable a partir de la jugada (mismo resultado en server)
  let seed =
    Math.floor((a + 2) * 1000) * 73856093 ^
    Math.floor(p * 1000) * 19349663 ^
    Math.floor((h + 2) * 1000) * 83492791 ^
    pins.map((up, i) => (up ? 1 << i : 0)).reduce((x, y) => x | y, 0)
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 0x100000000
  }

  const next = [...pins]
  const before = standingCount(pins)

  // Canal (gutter): fuera de la pista → 0 pinos
  // La pista útil es aprox. |aim| < 0.72; con hook puede salvarse o caerse
  const entryX = a * 0.95
  const endX = a * 0.42 + h * 0.38
  const gutter = Math.abs(entryX) > 0.78 || Math.abs(endX) > 0.85
  if (gutter) {
    return { nextPins: next, knocked: 0, gutter: true }
  }

  const hitR = 0.1 + p * 0.09
  const steps = 36
  for (let s = 0; s <= steps; s++) {
    const t = s / steps
    const z = -0.9 + t * 1.7
    const x = a * 0.4 + h * 0.32 * t * t + Math.sin(t * Math.PI) * h * 0.05
    for (let i = 0; i < BOWL_PINS; i++) {
      if (!next[i]) continue
      const pin = PIN_LAYOUT[i]!
      const dist = Math.hypot(x - pin.x, z - pin.z)
      if (dist < hitR) {
        const edge = (hitR - dist) / hitR
        if (edge + p * 0.55 + rand() * 0.22 > 0.52) next[i] = false
      }
    }
  }

  // Reacción en cadena
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < BOWL_PINS; i++) {
      if (next[i]) continue
      const aPin = PIN_LAYOUT[i]!
      for (let j = 0; j < BOWL_PINS; j++) {
        if (!next[j]) continue
        const bPin = PIN_LAYOUT[j]!
        const d = Math.hypot(aPin.x - bPin.x, aPin.z - bPin.z)
        if (d < 0.28 && rand() < 0.22 + p * 0.25) next[j] = false
      }
    }
  }

  const after = standingCount(next)
  return { nextPins: next, knocked: Math.max(0, before - after), gutter: false }
}

export function frameIsStrike(frame: BowlFrame): boolean {
  return frame.throws[0] === 10
}

export function frameIsSpare(frame: BowlFrame): boolean {
  if (frameIsStrike(frame)) return false
  return (frame.throws[0] ?? 0) + (frame.throws[1] ?? 0) === 10
}

/** ¿El 10.º cuadro ya reunió todos los tiros que le corresponden? */
export function tenthFrameComplete(frame: BowlFrame): boolean {
  if (frame.throws.length >= 3) return true
  if (frame.throws.length === 2) {
    return !(frameIsStrike(frame) || frameIsSpare(frame))
  }
  return false
}

/**
 * Puntos de un cuadro (sin acumular). `null` si aún faltan tiros de bonus
 * (strike/spare diferido) o el cuadro no está cerrado.
 */
export function frameRawScore(sheet: BowlSheet, frameIndex: number): number | null {
  const frame = sheet[frameIndex]
  if (!frame || frame.throws.length === 0) return null
  const isLast = frameIndex >= sheet.length - 1

  if (isLast) {
    if (!tenthFrameComplete(frame)) return null
    return frame.throws.reduce((a, b) => a + b, 0)
  }

  if (frameIsStrike(frame)) {
    const bonus = nextBallsExact(sheet, frameIndex, 2)
    if (bonus == null) return null
    return 10 + bonus
  }

  if (frame.throws.length < 2) return null

  if (frameIsSpare(frame)) {
    const bonus = nextBallsExact(sheet, frameIndex, 1)
    if (bonus == null) return null
    return 10 + bonus
  }

  return (frame.throws[0] ?? 0) + (frame.throws[1] ?? 0)
}

/** Puntuación total oficial: solo suma cuadros ya cerrados (con bonus resuelto). */
export function scoreSheet(sheet: BowlSheet): number {
  let total = 0
  for (let i = 0; i < sheet.length; i++) {
    const raw = frameRawScore(sheet, i)
    if (raw == null) break
    total += raw
  }
  return total
}

export function getBowlScoreSnapshot(
  sheet: BowlSheet,
  opts: {
    frameIndex: number
    ballIndex: number
    phase: 'playing' | 'finished'
  },
): BowlScoreSnapshot {
  const scorePorCuadro: (number | null)[] = Array.from({ length: sheet.length }, () => null)
  let running = 0
  let scoreTotal = 0
  for (let i = 0; i < sheet.length; i++) {
    const raw = frameRawScore(sheet, i)
    if (raw == null) break
    running += raw
    scorePorCuadro[i] = running
    scoreTotal = running
  }

  const frame = sheet[opts.frameIndex]
  const throwsInFrame = frame?.throws.length ?? 0

  return {
    scorePorCuadro,
    scoreTotal,
    cuadroActual: Math.min(sheet.length, Math.max(1, opts.frameIndex + 1)),
    tiroActual:
      opts.phase === 'finished'
        ? Math.max(1, throwsInFrame || 1)
        : Math.min(3, throwsInFrame + 1),
    esFinDePartida: opts.phase === 'finished',
  }
}

/** Devuelve la suma de exactamente `need` tiros siguientes, o null si faltan. */
function nextBallsExact(sheet: BowlSheet, frameIndex: number, need: number): number | null {
  const vals: number[] = []
  for (let i = frameIndex + 1; i < sheet.length && vals.length < need; i++) {
    for (const t of sheet[i]!.throws) {
      vals.push(t)
      if (vals.length >= need) break
    }
  }
  if (vals.length < need) return null
  return vals.slice(0, need).reduce((a, b) => a + b, 0)
}

/** Marcadores por frame para UI (X, /, número, o vacío). */
export function frameMarks(frame: BowlFrame, isLast: boolean): [string, string, string?] {
  const t0 = frame.throws[0]
  const t1 = frame.throws[1]
  const t2 = frame.throws[2]
  if (t0 == null) return ['', '']
  if (!isLast) {
    if (t0 === 10) return ['', 'X']
    const a = String(t0 === 0 ? '-' : t0)
    if (t1 == null) return [a, '']
    if (t0 + t1 === 10) return [a, '/']
    return [a, t1 === 0 ? '-' : String(t1)]
  }
  // décimo (o último) frame
  const m0 = t0 === 10 ? 'X' : t0 === 0 ? '-' : String(t0)
  let m1 = ''
  if (t1 != null) {
    if (t0 === 10) m1 = t1 === 10 ? 'X' : t1 === 0 ? '-' : String(t1)
    else if (t0 + t1 === 10) m1 = '/'
    else m1 = t1 === 0 ? '-' : String(t1)
  }
  let m2: string | undefined
  if (t2 != null) {
    m2 = t2 === 10 ? 'X' : t2 === 0 ? '-' : String(t2)
  } else if (t0 === 10 || (t1 != null && t0 + t1 === 10)) {
    m2 = ''
  }
  return m2 !== undefined ? [m0, m1, m2] : [m0, m1]
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v))
}
