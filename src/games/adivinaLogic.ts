import {
  ADIVINA_CHARACTERS,
  type AdivinaCharacter,
  type AdivinaHair,
} from './adivinaRoster'

export type AqPhase = 'picking' | 'playing' | 'finished'

export type AqQuestion = {
  id: string
  label: string
  /** true si el personaje secreto cumple la pregunta */
  match: (c: AdivinaCharacter) => boolean
}

export type AqLastAnswer = {
  by: string
  questionId: string
  label: string
  answer: boolean
  at: number
}

/** Estado completo en servidor (secretos del rival ocultos al cliente). */
export type AqState = {
  phase: AqPhase
  /** Personaje secreto por jugador (null = aún no eligió) */
  secrets: Record<string, string | null>
  /** Caras alzadas por jugador: characterId → true si sigue visible */
  boards: Record<string, Record<string, boolean>>
  turnPlayerId: string | null
  lastAnswer: AqLastAnswer | null
  winnerId: string | null
  scores: Record<string, number>
  /** Último intento fallido de adivinanza (para feedback) */
  lastGuess: { by: string; characterId: string; hit: boolean } | null
}

export type AqPublicState = {
  phase: AqPhase
  mySecretId: string | null
  opponentReady: boolean
  myBoard: Record<string, boolean>
  /** Cuántas caras tiene alzadas el rival (sin revelar cuáles) */
  opponentUpCount: number
  turnPlayerId: string | null
  lastAnswer: AqLastAnswer | null
  lastGuess: AqState['lastGuess']
  winnerId: string | null
  scores: Record<string, number>
  /** Solo en finished: se revelan ambos secretos */
  secrets: Record<string, string | null> | null
}

export const AQ_QUESTIONS: AqQuestion[] = [
  { id: 'gender-m', label: '¿Es hombre?', match: (c) => c.gender === 'M' },
  { id: 'gender-f', label: '¿Es mujer?', match: (c) => c.gender === 'F' },
  { id: 'hair-bald', label: '¿Está calvo / calva?', match: (c) => c.hair === 'bald' },
  { id: 'hair-black', label: '¿Tiene el pelo negro?', match: (c) => c.hair === 'black' },
  { id: 'hair-brown', label: '¿Tiene el pelo castaño?', match: (c) => c.hair === 'brown' },
  { id: 'hair-blonde', label: '¿Tiene el pelo rubio?', match: (c) => c.hair === 'blonde' },
  { id: 'hair-red', label: '¿Tiene el pelo rojo?', match: (c) => c.hair === 'red' },
  { id: 'hair-white', label: '¿Tiene el pelo blanco / gris?', match: (c) => c.hair === 'white' },
  { id: 'hair-blue', label: '¿Tiene el pelo azul?', match: (c) => c.hair === 'blue' },
  {
    id: 'facial-none',
    label: '¿No tiene barba ni bigote?',
    match: (c) => !c.mustache && !c.beard,
  },
  {
    id: 'facial-mustache',
    label: '¿Tiene bigote? (pelo encima del labio)',
    match: (c) => c.mustache,
  },
  {
    id: 'facial-beard',
    label: '¿Tiene barba? (mentón o mejillas)',
    match: (c) => c.beard,
  },
  { id: 'glasses-yes', label: '¿Usa gafas?', match: (c) => c.glasses },
  {
    id: 'hat-yes',
    label: '¿Lleva algo en la cabeza? (gorra, gorro, turbante…)',
    match: (c) => c.hat,
  },
  { id: 'earrings-yes', label: '¿Tiene aretes?', match: (c) => c.earrings },
  { id: 'freckles-yes', label: '¿Tiene pecas?', match: (c) => c.freckles },
  { id: 'eyepatch-yes', label: '¿Lleva parche en el ojo?', match: (c) => c.eyepatch },
]

const CHAR_BY_ID = new Map(ADIVINA_CHARACTERS.map((c) => [c.id, c]))

export function aqCharacter(id: string | null | undefined): AdivinaCharacter | undefined {
  if (!id) return undefined
  return CHAR_BY_ID.get(id)
}

/** Caras que el jugador debería bajar tras una respuesta sí/no. */
export function aqShouldFlipDown(
  character: AdivinaCharacter,
  questionId: string,
  answer: boolean,
): boolean {
  const q = AQ_QUESTIONS.find((x) => x.id === questionId)
  if (!q) return false
  return q.match(character) !== answer
}

function emptyBoard(): Record<string, boolean> {
  const board: Record<string, boolean> = {}
  for (const c of ADIVINA_CHARACTERS) board[c.id] = true
  return board
}

function scoresFor(
  players: { id: string }[],
  prev?: Record<string, number>,
): Record<string, number> {
  const scores: Record<string, number> = {}
  for (const p of players) scores[p.id] = prev?.[p.id] ?? 0
  return scores
}

export function emptyAdivina(
  players: { id: string }[],
  prev?: Partial<Pick<AqState, 'scores'>>,
): AqState {
  const secrets: Record<string, string | null> = {}
  const boards: Record<string, Record<string, boolean>> = {}
  for (const p of players) {
    secrets[p.id] = null
    boards[p.id] = emptyBoard()
  }
  return {
    phase: 'picking',
    secrets,
    boards,
    turnPlayerId: null,
    lastAnswer: null,
    winnerId: null,
    scores: scoresFor(players, prev?.scores),
    lastGuess: null,
  }
}

