import type { PlayerInfo } from '../src/types'
import {
  buildUnoDeck,
  canPlayUnoCard,
  colorLabel,
  DEFAULT_UNO_RULES,
  isWild,
  needsColorChoice,
  sameInsaneGroup,
  shuffleUno,
  type UnoCard,
  type UnoColor,
  type UnoHouseRules,
  type UnoPublicState,
  type UnoState,
} from '../src/games/unoLogic'

export function emptyUno(
  players: PlayerInfo[],
  rules: UnoHouseRules = DEFAULT_UNO_RULES,
): UnoState {
  const scores: Record<string, number> = {}
  for (const p of players) scores[p.id] = 0
  const seatOrder = players.map((p) => p.id)
  if (players.length < 2) {
    return {
      phase: 'playing',
      hands: Object.fromEntries(players.map((p) => [p.id, []])),
      seatOrder,
      direction: 1,
      drawPile: [],
      discardPile: [],
      currentColor: 'R',
      turnPlayerId: players[0]?.id ?? null,
      winnerId: null,
      scores,
      lastAction: null,
      lastDrawCount: 0,
      lastReshuffled: false,
      rules: { ...rules },
      pendingDraw: 0,
      lastPlayedCards: [],
    }
  }
  return dealNewRound(players, scores, rules)
}

function dealNewRound(
  players: PlayerInfo[],
  scores: Record<string, number>,
  rules: UnoHouseRules,
): UnoState {
  let deck = shuffleUno(buildUnoDeck(rules))
  const hands: Record<string, UnoCard[]> = {}
  for (const p of players) {
    hands[p.id] = deck.splice(0, 7)
  }

  // Primera carta del descarte: no +4 ni intercambio
  let starter: UnoCard | undefined
  while (deck.length) {
    const c = deck.shift()!
    if (c.kind === 'wild4' || c.kind === 'swap') {
      deck.push(c)
      deck = shuffleUno(deck)
      continue
    }
    starter = c
    break
  }
  if (!starter) starter = deck.shift()!

  let currentColor: UnoColor = starter.color ?? 'R'
  if (isWild(starter)) {
    currentColor = COLORS_CYCLE[Math.floor(Math.random() * 4)]!
  }

  const discardPile = [starter]
  const seatOrder = players.map((p) => p.id)
  // Al azar quién empieza la ronda (no siempre el anfitrión)
  const turnPlayerId =
    players.length > 0
      ? players[Math.floor(Math.random() * players.length)]!.id
      : null

  let lastAction = `Empieza con ${cardLabel(starter)}`
  const state: UnoState = {
    phase: 'playing',
    hands,
    seatOrder,
    direction: 1,
    drawPile: deck,
    discardPile,
    currentColor,
    turnPlayerId,
    winnerId: null,
    scores: { ...scores },
    lastAction,
    lastDrawCount: 0,
    lastReshuffled: false,
    rules: { ...rules },
    pendingDraw: 0,
    lastPlayedCards: [],
  }

  if (starter.kind === 'draw2' && turnPlayerId) {
    if (rules.stackPlus) {
      state.pendingDraw = 2
      state.lastAction = `Sale +2 · defensa activa (acumulado 2)`
    } else {
      drawCards(state, turnPlayerId, 2)
      state.turnPlayerId = nextFrom(state, turnPlayerId, 1)
      state.lastAction = `Sale +2: toma 2`
    }
  } else if (starter.kind === 'skip' && turnPlayerId) {
    state.turnPlayerId = nextFrom(state, turnPlayerId, 1)
    state.lastAction = `Sale Salto: empieza el siguiente`
  } else if (starter.kind === 'reverse' && turnPlayerId) {
    if (seatCount(state) === 2) {
      state.turnPlayerId = nextFrom(state, turnPlayerId, 1)
      state.lastAction = `Sale Reversa: empieza el otro`
    } else {
      state.direction = -1
      state.turnPlayerId = nextFrom(state, turnPlayerId, 1)
      state.lastAction = `Sale Reversa: cambia el sentido`
    }
  } else if (isWild(starter)) {
    state.lastAction = `Sale comodín · color ${colorLabel(currentColor)}`
  }

  return state
}

const COLORS_CYCLE: UnoColor[] = ['R', 'B', 'G', 'Y']

