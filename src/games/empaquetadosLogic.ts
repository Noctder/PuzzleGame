/**
 * EMPAQUETADOS · motor autoritativo (spec v3)
 *
 * - 64 cartas únicas: 24 paquetes (8×1, 10×2, 6×3) + 40 acciones.
 * - Gana quien alcance 12 monedas o más.
 * - Todas las funciones `applyEmp*` mutan el estado SOLO si la jugada es legal
 *   y devuelven `true`; si es ilegal devuelven `false` y no tocan nada.
 * - El estado completo (manos, mazos) vive solo en el servidor; al cliente se
 *   le envía `publicEmpaquetados(state, viewerId)`.
 */

/* ───────────────────────────── Tipos de catálogo ───────────────────────────── */

export type EmpCardKind =
  | 'package'
  | 'robbery'
  | 'loss'
  | 'express'
  | 'protection'
  | 'event'
  | 'quick_reaction'

export type EmpEffectId =
  | 'deliver_next_turn'
  | 'steal_pending'
  | 'discard_pending'
  | 'express_market'
  | 'cancel_attack'
  | 'change_market_one'
  | 'pause_robo'
  | 'swap_two_pending'
  | 'rotate_pending'
  | 'refresh_market'
  | 'draw_two_actions'
  | 'delay_express_delivery'

export type EmpDeckKind = 'packages' | 'actions'

export type EmpCardDef = {
  id: string
  /** Título en español */
  name: string
  kind: EmpCardKind
  deck: EmpDeckKind
  /** Monedas (solo paquetes) */
  coins: number | null
  effectId: EmpEffectId
  /** Texto normativo de la carta */
  text: string
  /** Ruta pública (Vite) de la ilustración 5:7 */
  image: string
}

/* ───────────────────────────── Constantes ───────────────────────────── */

export const EMP_GOAL_COINS = 12
export const EMP_HAND_SIZE = 3
export const EMP_MARKET_SIZE = 3

const ASSET_BASE = '/assets/cartas/'

/* ───────────────────────────── Catálogo (64 cartas) ───────────────────────────── */

const PACKAGE_ROWS: ReadonlyArray<readonly [id: string, name: string, coins: 1 | 2 | 3]> = [
  ['package_01_pizza_explosiva', 'Pizza Explosiva', 3],
  ['package_02_dinosaurio_de_juguete', 'Dinosaurio de Juguete', 2],
  ['package_03_caja_misteriosa', 'Caja Misteriosa', 1],
  ['package_04_helado_gigante', 'Helado Gigante', 2],
  ['package_05_control_remoto', 'Control Remoto', 3],
  ['package_06_robot_asistente', 'Robot Asistente', 3],
  ['package_07_planta_carnivora', 'Planta Carnívora', 2],
  ['package_08_gato_ninja', 'Gato Ninja', 2],
  ['package_09_pocion_brillante', 'Poción Brillante', 1],
  ['package_10_arte_mistico', 'Arte Místico', 3],
  ['package_11_equipo_gamer', 'Equipo Gamer', 1],
  ['package_12_mascota_sorpresa', 'Mascota Sorpresa', 2],
  ['package_13_planta_exotica', 'Planta Exótica', 2],
  ['package_14_pocimas_magicas', 'Pócimas Mágicas', 3],
  ['package_15_robot_mini', 'Robot Mini', 1],
  ['package_16_laptop_gamer', 'Laptop Gamer', 1],
  ['package_17_venus_glotona', 'Venus Glotona', 2],
  ['package_18_perrito_sorprendido', 'Perrito Sorprendido', 2],
  ['package_19_artefacto_alienigena', 'Artefacto Alienígena', 3],
  ['package_20_pastel_de_cumpleanos', 'Pastel de Cumpleaños', 1],
  ['package_21_gato_curioso', 'Gato Curioso', 2],
  ['package_22_regalo_sorpresa', 'Regalo Sorpresa', 1],
  ['package_23_huevo_misterioso', 'Huevo Misterioso', 2],
  ['package_24_caja_inspeccionada', 'Caja Inspeccionada', 1],
]

const ROBBERY_ROWS: ReadonlyArray<readonly [id: string, name: string]> = [
  ['robbery_25_ladron_de_paquetes', 'Ladrón de Paquetes'],
  ['robbery_26_banda_de_mapaches', 'Banda de Mapaches'],
  ['robbery_27_cartera_loca', 'Cartera Loca'],
  ['robbery_28_espia_disfrazado', 'Espía Disfrazado'],
  ['robbery_29_repartidor_sospechoso', 'Repartidor Sospechoso'],
  ['robbery_30_piratas_de_cajas', 'Piratas de Cajas'],
  ['robbery_31_atraco_nocturno', 'Atraco Nocturno'],
  ['robbery_32_caza_de_paquetes', 'Caza de Paquetes'],
]

const LOSS_ROWS: ReadonlyArray<readonly [id: string, name: string]> = [
  ['loss_33_paquete_perdido', 'Paquete Perdido'],
  ['loss_34_fallo_informatico', 'Fallo Informático'],
  ['loss_35_almacen_caotico', 'Almacén Caótico'],
  ['loss_36_tormenta_de_entregas', 'Tormenta de Entregas'],
  ['loss_37_tormenta_en_la_bodega', 'Tormenta en la Bodega'],
  ['loss_38_retraso_de_envio', 'Retraso de Envío'],
  ['loss_39_paquete_danado', 'Paquete Dañado'],
  ['loss_40_desvio_de_ruta', 'Desvío de Ruta'],
]

const EXPRESS_ROWS: ReadonlyArray<readonly [id: string, name: string]> = [
  ['express_41_entrega_expres', 'Entrega Exprés'],
  ['express_42_reparto_relampago', 'Reparto Relámpago'],
  ['express_43_reparto_secreto', 'Reparto Secreto'],
  ['express_44_ruta_rastreada', 'Ruta Rastreada'],
  ['express_45_entrega_sorpresa', 'Entrega Sorpresa'],
  ['express_46_reparto_disfrazado', 'Reparto Disfrazado'],
]

const PROTECTION_ROWS: ReadonlyArray<readonly [id: string, name: string]> = [
  ['protection_47_seguro_de_envio', 'Seguro de Envío'],
  ['protection_48_escudo_personal', 'Escudo Personal'],
  ['protection_49_embalaje_reforzado', 'Embalaje Reforzado'],
  ['protection_50_area_segura', 'Área Segura'],
  ['protection_51_envio_protegido', 'Envío Protegido'],
  ['protection_52_caja_blindada', 'Caja Blindada'],
  ['protection_53_armadura_de_carton', 'Armadura de Cartón'],
  ['protection_54_seguro_total', 'Seguro Total'],
]

const EVENT_ROWS: ReadonlyArray<
  readonly [id: string, name: string, effectId: EmpEffectId, text: string]
