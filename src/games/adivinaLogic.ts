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
  /** Quién respondió (Sí/No) */
  answeredBy: string
  questionId: string
  label: string
  answer: boolean
  at: number
}

/** Pregunta lanzada, esperando Sí/No del rival. */
export type AqPendingQuestion = {
  by: string
  questionId: string
  label: string
  at: number
}

/** Estado completo en servidor (secretos del rival ocultos al cliente). */
export type AqState = {
  phase: AqPhase
  /** Personaje secreto por jugador (null = aún no eligió) */
  secrets: Record<string, string | null>
  /** Caras alzadas por jugador: characterId → true si sigue visible */
  boards: Record<string, Record<string, boolean>>
  /** Orden visual barajado del tablero de cada jugador (ids) */
  boardOrder: Record<string, string[]>
  turnPlayerId: string | null
  pendingQuestion: AqPendingQuestion | null
  lastAnswer: AqLastAnswer | null
  /** Historial reciente de preguntas respondidas (más reciente al final) */
  history: AqLastAnswer[]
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
  /** Orden de tu tablero (barajado al crear la sala) */
  myBoardOrder: string[]
  /** Cuántas caras tiene alzadas el rival (sin revelar cuáles) */
  opponentUpCount: number
  /**
   * Tablero misterio del rival: true = alzada, false = bajada.
   * Orden barajado sin ids → no se sabe qué personaje es cada casilla.
   */
  opponentMystery: boolean[]
  turnPlayerId: string | null
  pendingQuestion: AqPendingQuestion | null
  lastAnswer: AqLastAnswer | null
  history: AqLastAnswer[]
  lastGuess: AqState['lastGuess']
  winnerId: string | null
  scores: Record<string, number>
  /** Solo en finished: se revelan ambos secretos */
  secrets: Record<string, string | null> | null
}

const AQ_HISTORY_MAX = 16

/**
 * Preguntas de rasgos equilibrados (evitan spoilers de 1–2 caras:
 * parche, pelo azul, pecas).
 */
export const AQ_QUESTIONS: AqQuestion[] = [
  { id: 'gender-m', label: '¿Es hombre?', match: (c) => c.gender === 'M' },
  { id: 'gender-f', label: '¿Es mujer?', match: (c) => c.gender === 'F' },
  { id: 'hair-bald', label: '¿Está calvo / calva?', match: (c) => c.hair === 'bald' },
  { id: 'hair-black', label: '¿Tiene el pelo negro?', match: (c) => c.hair === 'black' },
  { id: 'hair-brown', label: '¿Tiene el pelo castaño?', match: (c) => c.hair === 'brown' },
  { id: 'hair-blonde', label: '¿Tiene el pelo rubio?', match: (c) => c.hair === 'blonde' },
  { id: 'hair-red', label: '¿Tiene el pelo rojo?', match: (c) => c.hair === 'red' },
  { id: 'hair-white', label: '¿Tiene el pelo blanco / gris?', match: (c) => c.hair === 'white' },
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
]

const CHAR_BY_ID = new Map(ADIVINA_CHARACTERS.map((c) => [c.id, c]))

export function aqCharacter(id: string | null | undefined): AdivinaCharacter | undefined {
  if (!id) return undefined
  return CHAR_BY_ID.get(id)
}

/** Caras que no encajan con una respuesta sí/no (ayuda opcional; la UI ya no auto-sugiere). */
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

function defaultOrder(): string[] {
  return ADIVINA_CHARACTERS.map((c) => c.id)
}

function shuffleOrder(rng = Math.random): string[] {
  const ids = defaultOrder()
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[ids[i], ids[j]] = [ids[j]!, ids[i]!]
  }
  return ids
}

function scoresFor(
  players: { id: string }[],
  prev?: Record<string, number>,
): Record<string, number> {
  const scores: Record<string, number> = {}
  for (const p of players) scores[p.id] = prev?.[p.id] ?? 0
  return scores
}

function pushHistory(state: AqState, entry: AqLastAnswer) {
  state.history = [...state.history, entry].slice(-AQ_HISTORY_MAX)
}

