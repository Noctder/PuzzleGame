import type { PlayerInfo } from '../src/types'
import {
  applyAqAnswer,
  applyAqAsk,
  applyAqFlip,
  applyAqGuess,
  applyAqPick,
  emptyAdivina,
  publicAdivina,
  rematchAdivina,
  type AqPublicState,
  type AqState,
} from '../src/games/adivinaLogic'

export type { AqPublicState, AqState }

export { emptyAdivina, publicAdivina, rematchAdivina }

export function applyAdivinaPick(
  state: AqState,
  players: PlayerInfo[],
  playerId: string,
  characterId: string,
): boolean {
  return applyAqPick(state, players, playerId, characterId)
}

export function applyAdivinaFlip(
  state: AqState,
  playerId: string,
  characterId: string,
  faceUp?: boolean,
): boolean {
  return applyAqFlip(state, playerId, characterId, faceUp)
}

export function applyAdivinaAsk(
  state: AqState,
  players: PlayerInfo[],
  playerId: string,
  questionId?: string,
  customText?: string,
): boolean {
  return applyAqAsk(state, players, playerId, questionId, customText)
}

export function applyAdivinaAnswer(
  state: AqState,
  players: PlayerInfo[],
  playerId: string,
  answer: boolean,
): boolean {
  return applyAqAnswer(state, players, playerId, answer)
}

export function applyAdivinaGuess(
  state: AqState,
  players: PlayerInfo[],
  playerId: string,
  characterId: string,
): boolean {
  return applyAqGuess(state, players, playerId, characterId)
}