> = [
  [
    'event_55_dia_de_ofertas',
    'Día de Ofertas',
    'change_market_one',
    'Sustituye 1 paquete del mercado por otro del mazo. Después, toma 1 paquete del mercado.',
  ],
  [
    'event_56_huelga_general',
    'Huelga General',
    'pause_robo',
    'Hasta tu próximo turno, nadie puede jugar Robo.',
  ],
  [
    'event_57_error_del_sistema',
    'Error del Sistema',
    'swap_two_pending',
    'Intercambia los paquetes pendientes de 2 jugadores. Si uno no tiene, recibe el del otro.',
  ],
  [
    'event_58_intercambio_masivo',
    'Intercambio Masivo',
    'rotate_pending',
    'Todos pasan su paquete pendiente a la derecha, aunque no reciban ninguno.',
  ],
  [
    'event_59_cambio_de_bodega',
    'Cambio de Bodega',
    'refresh_market',
    'Descarta el mercado y revela 3 paquetes nuevos. Después, toma 1 paquete del mercado.',
  ],
  [
    'event_60_ruta_alternativa',
    'Ruta Alternativa',
    'draw_two_actions',
    'Roba 2 acciones y descarta hasta tener 3 en la mano.',
  ],
]

const REACTION_ROWS: ReadonlyArray<
  readonly [id: string, name: string, imageFile: string]
> = [
  ['reaction_01', 'Retén de Aduana', 'reaction_01_reten_de_aduana.webp'],
  ['reaction_02', 'Semáforo Rojo', 'reaction_02_semaforo_rojo.webp'],
  ['reaction_03', 'Tráfico Infernal', 'reaction_03_trafico_infernal.webp'],
  ['reaction_04', 'Inspección Sorpresa', 'reaction_04_inspeccion_sorpresa.webp'],
]

const TEXT_ROBBERY = 'Roba un paquete pendiente de otro jugador.'
const TEXT_LOSS = 'Descarta un paquete pendiente de otro jugador.'
const TEXT_EXPRESS = 'Entrega ahora un paquete del mercado y gana sus monedas.'
const TEXT_PROTECTION = 'Cancela un Robo o Extravío contra tu paquete.'
const TEXT_REACTION =
  'Cuando un rival juegue Entrega Exprés, detén la entrega inmediata. Ese paquete queda pendiente en su zona de juego.'

function buildCatalog(): EmpCardDef[] {
  const cards: EmpCardDef[] = []
  for (const [id, name, coins] of PACKAGE_ROWS) {
    cards.push({
      id,
      name,
      kind: 'package',
      deck: 'packages',
      coins,
      effectId: 'deliver_next_turn',
      text: `Entrégalo al iniciar tu próximo turno y gana ${coins} ${coins === 1 ? 'moneda' : 'monedas'}.`,
      image: `${ASSET_BASE}${id}.webp`,
    })
  }
  const simple = (
    rows: ReadonlyArray<readonly [string, string]>,
    kind: EmpCardKind,
    effectId: EmpEffectId,
    text: string,
  ) => {
    for (const [id, name] of rows) {
      cards.push({
        id,
        name,
        kind,
        deck: 'actions',
        coins: null,
        effectId,
        text,
        image: `${ASSET_BASE}${id}.webp`,
      })
    }
  }
  simple(ROBBERY_ROWS, 'robbery', 'steal_pending', TEXT_ROBBERY)
  simple(LOSS_ROWS, 'loss', 'discard_pending', TEXT_LOSS)
  simple(EXPRESS_ROWS, 'express', 'express_market', TEXT_EXPRESS)
  simple(PROTECTION_ROWS, 'protection', 'cancel_attack', TEXT_PROTECTION)
  for (const [id, name, effectId, text] of EVENT_ROWS) {
    cards.push({
      id,
      name,
      kind: 'event',
      deck: 'actions',
      coins: null,
      effectId,
      text,
      image: `${ASSET_BASE}${id}.webp`,
    })
  }
  for (const [id, name, imageFile] of REACTION_ROWS) {
    cards.push({
      id,
      name,
      kind: 'quick_reaction',
      deck: 'actions',
      coins: null,
      effectId: 'delay_express_delivery',
      text: TEXT_REACTION,
      image: `${ASSET_BASE}${imageFile}`,
    })
  }
  return cards
}

export const EMPAQUETADOS_CARDS: readonly EmpCardDef[] = Object.freeze(buildCatalog())

const CARD_BY_ID: ReadonlyMap<string, EmpCardDef> = new Map(
  EMPAQUETADOS_CARDS.map((c) => [c.id, c]),
)

export const EMP_PACKAGE_IDS: readonly string[] = EMPAQUETADOS_CARDS.filter(
  (c) => c.deck === 'packages',
).map((c) => c.id)

export const EMP_ACTION_IDS: readonly string[] = EMPAQUETADOS_CARDS.filter(
  (c) => c.deck === 'actions',
).map((c) => c.id)

/** Definición de una carta del catálogo. Lanza si el id no existe. */
export function cardDef(id: string): EmpCardDef {
  const def = CARD_BY_ID.get(id)
  if (!def) throw new Error(`Carta de Empaquetados desconocida: ${id}`)
  return def
}

/** Versión segura para ids que vienen de la red (no lanza). */
function findDef(id: string | null | undefined): EmpCardDef | null {
  if (!id) return null
  return CARD_BY_ID.get(id) ?? null
}

/** Fisher-Yates; devuelve una copia barajada. */
export function shuffle<T>(arr: readonly T[], rng: () => number = Math.random): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j]!, a[i]!]
  }
  return a
}

/* ───────────────────────────── Tipos de estado ───────────────────────────── */

export type EmpPhase =
  | 'playing'
  | 'awaiting_protection'
  | 'awaiting_reaction'
  | 'awaiting_hand_trim'
  | 'awaiting_market_take'
  | 'finished'

export type EmpResponseKind = 'protection' | 'quick_reaction'

export type EmpResponse = 'use' | 'pass'

export type EmpPendingResolution = {
  /** Nonce de ventana: impide respuestas obsoletas o repetidas */
  id: string
  kind: EmpResponseKind
  actorPlayerId: string
  respondingPlayerId: string
  /** Orden de prioridad (protección: solo el dueño; exprés: asientos tras el actor) */
  responderOrder: string[]
  responderIndex: number
  /** Carta de acción en resolución (Robo / Extravío / Exprés) */
  actionCardId: string
  targetPackageId: string | null
  targetPlayerId: string | null
}

export type EmpHistoryEntry = {
  /** Secuencia global (eventSeq) */
  seq: number
  turn: number
  actorId: string | null
  action: string
  /** Carta ya hecha pública */
  cardId?: string
  targetIds?: string[]
  result: string
  coinDelta?: number
}

export type EmpHandTrim = {
  playerId: string
  /** Cartas exactas que debe descartar para quedar en 3 */
  discardCount: number
}

/** Día de Ofertas / Cambio de Bodega: tras el efecto, tomar 1 del mercado. */
export type EmpMarketTake = {
  playerId: string
}