function cardLabel(c: UnoCard): string {
  if (c.kind === 'wild') return 'Comodín'
  if (c.kind === 'wild4') return '+4'
  if (c.kind === 'swap') return 'Intercambio'
  if (c.kind === 'draw2') return `+2 ${colorLabel(c.color!)}`
  if (c.kind === 'skip') return `Salto ${colorLabel(c.color!)}`
  if (c.kind === 'reverse') return `Reversa ${colorLabel(c.color!)}`
  return `${colorLabel(c.color!)} ${c.num}`
}

function seatCount(state: UnoState): number {
  return state.seatOrder?.length || Object.keys(state.hands).length
}

function seats(state: UnoState): string[] {
  if (state.seatOrder?.length) return state.seatOrder
  return Object.keys(state.hands)
}

/** Siguiente jugador en la dirección actual (steps=1) o saltando (steps=2). */
function nextFrom(state: UnoState, fromId: string, steps = 1): string | null {
  const order = seats(state)
  if (order.length === 0) return null
  const dir = state.direction ?? 1
  let idx = order.indexOf(fromId)
  if (idx < 0) idx = 0
  const n = order.length
  const nextIdx = (idx + dir * steps + n * 10) % n
  return order[nextIdx] ?? null
}

function otherPlayer(state: UnoState, id: string): string | null {
  return seats(state).find((p) => p !== id) ?? null
}

/** @returns true si se barajó el descarte hacia el mazo */
function ensureDrawPile(state: UnoState): boolean {
  if (state.drawPile.length > 0) return false
  if (state.discardPile.length <= 1) return false
  const top = state.discardPile[state.discardPile.length - 1]!
  const rest = state.discardPile.slice(0, -1)
  state.drawPile = shuffleUno(rest)
  state.discardPile = [top]
  return true
}

function drawCards(state: UnoState, playerId: string, count: number) {
  const hand = state.hands[playerId]
  if (!hand) return
  for (let i = 0; i < count; i++) {
    ensureDrawPile(state)
    const c = state.drawPile.shift()
    if (!c) break
    hand.push(c)
  }
}

export function publicUno(state: UnoState, viewerId: string): UnoPublicState {
  const order = seats(state)
  const opponents = order
    .filter((id) => id !== viewerId)
    .map((id) => ({ id, count: state.hands[id]?.length ?? 0 }))
  const top = state.discardPile[state.discardPile.length - 1] ?? null
  const rules = state.rules ?? DEFAULT_UNO_RULES
  return {
    phase: state.phase,
    myHand: [...(state.hands[viewerId] ?? [])],
    opponentCount: opponents.reduce((sum, o) => sum + o.count, 0),
    opponents,
    topDiscard: top,
    currentColor: state.currentColor,
    drawCount: state.drawPile.length,
    turnPlayerId: state.turnPlayerId,
    winnerId: state.winnerId,
    scores: { ...state.scores },
    lastAction: state.lastAction,
    lastDrawCount: state.lastDrawCount,
    lastReshuffled: state.lastReshuffled,
    rules: { ...rules },
    pendingDraw: state.pendingDraw ?? 0,
    lastPlayedCards: [...(state.lastPlayedCards ?? [])],
    direction: state.direction ?? 1,
  }
}

function finishIfEmpty(state: UnoState, playerId: string, who = 'Alguien'): boolean {
  const hand = state.hands[playerId]
  if (!hand || hand.length > 0) return false
  state.phase = 'finished'
  state.winnerId = playerId
  state.scores[playerId] = (state.scores[playerId] ?? 0) + 1
  state.lastAction = `¡${who} ganó la ronda!`
  return true
}

function actorLabel(name?: string): string {
  const n = name?.trim()
  return n || 'Alguien'
}

function keepTurn(state: UnoState, playerId: string) {
  state.turnPlayerId = playerId
}

function passTurn(state: UnoState, playerId: string) {
  state.turnPlayerId = nextFrom(state, playerId, 1)
}

