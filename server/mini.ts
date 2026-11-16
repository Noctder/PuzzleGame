import type { PlayerInfo } from '../src/types'
import type {
  BnCell,
  BnPublicState,
  BnShipDef,
  BnShotResult,
  BnState,
  C4Cell,
  C4State,
  MiniKind,
  MiniRoomSnapshot,
  WyrState,
} from '../src/games/minitypes'
import { WYR_QUESTIONS } from '../src/games/wyrQuestions'

import type { UnoState } from '../src/games/unoLogic'
import type { EpiState } from '../src/games/epidemiaLogic'
import type { BowlState } from '../src/games/bowlingLogic'
import type { AhMode, AhState } from '../src/games/ahorcadoLogic'
import type { AqState } from '../src/games/adivinaLogic'
import type { EmpState } from '../src/games/empaquetadosLogic'
import { emptyUno, publicUno } from './uno'
import { emptyEpidemia, publicEpidemia } from './epidemia'
import { emptyBowling, publicBowling } from './bowling'
import { emptyAhorcado, publicAhorcado } from './ahorcado'
import { emptyAdivina, publicAdivina } from './adivina'
import { emptyEmpaquetados, publicEmpaquetados } from './empaquetados'

export type MiniRoom = Omit<
  MiniRoomSnapshot,
  'bn' | 'uno' | 'epi' | 'bowl' | 'ah' | 'aq' | 'empaquetados' | 'waitingRejoin'
> & {
  sockets: Map<string, string>
  /** Estado completo de batalla naval (con flotas ocultas) */
  bnFull?: BnState
  /** Estado completo de ¡Uno! (manos ocultas) */
  unoFull?: UnoState
  /** Estado completo de ¡Epidemia! (manos ocultas) */
  epiFull?: EpiState
  /** Boliche */
  bowlFull?: BowlState
  /** Ahorcado: la palabra secreta vive aquí */
  ahFull?: AhState
  /** Adivina quién: secretos ocultos */
  aqFull?: AqState
  /** Empaquetados: manos y mazos ocultos */
  empaquetadosFull?: EmpState
  /**
   * Asiento de una partida ya empezada: el jugador salió (o se fue a otra sala)
   * pero el estado se conserva para que vuelva el mismo id.
   */
  vacantSeat?: { playerId: string; name: string; color: string } | null
}

export const C4_COLS = 7
export const C4_ROWS = 6
export const BN_SIZE = 8
export const BN_FLEET_LENGTHS = [4, 3, 3, 2] as const

export function emptyConnect4(players: PlayerInfo[]): C4State {
  const marks: Record<string, 'R' | 'Y'> = {}
  const scores: Record<string, number> = {}
  if (players[0]) {
    marks[players[0].id] = 'R'
    scores[players[0].id] = 0
  }
  if (players[1]) {
    marks[players[1].id] = 'Y'
    scores[players[1].id] = 0
  }
  // Al azar quién empieza (R o Y), no siempre el anfitrión
  const turn: 'R' | 'Y' = players.length >= 2 && Math.random() < 0.5 ? 'Y' : 'R'
  return {
    board: Array(C4_COLS * C4_ROWS).fill('') as C4Cell[],
    turn,
    marks,
    winner: null,
    scores,
    lastMove: null,
    winningCells: [],
  }
}

function defaultFleet(): BnShipDef[] {
  const ids = ['s4', 's3a', 's3b', 's2']
  return BN_FLEET_LENGTHS.map((length, i) => ({
    id: ids[i],
    length,
    cells: null,
  }))
}

export function emptyBattleship(players: PlayerInfo[]): BnState {
  const scores: Record<string, number> = {}
  const boards: BnState['boards'] = {}
  for (const p of players) {
    scores[p.id] = 0
    boards[p.id] = {
      ships: defaultFleet(),
      shots: {},
      ready: false,
    }
  }
  return {
    phase: 'placing',
    size: BN_SIZE,
    turnPlayerId: players[0]?.id ?? null,
    winnerId: null,
    scores,
    boards,
    lastShot: null,
  }
}

