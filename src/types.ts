import type {
  MiniClientToServer,
  MiniServerToClient,
} from './games/minitypes'

export type Edge = -1 | 0 | 1 // blank | flat | tab

export type PieceEdges = {
  top: Edge
  right: Edge
  bottom: Edge
  left: Edge
}

export type PieceState = {
  id: number
  col: number
  row: number
  x: number
  y: number
  rotation: number
  groupId: number
  /** Pieza ya colocada en su sitio final: no se puede mover */
  locked: boolean
  /** Jugador que está moviendo la pieza (bloqueo coop) */
  heldBy?: string | null
}

export type PlayerInfo = {
  id: string
  name: string
  color: string
  /** Solo en snapshots: el jugador tiene socket activo en la sala */
  connected?: boolean
}

export type RoomConfig = {
  roomId: string
  imageId: string
  imageUrl: string
  /** width / height de la foto (para no deformar el puzzle) */
  imageAspect: number
  /** width / height del área de juego del anfitrión (aprovechar la pantalla) */
  viewAspect: number
  cols: number
  rows: number
  seed: number
  boardWidth: number
  boardHeight: number
  pieceWidth: number
  pieceHeight: number
}

export type RoomSnapshot = RoomConfig & {
  pieces: PieceState[]
  players: PlayerInfo[]
  hostId: string
  started: boolean
  completed: boolean
}

type PuzzleClientToServer = {
  createRoom: (
    payload: {
      playerName: string
      imageId: string
      imageUrl: string
      imageAspect: number
      viewAspect: number
      cols: number
      rows: number
    },
    ack: (result: { ok: true; room: RoomSnapshot } | { ok: false; error: string }) => void,
  ) => void
  joinRoom: (
    payload: { roomId: string; playerName: string },
    ack: (result: { ok: true; room: RoomSnapshot } | { ok: false; error: string }) => void,
  ) => void
  startGame: () => void
  restartPuzzle: () => void
  changePuzzle: (payload: {
    imageId: string
    imageUrl: string
    imageAspect: number
    viewAspect: number
    cols: number
    rows: number
  }) => void
  updatePieces: (payload: { pieces: PieceState[]; completed?: boolean }) => void
  /** Reserva un grupo de piezas mientras se arrastran */
  claimPieces: (payload: { pieceIds: number[] }) => void
  releasePieces: (payload: { pieceIds: number[] }) => void
  cursorMove: (payload: { x: number; y: number }) => void
  /** Reajusta el tablero al aspect del viewport (p. ej. al girar el celular). */
  adaptView: (payload: { viewAspect: number }) => void
}

type PuzzleServerToClient = {
  roomUpdated: (room: RoomSnapshot) => void
  piecesUpdated: (payload: { pieces: PieceState[]; completed: boolean; fromId: string }) => void
  playerCursor: (payload: { playerId: string; x: number; y: number; color: string }) => void
  playerLeft: (payload: { playerId: string }) => void
  error: (message: string) => void
}

export type ClientToServerEvents = PuzzleClientToServer & MiniClientToServer
export type ServerToClientEvents = PuzzleServerToClient & MiniServerToClient