export function applyUnoDraw(
  state: UnoState,
  playerId: string,
  actorName?: string,
): boolean {
  if (state.phase !== 'playing' || state.turnPlayerId !== playerId) return false
  const hand = state.hands[playerId]
  if (!hand) return false
  const who = actorLabel(actorName)

  // Absorber acumulación de +2/+4
  if (state.pendingDraw > 0) {
    const n = state.pendingDraw
    drawCards(state, playerId, n)
    state.pendingDraw = 0
    state.lastDrawCount = n
    state.lastReshuffled = false
    state.lastPlayedCards = []
    state.lastAction = `${who} recibió +${n} acumulado`
    passTurn(state, playerId)
    return true
  }

  const top = state.discardPile[state.discardPile.length - 1]
  if (!top) return false

  const rules = state.rules ?? DEFAULT_UNO_RULES
  const untilPlayable = Boolean(rules.drawUntilPlayable)
  const maxDraw = untilPlayable ? 120 : 1

  let drawn = 0
  let reshuffled = false

  while (drawn < maxDraw) {
    if (ensureDrawPile(state)) reshuffled = true
    if (state.drawPile.length === 0) break

    const c = state.drawPile.shift()!
    hand.push(c)
    drawn++

    if (canPlayUnoCard(c, top, state.currentColor, 0)) {
      let msg =
        drawn === 1
          ? `${who} robó 1 carta jugable`
          : `${who} robó ${drawn} hasta encontrar una jugable`
      if (reshuffled) msg += ' · mazo barajado'
      state.lastAction = msg
      state.lastDrawCount = drawn
      state.lastReshuffled = reshuffled
      state.lastPlayedCards = []
      // Oficial: si la carta robada sirve, puedes jugarla (sigues en turno).
      keepTurn(state, playerId)
      return true
    }
  }

  if (drawn === 0) {
    state.lastAction = `${who}: no hay cartas para robar`
    state.lastDrawCount = 0
    state.lastReshuffled = false
    state.lastPlayedCards = []
    return false
  }

  let msg = untilPlayable
    ? `${who} robó ${drawn} (sin jugable)`
    : drawn === 1
      ? `${who} robó 1 carta`
      : `${who} robó ${drawn} cartas`
  if (reshuffled) msg += ' · mazo barajado'
  state.lastAction = msg
  state.lastDrawCount = drawn
  state.lastReshuffled = reshuffled
  state.lastPlayedCards = []
  passTurn(state, playerId)
  return true
}

function validateInsaneChain(cards: UnoCard[]): boolean {
  if (cards.length <= 1) return true
  if (!stateCardsAreNumbers(cards)) return false
  const num = cards[0]!.num
  return cards.every((c) => c.kind === 'num' && c.num === num)
}

function stateCardsAreNumbers(cards: UnoCard[]) {
  return cards.every((c) => c.kind === 'num')
}