function shuffleWyrOrder(): number[] {
  const order = WYR_QUESTIONS.map((_, i) => i)
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[order[i], order[j]] = [order[j]!, order[i]!]
  }
  return order
}

export function emptyWyr(players: PlayerInfo[]): WyrState {
  const votes: Record<string, 'a' | 'b' | null> = {}
  for (const p of players) votes[p.id] = null
  const questionOrder = shuffleWyrOrder()
  const first = questionOrder[0] ?? 0
  const q = WYR_QUESTIONS[first]!
  return {
    questionIndex: 0,
    question: q,
    questionOrder,
    votes,
    revealed: false,
    revealedAt: null,
    total: WYR_QUESTIONS.length,
    matches: 0,
    answered: 0,
    streak: 0,
    bestStreak: 0,
    history: [],
    phase: 'playing',
  }
}

export function initKindState(
  kind: MiniKind,
  players: PlayerInfo[],
  opts?: { ahMode?: AhMode; ahPrev?: AhState },
) {
  if (kind === 'connect4') {
    return {
      c4: emptyConnect4(players),
      bnFull: undefined,
      unoFull: undefined,
      epiFull: undefined,
      bowlFull: undefined,
      ahFull: undefined,
      aqFull: undefined,
      empaquetadosFull: undefined,
      wyr: undefined,
    }
  }
  if (kind === 'battleship') {
    return {
      bnFull: emptyBattleship(players),
      c4: undefined,
      unoFull: undefined,
      epiFull: undefined,
      bowlFull: undefined,
      ahFull: undefined,
      aqFull: undefined,
      empaquetadosFull: undefined,
      wyr: undefined,
    }
  }
  if (kind === 'uno') {
    return {
      unoFull: emptyUno(players),
      c4: undefined,
      bnFull: undefined,
      epiFull: undefined,
      bowlFull: undefined,
      ahFull: undefined,
      aqFull: undefined,
      empaquetadosFull: undefined,
      wyr: undefined,
    }
  }
  if (kind === 'epidemia') {
    return {
      epiFull: emptyEpidemia(players),
      c4: undefined,
      bnFull: undefined,
      unoFull: undefined,
      bowlFull: undefined,
      ahFull: undefined,
      aqFull: undefined,
      empaquetadosFull: undefined,
      wyr: undefined,
    }
  }
  if (kind === 'bowling') {
    return {
      bowlFull: emptyBowling(players),
      c4: undefined,
      bnFull: undefined,
      unoFull: undefined,
      epiFull: undefined,
      ahFull: undefined,
      aqFull: undefined,
      empaquetadosFull: undefined,
      wyr: undefined,
    }
  }
  if (kind === 'ahorcado') {
    const mode = opts?.ahMode ?? opts?.ahPrev?.mode ?? 'coop'
    return {
      ahFull: emptyAhorcado(players, mode, opts?.ahPrev),
      c4: undefined,
      bnFull: undefined,
      unoFull: undefined,
      epiFull: undefined,
      bowlFull: undefined,
      aqFull: undefined,
      empaquetadosFull: undefined,
      wyr: undefined,
    }
  }
  if (kind === 'adivina') {
    return {
      aqFull: emptyAdivina(players),
      c4: undefined,
      bnFull: undefined,
      unoFull: undefined,
      epiFull: undefined,
      bowlFull: undefined,
      ahFull: undefined,
      empaquetadosFull: undefined,
      wyr: undefined,
    }
  }
  if (kind === 'empaquetados') {
    return {
      empaquetadosFull: emptyEmpaquetados(players),
      c4: undefined,
      bnFull: undefined,
      unoFull: undefined,
      epiFull: undefined,
      bowlFull: undefined,
      ahFull: undefined,
      aqFull: undefined,
      wyr: undefined,
    }
  }
  return {
    wyr: emptyWyr(players),
    bnFull: undefined,
    c4: undefined,
    unoFull: undefined,
    epiFull: undefined,
    bowlFull: undefined,
    ahFull: undefined,
    aqFull: undefined,
    empaquetadosFull: undefined,
  }
}