export function emptyAdivina(
  players: { id: string }[],
  prev?: Partial<Pick<AqState, 'scores'>>,
): AqState {
  const secrets: Record<string, string | null> = {}
  const boards: Record<string, Record<string, boolean>> = {}
  const boardOrder: Record<string, string[]> = {}
  for (const p of players) {
    secrets[p.id] = null
    boards[p.id] = emptyBoard()
    boardOrder[p.id] = shuffleOrder()
  }
  return {
    phase: 'picking',
    secrets,
    boards,
    boardOrder,
    turnPlayerId: null,
    pendingQuestion: null,
    lastAnswer: null,
    history: [],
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
  state.pendingQuestion = null
  state.lastAnswer = null
  state.lastGuess = null
  state.history = []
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

const AQ_CUSTOM_MAX = 80

/** Normaliza una pregunta escrita a mano (Sí/No). */
export function aqSanitizeCustomQuestion(raw: string): string | null {
  let cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, AQ_CUSTOM_MAX)
  if (cleaned.length < 2) return null
  cleaned = cleaned.replace(/^[¿?\s]+/, '').replace(/[¿?\s]+$/, '')
  if (cleaned.length < 2) return null
  return `¿${cleaned}?`.slice(0, AQ_CUSTOM_MAX)
}

/** Lanza una pregunta: el rival debe responder Sí/No (no auto-evalúa el secreto). */
export function applyAqAsk(
  state: AqState,
  players: { id: string }[],
  playerId: string,
  questionId?: string,
  customText?: string,
): boolean {
  if (state.phase !== 'playing') return false
  if (state.turnPlayerId !== playerId) return false
  if (state.pendingQuestion) return false
  const oppId = otherId(players, playerId)
  if (!oppId) return false
  if (!state.secrets[oppId]) return false

  let id: string
  let label: string
  const custom = customText ? aqSanitizeCustomQuestion(customText) : null
  if (custom) {
    id = 'custom'
    label = custom
  } else if (questionId) {
    const q = AQ_QUESTIONS.find((x) => x.id === questionId)
    if (!q) return false
    id = q.id
    label = q.label
  } else {
    return false
  }

  state.pendingQuestion = {
    by: playerId,
    questionId: id,
    label,
    at: Date.now(),
  }
  state.lastGuess = null
  return true
}

/** El rival responde la pregunta pendiente. */
export function applyAqAnswer(
  state: AqState,
  players: { id: string }[],
  playerId: string,
  answer: boolean,
): boolean {
  if (state.phase !== 'playing') return false
  const pending = state.pendingQuestion
  if (!pending) return false
  if (pending.by === playerId) return false
  const askerId = pending.by
  if (otherId(players, askerId) !== playerId) return false
  if (!players.some((p) => p.id === playerId)) return false

  const entry: AqLastAnswer = {
    by: askerId,
    answeredBy: playerId,
    questionId: pending.questionId,
    label: pending.label,
    answer: Boolean(answer),
    at: Date.now(),
  }
  state.lastAnswer = entry
  pushHistory(state, entry)
  state.pendingQuestion = null
  state.lastGuess = null
  // Tras responder, le toca preguntar a quien acaba de contestar
  state.turnPlayerId = playerId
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
  if (state.pendingQuestion) return false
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
    state.pendingQuestion = null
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
  const myOrder = state.boardOrder?.[myId] ?? defaultOrder()
  const oppOrder = oppId ? (state.boardOrder?.[oppId] ?? defaultOrder()) : defaultOrder()
  const opponentMystery = oppOrder.map((id) => Boolean(oppBoard?.[id]))

  return {
    phase: state.phase,
    mySecretId: state.secrets[myId] ?? null,
    opponentReady: Boolean(oppId && state.secrets[oppId]),
    myBoard,
    myBoardOrder: [...myOrder],
    opponentUpCount: countUp(oppBoard),
    opponentMystery,
    turnPlayerId: state.turnPlayerId,
    pendingQuestion: state.pendingQuestion ? { ...state.pendingQuestion } : null,
    lastAnswer: state.lastAnswer ? { ...state.lastAnswer } : null,
    history: (state.history ?? []).map((h) => ({ ...h })),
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