export type EmpState = {
  phase: EmpPhase
  /** Orden circular de asientos (fijo durante la partida) */
  seatOrder: string[]
  turnPlayerId: string | null
  turnNumber: number
  mainActionConsumed: boolean
  winnerId: string | null
  coins: Record<string, number>
  /** Victorias acumuladas entre revanchas */
  wins: Record<string, number>
  names: Record<string, string>
  /** Máximo 1 paquete pendiente por jugador */
  pendingByPlayer: Record<string, string | null>
  /** SECRETO: solo cartas de acción */
  hands: Record<string, string[]>
  /** SECRETO */
  packageDrawIds: string[]
  packageMarketIds: string[]
  /** Entregados y descartados */
  packageDiscardIds: string[]
  /** SECRETO */
  actionDrawIds: string[]
  actionDiscardIds: string[]
  resolvingActionIds: string[]
  /** Huelga General: nadie juega Robo hasta el inicio del turno de este jugador */
  lockRobberyUntilPlayerTurnId: string | null
  pendingResolution: EmpPendingResolution | null
  handTrim: EmpHandTrim | null
  marketTake: EmpMarketTake | null
  history: EmpHistoryEntry[]
  eventSeq: number
  windowSeq: number
  lastAction: string | null
}

/** Datos mínimos de jugador (compatible con PlayerInfo). */
export type EmpPlayerRef = {
  id: string
  name?: string
  color?: string
  connected?: boolean
}

export type EmpPlayOptions = {
  targetPlayerId?: string
  targetPlayerIds?: string[]
  targetPackageId?: string
}

export type EmpPublicPlayer = {
  id: string
  name: string
  color?: string
  connected?: boolean
  coins: number
  wins: number
  pendingPackageId: string | null
  handCount: number
}

export type EmpPublicWindow = {
  id: string
  kind: EmpResponseKind
  actorPlayerId: string
  respondingPlayerId: string
  actionCardId: string
  targetPackageId: string | null
  targetPlayerId: string | null
  /** true solo para quien debe responder */
  canRespond: boolean
  /** Solo para quien responde: SUS cartas que podría usar; vacío para el resto */
  usableCardIds: string[]
}

export type EmpPublicState = {
  phase: EmpPhase
  goal: number
  seatOrder: string[]
  turnPlayerId: string | null
  turnNumber: number
  mainActionConsumed: boolean
  winnerId: string | null
  viewerId: string
  myCoins: number
  myPendingPackageId: string | null
  /** Solo la mano del espectador (ids de carta; ver cardDef) */
  myHand: string[]
  /** Todos los asientos (incluido el espectador), en orden de asiento */
  players: EmpPublicPlayer[]
  /** Rivales del espectador, en orden de asiento; nunca incluye cartas */
  opponents: EmpPublicPlayer[]
  packageMarketIds: string[]
  packageDiscardIds: string[]
  actionDiscardIds: string[]
  resolvingActionIds: string[]
  packageDrawCount: number
  actionDrawCount: number
  robberyLocked: boolean
  lockRobberyUntilPlayerTurnId: string | null
  responseWindow: EmpPublicWindow | null
  handTrim: (EmpHandTrim & { canTrim: boolean }) | null
  marketTake: (EmpMarketTake & { canTake: boolean }) | null
  /** Pistas de legalidad para el espectador (el servidor sigue validando) */
  playableCardIds: string[]
  canTakePackage: boolean
  canPass: boolean
  canChangeCard: boolean
  history: EmpHistoryEntry[]
  lastAction: string | null
}

/* ───────────────────────────── Helpers internos ───────────────────────────── */

function nm(state: EmpState, id: string | null | undefined): string {
  if (!id) return 'Alguien'
  return state.names[id]?.trim() || id
}

function logEvent(
  state: EmpState,
  e: {
    actorId: string | null
    action: string
    cardId?: string
    targetIds?: string[]
    result: string
    coinDelta?: number
  },
): void {
  state.eventSeq += 1
  const entry: EmpHistoryEntry = {
    seq: state.eventSeq,
    turn: state.turnNumber,
    actorId: e.actorId,
    action: e.action,
    result: e.result,
  }
  if (e.cardId) entry.cardId = e.cardId
  if (e.targetIds?.length) entry.targetIds = [...e.targetIds]
  if (e.coinDelta !== undefined) entry.coinDelta = e.coinDelta
  state.history.push(entry)
  state.lastAction = e.result
}

function cardLabel(id: string): string {
  return findDef(id)?.name ?? id
}

function nextSeat(state: EmpState, fromId: string): string | null {
  const order = state.seatOrder
  if (order.length === 0) return null
  const idx = order.indexOf(fromId)
  return order[((idx < 0 ? 0 : idx) + 1) % order.length] ?? null
}

/** Rivales en orden de asiento empezando por el siguiente al actor. */
function responderOrderAfter(state: EmpState, actorId: string): string[] {
  const order = state.seatOrder
  const n = order.length
  const idx = order.indexOf(actorId)
  if (idx < 0) return []
  const out: string[] = []
  for (let k = 1; k < n; k++) out.push(order[(idx + k) % n]!)
  return out
}

function removeFromArray(arr: string[], id: string): boolean {
  const i = arr.indexOf(id)
  if (i < 0) return false
  arr.splice(i, 1)
  return true
}

function newWindowId(state: EmpState): string {
  state.windowSeq += 1
  return `emp-w${state.windowSeq}`
}

/** Reciclar descartes de acciones. Manos y cartas en resolución nunca están en el descarte. */
function drawAction(state: EmpState): string | null {
  if (state.actionDrawIds.length === 0 && state.actionDiscardIds.length > 0) {
    const n = state.actionDiscardIds.length
    state.actionDrawIds = shuffle(state.actionDiscardIds)
    state.actionDiscardIds = []
    logEvent(state, {
      actorId: null,
      action: 'recycle_actions',
      result: `Se rebarajó el descarte (${n} acciones) para formar el mazo.`,
    })
  }
  return state.actionDrawIds.shift() ?? null
}

/** Reciclar entregados/descartados. Mercado y pendientes nunca están en el descarte. */
function drawPackage(state: EmpState): string | null {
  if (state.packageDrawIds.length === 0 && state.packageDiscardIds.length > 0) {
    const n = state.packageDiscardIds.length
    state.packageDrawIds = shuffle(state.packageDiscardIds)
    state.packageDiscardIds = []
    logEvent(state, {
      actorId: null,
      action: 'recycle_packages',
      result: `Se rebarajaron ${n} paquetes entregados/descartados para formar el mazo.`,
    })
  }
  return state.packageDrawIds.shift() ?? null
}

function refillMarket(state: EmpState): void {
  while (state.packageMarketIds.length < EMP_MARKET_SIZE) {
    const id = drawPackage(state)
    if (!id) break
    state.packageMarketIds.push(id)
  }
}

function refillHand(state: EmpState, playerId: string): void {
  const hand = state.hands[playerId]
  if (!hand) return
  while (hand.length < EMP_HAND_SIZE) {
    const id = drawAction(state)
    if (!id) break
    hand.push(id)
  }
}