export function dropConnect4(
  board: C4Cell[],
  col: number,
  mark: 'R' | 'Y',
): number | null {
  if (col < 0 || col >= C4_COLS) return null
  for (let row = C4_ROWS - 1; row >= 0; row--) {
    const i = row * C4_COLS + col
    if (!board[i]) {
      board[i] = mark
      return i
    }
  }
  return null
}

export function checkConnect4Winner(
  board: C4Cell[],
  lastIndex: number,
): { winner: 'R' | 'Y' | 'draw' | null; winningCells: number[] } {
  const mark = board[lastIndex]
  if (!mark) return { winner: null, winningCells: [] }
  const col = lastIndex % C4_COLS
  const row = Math.floor(lastIndex / C4_COLS)

  const dirs: [number, number][] = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ]

  for (const [dr, dc] of dirs) {
    const cells = [lastIndex]
    for (const sign of [1, -1]) {
      for (let step = 1; step < 4; step++) {
        const r = row + dr * sign * step
        const c = col + dc * sign * step
        if (r < 0 || r >= C4_ROWS || c < 0 || c >= C4_COLS) break
        const i = r * C4_COLS + c
        if (board[i] !== mark) break
        cells.push(i)
      }
    }
    if (cells.length >= 4) return { winner: mark, winningCells: cells }
  }

  if (board.every((c) => c)) return { winner: 'draw', winningCells: [] }
  return { winner: null, winningCells: [] }
}

/** Coloca toda la flota al azar sin solapar ni salir del tablero. */
export function randomPlaceFleet(board: BnState['boards'][string], size: number): boolean {
  if (board.ready) return false

  for (let round = 0; round < 40; round++) {
    for (const s of board.ships) s.cells = null
    let ok = true
    for (const ship of board.ships) {
      let placed = false
      for (let attempt = 0; attempt < 250; attempt++) {
        const horizontal = Math.random() < 0.5
        const maxR = horizontal ? size : size - ship.length + 1
        const maxC = horizontal ? size - ship.length + 1 : size
        if (maxR <= 0 || maxC <= 0) break
        const row = Math.floor(Math.random() * maxR)
        const col = Math.floor(Math.random() * maxC)
        if (tryPlaceShip(board, ship.id, row, col, horizontal, size)) {
          placed = true
          break
        }
      }
      if (!placed) {
        ok = false
        break
      }
    }
    if (ok) return true
  }

  for (const s of board.ships) s.cells = null
  return false
}

function cellKey(row: number, col: number) {
  return `${row},${col}`
}

function shipOccupies(ships: BnShipDef[]): Set<string> {
  const set = new Set<string>()
  for (const s of ships) {
    if (!s.cells) continue
    for (const c of s.cells) set.add(cellKey(c.row, c.col))
  }
  return set
}

export function tryPlaceShip(
  board: BnState['boards'][string],
  shipId: string,
  row: number,
  col: number,
  horizontal: boolean,
  size: number,
): boolean {
  if (board.ready) return false
  const ship = board.ships.find((s) => s.id === shipId)
  if (!ship) return false

  const cells: { row: number; col: number }[] = []
  for (let i = 0; i < ship.length; i++) {
    const r = horizontal ? row : row + i
    const c = horizontal ? col + i : col
    if (r < 0 || r >= size || c < 0 || c >= size) return false
    cells.push({ row: r, col: c })
  }

  const occupied = shipOccupies(board.ships.filter((s) => s.id !== shipId))
  for (const cell of cells) {
    if (occupied.has(cellKey(cell.row, cell.col))) return false
  }

  ship.cells = cells
  return true
}

export function unplaceShip(board: BnState['boards'][string], shipId: string): boolean {
  if (board.ready) return false
  const ship = board.ships.find((s) => s.id === shipId)
  if (!ship) return false
  ship.cells = null
  return true
}

