import type { PlayerInfo } from '../src/types'
import {
  buildEpiDeck,
  emptyEpiBody,
  EPI_COLORS,
  epiBodyComplete,
  epiCanHitSlot,
  epiCardTitle,
  epiHasColor,
  shuffleEpi,
  type EpiBody,
  type EpiCard,
  type EpiPublicState,
  type EpiState,
} from '../src/games/epidemiaLogic'

function seats(state: EpiState): string[] {
  if (state.seatOrder?.length) return state.seatOrder
  return Object.keys(state.hands)
}

function nextSeat(state: EpiState, fromId: string): string | null {
  const order = seats(state)
  if (order.length === 0) return null
  let idx = order.indexOf(fromId)
  if (idx < 0) idx = 0
  return order[(idx + 1) % order.length] ?? null
}

function resolveTarget(
  state: EpiState,
  playerId: string,
  targetPlayerId: string | undefined,
): string | null {
  const order = seats(state).filter((id) => id !== playerId)
  if (order.length === 0) return null
  if (order.length === 1) return order[0]!
  if (targetPlayerId && order.includes(targetPlayerId)) return targetPlayerId
  return null
}

function deal(players: PlayerInfo[], scores: Record<string, number>): EpiState {
  const deck = shuffleEpi(buildEpiDeck())
  const hands: Record<string, EpiCard[]> = {}
  const bodies: Record<string, EpiBody> = {}
  const seatOrder = players.map((p) => p.id)
  for (const p of players) {
    hands[p.id] = deck.splice(0, 5)
    bodies[p.id] = emptyEpiBody()
  }
  const first =
    players.length > 0
      ? players[Math.floor(Math.random() * players.length)]!.id
      : null
  return {
    phase: 'playing',
    seatOrder,
    hands,
    bodies,
    drawPile: deck,
    discardPile: [],
    turnPlayerId: first,
    winnerId: null,
    scores: { ...scores },
    lastAction:
      players.length >= 3
        ? 'Completa tu cuerpo antes que los demás.'
        : players.length === 2
          ? 'Completa tu cuerpo antes que tu rival.'
          : null,
    lastEvent: null,
    eventSeq: 0,
  }
}

export function emptyEpidemia(players: PlayerInfo[]): EpiState {
  const scores: Record<string, number> = {}
  for (const p of players) scores[p.id] = 0
  if (players.length < 2) {
    const hands: Record<string, EpiCard[]> = {}
    const bodies: Record<string, EpiBody> = {}
    const seatOrder = players.map((p) => p.id)
    for (const p of players) {
      hands[p.id] = []
      bodies[p.id] = emptyEpiBody()
    }
    return {
      phase: 'playing',
      seatOrder,
      hands,
      bodies,
      drawPile: [],
      discardPile: [],
      turnPlayerId: players[0]?.id ?? null,
      winnerId: null,
      scores,
      lastAction: null,
      lastEvent: null,
      eventSeq: 0,
    }
  }
  return deal(players, scores)
}

export function rematchEpidemia(state: EpiState, players: PlayerInfo[]): EpiState {
  return deal(players, { ...state.scores })
}

export function publicEpidemia(state: EpiState, viewerId: string): EpiPublicState {
  const opponents = seats(state)
    .filter((id) => id !== viewerId)
    .map((id) => ({
      id,
      handCount: state.hands[id]?.length ?? 0,
      body: (state.bodies[id] ?? emptyEpiBody()).map((s) => (s ? { ...s } : null)),
    }))
  return {
    phase: state.phase,
    myHand: [...(state.hands[viewerId] ?? [])],
    myBody: (state.bodies[viewerId] ?? emptyEpiBody()).map((s) => (s ? { ...s } : null)),
    opponents,
    drawCount: state.drawPile.length,
    discardTop: state.discardPile[state.discardPile.length - 1] ?? null,
    turnPlayerId: state.turnPlayerId,
    winnerId: state.winnerId,
    scores: { ...state.scores },
    lastAction: state.lastAction,
    lastEvent: state.lastEvent
      ? {
          ...state.lastEvent,
          card: { ...state.lastEvent.card },
          ...(state.lastEvent.discarded
            ? { discarded: state.lastEvent.discarded.map((c) => ({ ...c })) }
            : {}),
        }
      : null,
  }
}