function closeResolving(state: EmpState): void {
  if (state.resolvingActionIds.length > 0) {
    state.actionDiscardIds.push(...state.resolvingActionIds)
    state.resolvingActionIds = []
  }
}

function declareWinner(state: EmpState, playerId: string): void {
  state.phase = 'finished'
  state.winnerId = playerId
  state.pendingResolution = null
  state.handTrim = null
  state.marketTake = null
  state.wins[playerId] = (state.wins[playerId] ?? 0) + 1
  logEvent(state, {
    actorId: playerId,
    action: 'win',
    result: `¡${nm(state, playerId)} ganó con ${state.coins[playerId] ?? 0} monedas!`,
  })
}

function addCoins(state: EmpState, playerId: string, delta: number): void {
  state.coins[playerId] = (state.coins[playerId] ?? 0) + delta
}

function packageCoins(packageId: string): number {
  return findDef(packageId)?.coins ?? 0
}

/** Mueve una carta de la mano a "en resolución" y consume la acción principal. */
function spendToResolving(state: EmpState, playerId: string, cardId: string): boolean {
  const hand = state.hands[playerId]
  if (!hand || !removeFromArray(hand, cardId)) return false
  state.resolvingActionIds.push(cardId)
  state.mainActionConsumed = true
  return true
}

/** Cierra el turno: descartes, reposición de mercado y mano, y pasa al siguiente. */
function finishTurn(state: EmpState): void {
  state.pendingResolution = null
  state.handTrim = null
  state.marketTake = null
  closeResolving(state)
  if (state.phase === 'finished') return
  state.phase = 'playing'
  refillMarket(state)
  const pid = state.turnPlayerId
  if (pid) refillHand(state, pid)
  const next = pid ? nextSeat(state, pid) : null
  if (next) {
    state.turnPlayerId = next
    beginEmpTurnDelivery(state)
  }
}

/* ───────────────────────────── Inicio de turno ───────────────────────────── */

/**
 * Fase A de cada turno: desbloquea Huelga si corresponde, reinicia la acción
 * principal y entrega automáticamente el paquete pendiente del jugador activo.
 * @returns true si la partida terminó por victoria
 */
export function beginEmpTurnDelivery(state: EmpState): boolean {
  const pid = state.turnPlayerId
  if (!pid || state.phase === 'finished') return false
  state.turnNumber += 1
  state.mainActionConsumed = false
  state.phase = 'playing'
  state.pendingResolution = null
  state.handTrim = null
  state.marketTake = null
  // La Huelga General termina al comenzar el turno de quien la jugó, antes de entregar
  if (state.lockRobberyUntilPlayerTurnId === pid) {
    state.lockRobberyUntilPlayerTurnId = null
  }
  const pkgId = state.pendingByPlayer[pid]
  if (pkgId) {
    const value = packageCoins(pkgId)
    state.pendingByPlayer[pid] = null
    state.packageDiscardIds.push(pkgId)
    addCoins(state, pid, value)
    logEvent(state, {
      actorId: pid,
      action: 'deliver',
      cardId: pkgId,
      result: `${nm(state, pid)} entregó ${cardLabel(pkgId)}: +${value} ${value === 1 ? 'moneda' : 'monedas'}.`,
      coinDelta: value,
    })
    if ((state.coins[pid] ?? 0) >= EMP_GOAL_COINS) {
      declareWinner(state, pid)
      return true
    }
  }
  return false
}

/* ───────────────────────────── Creación de partida ───────────────────────────── */

function deal(players: readonly EmpPlayerRef[], wins: Record<string, number>): EmpState {
  const seen = new Set<string>()
  const unique = players.filter((p) => {
    if (!p.id || seen.has(p.id)) return false
    seen.add(p.id)
    return true
  })
  const seatOrder = unique.map((p) => p.id)
  const packageDeck = shuffle(EMP_PACKAGE_IDS)
  const actionDeck = shuffle(EMP_ACTION_IDS)

  const hands: Record<string, string[]> = {}
  const coins: Record<string, number> = {}
  const pendingByPlayer: Record<string, string | null> = {}
  const names: Record<string, string> = {}
  const winsOut: Record<string, number> = {}
  for (const p of unique) {
    hands[p.id] = actionDeck.splice(0, EMP_HAND_SIZE)
    coins[p.id] = 0
    pendingByPlayer[p.id] = null
    names[p.id] = p.name?.trim() || p.id
    winsOut[p.id] = wins[p.id] ?? 0
  }
  const market = packageDeck.splice(0, EMP_MARKET_SIZE)

  const starter =
    seatOrder.length > 0 ? seatOrder[Math.floor(Math.random() * seatOrder.length)]! : null

  const state: EmpState = {
    phase: 'playing',
    seatOrder,
    turnPlayerId: starter,
    turnNumber: 0,
    mainActionConsumed: false,
    winnerId: null,
    coins,
    wins: winsOut,
    names,
    pendingByPlayer,
    hands,
    packageDrawIds: packageDeck,
    packageMarketIds: market,
    packageDiscardIds: [],
    actionDrawIds: actionDeck,
    actionDiscardIds: [],
    resolvingActionIds: [],
    lockRobberyUntilPlayerTurnId: null,
    pendingResolution: null,
    handTrim: null,
    marketTake: null,
    history: [],
    eventSeq: 0,
    windowSeq: 0,
    lastAction: null,
  }

  if (starter) {
    logEvent(state, {
      actorId: starter,
      action: 'start',
      result: `Empieza ${nm(state, starter)}. ¡Primero en llegar a ${EMP_GOAL_COINS} monedas gana!`,
    })
    beginEmpTurnDelivery(state)
  }
  return state
}

export function emptyEmpaquetados(players: readonly EmpPlayerRef[]): EmpState {
  return deal(players, {})
}

/** Nueva partida con las 64 cartas; conserva el marcador de victorias. */
export function rematchEmpaquetados(
  state: EmpState,
  players: readonly EmpPlayerRef[],
): EmpState {
  return deal(players, { ...state.wins })
}

/* ───────────────────────────── Legalidad ───────────────────────────── */

function canAct(state: EmpState, playerId: string): boolean {
  return (
    state.phase === 'playing' &&
    state.turnPlayerId === playerId &&
    !state.mainActionConsumed &&
    Array.isArray(state.hands[playerId])
  )
}

function rivalsWithPending(state: EmpState, actorId: string): string[] {
  return state.seatOrder.filter((id) => id !== actorId && Boolean(state.pendingByPlayer[id]))
}

function anyPending(state: EmpState): boolean {
  return state.seatOrder.some((id) => Boolean(state.pendingByPlayer[id]))
}

function packageReplacementAvailable(state: EmpState): boolean {
  return state.packageDrawIds.length + state.packageDiscardIds.length > 0
}

function actionDrawAvailable(state: EmpState): boolean {
  return state.actionDrawIds.length + state.actionDiscardIds.length > 0
}