export function allShipsPlaced(board: BnState['boards'][string]) {
  return board.ships.every((s) => s.cells && s.cells.length === s.length)
}

function buildGrid(
  size: number,
  ships: BnShipDef[] | null,
  shots: Record<string, 'hit' | 'miss'>,
): BnCell[] {
  const grid: BnCell[] = Array(size * size).fill('')
  if (ships) {
    for (const s of ships) {
      if (!s.cells) continue
      for (const c of s.cells) {
        grid[c.row * size + c.col] = 'ship'
      }
    }
  }
  for (const [key, result] of Object.entries(shots)) {
    const [rs, cs] = key.split(',')
    const r = Number(rs)
    const c = Number(cs)
    const i = r * size + c
    if (result === 'hit') grid[i] = 'hit'
    else grid[i] = 'miss'
  }
  return grid
}

function fireAt(
  target: BnState['boards'][string],
  row: number,
  col: number,
): BnShotResult | null {
  const key = cellKey(row, col)
  if (target.shots[key]) return null

  const occupied = shipOccupies(target.ships)
  if (!occupied.has(key)) {
    target.shots[key] = 'miss'
    return 'miss'
  }

  target.shots[key] = 'hit'
  const hitShip = target.ships.find((s) =>
    s.cells?.some((c) => c.row === row && c.col === col),
  )
  if (hitShip && isShipSunk(hitShip, target.shots)) return 'sunk'
  return 'hit'
}

function isShipSunk(
  ship: BnShipDef,
  shots: Record<string, 'hit' | 'miss'>,
): boolean {
  return Boolean(
    ship.cells &&
      ship.cells.length === ship.length &&
      ship.cells.every((c) => shots[cellKey(c.row, c.col)] === 'hit'),
  )
}

export function allShipsSunk(board: BnState['boards'][string]) {
  return board.ships.every((s) => isShipSunk(s, board.shots))
}

/** Barcos completamente hundidos (para revelarlos al atacante). */
function sunkShipsPublic(board: BnState['boards'][string] | undefined): BnShipDef[] {
  if (!board) return []
  return board.ships
    .filter((s) => isShipSunk(s, board.shots))
    .map((s) => ({ ...s, cells: s.cells ? [...s.cells] : null }))
}

export function applyBnFire(
  state: BnState,
  attackerId: string,
  row: number,
  col: number,
): boolean {
  if (state.phase !== 'battle' || state.turnPlayerId !== attackerId) return false
  if (row < 0 || col < 0 || row >= state.size || col >= state.size) return false

  const defenderId = Object.keys(state.boards).find((id) => id !== attackerId)
  if (!defenderId) return false
  const target = state.boards[defenderId]
  const result = fireAt(target, row, col)
  if (!result) return false

  state.lastShot = { by: attackerId, row, col, result }

  if (allShipsSunk(target)) {
    state.phase = 'finished'
    state.winnerId = attackerId
    state.scores[attackerId] = (state.scores[attackerId] ?? 0) + 1
    return true
  }

  // Tras un toque/hundimiento se mantiene el turno; agua → cambia
  if (result === 'miss') {
    state.turnPlayerId = defenderId
  }
  return true
}

