/** Tipos y reglas compartidas de ¡Epidemia! (juego original inspirado en cartas de órganos/virus). */

export type EpiColor = 'red' | 'blue' | 'green' | 'yellow'
export type EpiCardColor = EpiColor | 'wild'
export type EpiKind = 'organ' | 'virus' | 'medicine' | 'treatment'
export type EpiTreatment = 'steal' | 'swap' | 'glove' | 'negligence' | 'donation'

export type EpiCard = {
  id: string
  kind: EpiKind
  /** Color del órgano/virus/medicina; null en tratamientos */
  color: EpiCardColor | null
  treatment?: EpiTreatment
}

export type EpiSlot = {
  color: EpiColor
  infected: boolean
  /** 0 = sin vacuna, 1 = protegido, 2 = inmune */
  shields: 0 | 1 | 2
} | null

export type EpiBody = EpiSlot[]

export type EpiEvent = {
  seq: number
  playerId: string
  card: EpiCard
  targetPlayerId: string | null
  targetIndex: number | null
  effect: string
  /** Descarte multi: todas las cartas (para animar una a una) */
  discarded?: EpiCard[]
} | null

export type EpiOpponentView = {
  id: string
  handCount: number
  body: EpiBody
}

export type EpiState = {
  phase: 'playing' | 'finished'
  /** Orden de asiento (ciclo de turnos) */
  seatOrder: string[]
  hands: Record<string, EpiCard[]>
  bodies: Record<string, EpiBody>
  drawPile: EpiCard[]
  discardPile: EpiCard[]
  turnPlayerId: string | null
  winnerId: string | null
  scores: Record<string, number>
  lastAction: string | null
  lastEvent: EpiEvent
  eventSeq: number
}

export type EpiPublicState = {
  phase: EpiState['phase']
  myHand: EpiCard[]
  myBody: EpiBody
  /** Rivales en orden de asiento (excluye al viewer) */
  opponents: EpiOpponentView[]
  drawCount: number
  discardTop: EpiCard | null
  turnPlayerId: string | null
  winnerId: string | null
  scores: Record<string, number>
  lastAction: string | null
  lastEvent: EpiEvent
}

/** ¿La carta ofensiva necesita elegir a un rival? */
export function epiNeedsRivalTarget(card: EpiCard): boolean {
  if (card.kind === 'virus') return true
  if (card.kind === 'treatment') {
    return (
      card.treatment === 'steal' ||
      card.treatment === 'swap' ||
      card.treatment === 'glove' ||
      card.treatment === 'negligence' ||
      card.treatment === 'donation'
    )
  }
  return false
}

export const EPI_COLORS: EpiColor[] = ['red', 'blue', 'green', 'yellow']

export const EPI_ORGAN_META: Record<EpiColor, { name: string; icon: string; label: string }> = {
  red: { name: 'Corazón', icon: '❤️', label: 'rojo' },
  blue: { name: 'Cerebro', icon: '🧠', label: 'azul' },
  green: { name: 'Pulmones', icon: '🫁', label: 'verde' },
  yellow: { name: 'Hueso', icon: '🦴', label: 'amarillo' },
}

export const EPI_AILMENT_NAMES: Record<EpiColor, string> = {
  red: 'Infarto',
  blue: 'Derrame cerebral',
  green: 'Neumonía',
  yellow: 'Fractura',
}

export const EPI_REMEDY_NAMES: Record<EpiColor, string> = {
  red: 'Desfibrilador',
  blue: 'Neurocirugía',
  green: 'Inhalador',
  yellow: 'Escayola',
}

export const EPI_TREATMENT_META: Record<EpiTreatment, { name: string; icon: string; hint: string }> = {
  steal: { name: 'Ladrón', icon: '🥷', hint: 'Roba un órgano sano no inmune de un rival si te falta ese color.' },
  swap: {
    name: 'Trasplante',
    icon: '🔀',
    hint: 'Intercambia uno de tus órganos por el mismo órgano de un rival (mismo color), con su estado de heridas o escudos.',
  },
  glove: {
    name: 'Guante',
    icon: '🧤',
    hint: 'Descarta toda la mano de un rival y le obliga a sacar solo 3 cartas.',
  },
  negligence: {
    name: 'Negligencia',
    icon: '😱',
    hint:
      'Pasa a un rival las heridas de órganos que él también tenga. Si ese órgano ya tenía un virus, se destruye; si tiene un escudo, lo rompe. Las que no pueda recibir se quedan en tu cuerpo.',
  },
  donation: {
    name: 'Donación',
    icon: '❤️',
    hint: 'Intercambia tu cuerpo completo con el de un rival, tal como estén ambos.',
  },
}

export function epiCardTitle(card: EpiCard): string {
  if (card.kind === 'treatment' && card.treatment) return EPI_TREATMENT_META[card.treatment].name
  if (card.color === 'wild') {
    if (card.kind === 'virus') return 'Superbrote'
    if (card.kind === 'medicine') return 'Supercura'
    if (card.kind === 'organ') return 'Superórgano'
    return 'Comodín'
  }
  if (!card.color) return 'Carta'
  const organ = EPI_ORGAN_META[card.color]
  if (card.kind === 'organ') return organ.name
  if (card.kind === 'virus') return EPI_AILMENT_NAMES[card.color]
  return EPI_REMEDY_NAMES[card.color]
}