function eventPossible(state: EmpState, effectId: EmpEffectId, playerId: string): boolean {
  switch (effectId) {
    case 'change_market_one':
      // Después debe tomar 1 del mercado → necesita espacio de pendiente vacío
      return (
        !state.pendingByPlayer[playerId] &&
        state.packageMarketIds.length > 0 &&
        packageReplacementAvailable(state)
      )
    case 'pause_robo':
      return true
    case 'swap_two_pending':
      return state.seatOrder.length >= 2 && anyPending(state)
    case 'rotate_pending':
      return state.seatOrder.length >= 2 && anyPending(state)
    case 'refresh_market':
      // Después debe tomar 1 del mercado → necesita espacio vacío y al menos 1 paquete nuevo
      return !state.pendingByPlayer[playerId] && packageReplacementAvailable(state)
    case 'draw_two_actions':
      return actionDrawAvailable(state)
    default:
      return false
  }
}

function hasLegalPlay(state: EmpState, playerId: string, def: EmpCardDef): boolean {
  switch (def.kind) {
    case 'robbery':
      return (
        !state.lockRobberyUntilPlayerTurnId &&
        !state.pendingByPlayer[playerId] &&
        rivalsWithPending(state, playerId).length > 0
      )
    case 'loss':
      return rivalsWithPending(state, playerId).length > 0
    case 'express':
      return !state.pendingByPlayer[playerId] && state.packageMarketIds.length > 0
    case 'event':
      return eventPossible(state, def.effectId, playerId)
    default:
      return false
  }
}

/** Ids de cartas de la mano que hoy tienen al menos una jugada legal. */
export function empPlayableCardIds(state: EmpState, playerId: string): string[] {
  if (!canAct(state, playerId)) return []
  const hand = state.hands[playerId] ?? []
  const out: string[] = []
  for (const id of hand) {
    const def = findDef(id)
    if (def && hasLegalPlay(state, playerId, def) && !out.includes(id)) out.push(id)
  }
  return out
}

function resolveAttackTarget(
  state: EmpState,
  actorId: string,
  opts: EmpPlayOptions,
): string | null {
  const rivals = rivalsWithPending(state, actorId)
  if (opts.targetPackageId) {
    const owner = rivals.find((id) => state.pendingByPlayer[id] === opts.targetPackageId)
    if (!owner) return null
    if (opts.targetPlayerId && opts.targetPlayerId !== owner) return null
    return owner
  }
  const requested =
    opts.targetPlayerId ??
    (opts.targetPlayerIds?.length === 1 ? opts.targetPlayerIds[0] : undefined)
  if (requested) return rivals.includes(requested) ? requested : null
  return rivals.length === 1 ? rivals[0]! : null
}

function resolveMarketTarget(state: EmpState, requested?: string): string | null {
  if (requested) return state.packageMarketIds.includes(requested) ? requested : null
  return state.packageMarketIds.length === 1 ? state.packageMarketIds[0]! : null
}

/* ───────────────────────────── Acciones principales ───────────────────────────── */

/** Recoger un paquete del mercado como pendiente propio. */
export function applyEmpTakePackage(
  state: EmpState,
  playerId: string,
  packageId: string,
): boolean {
  const forcedTake =
    state.phase === 'awaiting_market_take' &&
    state.marketTake?.playerId === playerId &&
    state.turnPlayerId === playerId

  if (!forcedTake && !canAct(state, playerId)) return false
  if (state.pendingByPlayer[playerId]) return false
  if (!state.packageMarketIds.includes(packageId)) return false

  removeFromArray(state.packageMarketIds, packageId)
  state.pendingByPlayer[playerId] = packageId
  state.mainActionConsumed = true
  state.marketTake = null
  logEvent(state, {
    actorId: playerId,
    action: forcedTake ? 'event_market_take' : 'take_package',
    cardId: packageId,
    result: `${nm(state, playerId)} recogió ${cardLabel(packageId)}.`,
  })
  finishTurn(state)
  return true
}

/** Jugar Robo, Extravío, Exprés o Evento. Protección y Reacción no se juegan así. */
export function applyEmpPlay(
  state: EmpState,
  playerId: string,
  cardId: string,
  opts: EmpPlayOptions = {},
): boolean {
  if (!canAct(state, playerId)) return false
  const hand = state.hands[playerId]
  if (!hand || !hand.includes(cardId)) return false
  const def = findDef(cardId)
  if (!def || def.deck !== 'actions') return false

  switch (def.kind) {
    case 'robbery':
    case 'loss':
      return playAttack(state, playerId, def, opts)
    case 'express':
      return playExpress(state, playerId, def, opts)
    case 'event':
      return playEvent(state, playerId, def, opts)
    default:
      return false
  }
}

function playAttack(
  state: EmpState,
  playerId: string,
  def: EmpCardDef,
  opts: EmpPlayOptions,
): boolean {
  if (def.kind === 'robbery') {
    if (state.lockRobberyUntilPlayerTurnId) return false // Huelga General
    if (state.pendingByPlayer[playerId]) return false // sin espacio
  }
  const targetId = resolveAttackTarget(state, playerId, opts)
  if (!targetId) return false
  const pkgId = state.pendingByPlayer[targetId]
  if (!pkgId) return false

  if (!spendToResolving(state, playerId, def.id)) return false
  logEvent(state, {
    actorId: playerId,
    action: def.kind === 'robbery' ? 'play_robbery' : 'play_loss',
    cardId: def.id,
    targetIds: [targetId],
    result: hasKindInHand(state, targetId, 'protection')
      ? `${nm(state, playerId)} jugó ${def.name} contra ${nm(state, targetId)}. Esperando respuesta.`
      : `${nm(state, playerId)} jugó ${def.name} contra ${nm(state, targetId)}.`,
  })
  // Sin Protección en mano: se aplica al instante (no mostrar "Dejar pasar")
  if (!hasKindInHand(state, targetId, 'protection')) {
    state.phase = 'awaiting_protection'
    state.pendingResolution = {
      id: newWindowId(state),
      kind: 'protection',
      actorPlayerId: playerId,
      respondingPlayerId: targetId,
      responderOrder: [targetId],
      responderIndex: 0,
      actionCardId: def.id,
      targetPackageId: pkgId,
      targetPlayerId: targetId,
    }
    return respondProtection(state, state.pendingResolution, 'pass')
  }
  state.phase = 'awaiting_protection'
  state.pendingResolution = {
    id: newWindowId(state),
    kind: 'protection',
    actorPlayerId: playerId,
    respondingPlayerId: targetId,
    responderOrder: [targetId],
    responderIndex: 0,
    actionCardId: def.id,
    targetPackageId: pkgId,
    targetPlayerId: targetId,
  }
  return true
}

function playExpress(
  state: EmpState,
  playerId: string,
  def: EmpCardDef,
  opts: EmpPlayOptions,
): boolean {
  if (state.pendingByPlayer[playerId]) return false
  const pkgId = resolveMarketTarget(state, opts.targetPackageId)
  if (!pkgId) return false

  if (!spendToResolving(state, playerId, def.id)) return false
  const responders = responderOrderAfter(state, playerId)
  logEvent(state, {
    actorId: playerId,
    action: 'play_express',
    cardId: def.id,
    targetIds: [],
    result: `${nm(state, playerId)} jugó ${def.name} sobre ${cardLabel(pkgId)}.`,
  })
  if (responders.length === 0) {
    resolveExpressDelivery(state, playerId, pkgId)
    return true
  }
  openExpressReactionWindow(state, playerId, def.id, pkgId, responders)
  return true
}