function ensureDraw(state: EpiState) {
  if (state.drawPile.length > 0) return
  if (state.discardPile.length <= 1) return
  const top = state.discardPile[state.discardPile.length - 1]!
  state.drawPile = shuffleEpi(state.discardPile.slice(0, -1))
  state.discardPile = [top]
}

function drawCards(state: EpiState, playerId: string, count: number) {
  const hand = state.hands[playerId]
  if (!hand) return
  for (let i = 0; i < count; i++) {
    ensureDraw(state)
    const card = state.drawPile.shift()
    if (!card) break
    hand.push(card)
  }
}

function finishTurn(
  state: EpiState,
  playerId: string,
  card: EpiCard,
  effect: string,
  targetPlayerId: string | null,
  targetIndex: number | null,
  action: string,
  drawCount = 1,
): boolean {
  state.eventSeq += 1
  state.lastEvent = {
    seq: state.eventSeq,
    playerId,
    card: { ...card },
    targetPlayerId,
    targetIndex,
    effect,
  }
  state.lastAction = action

  if (epiBodyComplete(state.bodies[playerId] ?? emptyEpiBody())) {
    state.phase = 'finished'
    state.winnerId = playerId
    state.scores[playerId] = (state.scores[playerId] ?? 0) + 1
    state.lastAction = '¡Cuerpo completo y sano! Ganó la partida.'
    return true
  }

  drawCards(state, playerId, drawCount)
  const next = nextSeat(state, playerId)
  if (next) state.turnPlayerId = next
  return true
}

function takeCard(state: EpiState, playerId: string, cardId: string): EpiCard | null {
  const hand = state.hands[playerId]
  if (!hand) return null
  const idx = hand.findIndex((c) => c.id === cardId)
  if (idx < 0) return null
  const [card] = hand.splice(idx, 1)
  return card ?? null
}

function validIndex(index: number | undefined): index is number {
  return Number.isInteger(index) && index! >= 0 && index! < 4
}

