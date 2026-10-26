import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { PlayerInfo } from '../src/types'
import {
  AH_MAX_WRONG,
  AH_VERSUS_HAND_SIZE,
  ahDealVersusHands,
  ahIsWon,
  ahNormalizeLetter,
  ahPickWord,
  ahPublic,
  type AhMode,
  type AhPublicState,
  type AhState,
  type AhVersusCard,
} from '../src/games/ahorcadoLogic'

const AH_SERVER_DIR = path.dirname(fileURLToPath(import.meta.url))

/**
 * JPGs del versus en disco. En local suelen estar en public/ah;
 * en producción Vite los copia a dist/ah (Express sirve dist).
 * Si solo mirábamos public/, en algunos deploys el join versus
 * fallaba al repartir (0 cartas) y el rival no podía entrar.
 */
function ahJpgFilesOnDisk(): Set<string> {
  const candidates = [
    path.resolve(process.cwd(), 'dist', 'ah'),
    path.resolve(process.cwd(), 'public', 'ah'),
    path.resolve(AH_SERVER_DIR, '..', 'dist', 'ah'),
    path.resolve(AH_SERVER_DIR, '..', 'public', 'ah'),
  ]
  for (const dir of candidates) {
    if (!fs.existsSync(dir)) continue
    const files = fs
      .readdirSync(dir)
      .filter((f) => f.toLowerCase().endsWith('.jpg'))
    if (files.length > 0) return new Set(files)
  }
  return new Set()
}

function otherId(players: PlayerInfo[], playerId: string): string | null {
  return players.find((p) => p.id !== playerId)?.id ?? null
}

function scoresFor(players: PlayerInfo[], prev?: Record<string, number>): Record<string, number> {
  const scores: Record<string, number> = {}
  for (const p of players) scores[p.id] = prev?.[p.id] ?? 0
  return scores
}

function emptyCoopFields() {
  return {
    word: '',
    hint: '',
    guessed: [] as string[],
    wrongCount: 0,
  }
}

function startCoopRound(
  players: PlayerInfo[],
  base: Pick<AhState, 'wins' | 'losses' | 'scores'>,
  excludeWord?: string,
): AhState {
  const pick = ahPickWord(excludeWord)
  const turn =
    players.length > 0
      ? players[Math.floor(Math.random() * players.length)]!.id
      : null
  return {
    mode: 'coop',
    phase: 'playing',
    word: pick.word,
    hint: pick.hint,
    guessed: [],
    wrongCount: 0,
    turnPlayerId: turn,
    lastGuess: null,
    wins: base.wins,
    losses: base.losses,
    hands: {},
    picks: {},
    boards: {},
    scores: scoresFor(players, base.scores),
    winnerId: null,
  }
}

function startVersusPicking(
  players: PlayerInfo[],
  base: Pick<AhState, 'wins' | 'losses' | 'scores'>,
): AhState {
  const ids = players.map((p) => p.id)
  const hands =
    ids.length >= 2
      ? ahDealVersusHands([ids[0]!, ids[1]!], ahJpgFilesOnDisk())
      : Object.fromEntries(ids.map((id) => [id, [] as AhVersusCard[]]))
  const picks: Record<string, string | null> = {}
  for (const id of ids) picks[id] = null

  return {
    mode: 'versus',
    phase: 'picking',
    ...emptyCoopFields(),
    turnPlayerId: null,
    lastGuess: null,
    wins: base.wins,
    losses: base.losses,
    hands,
    picks,
    boards: {},
    scores: scoresFor(players, base.scores),
    winnerId: null,
  }
}

/**
 * Misma ronda versus (picking): reutiliza las manos ya repartidas si un jugador
 * salió y vuelve (o alguien ocupa el asiento vacío), para no “cambiar de cartas”.
 */
function resumeVersusPickingIfPossible(
  players: PlayerInfo[],
  prev: AhState,
  base: Pick<AhState, 'wins' | 'losses' | 'scores'>,
): AhState | null {
  if (prev.mode !== 'versus' || prev.phase !== 'picking') return null

  const stock = Object.entries(prev.hands)
    .filter(([, hand]) => hand.length === AH_VERSUS_HAND_SIZE)
    .map(([id, hand]) => ({
      id,
      hand: hand.map((c) => ({ ...c })),
      pick: prev.picks[id] ?? null,
    }))
  // Manos viejas (p. ej. 3 cartas) no se reutilizan: hay que repartir de nuevo
  if (stock.length === 0) return null

  const hands: Record<string, AhVersusCard[]> = {}
  const picks: Record<string, string | null> = {}
  const used = new Set<string>()

  for (const p of players) {
    const own = stock.find((s) => s.id === p.id)
    if (own) {
      hands[p.id] = own.hand
      picks[p.id] = own.pick
      used.add(own.id)
      continue
    }
    const orphan = stock.find((s) => !used.has(s.id) && !players.some((x) => x.id === s.id))
    if (!orphan) return null
    hands[p.id] = orphan.hand
    picks[p.id] = null
    used.add(orphan.id)
  }

  // Conservar manos de quienes aún no están en la sala (reenganche con el mismo id)
  for (const s of stock) {
    if (used.has(s.id) || hands[s.id]) continue
    hands[s.id] = s.hand
    picks[s.id] = s.pick
  }

  return {
    mode: 'versus',
    phase: 'picking',
    ...emptyCoopFields(),
    turnPlayerId: null,
    lastGuess: null,
    wins: base.wins,
    losses: base.losses,
    hands,
    picks,
    boards: {},
    scores: scoresFor(players, base.scores),
    winnerId: null,
  }
}

