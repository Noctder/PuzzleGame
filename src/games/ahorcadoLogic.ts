import { AH_WORD_BANK, type AhWordEntry } from './ahorcadoWords'
import type { AhVersusCard } from './ahorcadoVersusDeck'

export type { AhVersusCard } from './ahorcadoVersusDeck'
export {
  AH_VERSUS_DECK,
  AH_VERSUS_HAND_SIZE,
  ahDealVersusHands,
} from './ahorcadoVersusDeck'

/** Máximo de fallos antes de perder (cabeza, torso, 2 brazos, 2 piernas). */
export const AH_MAX_WRONG = 6

export const AH_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')

export type AhMode = 'coop' | 'versus'

export type AhPhase = 'picking' | 'playing' | 'won' | 'lost'

/** Tablero de un jugador en versus (adivina la palabra que eligió el rival). */
export type AhBoard = {
  word: string
  hint: string
  image: string
  guessed: string[]
  wrongCount: number
  /** Quien adivina esta palabra */
  guesserId: string
  /** Quien eligió la carta */
  setterId: string
}

export type AhState = {
  mode: AhMode
  phase: AhPhase
  /** Coop: palabra compartida */
  word: string
  hint: string
  guessed: string[]
  wrongCount: number
  turnPlayerId: string | null
  lastGuess: { by: string; letter: string; hit: boolean } | null
  /** Victorias / derrotas del equipo (coop). */
  wins: number
  losses: number
  /** Versus: mano privada por jugador (fase picking). */
  hands: Record<string, AhVersusCard[]>
  /** Versus: cardId elegido por cada jugador (null = aún no). */
  picks: Record<string, string | null>
  /** Versus: tablero por guesserId */
  boards: Record<string, AhBoard>
  /** Versus: victorias por jugador */
  scores: Record<string, number>
  winnerId: string | null
}

export type AhBoardPublic = {
  guesserId: string
  hint: string
  mask: string[]
  wordLength: number
  guessed: string[]
  wrongCount: number
  maxWrong: number
  revealedWord: string | null
}

/** Vista filtrada por jugador. */
export type AhPublicState = {
  mode: AhMode
  phase: AhPhase
  maxWrong: number
  turnPlayerId: string | null
  lastGuess: AhState['lastGuess']
  /** Coop */
  hint: string
  mask: string[]
  wordLength: number
  guessed: string[]
  wrongCount: number
  revealedWord: string | null
  wins: number
  losses: number
  /** Versus */
  myHand: AhVersusCard[] | null
  myPickId: string | null
  opponentPicked: boolean
  myBoard: AhBoardPublic | null
  rivalBoard: AhBoardPublic | null
  scores: Record<string, number>
  winnerId: string | null
}

export function ahNormalizeLetter(ch: string): string {
  return ch
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
}

export function ahPickWord(exclude?: string): AhWordEntry {
  const pool =
    exclude && AH_WORD_BANK.length > 1
      ? AH_WORD_BANK.filter((e) => e.word !== exclude)
      : AH_WORD_BANK
  const entry = pool[Math.floor(Math.random() * pool.length)]!
  return { word: entry.word, hint: entry.hint }
}

export function ahBuildMask(word: string, guessed: string[]): string[] {
  const set = new Set(guessed.map(ahNormalizeLetter))
  return word.split('').map((ch) => {
    const n = ahNormalizeLetter(ch)
    return set.has(n) ? ch : '_'
  })
}

export function ahIsWon(word: string, guessed: string[]): boolean {
  return word.split('').every((ch) => guessed.includes(ahNormalizeLetter(ch)))
}

function boardPublic(board: AhBoard, reveal: boolean): AhBoardPublic {
  return {
    guesserId: board.guesserId,
    hint: board.hint,
    mask: ahBuildMask(board.word, board.guessed),
    wordLength: board.word.length,
    guessed: [...board.guessed],
    wrongCount: board.wrongCount,
    maxWrong: AH_MAX_WRONG,
    revealedWord: reveal ? board.word : null,
  }
}

export function ahPublic(state: AhState, viewerId?: string): AhPublicState {
  const finished = state.phase === 'won' || state.phase === 'lost'
  const base: AhPublicState = {
    mode: state.mode,
    phase: state.phase,
    maxWrong: AH_MAX_WRONG,
    turnPlayerId: state.turnPlayerId,
    lastGuess: state.lastGuess ? { ...state.lastGuess } : null,
    hint: state.hint,
    mask: state.mode === 'coop' ? ahBuildMask(state.word, state.guessed) : [],
    wordLength: state.mode === 'coop' ? state.word.length : 0,
    guessed: state.mode === 'coop' ? [...state.guessed] : [],
    wrongCount: state.mode === 'coop' ? state.wrongCount : 0,
    revealedWord: state.mode === 'coop' && finished ? state.word : null,
    wins: state.wins,
    losses: state.losses,
    myHand: null,
    myPickId: null,
    opponentPicked: false,
    myBoard: null,
    rivalBoard: null,
    scores: { ...state.scores },
    winnerId: state.winnerId,
  }

  if (state.mode !== 'versus' || !viewerId) return base

  const hand = state.hands[viewerId] ?? []
  const myPick = state.picks[viewerId] ?? null
  // Tras elegir, hands se vacía: sacar rival de boards / picks / scores
  const oppId =
    Object.keys(state.boards).find((id) => id !== viewerId) ??
    Object.keys(state.picks).find((id) => id !== viewerId) ??
    Object.keys(state.scores).find((id) => id !== viewerId) ??
    Object.keys(state.hands).find((id) => id !== viewerId)
  const oppPick = oppId ? (state.picks[oppId] ?? null) : null

  base.myHand = state.phase === 'picking' ? hand.map((c) => ({ ...c })) : null
  base.myPickId = myPick
  base.opponentPicked = Boolean(oppPick)

  if (state.phase === 'playing' || finished) {
    const mine = state.boards[viewerId]
    const rival = oppId ? state.boards[oppId] : undefined
    base.myBoard = mine ? boardPublic(mine, finished) : null
    base.rivalBoard = rival ? boardPublic(rival, finished) : null
    if (mine) {
      base.hint = mine.hint
      base.mask = ahBuildMask(mine.word, mine.guessed)
      base.wordLength = mine.word.length
      base.guessed = [...mine.guessed]
      base.wrongCount = mine.wrongCount
      base.revealedWord = finished ? mine.word : null
    }
  }

  return base
}