export function applyEpiPlay(
  state: EpiState,
  playerId: string,
  cardId: string,
  targetPlayerId?: string,
  targetIndex?: number,
  sourceIndex?: number,
): boolean {
  if (state.phase !== 'playing' || state.turnPlayerId !== playerId) return false
  const hand = state.hands[playerId]
  const card = hand?.find((c) => c.id === cardId)
  if (!hand || !card) return false
  const myBody = state.bodies[playerId]
  if (!myBody) return false

  const needsRival =
    card.kind === 'virus' ||
    (card.kind === 'treatment' &&
      (card.treatment === 'steal' ||
        card.treatment === 'swap' ||
        card.treatment === 'glove' ||
        card.treatment === 'negligence' ||
        card.treatment === 'donation'))

  const oppId = needsRival ? resolveTarget(state, playerId, targetPlayerId) : null
  if (needsRival && !oppId) return false
  const oppBody = oppId ? state.bodies[oppId] : null
  if (needsRival && !oppBody) return false

  // Validaciones con copias lógicas antes de mutar
  if (card.kind === 'organ') {
    if (!card.color) return false
    if (card.color !== 'wild' && epiHasColor(myBody, card.color)) return false
    if (card.color === 'wild' && !EPI_COLORS.some((color) => !epiHasColor(myBody, color))) return false
    if (!myBody.some((s) => s === null)) return false
  } else if (card.kind === 'medicine') {
    if (targetPlayerId !== playerId || !validIndex(targetIndex)) return false
    if (!epiCanHitSlot(card, myBody[targetIndex] ?? null, 'mine')) return false
  } else if (card.kind === 'virus') {
    // En 2P el cliente puede omitir target; resolveTarget ya fijó oppId
    if (targetPlayerId && targetPlayerId !== oppId) return false
    if (!validIndex(targetIndex)) return false
    if (!epiCanHitSlot(card, oppBody![targetIndex] ?? null, 'opponent')) return false
  } else if (card.kind === 'treatment') {
    if (targetPlayerId && targetPlayerId !== oppId) return false
    if (card.treatment === 'glove') {
      // sin slot: solo necesita rival resuelto
    } else if (card.treatment === 'negligence') {
      const canTransfer = myBody.some(
        (s) =>
          s?.infected &&
          oppBody!.some((t) => t?.color === s.color && t.shields < 2),
      )
      if (!canTransfer) return false
    } else if (card.treatment === 'donation') {
      if (!myBody.some((s) => s) && !oppBody!.some((s) => s)) return false
    } else if (card.treatment === 'steal') {
      if (!validIndex(targetIndex)) return false
      const slot = oppBody![targetIndex] ?? null
      if (!epiCanHitSlot(card, slot, 'opponent') || !slot) return false
      if (epiHasColor(myBody, slot.color) || !myBody.some((s) => s === null)) return false
    } else if (card.treatment === 'swap') {
      if (!validIndex(targetIndex) || !validIndex(sourceIndex)) return false
      const mine = myBody[sourceIndex] ?? null
      const theirs = oppBody![targetIndex] ?? null
      if (!mine || !theirs || mine.color !== theirs.color) return false
    } else {
      return false
    }
  }

  const played = takeCard(state, playerId, cardId)
  if (!played) return false
  // Un órgano colocado NO va al descarte: sigue activo en el cuerpo.
  // Solo llegará al descarte si después es destruido.
  if (played.kind !== 'organ') state.discardPile.push(played)

  let effect = 'play'
  let action = `Jugó ${epiCardTitle(played)}`
  let eventTarget: string | null = null
  let eventIndex: number | null = null
  let drawCount = 1

  if (played.kind === 'organ' && played.color) {
    const organColor =
      played.color === 'wild'
        ? EPI_COLORS.find((color) => !epiHasColor(myBody, color))
        : played.color
    if (!organColor) return false
    const idx = myBody.findIndex((s) => s === null)
    myBody[idx] = { color: organColor, infected: false, shields: 0 }
    effect = 'organ'
    eventTarget = playerId
    eventIndex = idx
    action =
      played.color === 'wild'
        ? `Superórgano sustituyó el ${epiCardTitle({ ...played, color: organColor })}`
        : `Colocó ${epiCardTitle(played)} en su cuerpo`
  } else if (played.kind === 'medicine' && validIndex(targetIndex)) {
    const slot = myBody[targetIndex]!
    if (slot.infected) {
      slot.infected = false
      effect = 'cure'
      action = `Curó su ${epiCardTitle({ ...played, kind: 'organ', color: slot.color })}`
    } else {
      slot.shields = Math.min(2, slot.shields + 1) as 0 | 1 | 2
      effect = slot.shields >= 2 ? 'immune' : 'shield'
      action = slot.shields >= 2 ? '¡Órgano inmune!' : 'Protegió un órgano con medicina'
    }
    eventTarget = playerId
    eventIndex = targetIndex
  } else if (played.kind === 'virus' && oppId && oppBody && validIndex(targetIndex)) {
    const slot = oppBody[targetIndex]!
    eventTarget = oppId
    eventIndex = targetIndex
    if (slot.infected) {
      state.discardPile.push({
        id: `${played.id}-destroyed-${slot.color}`,
        kind: 'organ',
        color: slot.color,
      })
      oppBody[targetIndex] = null
      effect = 'destroy'
      action = 'Un segundo virus destruyó el órgano rival'
    } else if (slot.shields === 1) {
      slot.shields = 0
      effect = 'shield-break'
      action = 'El virus rompió la protección del órgano rival'
    } else {
      slot.infected = true
      effect = 'infect'
      action = 'Infectó un órgano rival'
    }
  } else if (played.kind === 'treatment' && played.treatment === 'glove' && oppId) {
    const rivalHand = state.hands[oppId] ?? []
    state.discardPile.push(...rivalHand)
    state.hands[oppId] = []
    drawCards(state, oppId, 3)
    effect = 'glove'
    eventTarget = oppId
    action = 'Guante: descartó la mano rival y sacó 3 cartas'
  } else if (played.kind === 'treatment' && played.treatment === 'negligence' && oppId && oppBody) {
    let destroyed = 0
    for (const slot of myBody) {
      if (!slot?.infected) continue
      const tIndex = oppBody.findIndex((s) => s?.color === slot.color)
      if (tIndex < 0) continue
      const target = oppBody[tIndex]!
      if (target.shields >= 2) continue
      slot.infected = false
      if (target.infected) {
        state.discardPile.push({
          id: `${played.id}-destroyed-${target.color}-${destroyed}`,
          kind: 'organ',
          color: target.color,
        })
        oppBody[tIndex] = null
        destroyed += 1
      } else if (target.shields === 1) {
        target.shields = 0
      } else {
        target.infected = true
      }
    }
    effect = 'negligence'
    eventTarget = oppId
    action =
      destroyed > 0
        ? `Negligencia: pasó heridas y destruyó ${destroyed} órgano${destroyed === 1 ? '' : 's'} del rival`
        : 'Negligencia: pasó al rival solo las heridas que pudo recibir'
  } else if (played.kind === 'treatment' && played.treatment === 'donation' && oppId) {
    const myOldBody = state.bodies[playerId]!
    state.bodies[playerId] = state.bodies[oppId]!
    state.bodies[oppId] = myOldBody
    effect = 'donation'
    eventTarget = oppId
    action = 'Donación: intercambió su cuerpo completo con el rival'
  } else if (
    played.kind === 'treatment' &&
    played.treatment === 'steal' &&
    oppId &&
    oppBody &&
    validIndex(targetIndex)
  ) {
    const slot = oppBody[targetIndex]!
    const idx = myBody.findIndex((s) => s === null)
    myBody[idx] = { ...slot }
    oppBody[targetIndex] = null
    effect = 'steal'
    eventTarget = oppId
    eventIndex = targetIndex
    action = 'Robó un órgano sano del rival'
  } else if (
    played.kind === 'treatment' &&
    played.treatment === 'swap' &&
    oppId &&
    oppBody &&
    validIndex(targetIndex) &&
    validIndex(sourceIndex)
  ) {
    const mine = myBody[sourceIndex]!
    const theirs = oppBody[targetIndex]!
    myBody[sourceIndex] = { ...theirs }
    oppBody[targetIndex] = { ...mine }
    effect = 'swap'
    eventTarget = oppId
    eventIndex = targetIndex
    action = 'Trasplante: órganos intercambiados'
  }

  return finishTurn(state, playerId, played, effect, eventTarget, eventIndex, action, drawCount)
}

