import type { PlayerInfo } from '../src/types'
import {
  applyEmpChange as logicChange,
  applyEmpPass as logicPass,
  applyEmpPlay as logicPlay,
  applyEmpRespond as logicRespond,
  applyEmpTakePackage as logicTake,
  applyEmpTrimHand as logicTrim,
  emptyEmpaquetados as logicEmpty,
  publicEmpaquetados as logicPublic,
  rematchEmpaquetados as logicRematch,
  type EmpPlayOptions,
  type EmpPublicState,
  type EmpResponse,
  type EmpState,
} from '../src/games/empaquetadosLogic'

export {
  beginEmpTurnDelivery,
  cardDef,
  EMP_ACTION_IDS,
  EMP_GOAL_COINS,
  EMP_HAND_SIZE,
  EMP_MARKET_SIZE,
  EMP_PACKAGE_IDS,
  EMPAQUETADOS_CARDS,
  empPlayableCardIds,
  shuffle,
  validateEmpState,
} from '../src/games/empaquetadosLogic'

export type {
  EmpCardDef,
  EmpCardKind,
  EmpEffectId,
  EmpHandTrim,
  EmpHistoryEntry,
  EmpMarketTake,
  EmpPendingResolution,
  EmpPhase,
  EmpPlayOptions,
  EmpPublicPlayer,
  EmpPublicState,
  EmpPublicWindow,
  EmpResponse,
  EmpState,
} from '../src/games/empaquetadosLogic'

/** Guarda el nombre visible del actor para los mensajes del historial. */
function rememberName(state: EmpState, playerId: string, actorName?: string) {
  const name = actorName?.trim()
  if (name) state.names[playerId] = name
}

export function emptyEmpaquetados(players: PlayerInfo[]): EmpState {
  return logicEmpty(players)
}

export function rematchEmpaquetados(state: EmpState, players: PlayerInfo[]): EmpState {
  return logicRematch(state, players)
}

/** Snapshot filtrado: solo la mano del espectador; nunca manos rivales ni orden de mazos. */
export function publicEmpaquetados(
  state: EmpState,
  viewerId: string,
  players?: { id: string; name: string; color: string; connected?: boolean }[],
): EmpPublicState {
  return logicPublic(state, viewerId, players)
}

export function applyEmpTakePackage(
  state: EmpState,
  playerId: string,
  packageId: string,
  actorName?: string,
): boolean {
  rememberName(state, playerId, actorName)
  return logicTake(state, playerId, packageId)
}

export function applyEmpPlay(
  state: EmpState,
  playerId: string,
  cardId: string,
  opts: EmpPlayOptions = {},
  actorName?: string,
): boolean {
  rememberName(state, playerId, actorName)
  return logicPlay(state, playerId, cardId, opts)
}

export function applyEmpChange(
  state: EmpState,
  playerId: string,
  cardId: string,
  actorName?: string,
): boolean {
  rememberName(state, playerId, actorName)
  return logicChange(state, playerId, cardId)
}

export function applyEmpPass(state: EmpState, playerId: string, actorName?: string): boolean {
  rememberName(state, playerId, actorName)
  return logicPass(state, playerId)
}

export function applyEmpRespond(
  state: EmpState,
  playerId: string,
  windowId: string,
  response: EmpResponse,
  cardId?: string,
  actorName?: string,
): boolean {
  rememberName(state, playerId, actorName)
  return logicRespond(state, playerId, windowId, response, cardId)
}

export function applyEmpTrimHand(
  state: EmpState,
  playerId: string,
  cardIds: string[],
  actorName?: string,
): boolean {
  rememberName(state, playerId, actorName)
  return logicTrim(state, playerId, cardIds)
}