/** Todos pasaron: la Exprés se completa y suma monedas. */
function resolveExpressDelivery(state: EmpState, actorId: string, pkgId: string): void {
  removeFromArray(state.packageMarketIds, pkgId)
  state.packageDiscardIds.push(pkgId)
  const value = packageCoins(pkgId)
  addCoins(state, actorId, value)
  logEvent(state, {
    actorId,
    action: 'express_delivered',
    cardId: pkgId,
    result: `${nm(state, actorId)} entregó ${cardLabel(pkgId)} al instante: +${value} ${value === 1 ? 'moneda' : 'monedas'}.`,
    coinDelta: value,
  })
  if ((state.coins[actorId] ?? 0) >= EMP_GOAL_COINS) declareWinner(state, actorId)
  finishTurn(state)
}

function beginMarketTake(state: EmpState, playerId: string): void {
  state.phase = 'awaiting_market_take'
  state.marketTake = { playerId }
}

function playEvent(
  state: EmpState,
  playerId: string,
  def: EmpCardDef,
  opts: EmpPlayOptions,
): boolean {
  const effect = def.effectId
  if (!eventPossible(state, effect, playerId)) return false
  const who = nm(state, playerId)

  switch (effect) {
    case 'change_market_one': {
      const target = resolveMarketTarget(state, opts.targetPackageId)
      if (!target) return false
      if (!spendToResolving(state, playerId, def.id)) return false
      const replacement = drawPackage(state)
      if (!replacement) return false // imposible: ya validado
      const idx = state.packageMarketIds.indexOf(target)
      state.packageMarketIds[idx] = replacement
      state.packageDiscardIds.push(target)
      logEvent(state, {
        actorId: playerId,
        action: 'event_change_market_one',
        cardId: def.id,
        result: `${who} jugó ${def.name}: ${cardLabel(target)} salió del mercado y entró ${cardLabel(replacement)}. Ahora debe tomar 1 paquete.`,
      })
      beginMarketTake(state, playerId)
      return true
    }
    case 'pause_robo': {
      if (!spendToResolving(state, playerId, def.id)) return false
      state.lockRobberyUntilPlayerTurnId = playerId
      logEvent(state, {
        actorId: playerId,
        action: 'event_pause_robo',
        cardId: def.id,
        result: `${who} jugó ${def.name}: Robo bloqueado hasta su próximo turno.`,
      })
      break
    }
    case 'swap_two_pending': {
      const ids =
        opts.targetPlayerIds ?? (state.seatOrder.length === 2 ? [...state.seatOrder] : undefined)
      if (!ids || ids.length !== 2) return false
      const [a, b] = ids as [string, string]
      if (a === b) return false
      if (!state.seatOrder.includes(a) || !state.seatOrder.includes(b)) return false
      if (!state.pendingByPlayer[a] && !state.pendingByPlayer[b]) return false
      if (!spendToResolving(state, playerId, def.id)) return false
      const pa = state.pendingByPlayer[a] ?? null
      state.pendingByPlayer[a] = state.pendingByPlayer[b] ?? null
      state.pendingByPlayer[b] = pa
      logEvent(state, {
        actorId: playerId,
        action: 'event_swap_two_pending',
        cardId: def.id,
        targetIds: [a, b],
        result: `${who} jugó ${def.name}: ${nm(state, a)} y ${nm(state, b)} intercambiaron paquetes pendientes.`,
      })
      break
    }
    case 'rotate_pending': {
      if (!spendToResolving(state, playerId, def.id)) return false
      const order = state.seatOrder
      const n = order.length
      const old: Record<string, string | null> = {}
      for (const id of order) old[id] = state.pendingByPlayer[id] ?? null
      // A→C, B→A, C→B: el paquete del asiento i lo recibe el asiento anterior (i-1)
      for (let i = 0; i < n; i++) {
        const recipient = order[(i - 1 + n) % n]!
        state.pendingByPlayer[recipient] = old[order[i]!] ?? null
      }
      logEvent(state, {
        actorId: playerId,
        action: 'event_rotate_pending',
        cardId: def.id,
        result: `${who} jugó ${def.name}: todos pasaron su paquete pendiente a la derecha.`,
      })
      break
    }
    case 'refresh_market': {
      if (!spendToResolving(state, playerId, def.id)) return false
      const oldMarket = state.packageMarketIds
      state.packageMarketIds = []
      // Primero se roba (reciclando descartes previos) y luego se descarta el mercado viejo
      for (let i = 0; i < EMP_MARKET_SIZE; i++) {
        const id = drawPackage(state)
        if (!id) break
        state.packageMarketIds.push(id)
      }
      state.packageDiscardIds.push(...oldMarket)
      if (state.packageMarketIds.length === 0) {
        // Sin paquetes nuevos no se puede completar "después toma 1"
        logEvent(state, {
          actorId: playerId,
          action: 'event_refresh_market',
          cardId: def.id,
          result: `${who} jugó ${def.name}: el mercado se vació sin reemplazos.`,
        })
        finishTurn(state)
        return true
      }
      logEvent(state, {
        actorId: playerId,
        action: 'event_refresh_market',
        cardId: def.id,
        result: `${who} jugó ${def.name}: el mercado se renovó. Ahora debe tomar 1 paquete.`,
      })
      beginMarketTake(state, playerId)
      return true
    }
    case 'draw_two_actions': {
      if (!spendToResolving(state, playerId, def.id)) return false
      const hand = state.hands[playerId]!
      let drawn = 0
      for (let i = 0; i < 2; i++) {
        const id = drawAction(state) // la carta jugada está "en resolución": no se recicla
        if (!id) break
        hand.push(id)
        drawn += 1
      }
      logEvent(state, {
        actorId: playerId,
        action: 'event_draw_two_actions',
        cardId: def.id,
        result: `${who} jugó ${def.name} y robó ${drawn} ${drawn === 1 ? 'acción' : 'acciones'}.`,
      })
      if (hand.length > EMP_HAND_SIZE) {
        state.phase = 'awaiting_hand_trim'
        state.handTrim = { playerId, discardCount: hand.length - EMP_HAND_SIZE }
        return true
      }
      break
    }
    default:
      return false
  }

  finishTurn(state)
  return true
}

