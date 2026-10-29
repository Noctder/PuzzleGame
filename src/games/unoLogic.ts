/** Tipos y helpers puros de ¡Uno! (compartidos cliente/servidor). */

export type UnoColor = 'R' | 'B' | 'G' | 'Y'
export type UnoKind = 'num' | 'skip' | 'reverse' | 'draw2' | 'wild' | 'wild4' | 'swap'

export type UnoHouseRules = {
  /** Acumular +2/+4 en defensa */
  stackPlus: boolean
  /** Jugar varias cartas del mismo número en un turno */
  insane: boolean
  /** Incluir carta de intercambio de manos */
  swapCard: boolean
  /** Robar del mazo hasta sacar una jugable (si no, solo 1 carta como en Uno clásico) */
  drawUntilPlayable: boolean
}

export const DEFAULT_UNO_RULES: UnoHouseRules = {
  stackPlus: false,
  insane: false,
  swapCard: false,
  drawUntilPlayable: false,
}

export type UnoCard = {
  id: string
  /** Color base; null en comodines */
  color: UnoColor | null
  kind: UnoKind
  /** 0–9 si es número */
  num?: number
  /** Código de sprite en /uno/cards (sin .png/.svg) */
  sprite: string
}

export type UnoState = {
  phase: 'playing' | 'finished'
  hands: Record<string, UnoCard[]>
  /** Orden de asientos (estable) */
  seatOrder: string[]
  /** Dirección de turnos: +1 horario, -1 antihorario */
  direction: 1 | -1
  drawPile: UnoCard[]
  discardPile: UnoCard[]
  currentColor: UnoColor
  turnPlayerId: string | null
  winnerId: string | null
  scores: Record<string, number>
  /** Mensaje corto de la última jugada */
  lastAction: string | null
  /** Cartas robadas en la última acción de robo (para animar) */
  lastDrawCount: number
  /** Si el mazo se barajó en ese robo */
  lastReshuffled: boolean
  rules: UnoHouseRules
  /** Penalización acumulada pendiente (+2/+4 con defensa) */
  pendingDraw: number
  /** Cartas de la última jugada (para animar combo con colores correctos) */
  lastPlayedCards: UnoCard[]
}

export type UnoOpponentPublic = {
  id: string
  count: number
}

/** Vista filtrada por jugador */
export type UnoPublicState = {
  phase: UnoState['phase']
  myHand: UnoCard[]
  /** @deprecated Preferir `opponents`; suma de cartas rivales (animaciones 2P) */
  opponentCount: number
  /** Rivales en orden de mesa (excluye al viewer) */
  opponents: UnoOpponentPublic[]
  topDiscard: UnoCard | null
  currentColor: UnoColor
  drawCount: number
  turnPlayerId: string | null
  winnerId: string | null
  scores: Record<string, number>
  lastAction: string | null
  lastDrawCount: number
  lastReshuffled: boolean
  rules: UnoHouseRules
  pendingDraw: number
  lastPlayedCards: UnoCard[]
  direction: 1 | -1
}

const COLORS: UnoColor[] = ['R', 'B', 'G', 'Y']

function card(
  id: string,
  color: UnoColor | null,
  kind: UnoKind,
  sprite: string,
  num?: number,
): UnoCard {
  return { id, color, kind, sprite, ...(num !== undefined ? { num } : {}) }
}

/** Mazo estándar ~108 cartas (+ opcionales de intercambio) */
export function buildUnoDeck(rules: UnoHouseRules = DEFAULT_UNO_RULES): UnoCard[] {
  const deck: UnoCard[] = []
  let n = 0
  for (const c of COLORS) {
    deck.push(card(`${c}0_${n++}`, c, 'num', `${c}0`, 0))
    for (let v = 1; v <= 9; v++) {
      deck.push(card(`${c}${v}_${n++}`, c, 'num', `${c}${v}`, v))
      deck.push(card(`${c}${v}_${n++}`, c, 'num', `${c}${v}`, v))
    }
    for (let i = 0; i < 2; i++) {
      deck.push(card(`${c}S_${n++}`, c, 'skip', `${c}S`))
      deck.push(card(`${c}R_${n++}`, c, 'reverse', `${c}R`))
      deck.push(card(`${c}A2_${n++}`, c, 'draw2', `${c}A2`))
    }
  }
  for (let i = 0; i < 4; i++) {
    deck.push(card(`WC_${n++}`, null, 'wild', 'WC'))
    deck.push(card(`W4_${n++}`, null, 'wild4', 'W4'))
  }
  if (rules.swapCard) {
    for (let i = 0; i < 2; i++) {
      deck.push(card(`WS_${n++}`, null, 'swap', 'WS'))
    }
  }
  return deck
}

export function shuffleUno<T>(arr: T[], rng = Math.random): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j]!, a[i]!]
  }
  return a
}

export function isWild(card: UnoCard) {
  return card.kind === 'wild' || card.kind === 'wild4' || card.kind === 'swap'
}

/** Comodines que eligen color */
export function needsColorChoice(card: UnoCard) {
  return card.kind === 'wild' || card.kind === 'wild4' || card.kind === 'swap'
}

export function canPlayUnoCard(
  card: UnoCard,
  top: UnoCard,
  currentColor: UnoColor,
  pendingDraw = 0,
): boolean {
  if (pendingDraw > 0) {
    return card.kind === 'draw2' || card.kind === 'wild4'
  }
  if (card.kind === 'wild' || card.kind === 'wild4' || card.kind === 'swap') return true
  if (card.color === currentColor) return true
  if (card.kind === 'num' && top.kind === 'num' && card.num === top.num) return true
  if (card.kind !== 'num' && card.kind === top.kind && !isWild(top)) return true
  return false
}

export function spriteUrl(sprite: string) {
  return `/uno/cards/${sprite}.png`
}

export function colorLabel(c: UnoColor): string {
  return { R: 'Rojo', B: 'Azul', G: 'Verde', Y: 'Amarillo' }[c]
}

export function sameInsaneGroup(a: UnoCard, b: UnoCard): boolean {
  return a.kind === 'num' && b.kind === 'num' && a.num === b.num
}