export function publicBattleship(room: MiniRoom, viewerId: string): MiniRoomSnapshot {
  const {
    sockets: _s,
    bnFull,
    unoFull: _u,
    epiFull: _e,
    bowlFull: _o,
    ahFull: _a,
    aqFull: _q,
    empaquetadosFull: _emp,
    vacantSeat: _v,
    ...rest
  } = room
  const full = bnFull
  if (!full) {
    return { ...rest, bn: undefined }
  }

  const me = full.boards[viewerId]
  const opponentId = room.players.map((p) => p.id).find((id) => id !== viewerId)
  const opp = opponentId ? full.boards[opponentId] : undefined

  // Disparos que YO hice al enemigo = shots en el tablero del rival
  const myShotsOnEnemy = opp?.shots ?? {}
  // Disparos que el rival me hizo = shots en MI tablero
  const shotsOnMe = me?.shots ?? {}

  const bn: BnPublicState = {
    phase: full.phase,
    size: full.size,
    turnPlayerId: full.turnPlayerId,
    winnerId: full.winnerId,
    scores: { ...full.scores },
    meReady: me?.ready ?? false,
    opponentReady: opp?.ready ?? false,
    myShips: me ? me.ships.map((s) => ({ ...s, cells: s.cells ? [...s.cells] : null })) : [],
    myGrid: buildGrid(full.size, me?.ships ?? null, shotsOnMe),
    enemyGrid: buildGrid(full.size, null, myShotsOnEnemy),
    enemySunkShips: sunkShipsPublic(opp),
    lastShot: full.lastShot,
  }

  return { ...rest, bn }
}

export function publicWyr(state: WyrState, viewerId?: string): WyrState {
  if (state.revealed || !viewerId) return state
  const votes: WyrState['votes'] = {}
  for (const [playerId, vote] of Object.entries(state.votes)) {
    votes[playerId] = playerId === viewerId ? vote : null
  }
  return { ...state, votes }
}

function annotateMiniPlayers(room: MiniRoom): PlayerInfo[] {
  const online = new Set(room.sockets.values())
  return room.players.map((p) => ({
    ...p,
    connected: online.has(p.id),
  }))
}

/** True si la partida está en pausa por ausencia (no se aceptan jugadas). */
export function miniPausedForRejoin(room: MiniRoom): boolean {
  if (!room.started) return false
  if (room.vacantSeat) return true
  if (room.players.length < 2) return true
  const online = new Set(room.sockets.values())
  return room.players.some((p) => !online.has(p.id))
}

export function publicMini(room: MiniRoom, viewerId?: string): MiniRoomSnapshot {
  const players = annotateMiniPlayers(room)
  const waitingRejoin = miniPausedForRejoin(room)

  let snap: MiniRoomSnapshot
  if (room.kind === 'battleship' && viewerId) {
    snap = publicBattleship(room, viewerId)
  } else if (room.kind === 'uno' && viewerId && room.unoFull) {
    const {
      sockets: _s,
      bnFull: _b,
      unoFull,
      epiFull: _e,
      bowlFull: _o,
      ahFull: _a,
      aqFull: _q,
      empaquetadosFull: _emp,
      vacantSeat: _v,
      ...rest
    } = room
    snap = { ...rest, uno: publicUno(unoFull, viewerId) }
  } else if (room.kind === 'epidemia' && viewerId && room.epiFull) {
    const {
      sockets: _s,
      bnFull: _b,
      unoFull: _u,
      epiFull,
      bowlFull: _o,
      ahFull: _a,
      aqFull: _q,
      empaquetadosFull: _emp,
      vacantSeat: _v,
      ...rest
    } = room
    snap = { ...rest, epi: publicEpidemia(epiFull, viewerId) }
  } else if (room.kind === 'bowling' && room.bowlFull) {
    const {
      sockets: _s,
      bnFull: _b,
      unoFull: _u,
      epiFull: _e,
      bowlFull,
      ahFull: _a,
      aqFull: _q,
      empaquetadosFull: _emp,
      vacantSeat: _v,
      ...rest
    } = room
    snap = { ...rest, bowl: publicBowling(bowlFull) }
  } else if (room.kind === 'ahorcado' && room.ahFull) {
    const {
      sockets: _s,
      bnFull: _b,
      unoFull: _u,
      epiFull: _e,
      bowlFull: _o,
      ahFull,
      aqFull: _q,
      empaquetadosFull: _emp,
      vacantSeat: _v,
      ...rest
    } = room
    snap = { ...rest, ah: publicAhorcado(ahFull, viewerId) }
  } else if (room.kind === 'adivina' && room.aqFull) {
    const {
      sockets: _s,
      bnFull: _b,
      unoFull: _u,
      epiFull: _e,
      bowlFull: _o,
      ahFull: _a,
      aqFull,
      empaquetadosFull: _emp,
      vacantSeat: _v,
      ...rest
    } = room
    snap = { ...rest, aq: publicAdivina(aqFull, viewerId) }
  } else if (room.kind === 'empaquetados' && viewerId && room.empaquetadosFull) {
    const {
      sockets: _s,
      bnFull: _b,
      unoFull: _u,
      epiFull: _e,
      bowlFull: _o,
      ahFull: _a,
      aqFull: _q,
      empaquetadosFull,
      vacantSeat: _v,
      ...rest
    } = room
    snap = {
      ...rest,
      empaquetados: publicEmpaquetados(empaquetadosFull, viewerId, players),
    }
  } else {
    const {
      sockets: _s,
      bnFull: _b,
      unoFull: _u,
      epiFull: _e,
      bowlFull: _o,
      ahFull: _a,
      aqFull: _q,
      empaquetadosFull: _emp,
      vacantSeat: _v,
      ...rest
    } = room
    snap =
      room.kind === 'wyr' && room.wyr
        ? { ...rest, wyr: publicWyr(room.wyr, viewerId) }
        : rest
  }

  return { ...snap, players, waitingRejoin }
}

