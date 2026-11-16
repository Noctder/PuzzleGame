import type { PlayerInfo } from '../types'

export type MiniKind =
  | 'connect4'
  | 'battleship'
  | 'wyr'
  | 'uno'
  | 'epidemia'
  | 'bowling'
  | 'ahorcado'
  | 'adivina'
  | 'empaquetados'

export type { UnoPublicState, UnoCard, UnoColor } from './unoLogic'
export type { EpiPublicState, EpiCard, EpiColor } from './epidemiaLogic'
export type { BowlPublicState } from './bowlingLogic'
export type { AhPublicState } from './ahorcadoLogic'
export type { AqPublicState } from './adivinaLogic'
export type { EmpPublicState } from './empaquetadosLogic'

export type MiniLobbySnapshot = {
  roomId: string
  kind: MiniKind
  players: PlayerInfo[]
  hostId: string
  started: boolean
  /** Capacidad de la sala (Uno 2/3; resto suele ser 2) */
  maxPlayers?: number
  /** Partida en curso con alguien ausente: no se reinicia; puede volver a unirse */
  waitingRejoin?: boolean
}

export type C4Cell = '' | 'R' | 'Y'

export type C4State = {
  board: C4Cell[]
  turn: 'R' | 'Y'
  marks: Record<string, 'R' | 'Y'>
  winner: 'R' | 'Y' | 'draw' | null
  scores: Record<string, number>
  /** Última ficha colocada (para animar caída) */
  lastMove: { index: number; mark: 'R' | 'Y' } | null
  /** Índices de la línea ganadora (vacío si empate / sin ganador) */
  winningCells: number[]
}

export type BnShipDef = {
  id: string
  length: number
  /** Celdas ocupadas; null si aún no colocado */
  cells: { row: number; col: number }[] | null
}

export type BnShotResult = 'hit' | 'miss' | 'sunk'

/** Estado interno completo (servidor). No se manda tal cual al rival. */
export type BnState = {
  phase: 'placing' | 'battle' | 'finished'
  size: number
  turnPlayerId: string | null
  winnerId: string | null
  scores: Record<string, number>
  boards: Record<
    string,
    {
      ships: BnShipDef[]
      /** Disparos recibidos: "r,c" → hit | miss */
      shots: Record<string, 'hit' | 'miss'>
      ready: boolean
    }
  >
  lastShot: {
    by: string
    row: number
    col: number
    result: BnShotResult
  } | null
}

/** Vista personalizada (niebla de guerra) que recibe cada cliente */
export type BnCell = '' | 'ship' | 'hit' | 'miss'

export type BnPublicState = {
  phase: 'placing' | 'battle' | 'finished'
  size: number
  turnPlayerId: string | null
  winnerId: string | null
  scores: Record<string, number>
  meReady: boolean
  opponentReady: boolean
  /** Flota propia (con celdas si ya colocada) */
  myShips: BnShipDef[]
  /** Tablero propio: barcos + disparos recibidos */
  myGrid: BnCell[]
  /** Tablero enemigo: solo disparos propios (hit/miss); barcos vivos ocultos */
  enemyGrid: BnCell[]
  /** Barcos enemigos ya hundidos (revelados en el tablero rival) */
  enemySunkShips?: BnShipDef[]
  lastShot: BnState['lastShot']
}

export type WyrQuestion = {
  id: number
  a: string
  b: string
}

export type WyrHistoryEntry = {
  questionId: number
  aLabel: string
  bLabel: string
  votes: Record<string, 'a' | 'b'>
  matched: boolean
}

export type WyrState = {
  questionIndex: number
  question: WyrQuestion
  /** Orden aleatorio de índices del banco (por sesión) */
  questionOrder: number[]
  votes: Record<string, 'a' | 'b' | null>
  revealed: boolean
  /** Marca del servidor cuando ambos votaron (para no saltar la revelación) */
  revealedAt: number | null
  total: number
  matches: number
  answered: number
  streak: number
  bestStreak: number
  history: WyrHistoryEntry[]
  phase: 'playing' | 'finished'
}

export type MiniRoomSnapshot = MiniLobbySnapshot & {
  c4?: C4State
  /** Vista filtrada; en servidor el room guarda BnState completo */
  bn?: BnPublicState
  wyr?: WyrState
  /** Vista filtrada de ¡Uno! */
  uno?: import('./unoLogic').UnoPublicState
  /** Vista filtrada de ¡Epidemia! */
  epi?: import('./epidemiaLogic').EpiPublicState
  /** Boliche (estado público) */
  bowl?: import('./bowlingLogic').BowlPublicState
  /** Ahorcado (coop o versus; vista filtrada por jugador) */
  ah?: import('./ahorcadoLogic').AhPublicState
  /** Adivina quién (secretos filtrados por jugador) */
  aq?: import('./adivinaLogic').AqPublicState
  /** Empaquetados (mano filtrada por jugador) */
  empaquetados?: import('./empaquetadosLogic').EmpPublicState
}

