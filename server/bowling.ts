import type { PlayerInfo } from '../src/types'
import {
  BOWL_FRAMES,
  emptySheet,
  frameIsSpare,
  frameIsStrike,
  fullPins,
  getBowlScoreSnapshot,
  resolveBowlThrow,
  scoreSheet,
  standingCount,
  tenthFrameComplete,
  type BowlSheet,
  type BowlState,
} from '../src/games/bowlingLogic'

function otherId(state: BowlState, playerId: string): string | null {
  return Object.keys(state.sheets).find((id) => id !== playerId) ?? null
}

function deal(players: PlayerInfo[], scores: Record<string, number>): BowlState {
  const sheets: Record<string, BowlSheet> = {}
  const frameDone: Record<string, boolean> = {}
  for (const p of players) {
    sheets[p.id] = emptySheet(BOWL_FRAMES)
    frameDone[p.id] = false
  }
  const first =
    players.length > 0 ? players[Math.floor(Math.random() * players.length)]!.id : null
  return {
    phase: players.length >= 2 ? 'playing' : 'playing',
    frameCount: BOWL_FRAMES,
    frameIndex: 0,
    turnPlayerId: first,
    frameDone,
    sheets,
    pins: fullPins(),
    ballIndex: 0,
    winnerId: null,
    scores: { ...scores },
    lastThrow: null,
    lastAction: players.length >= 2 ? 'Desliza hacia los pinos. ¡A bolichear!' : null,
  }
}

export function emptyBowling(players: PlayerInfo[]): BowlState {
  const scores: Record<string, number> = {}
  for (const p of players) scores[p.id] = 0
  return deal(players, scores)
}

export function rematchBowling(state: BowlState, players: PlayerInfo[]): BowlState {
  return deal(players, { ...state.scores })
}

export function publicBowling(state: BowlState): BowlState & {
  scoreByPlayer: Record<string, ReturnType<typeof getBowlScoreSnapshot>>
} {
  const scoreByPlayer: Record<string, ReturnType<typeof getBowlScoreSnapshot>> = {}
  for (const [id, sheet] of Object.entries(state.sheets)) {
    const isTurn = state.turnPlayerId === id
    scoreByPlayer[id] = getBowlScoreSnapshot(sheet, {
      frameIndex: state.frameIndex,
      ballIndex: isTurn ? state.ballIndex : 0,
      phase: state.phase,
    })
  }
  return {
    ...state,
    pins: [...state.pins],
    frameDone: { ...state.frameDone },
    scores: { ...state.scores },
    sheets: Object.fromEntries(
      Object.entries(state.sheets).map(([id, sheet]) => [
        id,
        sheet.map((f) => ({ throws: [...f.throws] })),
      ]),
    ),
    lastThrow: state.lastThrow
      ? {
          ...state.lastThrow,
          standingAfter: [...state.lastThrow.standingAfter],
          pinsBefore: state.lastThrow.pinsBefore ? [...state.lastThrow.pinsBefore] : undefined,
        }
      : null,
    scoreByPlayer,
  }
}

function resetPins(state: BowlState) {
  state.pins = fullPins()
  state.ballIndex = 0
}

function finishPlayerFrame(state: BowlState, playerId: string) {
  state.frameDone[playerId] = true
  const opp = otherId(state, playerId)
  if (opp && !state.frameDone[opp]) {
    state.turnPlayerId = opp
    resetPins(state)
    state.lastAction = 'Frame listo. Turno del rival.'
    return
  }
  // Ambos terminaron el frame
  if (state.frameIndex >= state.frameCount - 1) {
    finishGame(state)
    return
  }
  state.frameIndex += 1
  for (const id of Object.keys(state.frameDone)) state.frameDone[id] = false
  // Empieza el que no tiró último (o el rival)
  state.turnPlayerId = opp ?? playerId
  resetPins(state)
  state.lastAction = `Frame ${state.frameIndex + 1} de ${state.frameCount}`
}