export function revealWyr(state: WyrState, players: PlayerInfo[]): WyrState {
  const ids = players.map((p) => p.id)
  if (ids.length !== 2) return { ...state, revealed: false, revealedAt: null }
  const v0 = state.votes[ids[0]]
  const v1 = state.votes[ids[1]]
  if (!v0 || !v1 || state.revealed) return state

  const matched = v0 === v1
  const streak = matched ? state.streak + 1 : 0
  const votes: Record<string, 'a' | 'b'> = {
    [ids[0]]: v0,
    [ids[1]]: v1,
  }

  const matches = (state.matches ?? 0) + (matched ? 1 : 0)
  const answered = (state.answered ?? 0) + 1
  const bestStreak = Math.max(state.bestStreak ?? 0, streak)

  return {
    ...state,
    revealed: true,
    revealedAt: Date.now(),
    matches,
    answered,
    streak,
    bestStreak,
    history: [
      ...(state.history ?? []),
      {
        questionId: state.question.id,
        aLabel: state.question.a,
        bLabel: state.question.b,
        votes,
        matched,
      },
    ],
    phase: state.phase ?? 'playing',
  }
}

function isValidWyrOrder(order: unknown): order is number[] {
  if (!Array.isArray(order) || order.length !== WYR_QUESTIONS.length) return false
  const seen = new Set<number>()
  for (const value of order) {
    if (!Number.isInteger(value) || value < 0 || value >= WYR_QUESTIONS.length) return false
    if (seen.has(value)) return false
    seen.add(value)
  }
  return true
}

export function nextWyr(state: WyrState, players: PlayerInfo[]): WyrState {
  if (state.phase === 'finished' || !state.revealed) return state
  // Estados viejos sin marca: normalizar primero, sin avanzar todavía.
  if (!state.revealedAt) return { ...state, revealedAt: Date.now() }
  // Dar tiempo a que ambos dispositivos terminen el conteo/volteo.
  if (Date.now() - state.revealedAt < 3200) return state

  if (state.questionIndex >= state.total - 1) {
    return { ...state, phase: 'finished' }
  }

  const nextIndex = state.questionIndex + 1
  const order = isValidWyrOrder(state.questionOrder) ? state.questionOrder : shuffleWyrOrder()
  const qIndex = order[nextIndex] ?? nextIndex
  const question = WYR_QUESTIONS[qIndex]
  if (!question) return state
  const votes: Record<string, 'a' | 'b' | null> = {}
  for (const p of players) votes[p.id] = null
  return {
    ...state,
    questionIndex: nextIndex,
    questionOrder: order,
    question,
    votes,
    revealed: false,
    revealedAt: null,
    total: WYR_QUESTIONS.length,
  }
}