export function applyUnoPlay(
  state: UnoState,
  playerId: string,
  cardIds: string[],
  chosenColor?: UnoColor,
  actorName?: string,
  /** Objetivo del intercambio (obligatorio con 3+ jugadores si swapHands) */
  targetPlayerId?: string,
  /** false = solo elige color (como comodín); true/omitido = cambia manos */
  swapHands = true,
): boolean {
  if (state.phase !== 'playing' || state.turnPlayerId !== playerId) return false
  if (!cardIds.length) return false
  const hand = state.hands[playerId]
  if (!hand) return false
  const who = actorLabel(actorName)

  const cards: UnoCard[] = []
  const used = new Set<string>()
  for (const id of cardIds) {
    if (used.has(id)) return false
    const c = hand.find((x) => x.id === id)
    if (!c) return false
    cards.push(c)
    used.add(id)
  }

  const rules = state.rules ?? DEFAULT_UNO_RULES
  if (!state.rules) state.rules = { ...rules }

  if (cards.length > 1) {
    if (!rules.insane) return false
    if (!validateInsaneChain(cards)) return false
  }

  const top = state.discardPile[state.discardPile.length - 1]
  if (!top) return false

  const first = cards[0]!
  if (!canPlayUnoCard(first, top, state.currentColor, state.pendingDraw)) return false

  // Encadenar solo números del mismo valor (modo insano)
  for (let i = 1; i < cards.length; i++) {
    if (!sameInsaneGroup(cards[0]!, cards[i]!)) return false
  }

  const last = cards[cards.length - 1]!
  if (needsColorChoice(last) && !chosenColor) return false
  // En combo insano no hay comodines
  if (cards.length > 1 && cards.some((c) => needsColorChoice(c))) return false
  // Intercambio de manos a 3+: exigir rival válido antes de mutar
  if (last.kind === 'swap' && swapHands && seatCount(state) > 2) {
    const tid = targetPlayerId?.trim()
    if (!tid || tid === playerId || !state.hands[tid]) return false
  }

  // Quitar de la mano en orden
  for (const c of cards) {
    const idx = hand.findIndex((x) => x.id === c.id)
    if (idx < 0) return false
    hand.splice(idx, 1)
    state.discardPile.push(c)
  }

  state.lastPlayedCards = cards.map((c) => ({ ...c }))
  state.lastDrawCount = 0
  state.lastReshuffled = false

  if (needsColorChoice(last)) {
    state.currentColor = chosenColor!
  } else if (last.color) {
    state.currentColor = last.color
  }

  const nPlayers = seatCount(state)
  const twoPlayer = nPlayers === 2

  // Intercambio: si era la última carta → gana sin efecto (como comodín simple)
  if (last.kind === 'swap') {
    if (finishIfEmpty(state, playerId, who)) {
      state.lastAction = `${who} jugó Intercambio final · ¡Ganó!`
      return true
    }
    if (swapHands) {
      let target: string | null
      if (twoPlayer) {
        target = otherPlayer(state, playerId)
      } else {
        const tid = targetPlayerId?.trim()
        if (!tid || tid === playerId || !state.hands[tid]) return false
        target = tid
      }
      if (target) {
        const myHand = state.hands[playerId]!
        const oppHand = state.hands[target]!
        state.hands[playerId] = oppHand
        state.hands[target] = myHand
        state.lastAction = `${who} intercambió manos · ${colorLabel(state.currentColor)}`
      }
    } else {
      state.lastAction = `${who} jugó Intercambio · solo color · ${colorLabel(state.currentColor)}`
    }
    passTurn(state, playerId)
    return true
  }

  if (finishIfEmpty(state, playerId, who)) {
    if (cards.length > 1) {
      state.lastAction = `${who} jugó combo ×${cards.length} · ¡Ganó!`
    } else {
      state.lastAction = `${who} jugó ${cardLabel(last)} · ¡Ganó!`
    }
    return true
  }

  // Defensa / acumulación +2/+4
  if (last.kind === 'draw2' || last.kind === 'wild4') {
    const add = last.kind === 'draw2' ? 2 : 4
    if (rules.stackPlus) {
      state.pendingDraw += add
      state.lastAction =
        last.kind === 'wild4'
          ? `${who} jugó +4 · acumulado ${state.pendingDraw} · ${colorLabel(state.currentColor)}`
          : `${who} jugó +2 · acumulado ${state.pendingDraw}`
      passTurn(state, playerId)
      return true
    }
    const victim = nextFrom(state, playerId, 1)
    if (victim) drawCards(state, victim, add)
    if (twoPlayer) {
      state.lastAction =
        last.kind === 'wild4'
          ? `${who} jugó +4 · el rival toma 4 · juega otra vez`
          : `${who} jugó +2 · el rival toma 2 · juega otra vez`
      keepTurn(state, playerId)
    } else {
      state.lastAction =
        last.kind === 'wild4'
          ? `${who} jugó +4 · siguiente toma 4`
          : `${who} jugó +2 · siguiente toma 2`
      // La víctima pierde el turno → pasa al de después
      state.turnPlayerId = nextFrom(state, playerId, 2)
    }
    return true
  }

  if (last.kind === 'skip') {
    if (twoPlayer) {
      state.lastAction = `${who} jugó Salto · juega otra vez`
      keepTurn(state, playerId)
    } else {
      state.lastAction = `${who} jugó Salto`
      state.turnPlayerId = nextFrom(state, playerId, 2)
    }
    return true
  }

  if (last.kind === 'reverse') {
    if (twoPlayer) {
      state.lastAction = `${who} jugó Reversa · juega otra vez`
      keepTurn(state, playerId)
    } else {
      state.direction = state.direction === 1 ? -1 : 1
      state.lastAction = `${who} jugó Reversa · cambia el sentido`
      passTurn(state, playerId)
    }
    return true
  }

  if (last.kind === 'wild') {
    state.lastAction = `${who} jugó Comodín · ${colorLabel(state.currentColor)}`
    passTurn(state, playerId)
    return true
  }

  if (cards.length > 1) {
    state.lastAction = `${who} jugó combo ${last.num} ×${cards.length}`
  } else {
    state.lastAction = `${who} jugó ${cardLabel(last)}`
  }
  if (hand.length === 1) state.lastAction += ' · ¡UNO!'
  passTurn(state, playerId)
  return true
}

export function rematchUno(state: UnoState, players: PlayerInfo[]): UnoState {
  return dealNewRound(players, { ...state.scores }, state.rules)
}

/** Cambia reglas extras y reinicia la ronda (conserva marcador). */
export function applyUnoRules(
  state: UnoState,
  players: PlayerInfo[],
  next: UnoHouseRules,
): UnoState {
  return dealNewRound(players, { ...state.scores }, { ...next })
}