/** True si conviene no barajar de nuevo al quedar un solo jugador. */
export function ahShouldKeepVersusDeal(state: AhState | undefined): boolean {
  if (!state || state.mode !== 'versus' || state.phase !== 'picking') return false
  return Object.values(state.hands).some((h) => h.length === AH_VERSUS_HAND_SIZE)
}

export function emptyAhorcado(
  players: PlayerInfo[],
  mode: AhMode = 'coop',
  prev?: Partial<Pick<AhState, 'wins' | 'losses' | 'scores'>> | AhState,
): AhState {
  const base = {
    wins: prev?.wins ?? 0,
    losses: prev?.losses ?? 0,
    scores: scoresFor(players, prev?.scores),
  }
  if (mode === 'versus') {
    if (prev && 'hands' in prev && prev.hands) {
      const resumed = resumeVersusPickingIfPossible(players, prev as AhState, base)
      if (resumed) return resumed
    }
    return startVersusPicking(players, base)
  }
  return startCoopRound(players, base)
}

/** Revancha / nueva ronda; el anfitrión puede cambiar de modo. */
export function rematchAhorcado(
  state: AhState,
  players: PlayerInfo[],
  mode?: AhMode,
): AhState {
  const nextMode = mode ?? state.mode
  const base = {
    wins: state.wins,
    losses: state.losses,
    scores: scoresFor(players, state.scores),
  }
  if (nextMode === 'versus') return startVersusPicking(players, base)
  return startCoopRound(players, base, state.word || undefined)
}

export function publicAhorcado(state: AhState, viewerId?: string): AhPublicState {
  return ahPublic(state, viewerId)
}

function findCardInHand(hand: AhVersusCard[], cardId: string): AhVersusCard | undefined {
  return hand.find((c) => c.id === cardId)
}

/** Elige carta en versus: esa palabra la adivinará el rival. */
export function applyAhPickCard(
  state: AhState,
  players: PlayerInfo[],
  playerId: string,
  cardId: string,
): boolean {
  if (state.mode !== 'versus' || state.phase !== 'picking') return false
  if (state.picks[playerId]) return false
  const hand = state.hands[playerId]
  if (!hand) return false
  const card = findCardInHand(hand, cardId)
  if (!card) return false

  state.picks[playerId] = cardId

  const ids = players.map((p) => p.id)
  if (ids.length < 2) return true
  const a = ids[0]!
  const b = ids[1]!
  if (!state.picks[a] || !state.picks[b]) return true

  const cardA = findCardInHand(state.hands[a] ?? [], state.picks[a]!)
  const cardB = findCardInHand(state.hands[b] ?? [], state.picks[b]!)
  if (!cardA || !cardB) return false

  // A elige carta → B adivina; B elige → A adivina
  state.boards = {
    [b]: {
      word: cardA.word,
      hint: cardA.hint,
      image: cardA.image,
      guessed: [],
      wrongCount: 0,
      guesserId: b,
      setterId: a,
    },
    [a]: {
      word: cardB.word,
      hint: cardB.hint,
      image: cardB.image,
      guessed: [],
      wrongCount: 0,
      guesserId: a,
      setterId: b,
    },
  }
  state.phase = 'playing'
  state.turnPlayerId = players[Math.floor(Math.random() * players.length)]!.id
  state.lastGuess = null
  state.hands = {}
  return true
}

/** Adivina una letra (coop o versus sobre el tablero propio). */
export function applyAhGuess(
  state: AhState,
  players: PlayerInfo[],
  playerId: string,
  rawLetter: string,
): boolean {
  if (state.phase !== 'playing') return false
  if (state.turnPlayerId !== playerId) return false
  const letter = ahNormalizeLetter(rawLetter)
  if (!letter || letter.length !== 1) return false

  if (state.mode === 'versus') {
    const board = state.boards[playerId]
    if (!board) return false
    if (board.guessed.includes(letter)) return false

    board.guessed.push(letter)
    const hit = board.word.split('').some((ch) => ahNormalizeLetter(ch) === letter)
    state.lastGuess = { by: playerId, letter, hit }

    if (!hit) {
      board.wrongCount += 1
      if (board.wrongCount >= AH_MAX_WRONG) {
        const opp = otherId(players, playerId)
        state.phase = 'lost'
        state.winnerId = opp
        if (opp) state.scores[opp] = (state.scores[opp] ?? 0) + 1
        return true
      }
    } else if (ahIsWon(board.word, board.guessed)) {
      state.phase = 'won'
      state.winnerId = playerId
      state.scores[playerId] = (state.scores[playerId] ?? 0) + 1
      return true
    }

    const next = otherId(players, playerId)
    if (next) state.turnPlayerId = next
    return true
  }

  // Coop
  if (state.guessed.includes(letter)) return false
  state.guessed.push(letter)
  const hit = state.word.split('').some((ch) => ahNormalizeLetter(ch) === letter)
  state.lastGuess = { by: playerId, letter, hit }

  if (!hit) {
    state.wrongCount += 1
    if (state.wrongCount >= AH_MAX_WRONG) {
      state.phase = 'lost'
      state.losses += 1
      return true
    }
  } else if (ahIsWon(state.word, state.guessed)) {
    state.phase = 'won'
    state.wins += 1
    return true
  }

  const next = otherId(players, playerId)
  if (next) state.turnPlayerId = next
  return true
}