export function epiCardSubtitle(card: EpiCard): string {
  if (card.kind === 'treatment' && card.treatment) return EPI_TREATMENT_META[card.treatment].hint
  if (card.color === 'wild') {
    if (card.kind === 'virus') return 'Puede herir cualquier órgano de un rival'
    if (card.kind === 'medicine') return 'Puede curar cualquier órgano'
    return 'Puede sustituir cualquier órgano que te falte'
  }
  if (!card.color) return 'Carta especial'
  const organ = EPI_ORGAN_META[card.color]
  if (card.kind === 'organ') return 'Colócalo en tu cuerpo'
  if (card.kind === 'virus') return `Pone en peligro el ${organ.name} de un rival`
  return `Remedio para: ${organ.name}`
}

export function epiOrganCardImage(color: EpiColor): string {
  return `/epidemia/cards/organ-${color}.jpg?v=4`
}

/** Reverso oficial de las cartas (mazo, mano rival y esperas), 600×720 como las demás. */
export const EPI_CARD_BACK_IMAGE = '/epidemia/card-back.jpg?v=2'

export function epiUserCardImage(card: EpiCard): string | null {
  if (card.kind === 'virus' && card.color === 'wild') return '/epidemia/specials/superbrote.jpg?v=4'
  if (card.kind === 'medicine' && card.color === 'wild') return '/epidemia/specials/supercura.jpg?v=4'
  if (card.kind === 'organ' && card.color === 'wild') return '/epidemia/specials/superorgano.jpg?v=4'
  if (card.kind === 'treatment' && card.treatment) {
    const file = {
      steal: 'ladron',
      swap: 'trasplante',
      glove: 'guante',
      negligence: 'negligencia',
      donation: 'donacion',
    }[card.treatment]
    return `/epidemia/specials/${file}.jpg?v=4`
  }
  if (!card.color || card.color === 'wild') return null
  if (card.kind !== 'organ' && card.kind !== 'virus' && card.kind !== 'medicine') return null
  return `/epidemia/cards/${card.kind}-${card.color}.jpg?v=4`
}

export function emptyEpiBody(): EpiBody {
  return [null, null, null, null]
}

export function epiBodyComplete(body: EpiBody): boolean {
  const present = body.filter((s): s is NonNullable<EpiSlot> => Boolean(s))
  if (present.length !== 4) return false
  if (present.some((s) => s.infected)) return false
  return new Set(present.map((s) => s.color)).size === 4
}

export function epiHasColor(body: EpiBody, color: EpiColor): boolean {
  return body.some((s) => s?.color === color)
}

export function shuffleEpi<T>(arr: T[], rng = Math.random): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j]!, a[i]!]
  }
  return a
}

export function buildEpiDeck(): EpiCard[] {
  const deck: EpiCard[] = []
  let n = 0
  const push = (kind: EpiKind, color: EpiCardColor | null, treatment?: EpiTreatment) => {
    deck.push({ id: `epi-${n++}`, kind, color, ...(treatment ? { treatment } : {}) })
  }
  for (const color of EPI_COLORS) {
    for (let i = 0; i < 5; i++) push('organ', color)
    for (let i = 0; i < 4; i++) push('virus', color)
    for (let i = 0; i < 5; i++) push('medicine', color)
  }
  for (let i = 0; i < 3; i++) push('virus', 'wild')
  for (let i = 0; i < 3; i++) push('medicine', 'wild')
  for (let i = 0; i < 3; i++) push('organ', 'wild')
  push('treatment', null, 'steal')
  push('treatment', null, 'steal')
  push('treatment', null, 'swap')
  push('treatment', null, 'swap')
  push('treatment', null, 'glove')
  push('treatment', null, 'glove')
  push('treatment', null, 'negligence')
  push('treatment', null, 'negligence')
  push('treatment', null, 'donation')
  push('treatment', null, 'donation')
  return deck
}

/** ¿La carta necesita que el jugador toque un órgano concreto? */
export function epiNeedsSlot(card: EpiCard): 'mine' | 'opponent' | 'swap' | null {
  if (card.kind === 'medicine') return 'mine'
  if (card.kind === 'virus' || (card.kind === 'treatment' && card.treatment === 'steal')) return 'opponent'
  if (card.kind === 'treatment' && card.treatment === 'swap') return 'swap'
  return null
}

export function epiMatchesSlot(card: EpiCard, slot: EpiSlot): boolean {
  if (!slot) return false
  if (card.kind === 'treatment') return true
  return card.color === 'wild' || card.color === slot.color
}

export function epiCanHitSlot(card: EpiCard, slot: EpiSlot, side: 'mine' | 'opponent'): boolean {
  if (!slot) return false
  if (side === 'mine') {
    if (card.kind === 'medicine') {
      if (!epiMatchesSlot(card, slot)) return false
      return slot.infected || slot.shields < 2
    }
    return false
  }
  if (card.kind === 'virus') {
    if (!epiMatchesSlot(card, slot)) return false
    return slot.shields < 2
  }
  if (card.kind === 'treatment' && card.treatment === 'steal') {
    return !slot.infected && slot.shields < 2
  }
  return false
}