export function rematchAdivina(state: AqState, players: { id: string }[]): AqState {
  return emptyAdivina(players, { scores: state.scores })
}

function otherId(players: { id: string }[], playerId: string): string | null {
  return players.find((p) => p.id !== playerId)?.id ?? null
}

function countUp(board: Record<string, boolean> | undefined): number {
  if (!board) return 0
  return Object.values(board).filter(Boolean).length
}

function tryStartPlaying(state: AqState, players: { id: string }[]): void {
  if (state.phase !== 'picking') return
  if (players.length < 2) return
  const ready = players.every((p) => Boolean(state.secrets[p.id]))
  if (!ready) return
  state.phase = 'playing'
  state.turnPlayerId = players[Math.floor(Math.random() * players.length)]!.id
  state.lastAnswer = null
  state.lastGuess = null
}

export function applyAqPick(
  state: AqState,
  players: { id: string }[],
  playerId: string,
  characterId: string,
): boolean {
  if (state.phase !== 'picking') return false
  if (!players.some((p) => p.id === playerId)) return false
  if (state.secrets[playerId]) return false
  if (!CHAR_BY_ID.has(characterId)) return false
  state.secrets[playerId] = characterId
  tryStartPlaying(state, players)
  return true
}

export function applyAqFlip(
  state: AqState,
  playerId: string,
  characterId: string,
  faceUp?: boolean,
): boolean {
  if (state.phase !== 'playing' && state.phase !== 'picking') return false
  const board = state.boards[playerId]
  if (!board || !(characterId in board)) return false
  board[characterId] = faceUp === undefined ? !board[characterId] : faceUp
  return true
}

export function applyAqAsk(
  state: AqState,
  players: { id: string }[],
  playerId: string,
  questionId: string,
): boolean {
  if (state.phase !== 'playing') return false
  if (state.turnPlayerId !== playerId) return false
  const q = AQ_QUESTIONS.find((x) => x.id === questionId)
  if (!q) return false
  const oppId = otherId(players, playerId)
  if (!oppId) return false
  const secret = aqCharacter(state.secrets[oppId])
  if (!secret) return false

  const answer = q.match(secret)
  state.lastAnswer = {
    by: playerId,
    questionId: q.id,
    label: q.label,
    answer,
    at: Date.now(),
  }
  state.lastGuess = null
  state.turnPlayerId = oppId
  return true
}

export function applyAqGuess(
  state: AqState,
  players: { id: string }[],
  playerId: string,
  characterId: string,
): boolean {
  if (state.phase !== 'playing') return false
  if (state.turnPlayerId !== playerId) return false
  if (!CHAR_BY_ID.has(characterId)) return false
  const oppId = otherId(players, playerId)
  if (!oppId) return false
  const secretId = state.secrets[oppId]
  if (!secretId) return false

  const hit = secretId === characterId
  state.lastGuess = { by: playerId, characterId, hit }
  state.lastAnswer = null

  if (hit) {
    state.phase = 'finished'
    state.winnerId = playerId
    state.scores[playerId] = (state.scores[playerId] ?? 0) + 1
    return true
  }

  // Fallo: baja esa cara y pierde el turno (no pierde la partida de golpe)
  const board = state.boards[playerId]
  if (board) board[characterId] = false
  state.turnPlayerId = oppId
  return true
}

export function publicAdivina(state: AqState, viewerId?: string): AqPublicState {
  const myId = viewerId ?? ''
  const myBoard = state.boards[myId] ? { ...state.boards[myId] } : emptyBoard()
  const oppId = Object.keys(state.secrets).find((id) => id !== myId)
  const oppBoard = oppId ? state.boards[oppId] : undefined

  return {
    phase: state.phase,
    mySecretId: state.secrets[myId] ?? null,
    opponentReady: Boolean(oppId && state.secrets[oppId]),
    myBoard,
    opponentUpCount: countUp(oppBoard),
    turnPlayerId: state.turnPlayerId,
    lastAnswer: state.lastAnswer,
    lastGuess: state.lastGuess,
    winnerId: state.winnerId,
    scores: { ...state.scores },
    secrets: state.phase === 'finished' ? { ...state.secrets } : null,
  }
}

/** Helpers de etiquetas (UI) */
export function aqHairLabel(hair: AdivinaHair): string {
  switch (hair) {
    case 'bald':
      return 'Calvo'
    case 'black':
      return 'Negro'
    case 'brown':
      return 'Castaño'
    case 'blonde':
      return 'Rubio'
    case 'red':
      return 'Rojo'
    case 'white':
      return 'Blanco'
    case 'blue':
      return 'Azul'
  }
}

export function aqFacialLabel(c: Pick<AdivinaCharacter, 'mustache' | 'beard'>): string {
  if (c.mustache && c.beard) return 'Bigote y barba'
  if (c.mustache) return 'Bigote'
  if (c.beard) return 'Barba'
  return 'Sin barba ni bigote'
}