function finishGame(state: BowlState) {
  state.phase = 'finished'
  const ids = Object.keys(state.sheets)
  if (ids.length < 2) {
    state.winnerId = ids[0] ?? null
    return
  }
  const a = ids[0]!
  const b = ids[1]!
  const sa = scoreSheet(state.sheets[a]!)
  const sb = scoreSheet(state.sheets[b]!)
  if (sa === sb) {
    state.winnerId = null
    state.lastAction = `Empate a ${sa} puntos.`
  } else {
    state.winnerId = sa > sb ? a : b
    state.scores[state.winnerId] = (state.scores[state.winnerId] ?? 0) + 1
    state.lastAction = `Final: ${sa}–${sb}.`
  }
}

function isLastFrame(state: BowlState) {
  return state.frameIndex >= state.frameCount - 1
}

function playerFrameComplete(state: BowlState, playerId: string): boolean {
  const frame = state.sheets[playerId]![state.frameIndex]!
  if (!isLastFrame(state)) {
    if (frameIsStrike(frame)) return true
    return frame.throws.length >= 2
  }
  // Cuadro 10: 3.er tiro solo con strike o spare
  return tenthFrameComplete(frame)
}

export type BowlThrowPayload = {
  aim: number
  power: number
  hook?: number
  /** Resultado de la física 3D en el cliente (preferido). */
  knocked?: number
  standingAfter?: boolean[]
  gutter?: boolean
  releasePosition?: number
  releaseVelocity?: number
  releaseAngle?: number
}

export function applyBowlThrow(
  state: BowlState,
  playerId: string,
  payload: BowlThrowPayload,
): boolean {
  if (state.phase !== 'playing' || state.turnPlayerId !== playerId) return false
  if (state.frameDone[playerId]) return false

  const aim = payload.aim
  const power = payload.power
  const hook = payload.hook ?? 0
  const pinsBefore = [...state.pins]
  const before = standingCount(pinsBefore)

  let nextPins: boolean[]
  let knocked: number
  let gutter: boolean

  if (
    typeof payload.knocked === 'number' &&
    Array.isArray(payload.standingAfter) &&
    payload.standingAfter.length === 10
  ) {
    knocked = Math.max(0, Math.min(before, Math.floor(payload.knocked)))
    nextPins = payload.standingAfter.map((up, i) => Boolean(up) && Boolean(pinsBefore[i]))
    // Coherencia: pinos derribados no pueden "revivir"
    const afterCount = standingCount(nextPins)
    const derivedKnocked = Math.max(0, before - afterCount)
    knocked = Math.min(knocked, derivedKnocked)
    // Ajustar standingAfter si el cliente mintió knocked
    if (knocked !== derivedKnocked) {
      // confiar en la máscara visual del cliente si es válida
      knocked = derivedKnocked
    }
    gutter = Boolean(payload.gutter)
  } else {
    const sim = resolveBowlThrow(state.pins, aim, power, hook)
    nextPins = sim.nextPins
    knocked = sim.knocked
    gutter = sim.gutter
  }

  const frame = state.sheets[playerId]![state.frameIndex]!
  frame.throws.push(knocked)
  state.pins = nextPins
  state.ballIndex += 1

  const cleared = standingCount(nextPins) === 0
  const strike = frame.throws.length === 1 && knocked === 10
  const spare =
    frame.throws.length === 2 &&
    (frame.throws[0] ?? 0) + (frame.throws[1] ?? 0) === 10

  state.lastThrow = {
    playerId,
    knocked,
    standingAfter: [...nextPins],
    pinsBefore,
    aim,
    power,
    isStrike: strike,
    isSpare: spare && !strike,
    gutter,
    releasePosition: Number(payload.releasePosition) || 0,
    releaseVelocity: Number(payload.releaseVelocity) || 0,
    releaseAngle: Number(payload.releaseAngle) || 0,
  }

  if (strike) state.lastAction = '¡Strike!'
  else if (spare) state.lastAction = '¡Spare!'
  else if (gutter) state.lastAction = '¡A la canaleta!'
  else if (knocked === 0) state.lastAction = 'Ningún pino…'
  else state.lastAction = `Derribó ${knocked} pino${knocked === 1 ? '' : 's'}`

  if (playerFrameComplete(state, playerId)) {
    finishPlayerFrame(state, playerId)
  } else if (cleared && isLastFrame(state)) {
    // En el último frame tras limpiar, se levantan pinos de nuevo para el bonus
    state.pins = fullPins()
  }

  return true
}