export function applyEpiDiscard(
  state: EpiState,
  playerId: string,
  cardIds: string | string[],
): boolean {
  if (state.phase !== 'playing' || state.turnPlayerId !== playerId) return false
  const ids = Array.isArray(cardIds) ? cardIds : [cardIds]
  if (ids.length === 0) return false
  const hand = state.hands[playerId]
  if (!hand) return false
  if (!ids.every((id) => hand.some((c) => c.id === id))) return false
  const discarded: EpiCard[] = []
  for (const id of ids) {
    const card = takeCard(state, playerId, id)
    if (card) discarded.push(card)
  }
  if (discarded.length === 0) return false
  state.discardPile.push(...discarded)
  state.eventSeq += 1
  const last = discarded[discarded.length - 1]!
  state.lastEvent = {
    seq: state.eventSeq,
    playerId,
    card: { ...last },
    targetPlayerId: null,
    targetIndex: null,
    effect: 'discard',
    discarded: discarded.map((c) => ({ ...c })),
  }
  state.lastAction =
    discarded.length === 1
      ? `Descartó ${epiCardTitle(last)}`
      : `Descartó ${discarded.length} cartas: ${discarded.map((c) => epiCardTitle(c)).join(', ')}`
  drawCards(state, playerId, Math.max(0, 5 - (state.hands[playerId]?.length ?? 0)))
  const next = nextSeat(state, playerId)
  if (next) state.turnPlayerId = next
  return true
}