/** Ruta Alternativa: descartar exactamente las cartas sobrantes hasta quedar en 3. */
export function applyEmpTrimHand(
  state: EmpState,
  playerId: string,
  cardIds: readonly string[],
): boolean {
  const trim = state.handTrim
  if (state.phase !== 'awaiting_hand_trim' || !trim || trim.playerId !== playerId) return false
  const hand = state.hands[playerId]
  if (!hand) return false
  if (new Set(cardIds).size !== cardIds.length) return false
  if (cardIds.length !== trim.discardCount) return false
  if (!cardIds.every((id) => hand.includes(id))) return false

  for (const id of cardIds) {
    removeFromArray(hand, id)
    state.actionDiscardIds.push(id)
  }
  logEvent(state, {
    actorId: playerId,
    action: 'trim_hand',
    targetIds: [],
    result: `${nm(state, playerId)} descartó ${cardIds.length} ${cardIds.length === 1 ? 'carta' : 'cartas'} para quedar con ${EMP_HAND_SIZE}.`,
  })
  finishTurn(state)
  return true
}

/** Cambiar carta: descarta una carta cualquiera de la mano sin efecto. */
export function applyEmpChange(state: EmpState, playerId: string, cardId: string): boolean {
  if (!canAct(state, playerId)) return false
  const hand = state.hands[playerId]
  if (!hand || !removeFromArray(hand, cardId)) return false
  state.actionDiscardIds.push(cardId)
  state.mainActionConsumed = true
  logEvent(state, {
    actorId: playerId,
    action: 'change_card',
    cardId,
    result: `${nm(state, playerId)} cambió una carta (descartó ${cardLabel(cardId)}).`,
  })
  finishTurn(state)
  return true
}

/** Pasar: consume la acción principal sin cambiar el tablero. */
export function applyEmpPass(state: EmpState, playerId: string): boolean {
  if (!canAct(state, playerId)) return false
  state.mainActionConsumed = true
  logEvent(state, {
    actorId: playerId,
    action: 'pass',
    result: `${nm(state, playerId)} pasó el turno.`,
  })
  finishTurn(state)
  return true
}

/* ───────────────────────────── Ventanas de respuesta ───────────────────────────── */

function firstCardOfKind(
  state: EmpState,
  playerId: string,
  kind: EmpCardKind,
  requested?: string,
): string | null {
  const hand = state.hands[playerId] ?? []
  if (requested) {
    return hand.includes(requested) && findDef(requested)?.kind === kind ? requested : null
  }
  return hand.find((id) => findDef(id)?.kind === kind) ?? null
}

function hasKindInHand(state: EmpState, playerId: string, kind: EmpCardKind): boolean {
  return firstCardOfKind(state, playerId, kind) != null
}

/** Avanza la Exprés saltando rivales sin Reacción Rápida. */
function openExpressReactionWindow(
  state: EmpState,
  actorId: string,
  actionCardId: string,
  pkgId: string,
  responders: string[],
): void {
  let index = 0
  while (index < responders.length && !hasKindInHand(state, responders[index]!, 'quick_reaction')) {
    index++
  }
  if (index >= responders.length) {
    resolveExpressDelivery(state, actorId, pkgId)
    return
  }
  state.phase = 'awaiting_reaction'
  state.pendingResolution = {
    id: newWindowId(state),
    kind: 'quick_reaction',
    actorPlayerId: actorId,
    respondingPlayerId: responders[index]!,
    responderOrder: responders,
    responderIndex: index,
    actionCardId,
    targetPackageId: pkgId,
    targetPlayerId: null,
  }
}

/**
 * Responde a la ventana activa (Protección o Reacción Rápida).
 * `windowId` debe coincidir con `pendingResolution.id`.
 */
export function applyEmpRespond(
  state: EmpState,
  playerId: string,
  windowId: string,
  response: EmpResponse,
  cardId?: string,
): boolean {
  const w = state.pendingResolution
  if (!w || state.phase === 'finished') return false
  if (w.id !== windowId) return false
  if (w.respondingPlayerId !== playerId) return false
  if (response !== 'use' && response !== 'pass') return false

  if (w.kind === 'protection') {
    if (state.phase !== 'awaiting_protection') return false
    return respondProtection(state, w, response, cardId)
  }
  if (state.phase !== 'awaiting_reaction') return false
  return respondReaction(state, w, response, cardId)
}

function respondProtection(
  state: EmpState,
  w: EmpPendingResolution,
  response: EmpResponse,
  cardId?: string,
): boolean {
  const defender = w.respondingPlayerId
  const attacker = w.actorPlayerId
  const attackDef = findDef(w.actionCardId)
  const pkgId = w.targetPackageId
  if (!attackDef || !pkgId) return false

  if (response === 'use') {
    const used = firstCardOfKind(state, defender, 'protection', cardId)
    if (!used) return false
    const hand = state.hands[defender]!
    removeFromArray(hand, used)
    state.actionDiscardIds.push(used)
    logEvent(state, {
      actorId: defender,
      action: 'protect',
      cardId: used,
      targetIds: [attacker],
      result: `${nm(state, defender)} usó ${cardLabel(used)}: ${attackDef.name} fue cancelado.`,
    })
    finishTurn(state)
    return true
  }

  // Dejar pasar: se aplica el efecto sobre el paquete (debe seguir en su sitio)
  if (state.pendingByPlayer[defender] !== pkgId) return false
  if (attackDef.kind === 'robbery') {
    if (state.pendingByPlayer[attacker]) return false
    state.pendingByPlayer[defender] = null
    state.pendingByPlayer[attacker] = pkgId
    logEvent(state, {
      actorId: attacker,
      action: 'robbery_resolved',
      cardId: pkgId,
      targetIds: [defender],
      result: `${nm(state, attacker)} robó ${cardLabel(pkgId)} a ${nm(state, defender)}.`,
    })
  } else {
    state.pendingByPlayer[defender] = null
    state.packageDiscardIds.push(pkgId)
    logEvent(state, {
      actorId: attacker,
      action: 'loss_resolved',
      cardId: pkgId,
      targetIds: [defender],
      result: `${nm(state, attacker)} extravió ${cardLabel(pkgId)} de ${nm(state, defender)}.`,
    })
  }
  finishTurn(state)
  return true
}

function respondReaction(
  state: EmpState,
  w: EmpPendingResolution,
  response: EmpResponse,
  cardId?: string,
): boolean {
  const reactor = w.respondingPlayerId
  const actor = w.actorPlayerId
  const pkgId = w.targetPackageId
  if (!pkgId || !state.packageMarketIds.includes(pkgId)) return false

  if (response === 'use') {
    if (state.pendingByPlayer[actor]) return false
    const used = firstCardOfKind(state, reactor, 'quick_reaction', cardId)
    if (!used) return false
    removeFromArray(state.hands[reactor]!, used)
    state.actionDiscardIds.push(used)
    // El paquete pasa del mercado al pendiente del actor; sin monedas ahora
    removeFromArray(state.packageMarketIds, pkgId)
    state.pendingByPlayer[actor] = pkgId
    logEvent(state, {
      actorId: reactor,
      action: 'quick_reaction',
      cardId: used,
      targetIds: [actor],
      result: `${nm(state, reactor)} usó ${cardLabel(used)}: la entrega exprés de ${nm(state, actor)} quedó pendiente.`,
    })
    finishTurn(state)
    return true
  }

  // Dejar pasar: siguiente con Reacción Rápida, o entrega si nadie puede responder
  let nextIndex = w.responderIndex + 1
  while (
    nextIndex < w.responderOrder.length &&
    !hasKindInHand(state, w.responderOrder[nextIndex]!, 'quick_reaction')
  ) {
    nextIndex++
  }
  if (nextIndex < w.responderOrder.length) {
    w.responderIndex = nextIndex
    w.respondingPlayerId = w.responderOrder[nextIndex]!
    state.lastAction = `${nm(state, reactor)} dejó pasar. Responde ${nm(state, w.respondingPlayerId)}.`
    return true
  }
  resolveExpressDelivery(state, actor, pkgId)
  return true
}