export type MiniClientToServer = {
  createMiniRoom: (
    payload: {
      kind: MiniKind
      playerName: string
      playerId: string
      /** Solo ahorcado: modo al crear la sala */
      ahMode?: import('./ahorcadoLogic').AhMode
      /** Capacidad de sala (Uno/Empaquetados 2–4, Epidemia 2–3) */
      maxPlayers?: 2 | 3 | 4
    },
    ack: (result: { ok: true; room: MiniRoomSnapshot } | { ok: false; error: string }) => void,
  ) => void
  joinMiniRoom: (
    payload: { roomId: string; playerName: string; playerId: string; kind: MiniKind },
    ack: (result: { ok: true; room: MiniRoomSnapshot } | { ok: false; error: string }) => void,
  ) => void
  /** Unirse solo con código (detecta el juego en el servidor). */
  quickJoinMiniRoom: (
    payload: { roomId: string; playerName: string; playerId: string },
    ack: (result: { ok: true; room: MiniRoomSnapshot } | { ok: false; error: string }) => void,
  ) => void
  /** Reenganche tras pérdida de socket (móvil / red). */
  resumeMiniRoom: (
    payload: { roomId: string; playerId: string; playerName: string; kind?: MiniKind },
    ack: (result: { ok: true; room: MiniRoomSnapshot } | { ok: false; error: string }) => void,
  ) => void
  /** ¿Tengo una sala mini activa? (para “Regresar / Volver a unirse”). */
  findMyMiniRoom: (
    payload: { playerId: string; kind?: MiniKind },
    ack: (
      result:
        | { ok: true; room: MiniRoomSnapshot | null }
        | { ok: false; error: string },
    ) => void,
  ) => void
  /** Salida voluntaria al menú: si la sala queda vacía, se destruye. */
  leaveMiniRoom: () => void
  miniStart: () => void
  c4Move: (payload: { col: number }) => void
  c4Rematch: () => void
  bnPlace: (payload: {
    shipId: string
    row: number
    col: number
    horizontal: boolean
  }) => void
  bnUnplace: (payload: { shipId: string }) => void
  /** Coloca toda la flota al azar (fase placing) */
  bnAutoPlace: () => void
  bnReady: () => void
  bnFire: (payload: { row: number; col: number }) => void
  bnRematch: () => void
  wyrVote: (payload: { choice: 'a' | 'b' }) => void
  wyrNext: () => void
  wyrRestart: () => void
  unoPlay: (payload: {
    cardId?: string
    cardIds?: string[]
    color?: import('./unoLogic').UnoColor
    /** Objetivo de la carta intercambio (3+ jugadores, si swapHands) */
    targetPlayerId?: string
    /** Intercambio: true = cambiar manos; false = solo color */
    swapHands?: boolean
  }) => void
  unoDraw: () => void
  unoRematch: () => void
  unoSetRules: (payload: Partial<import('./unoLogic').UnoHouseRules>) => void
  epiPlay: (payload: {
    cardId: string
    targetPlayerId?: string
    targetIndex?: number
    sourceIndex?: number
  }) => void
  epiDiscard: (payload: { cardIds: string[] }) => void
  epiRematch: () => void
  bowlThrow: (payload: {
    aim: number
    power: number
    hook?: number
    knocked?: number
    standingAfter?: boolean[]
    gutter?: boolean
    releasePosition?: number
    releaseVelocity?: number
    releaseAngle?: number
  }) => void
  /** Aviso inmediato al soltar (para que el rival anime en paralelo). */
  bowlThrowStart: (payload: {
    pinsBefore: boolean[]
    releasePosition: number
    releaseVelocity: number
    releaseAngle: number
  }) => void
  bowlRematch: () => void
  /** Reacción burlesca (emoji) hacia el rival. */
  bowlReact: (payload: { emoji: string }) => void
  /** Reacción compartida entre minijuegos (solo la ve el rival). */
  miniReact: (payload: { emoji: string }) => void
  ahGuess: (payload: { letter: string }) => void
  ahPickCard: (payload: { cardId: string }) => void
  /** Solo anfitrión; puede cambiar modo en la revancha */
  ahRematch: (payload?: { mode?: import('./ahorcadoLogic').AhMode }) => void
  aqPick: (payload: { characterId: string }) => void
  aqFlip: (payload: { characterId: string; faceUp?: boolean }) => void
  aqAsk: (payload: { questionId?: string; customText?: string }) => void
  /** Rival responde Sí/No a la pregunta pendiente */
  aqAnswer: (payload: { answer: boolean }) => void
  aqGuess: (payload: { characterId: string }) => void
  aqRematch: () => void
  empaquetadosTakePackage: (payload: { packageId: string }) => void
  empaquetadosPlay: (payload: {
    cardId: string
    targetPlayerId?: string
    targetPlayerIds?: string[]
    targetPackageId?: string
  }) => void
  empaquetadosChange: (payload: { cardId: string }) => void
  empaquetadosPass: () => void
  empaquetadosRespond: (payload: {
    windowId: string
    response: 'use' | 'pass'
    cardId?: string
  }) => void
  empaquetadosTrimHand: (payload: { cardIds: string[] }) => void
  empaquetadosRematch: () => void
}

export type MiniServerToClient = {
  miniRoomUpdated: (room: MiniRoomSnapshot) => void
  bowlReaction: (payload: { playerId: string; name: string; emoji: string }) => void
  miniReaction: (payload: { playerId: string; name: string; emoji: string }) => void
  bowlThrowStart: (payload: {
    playerId: string
    pinsBefore: boolean[]
    releasePosition: number
    releaseVelocity: number
    releaseAngle: number
  }) => void
}