/* ───────────────────────────── Estado público por jugador ───────────────────────────── */

export function publicEmpaquetados(
  state: EmpState,
  viewerId: string,
  players?: readonly { id: string; name?: string; color?: string; connected?: boolean }[],
): EmpPublicState {
  const meta = new Map((players ?? []).map((p) => [p.id, p]))

  const toPublic = (id: string): EmpPublicPlayer => {
    const m = meta.get(id)
    const out: EmpPublicPlayer = {
      id,
      name: m?.name?.trim() || state.names[id]?.trim() || id,
      coins: state.coins[id] ?? 0,
      wins: state.wins[id] ?? 0,
      pendingPackageId: state.pendingByPlayer[id] ?? null,
      handCount: state.hands[id]?.length ?? 0,
    }
    if (m?.color) out.color = m.color
    if (m?.connected !== undefined) out.connected = m.connected
    return out
  }

  const seated = state.seatOrder.includes(viewerId)
  const myHand = seated ? [...(state.hands[viewerId] ?? [])] : []
  const allPlayers = state.seatOrder.map(toPublic)

  const w = state.pendingResolution
  let responseWindow: EmpPublicWindow | null = null
  if (w) {
    const isResponder = seated && w.respondingPlayerId === viewerId
    const usableKind: EmpCardKind = w.kind === 'protection' ? 'protection' : 'quick_reaction'
    const usableCardIds = isResponder
      ? myHand.filter((id) => findDef(id)?.kind === usableKind)
      : []
    responseWindow = {
      id: w.id,
      kind: w.kind,
      actorPlayerId: w.actorPlayerId,
      respondingPlayerId: w.respondingPlayerId,
      actionCardId: w.actionCardId,
      targetPackageId: w.targetPackageId,
      targetPlayerId: w.targetPlayerId,
      // Solo si realmente puede jugar una carta de respuesta
      canRespond: isResponder && usableCardIds.length > 0,
      usableCardIds,
    }
  }

  const trim = state.handTrim
  const marketTake = state.marketTake
  const myTurnOpen = seated && canAct(state, viewerId)
  const canForcedMarketTake =
    seated &&
    state.phase === 'awaiting_market_take' &&
    marketTake?.playerId === viewerId &&
    !state.pendingByPlayer[viewerId] &&
    state.packageMarketIds.length > 0

  return {
    phase: state.phase,
    goal: EMP_GOAL_COINS,
    seatOrder: [...state.seatOrder],
    turnPlayerId: state.turnPlayerId,
    turnNumber: state.turnNumber,
    mainActionConsumed: state.mainActionConsumed,
    winnerId: state.winnerId,
    viewerId,
    myCoins: seated ? (state.coins[viewerId] ?? 0) : 0,
    myPendingPackageId: seated ? (state.pendingByPlayer[viewerId] ?? null) : null,
    myHand,
    players: allPlayers,
    opponents: allPlayers.filter((p) => p.id !== viewerId),
    packageMarketIds: [...state.packageMarketIds],
    packageDiscardIds: [...state.packageDiscardIds],
    actionDiscardIds: [...state.actionDiscardIds],
    resolvingActionIds: [...state.resolvingActionIds],
    packageDrawCount: state.packageDrawIds.length,
    actionDrawCount: state.actionDrawIds.length,
    robberyLocked: Boolean(state.lockRobberyUntilPlayerTurnId),
    lockRobberyUntilPlayerTurnId: state.lockRobberyUntilPlayerTurnId,
    responseWindow,
    handTrim: trim ? { ...trim, canTrim: seated && trim.playerId === viewerId } : null,
    marketTake: marketTake
      ? { ...marketTake, canTake: Boolean(canForcedMarketTake) }
      : null,
    playableCardIds: myTurnOpen ? empPlayableCardIds(state, viewerId) : [],
    canTakePackage:
      (myTurnOpen && !state.pendingByPlayer[viewerId] && state.packageMarketIds.length > 0) ||
      Boolean(canForcedMarketTake),
    canPass: myTurnOpen,
    canChangeCard: myTurnOpen && myHand.length > 0,
    history: state.history.map((h) => ({
      ...h,
      ...(h.targetIds ? { targetIds: [...h.targetIds] } : {}),
    })),
    lastAction: state.lastAction,
  }
}

/* ───────────────────────────── Invariantes (tests / depuración) ───────────────────────────── */

/** Devuelve la lista de violaciones de invariantes; vacía si todo está bien. */
export function validateEmpState(state: EmpState): string[] {
  const errors: string[] = []
  const seen = new Map<string, string>()
  const place = (zone: string, ids: ReadonlyArray<string | null | undefined>) => {
    for (const id of ids) {
      if (!id) continue
      if (!CARD_BY_ID.has(id)) errors.push(`id desconocido ${id} en ${zone}`)
      else if (seen.has(id)) errors.push(`id duplicado ${id} en ${zone} y ${seen.get(id)}`)
      else seen.set(id, zone)
    }
  }
  place('packageDraw', state.packageDrawIds)
  place('packageMarket', state.packageMarketIds)
  place('packageDiscard', state.packageDiscardIds)
  place('actionDraw', state.actionDrawIds)
  place('actionDiscard', state.actionDiscardIds)
  place('resolving', state.resolvingActionIds)
  for (const id of state.seatOrder) {
    place(`pending:${id}`, [state.pendingByPlayer[id]])
    place(`hand:${id}`, state.hands[id] ?? [])
    const c = state.coins[id]
    if (c === undefined || !Number.isInteger(c) || c < 0) errors.push(`monedas inválidas de ${id}`)
  }
  if (seen.size !== EMPAQUETADOS_CARDS.length) {
    errors.push(`se esperaban ${EMPAQUETADOS_CARDS.length} cartas en zonas, hay ${seen.size}`)
  }
  if (state.packageMarketIds.length > EMP_MARKET_SIZE) errors.push('mercado > 3')
  const packageZones = ['packageDraw', 'packageMarket', 'packageDiscard']
  for (const [id, zone] of seen) {
    const isPackage = CARD_BY_ID.get(id)?.deck === 'packages'
    const inPackageZone = packageZones.includes(zone) || zone.startsWith('pending:')
    if (isPackage !== inPackageZone) errors.push(`carta ${id} en zona incorrecta (${zone})`)
  }
  return errors
}
