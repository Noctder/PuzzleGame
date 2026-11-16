import cors from 'cors'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import fs from 'node:fs'
import express from 'express'
import { createServer } from 'http'
import { Server } from 'socket.io'
import type {
  ClientToServerEvents,
  PieceState,
  PlayerInfo,
  RoomSnapshot,
  ServerToClientEvents,
} from '../src/types'
import type { MiniKind } from '../src/games/minitypes'
import { getBoardOrigin, slotPosition } from '../src/puzzle/snap'
import { scatterPiecesNeat } from '../src/puzzle/trayLayout'
import {
  allShipsPlaced,
  applyBnFire,
  checkConnect4Winner,
  dropConnect4,
  emptyBattleship,
  emptyConnect4,
  emptyWyr,
  initKindState,
  miniPausedForRejoin,
  nextWyr,
  publicMini,
  randomPlaceFleet,
  revealWyr,
  tryPlaceShip,
  unplaceShip,
  type MiniRoom,
} from './mini'
import { applyUnoDraw, applyUnoPlay, applyUnoRules, rematchUno } from './uno'
import { applyEpiDiscard, applyEpiPlay, rematchEpidemia } from './epidemia'
import { applyBowlThrow, rematchBowling } from './bowling'
import {
  ahShouldKeepVersusDeal,
  applyAhGuess,
  applyAhPickCard,
  rematchAhorcado,
} from './ahorcado'
import {
  applyEmpChange,
  applyEmpPass,
  applyEmpPlay,
  applyEmpRespond,
  applyEmpTakePackage,
  applyEmpTrimHand,
  rematchEmpaquetados,
} from './empaquetados'
import {
  applyAdivinaAnswer,
  applyAdivinaAsk,
  applyAdivinaFlip,
  applyAdivinaGuess,
  applyAdivinaPick,
  rematchAdivina,
} from './adivina'
import type { AhMode } from '../src/games/ahorcadoLogic'
import type { UnoColor, UnoHouseRules } from '../src/games/unoLogic'
import { DEFAULT_UNO_RULES } from '../src/games/unoLogic'

const PORT = Number(process.env.PORT) || 3001
const PLAYER_COLORS = ['#ff6b6b', '#4ecdc4', '#ffe66d', '#a29bfe']

type Room = RoomSnapshot & {
  sockets: Map<string, string> // socketId -> playerId
}

const rooms = new Map<string, Room>()
const miniRooms = new Map<string, MiniRoom>()

type StoredImage = {
  buffer: Buffer
  mimeType: string
}

const uploadedImages = new Map<string, StoredImage>()
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024

function isUploadImageId(imageId: string) {
  return imageId.startsWith('upload-')
}

function releaseImage(imageId: string | undefined) {
  if (!imageId || !isUploadImageId(imageId)) return
  uploadedImages.delete(imageId)
}

function releaseRoomImage(room: Room) {
  releaseImage(room.imageId)
}

function newUploadId() {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789'
  let id = 'upload-'
  for (let i = 0; i < 10; i++) {
    id += alphabet[Math.floor(Math.random() * alphabet.length)]
  }
  return id
}

function roomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 5; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)]
  }
  return code
}

function uniqueRoomCode() {
  let id = roomCode()
  while (rooms.has(id) || miniRooms.has(id)) id = roomCode()
  return id
}

function scatterPieces(
  cols: number,
  rows: number,
  boardWidth: number,
  boardHeight: number,
  pieceWidth: number,
  pieceHeight: number,
  seed: number,
): PieceState[] {
  return scatterPiecesNeat(cols, rows, boardWidth, boardHeight, pieceWidth, pieceHeight, seed)
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v))
}

function isValidGrid(cols: number, rows: number) {
  return cols >= 2 && rows >= 2 && cols <= 16 && rows <= 16 && cols * rows <= 160
}

function normalizeAspect(aspect: number | undefined) {
  if (!aspect || !Number.isFinite(aspect) || aspect <= 0.2 || aspect > 5) {
    return 1
  }
  return aspect
}

function normalizeViewAspect(aspect: number | undefined) {
  if (!aspect || !Number.isFinite(aspect) || aspect < 0.45 || aspect > 3.2) {
    return 16 / 9
  }
  // Tablero compartido SIEMPRE apaisado: si un móvil en vertical manda aspect < 1,
  // no convertir el puzzle en columna (rompe la vista del compañero en PC).
  return Math.max(aspect, 1.35)
}

/**
 * Maximiza el área de armado en lienzo apaisado (PC + móvil horizontal).
 * Fotos cuadradas: rejilla grande con bandejas laterales.
 */
function computeBoardMetrics(
  cols: number,
  rows: number,
  imageAspect?: number,
  viewAspect?: number,
) {
  const vAspect = normalizeViewAspect(viewAspect)
  const boardHeight = vAspect >= 1.6 ? 780 : vAspect >= 1.2 ? 880 : 1000
  const boardWidth = Math.round(clamp(boardHeight * vAspect, 880, 3600))
  const aspect = normalizeAspect(imageAspect)
  const total = cols * rows
  const wide = boardWidth / boardHeight >= 1.35
  const squarePuzzle = Math.abs(aspect - 1) < 0.12 || cols === rows

  let pieceWidth = 28
  let pieceHeight = 28

  if (squarePuzzle) {
    // Armado centrado + bandejas laterales. En tablet / panel estrecho el alto
    // impone piezas grandes y el margen lateral queda < 1 pieza → se pegan.
    // Reducimos el tamaño de pieza hasta que quepan N columnas por lado.
    let sideTrayFactor = wide ? 0.58 : 0.48
    let endTrayFactor = wide ? 0.18 : 0.36
    if (total >= 100) {
      sideTrayFactor = wide ? 2.6 : 2.0
      endTrayFactor = wide ? 0.45 : 0.42
    } else if (total >= 64) {
      sideTrayFactor = wide ? 1.35 : 1.1
      endTrayFactor = wide ? 0.28 : 0.4
    } else if (total >= 36) {
      sideTrayFactor = wide ? 0.95 : 0.8
      endTrayFactor = wide ? 0.22 : 0.38
    } else if (total >= 25) {
      sideTrayFactor = wide ? 0.72 : 0.6
    } else if (total <= 16) {
      // Fácil/Medio: piezas grandes; sin margen real el scatter cae EN el armado
      sideTrayFactor = wide ? 1.05 : 0.9
      endTrayFactor = wide ? 0.38 : 0.45
    }
    // Aspecto tipo tablet (~4:3 / 3:2): más bandeja
    if (vAspect < 1.55) {
      sideTrayFactor *= 1.25
      endTrayFactor = Math.max(endTrayFactor, total <= 16 ? 0.4 : 0.26)
    }

    const minPiece = total >= 100 ? 22 : total >= 64 ? 26 : total >= 36 ? 28 : total <= 16 ? 40 : 32
    let piece = Math.max(
      minPiece,
      Math.floor(
        Math.min(
          boardHeight / (rows + 2 * endTrayFactor),
          boardWidth / (cols + 2 * sideTrayFactor),
        ),
      ),
    )

    // Columnas laterales deseadas para no amontonar (packer de ayer intacto)
    const perSide = Math.ceil(total / 2)
    const sideColsWanted =
      total >= 100 ? 4 : total >= 64 ? 3 : total >= 25 ? 2 : 1
    const gapApprox = 6

    for (let guard = 0; guard < 80; guard++) {
      const targetW = cols * piece
      const originX = (boardWidth - targetW) / 2
      const padApprox = Math.max(8, Math.ceil(piece * 0.08))
      // Ancho útil real (como computeSideTraySlots); antes se ignoraba el pad
      const leftBandW = originX - gapApprox - piece - padApprox
      const rowsFit = Math.max(1, Math.floor((boardHeight - 24) / piece) + 1)
      const colsNeeded = Math.max(sideColsWanted, Math.ceil(perSide / rowsFit))
      // 0.92: permite solape leve; lo importante es no colapsar a 1 columna
      if (leftBandW >= piece * colsNeeded * 0.92) break
      if (piece <= minPiece) break
      piece -= 1
    }

    pieceWidth = piece
    pieceHeight = piece
    return { boardWidth, boardHeight, pieceWidth, pieceHeight }
  }

  const boardMin = Math.min(boardWidth, boardHeight)
  const maxTrayRatio =
    total <= 12 ? 0.1 : total <= 24 ? 0.12 : total <= 50 ? 0.14 : total <= 100 ? 0.16 : 0.18
  const maxTray = boardMin * maxTrayRatio

  let trayX = boardMin * Math.min(wide ? 0.12 : 0.08, maxTrayRatio)
  let trayY = boardMin * Math.min(wide ? 0.05 : 0.08, maxTrayRatio)

  for (let attempt = 0; attempt < 14; attempt++) {
    const availW = Math.max(240, boardWidth - trayX * 2)
    const availH = Math.max(240, boardHeight - trayY * 2)

    let targetW: number
    let targetH: number
    if (aspect >= availW / availH) {
      targetW = availW
      targetH = availW / aspect
    } else {
      targetH = availH
      targetW = availH * aspect
    }

    pieceWidth = Math.max(28, Math.floor(targetW / cols))
    pieceHeight = Math.max(28, Math.floor(targetH / rows))

    const needed = Math.ceil(Math.min(pieceWidth, pieceHeight) * 1.08 + 8)
    const nextTrayY = clamp(needed, 28, maxTray)
    const nextTrayX = clamp(needed * (wide ? 1.35 : 1), 36, maxTray * (wide ? 1.6 : 1))

    if (Math.abs(nextTrayX - trayX) < 1.5 && Math.abs(nextTrayY - trayY) < 1.5) {
      trayX = nextTrayX
      trayY = nextTrayY
      break
    }
    trayX = nextTrayX
    trayY = nextTrayY
  }

  {
    const availW = Math.max(240, boardWidth - trayX * 2)
    const availH = Math.max(240, boardHeight - trayY * 2)
    let targetW: number
    let targetH: number
    if (aspect >= availW / availH) {
      targetW = availW
      targetH = availW / aspect
    } else {
      targetH = availH
      targetW = availH * aspect
    }
    pieceWidth = Math.max(28, Math.floor(targetW / cols))
    pieceHeight = Math.max(28, Math.floor(targetH / rows))
  }

  return { boardWidth, boardHeight, pieceWidth, pieceHeight }
}

function buildPuzzleLayout(
  cols: number,
  rows: number,
  imageAspect?: number,
  viewAspect?: number,
) {
  const metrics = computeBoardMetrics(cols, rows, imageAspect, viewAspect)
  const seed = Math.floor(Math.random() * 1_000_000_000)
  return {
    ...metrics,
    seed,
    pieces: scatterPieces(
      cols,
      rows,
      metrics.boardWidth,
      metrics.boardHeight,
      metrics.pieceWidth,
      metrics.pieceHeight,
      seed,
    ),
  }
}

/** Reajusta el tablero al viewport sin reiniciar la partida. */
function adaptPiecesToMetrics(
  pieces: PieceState[],
  cols: number,
  rows: number,
  old: { boardWidth: number; boardHeight: number; pieceWidth: number; pieceHeight: number },
  next: { boardWidth: number; boardHeight: number; pieceWidth: number; pieceHeight: number },
): PieceState[] {
  const sx = next.boardWidth / old.boardWidth
  const sy = next.boardHeight / old.boardHeight
  const { originX, originY } = getBoardOrigin(
    next.boardWidth,
    next.boardHeight,
    cols,
    rows,
    next.pieceWidth,
    next.pieceHeight,
  )
  const pad = 4

  return pieces.map((p) => {
    if (p.locked) {
      const slot = slotPosition(p, originX, originY, next.pieceWidth, next.pieceHeight)
      return { ...p, x: slot.x, y: slot.y }
    }
    return {
      ...p,
      x: clamp(p.x * sx, pad, next.boardWidth - next.pieceWidth - pad),
      y: clamp(p.y * sy, pad, next.boardHeight - next.pieceHeight - pad),
    }
  })
}

function publicRoom(room: Room): RoomSnapshot {
  const { sockets: _sockets, ...rest } = room
  return rest
}

const app = express()
app.use(cors())
app.get('/health', (_req, res) => {
  res.json({ ok: true })
})

app.post(
  '/api/images',
  express.raw({ type: ['image/jpeg', 'application/octet-stream'], limit: '2mb' }),
  (req, res) => {
    try {
      const body = req.body
      if (!Buffer.isBuffer(body) || body.length === 0) {
        res.status(400).json({ error: 'No se recibió ninguna imagen.' })
        return
      }
      if (body.length > MAX_UPLOAD_BYTES) {
        res.status(413).json({ error: 'La imagen comprimida supera 2 MB.' })
        return
      }

      const id = newUploadId()
      uploadedImages.set(id, {
        buffer: body,
        mimeType: 'image/jpeg',
      })
      res.json({ id, url: `/api/images/${id}` })
    } catch {
      res.status(500).json({ error: 'No se pudo guardar la imagen.' })
    }
  },
)

app.get('/api/images/:id', (req, res) => {
  const id = req.params.id
  const stored = uploadedImages.get(id)
  if (!stored) {
    res.status(404).json({ error: 'Imagen no encontrada.' })
    return
  }
  res.setHeader('Content-Type', stored.mimeType)
  res.setHeader('Cache-Control', 'public, max-age=3600')
  res.send(stored.buffer)
})

const httpServer = createServer(app)
const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: { origin: '*' },
  // Móvil: al ir a WhatsApp el socket tarda en caer; más margen evita cortes falsos
  pingInterval: 25000,
  pingTimeout: 60000,
})

/** Lobby: gracia corta. Partida empezada: más tiempo (móvil / pestaña / red). */
const MINI_GRACE_MS = 90_000
const MINI_STARTED_GRACE_MS = 10 * 60_000
const miniDisconnectTimers = new Map<string, ReturnType<typeof setTimeout>>()

function miniGraceKey(roomId: string, playerId: string) {
  return `${roomId}:${playerId}`
}

function cancelMiniGrace(roomId: string, playerId: string) {
  const key = miniGraceKey(roomId, playerId)
  const t = miniDisconnectTimers.get(key)
  if (t) {
    clearTimeout(t)
    miniDisconnectTimers.delete(key)
  }
}

function cancelAllMiniGracesForRoom(roomId: string) {
  const prefix = `${roomId}:`
  for (const [key, t] of [...miniDisconnectTimers.entries()]) {
    if (!key.startsWith(prefix)) continue
    clearTimeout(t)
    miniDisconnectTimers.delete(key)
  }
}

function unbindMiniPlayerSockets(room: MiniRoom, playerId: string) {
  for (const [sid, pid] of [...room.sockets.entries()]) {
    if (pid === playerId) room.sockets.delete(sid)
  }
}

/**
 * Vuelve la sala a lobby.
 * @param keepVersusDeal Solo en salida de lobby: conserva manos versus si ya se repartieron.
 */
function resetMiniToLobby(room: MiniRoom, keepVersusDeal = false) {
  room.started = false
  room.vacantSeat = null
  const prevAh = room.ahFull
  if (keepVersusDeal && room.kind === 'ahorcado' && ahShouldKeepVersusDeal(prevAh)) {
    prevAh!.scores = Object.fromEntries(
      room.players.map((p) => [p.id, prevAh!.scores[p.id] ?? 0]),
    )
    return
  }
  Object.assign(
    room,
    initKindState(room.kind, room.players, {
      ahMode: prevAh?.mode,
      ahPrev: prevAh,
    }),
  )
}

/** Partida empezada: salir no reinicia; el asiento queda en pausa (2 o 3+). */
function shouldParkOnLeave(room: MiniRoom): boolean {
  return room.started
}

/**
 * Sale sin borrar del roster ni reiniciar (como una desconexión).
 * Quien queda ve «ausente / esperando»; puede volver con el mismo playerId.
 */
function parkMiniPlayer(room: MiniRoom, playerId: string): boolean {
  if (!room.players.some((p) => p.id === playerId)) return false
  cancelMiniGrace(room.roomId, playerId)
  unbindMiniPlayerSockets(room, playerId)
  if (room.hostId === playerId) {
    const online = new Set(room.sockets.values())
    const nextHost = room.players.find((p) => p.id !== playerId && online.has(p.id))
    if (nextHost) room.hostId = nextHost.id
  }
  return true
}

/**
 * Quita al jugador (salida voluntaria o lobby).
 * - Vacía → destruye la sala.
 * - Partida empezada 2P → abandono real; el rival vuelve a lobby.
 * - Lobby → reinicia estado para quien quede.
 * (La pausa por desconexión / park 3+ NO usa esto: el jugador sigue en el roster.)
 */
function removeMiniPlayer(room: MiniRoom, playerId: string): boolean {
  cancelMiniGrace(room.roomId, playerId)
  unbindMiniPlayerSockets(room, playerId)
  const wasStarted = room.started
  room.players = room.players.filter((p) => p.id !== playerId)
  if (room.vacantSeat?.playerId === playerId) {
    room.vacantSeat = null
  }
  if (room.players.length === 0) {
    cancelAllMiniGracesForRoom(room.roomId)
    miniRooms.delete(room.roomId)
    return false
  }
  if (room.hostId === playerId) {
    room.hostId = room.players[0]!.id
  }

  resetMiniToLobby(room, !wasStarted)
  return true
}

/** Libera asiento huérfano (soft-leave antiguo) al cambiar de juego. */
function releaseOrphanVacantSeat(room: MiniRoom, playerId: string): boolean {
  if (room.vacantSeat?.playerId !== playerId) return false
  room.vacantSeat = null
  if (room.players.length === 0) {
    cancelAllMiniGracesForRoom(room.roomId)
    miniRooms.delete(room.roomId)
    return false
  }
  if (room.started) resetMiniToLobby(room, false)
  return true
}

/** Tras desconectar: en partida no se reinicia; solo se destruye si nadie vuelve. */
function scheduleMiniPlayerRemoval(roomId: string, playerId: string) {
  cancelMiniGrace(roomId, playerId)
  const roomNow = miniRooms.get(roomId)
  const grace =
    roomNow?.started ? MINI_STARTED_GRACE_MS : MINI_GRACE_MS
  const key = miniGraceKey(roomId, playerId)
  const timer = setTimeout(() => {
    miniDisconnectTimers.delete(key)
    const room = miniRooms.get(roomId)
    if (!room) return
    const stillOnline = [...room.sockets.values()].includes(playerId)
    if (stillOnline) return

    if (room.started) {
      // Sigue ausente: no tocar el estado. Si nadie está conectado, cerrar sala.
      if (room.sockets.size === 0) {
        cancelAllMiniGracesForRoom(roomId)
        miniRooms.delete(roomId)
        return
      }
      emitMiniRoom(room)
      return
    }

    if (removeMiniPlayer(room, playerId)) emitMiniRoom(room)
  }, grace)
  miniDisconnectTimers.set(key, timer)
}

function bindMiniSocket(
  room: MiniRoom,
  socketId: string,
  playerId: string,
  socket: { join: (roomId: string) => void },
) {
  for (const [sid, pid] of [...room.sockets.entries()]) {
    if (pid === playerId || sid === socketId) room.sockets.delete(sid)
  }
  room.sockets.set(socketId, playerId)
  cancelMiniGrace(room.roomId, playerId)
  socket.join(room.roomId)
}

function findMiniRoomByPlayer(playerId: string, kind?: MiniKind): MiniRoom | undefined {
  for (const room of miniRooms.values()) {
    if (kind && room.kind !== kind) continue
    if (room.players.some((p) => p.id === playerId)) return room
    if (room.vacantSeat?.playerId === playerId) return room
  }
  return undefined
}

/** Restaura asiento vacío de una partida en curso (mismo playerId). */
function reclaimVacantSeat(
  room: MiniRoom,
  playerId: string,
  playerName: string,
): boolean {
  const seat = room.vacantSeat
  if (!seat || seat.playerId !== playerId) return false
  if (room.players.some((p) => p.id === playerId)) {
    room.vacantSeat = null
    return true
  }
  room.players.push({
    id: seat.playerId,
    name: playerName.trim().slice(0, 20) || seat.name,
    color: seat.color,
  })
  room.vacantSeat = null
  return true
}

/** Saca al jugador de otras salas (p. ej. cambió de juego en el menú). */
function leaveOtherMiniRooms(playerId: string, keepRoomId?: string) {
  for (const room of [...miniRooms.values()]) {
    if (keepRoomId && room.roomId === keepRoomId) continue
    if (room.players.some((p) => p.id === playerId)) {
      if (removeMiniPlayer(room, playerId)) emitMiniRoom(room)
      continue
    }
    if (room.vacantSeat?.playerId === playerId) {
      if (releaseOrphanVacantSeat(room, playerId)) emitMiniRoom(room)
    }
  }
}

function emitMiniRoom(room: MiniRoom) {
  if (
    room.kind === 'battleship' ||
    room.kind === 'uno' ||
    room.kind === 'wyr' ||
    room.kind === 'epidemia' ||
    room.kind === 'bowling' ||
    room.kind === 'ahorcado' ||
    room.kind === 'adivina' ||
    room.kind === 'empaquetados'
  ) {
    for (const [socketId, playerId] of room.sockets) {
      io.to(socketId).emit('miniRoomUpdated', publicMini(room, playerId))
    }
    return
  }
  io.to(room.roomId).emit('miniRoomUpdated', publicMini(room))
}

io.on('connection', (socket) => {
  let currentRoomId: string | null = null
  let currentPlayerId: string | null = null
  let inMini = false

  socket.on('createRoom', (payload, ack) => {
    try {
      const { playerName, imageId, imageUrl, cols, rows } = payload
      const imageAspect = normalizeAspect(payload.imageAspect)
      const viewAspect = normalizeViewAspect(payload.viewAspect)
      if (!playerName?.trim()) {
        ack({ ok: false, error: 'Pon un nombre para jugar.' })
        return
      }
      if (!isValidGrid(cols, rows)) {
        ack({ ok: false, error: 'El tamaño del puzzle no es válido.' })
        return
      }

      const id = uniqueRoomCode()
      inMini = false

      const layout = buildPuzzleLayout(cols, rows, imageAspect, viewAspect)
      const playerId = socket.id

      const player: PlayerInfo = {
        id: playerId,
        name: playerName.trim().slice(0, 20),
        color: PLAYER_COLORS[0],
      }

      const room: Room = {
        roomId: id,
        imageId,
        imageUrl,
        imageAspect,
        viewAspect,
        cols,
        rows,
        ...layout,
        players: [player],
        hostId: playerId,
        started: false,
        completed: false,
        sockets: new Map([[socket.id, playerId]]),
      }

      rooms.set(id, room)
      currentRoomId = id
      currentPlayerId = playerId
      socket.join(id)
      ack({ ok: true, room: publicRoom(room) })
      io.to(id).emit('roomUpdated', publicRoom(room))
    } catch {
      ack({ ok: false, error: 'No se pudo crear la sala.' })
    }
  })

  socket.on('joinRoom', (payload, ack) => {
    try {
      const roomId = payload.roomId.trim().toUpperCase()
      const room = rooms.get(roomId)
      if (!room) {
        ack({ ok: false, error: 'No existe esa sala.' })
        return
      }
      if (room.players.length >= 2) {
        ack({ ok: false, error: 'La sala ya está llena (máximo 2).' })
        return
      }
      if (!payload.playerName?.trim()) {
        ack({ ok: false, error: 'Pon un nombre para jugar.' })
        return
      }

      const playerId = socket.id
      const player: PlayerInfo = {
        id: playerId,
        name: payload.playerName.trim().slice(0, 20),
        color: PLAYER_COLORS[room.players.length % PLAYER_COLORS.length],
      }

      room.players.push(player)
      room.sockets.set(socket.id, playerId)
      currentRoomId = roomId
      currentPlayerId = playerId
      inMini = false
      socket.join(roomId)

      if (room.players.length === 2) {
        room.started = true
      }

      ack({ ok: true, room: publicRoom(room) })
      io.to(roomId).emit('roomUpdated', publicRoom(room))
    } catch {
      ack({ ok: false, error: 'No se pudo unir a la sala.' })
    }
  })

  socket.on('createMiniRoom', (payload, ack) => {
    try {
      const kind = payload.kind as MiniKind
      if (
        ![
          'connect4',
          'battleship',
          'wyr',
          'uno',
          'epidemia',
          'bowling',
          'ahorcado',
          'adivina',
          'empaquetados',
        ].includes(kind)
      ) {
        ack({ ok: false, error: 'Juego no válido.' })
        return
      }
      if (!payload.playerName?.trim()) {
        ack({ ok: false, error: 'Pon un nombre para jugar.' })
        return
      }

      const playerId = (payload.playerId || socket.id).trim().slice(0, 64)
      const playerName = payload.playerName.trim().slice(0, 20)

      // Siempre sala nueva. Si tenía otra (p. ej. aparcada al salir al menú),
      // la abandona: «Regresar a la sala» queda solo en Unirme, no al crear.
      leaveOtherMiniRooms(playerId)
      const id = uniqueRoomCode()
      const player: PlayerInfo = {
        id: playerId,
        name: playerName,
        color: PLAYER_COLORS[0],
      }
      const players = [player]
      const ahMode: AhMode | undefined =
        kind === 'ahorcado' && payload.ahMode === 'versus' ? 'versus' : kind === 'ahorcado' ? 'coop' : undefined
      const maxPlayers =
        (kind === 'uno' || kind === 'empaquetados') &&
        (payload.maxPlayers === 2 || payload.maxPlayers === 3 || payload.maxPlayers === 4)
          ? payload.maxPlayers
          : kind === 'epidemia' && (payload.maxPlayers === 2 || payload.maxPlayers === 3)
            ? payload.maxPlayers
            : 2
      const room: MiniRoom = {
        roomId: id,
        kind,
        players,
        hostId: playerId,
        started: false,
        maxPlayers,
        sockets: new Map([[socket.id, playerId]]),
        ...initKindState(kind, players, ahMode ? { ahMode } : undefined),
      }
      miniRooms.set(id, room)
      currentRoomId = id
      currentPlayerId = playerId
      inMini = true
      socket.join(id)
      ack({ ok: true, room: publicMini(room, playerId) })
      emitMiniRoom(room)
    } catch {
      ack({ ok: false, error: 'No se pudo crear la sala.' })
    }
  })

  function admitMiniPlayer(
    room: MiniRoom,
    playerId: string,
    playerName: string,
  ): { ok: true; room: ReturnType<typeof publicMini> } | { ok: false; error: string } {
    const already = room.players.find((p) => p.id === playerId)
    if (already) {
      leaveOtherMiniRooms(playerId, room.roomId)
      already.name = playerName
      bindMiniSocket(room, socket.id, playerId, socket)
      currentRoomId = room.roomId
      currentPlayerId = playerId
      inMini = true
      emitMiniRoom(room)
      return { ok: true, room: publicMini(room, playerId) }
    }

    // Misma partida: recuperar asiento sin reiniciar estado
    if (room.vacantSeat?.playerId === playerId) {
      leaveOtherMiniRooms(playerId, room.roomId)
      reclaimVacantSeat(room, playerId, playerName)
      bindMiniSocket(room, socket.id, playerId, socket)
      currentRoomId = room.roomId
      currentPlayerId = playerId
      inMini = true
      emitMiniRoom(room)
      return { ok: true, room: publicMini(room, playerId) }
    }

    if (room.started && room.vacantSeat) {
      return {
        ok: false,
        error: 'Hay una partida en pausa. Debe volver el jugador que salió.',
      }
    }

    const maxPlayers = room.maxPlayers ?? 2
    if (room.players.length >= maxPlayers) {
      return { ok: false, error: `La sala ya está llena (máximo ${maxPlayers}).` }
    }

    leaveOtherMiniRooms(playerId, room.roomId)
    const player: PlayerInfo = {
      id: playerId,
      name: playerName,
      color: PLAYER_COLORS[room.players.length % PLAYER_COLORS.length],
    }
    room.players.push(player)
    bindMiniSocket(room, socket.id, playerId, socket)

    const shouldStart = room.players.length >= maxPlayers
    if (shouldStart) {
      const prevAh = room.ahFull
      try {
        Object.assign(
          room,
          initKindState(room.kind, room.players, {
            ahMode: prevAh?.mode,
            ahPrev: prevAh,
          }),
        )
      } catch (err) {
        // Evitar dejar al jugador a medias en la sala (p. ej. versus sin JPGs).
        room.players = room.players.filter((p) => p.id !== playerId)
        unbindMiniPlayerSockets(room, playerId)
        const msg = err instanceof Error ? err.message : 'No se pudo iniciar la partida.'
        return { ok: false, error: msg }
      }
      room.started = true
      room.vacantSeat = null
    }

    currentRoomId = room.roomId
    currentPlayerId = playerId
    inMini = true
    emitMiniRoom(room)
    return { ok: true, room: publicMini(room, playerId) }
  }

  socket.on('joinMiniRoom', (payload, ack) => {
    try {
      const roomId = payload.roomId.trim().toUpperCase()
      const room = miniRooms.get(roomId)
      if (!room) {
        ack({ ok: false, error: 'No existe esa sala.' })
        return
      }
      if (!payload.playerName?.trim()) {
        ack({ ok: false, error: 'Pon un nombre para jugar.' })
        return
      }

      const joinKind = payload.kind as MiniKind | undefined
      if (joinKind && room.kind !== joinKind) {
        ack({ ok: false, error: 'Código incorrecto' })
        return
      }

      const playerId = (payload.playerId || socket.id).trim().slice(0, 64)
      const playerName = payload.playerName.trim().slice(0, 20)
      ack(admitMiniPlayer(room, playerId, playerName))
    } catch {
      ack({ ok: false, error: 'No se pudo unir a la sala.' })
    }
  })

  socket.on('quickJoinMiniRoom', (payload, ack) => {
    try {
      const roomId = payload.roomId.trim().toUpperCase()
      const room = miniRooms.get(roomId)
      if (!room) {
        ack({ ok: false, error: 'No existe esa sala. ¿El código es correcto?' })
        return
      }
      if (!payload.playerName?.trim()) {
        ack({ ok: false, error: 'Pon un nombre para jugar.' })
        return
      }
      const playerId = (payload.playerId || socket.id).trim().slice(0, 64)
      const playerName = payload.playerName.trim().slice(0, 20)
      ack(admitMiniPlayer(room, playerId, playerName))
    } catch {
      ack({ ok: false, error: 'No se pudo unir a la sala.' })
    }
  })

  socket.on('findMyMiniRoom', (payload, ack) => {
    try {
      const playerId = (payload?.playerId || '').trim().slice(0, 64)
      if (!playerId) {
        ack({ ok: true, room: null })
        return
      }
      const kind = payload?.kind as MiniKind | undefined
      const room = findMiniRoomByPlayer(playerId, kind)
      if (!room) {
        ack({ ok: true, room: null })
        return
      }
      ack({ ok: true, room: publicMini(room, playerId) })
    } catch {
      ack({ ok: false, error: 'No se pudo buscar la sala.' })
    }
  })

  socket.on('resumeMiniRoom', (payload, ack) => {
    try {
      const roomId = payload.roomId.trim().toUpperCase()
      const playerId = (payload.playerId || '').trim().slice(0, 64)
      const room = miniRooms.get(roomId)
      if (!room || !playerId) {
        ack({ ok: false, error: 'La sala ya no está disponible.' })
        return
      }
      if (payload.kind && room.kind !== payload.kind) {
        ack({ ok: false, error: 'Código incorrecto' })
        return
      }
      let me = room.players.find((p) => p.id === playerId)
      if (!me && room.vacantSeat?.playerId === playerId) {
        reclaimVacantSeat(
          room,
          playerId,
          payload.playerName?.trim() || room.vacantSeat.name,
        )
        me = room.players.find((p) => p.id === playerId)
      }
      if (!me) {
        ack({ ok: false, error: 'Ya no estás en esa sala.' })
        return
      }
      if (payload.playerName?.trim()) {
        me.name = payload.playerName.trim().slice(0, 20)
      }
      bindMiniSocket(room, socket.id, playerId, socket)
      currentRoomId = roomId
      currentPlayerId = playerId
      inMini = true
      ack({ ok: true, room: publicMini(room, playerId) })
      emitMiniRoom(room)
    } catch {
      ack({ ok: false, error: 'No se pudo recuperar la sala.' })
    }
  })

  /**
   * Salida voluntaria (menú / «Volver al lobby»).
   * - Partida empezada (2 o 3+): park → pausa sin reiniciar; puede volver.
   * - Lobby (aún no empieza): abandono → reinicia estado para quien quede.
   * Si cambia de juego (leaveOtherMiniRooms), sí se elimina del roster.
   */
  socket.on('leaveMiniRoom', () => {
    if (!inMini || !currentRoomId || !currentPlayerId) {
      inMini = false
      currentRoomId = null
      return
    }
    const roomId = currentRoomId
    const playerId = currentPlayerId
    const room = miniRooms.get(roomId)
    socket.leave(roomId)
    currentRoomId = null
    inMini = false
    if (!room) return

    if (shouldParkOnLeave(room)) {
      if (parkMiniPlayer(room, playerId)) emitMiniRoom(room)
      return
    }
    if (removeMiniPlayer(room, playerId)) emitMiniRoom(room)
  })

  socket.on('miniStart', () => {
    if (!currentRoomId || !inMini) return
    const room = miniRooms.get(currentRoomId)
    if (!room || room.hostId !== currentPlayerId) return
    room.started = true
    emitMiniRoom(room)
  })

  socket.on('c4Move', (payload) => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.c4 || !room.started || room.c4.winner) return
    const mark = room.c4.marks[currentPlayerId]
    if (!mark || room.c4.turn !== mark) return
    const idx = dropConnect4(room.c4.board, payload.col, mark)
    if (idx === null) return
    const { winner, winningCells } = checkConnect4Winner(room.c4.board, idx)
    room.c4.lastMove = { index: idx, mark }
    room.c4.winningCells = winningCells
    room.c4.winner = winner
    if (winner === 'R' || winner === 'Y') {
      const winnerId = Object.entries(room.c4.marks).find(([, m]) => m === winner)?.[0]
      if (winnerId) room.c4.scores[winnerId] = (room.c4.scores[winnerId] ?? 0) + 1
    }
    if (!winner) room.c4.turn = mark === 'R' ? 'Y' : 'R'
    emitMiniRoom(room)
  })

  socket.on('c4Rematch', () => {
    if (!currentRoomId || !inMini) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.c4) return
    const scores = { ...room.c4.scores }
    const marks = { ...room.c4.marks }
    room.c4 = { ...emptyConnect4(room.players), scores, marks }
    // Conserva colores, pero el primer turno vuelve a ser al azar
    room.c4.turn = Math.random() < 0.5 ? 'R' : 'Y'
    emitMiniRoom(room)
  })

  socket.on('bnPlace', (payload) => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.bnFull || room.bnFull.phase !== 'placing') return
    const board = room.bnFull.boards[currentPlayerId]
    if (!board) return
    if (
      !tryPlaceShip(
        board,
        payload.shipId,
        payload.row,
        payload.col,
        payload.horizontal,
        room.bnFull.size,
      )
    ) {
      return
    }
    emitMiniRoom(room)
  })

  socket.on('bnUnplace', (payload) => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.bnFull || room.bnFull.phase !== 'placing') return
    const board = room.bnFull.boards[currentPlayerId]
    if (!board) return
    if (!unplaceShip(board, payload.shipId)) return
    board.ready = false
    emitMiniRoom(room)
  })

  socket.on('bnAutoPlace', () => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.bnFull || room.bnFull.phase !== 'placing') return
    const board = room.bnFull.boards[currentPlayerId]
    if (!board || board.ready) return
    if (!randomPlaceFleet(board, room.bnFull.size)) return
    board.ready = false
    emitMiniRoom(room)
  })

  socket.on('bnReady', () => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.bnFull || room.bnFull.phase !== 'placing') return
    const board = room.bnFull.boards[currentPlayerId]
    if (!board || !allShipsPlaced(board)) return
    board.ready = true
    const ids = room.players.map((p) => p.id)
    if (ids.length === 2 && ids.every((id) => room.bnFull!.boards[id]?.ready)) {
      room.bnFull.phase = 'battle'
      // Al azar quién dispara primero
      room.bnFull.turnPlayerId = ids[Math.floor(Math.random() * ids.length)]!
      room.bnFull.lastShot = null
    }
    emitMiniRoom(room)
  })

  socket.on('bnFire', (payload) => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.bnFull) return
    if (!applyBnFire(room.bnFull, currentPlayerId, payload.row, payload.col)) return
    emitMiniRoom(room)
  })

  socket.on('bnRematch', () => {
    if (!currentRoomId || !inMini) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.bnFull) return
    const scores = { ...room.bnFull.scores }
    room.bnFull = emptyBattleship(room.players)
    room.bnFull.scores = scores
    emitMiniRoom(room)
  })

  socket.on('wyrVote', (payload) => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const choice = payload?.choice
    if (choice !== 'a' && choice !== 'b') return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.wyr || !room.started || room.wyr.revealed || room.wyr.phase !== 'playing') return
    // La elección queda bloqueada: no se puede cambiar mientras espera.
    if (room.wyr.votes[currentPlayerId]) return
    room.wyr.votes[currentPlayerId] = choice
    const ids = room.players.map((p) => p.id)
    if (ids.length === 2 && room.wyr.votes[ids[0]] && room.wyr.votes[ids[1]]) {
      room.wyr = revealWyr(room.wyr, room.players)
    }
    emitMiniRoom(room)
  })

  socket.on('wyrNext', () => {
    if (!currentRoomId || !inMini) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.wyr || room.wyr.phase !== 'playing') return
    room.wyr = nextWyr(room.wyr, room.players)
    emitMiniRoom(room)
  })

  socket.on('wyrRestart', () => {
    if (!currentRoomId || !inMini) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.wyr || room.wyr.phase !== 'finished') return
    room.wyr = emptyWyr(room.players)
    emitMiniRoom(room)
  })

  socket.on('unoPlay', (payload) => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.unoFull || !room.started) return
    const color = payload.color as UnoColor | undefined
    const targetPlayerId =
      typeof payload.targetPlayerId === 'string' ? payload.targetPlayerId : undefined
    const swapHands =
      typeof payload.swapHands === 'boolean' ? payload.swapHands : true
    const ids =
      Array.isArray(payload.cardIds) && payload.cardIds.length
        ? payload.cardIds
        : payload.cardId
          ? [payload.cardId]
          : []
    const actorName = room.players.find((p) => p.id === currentPlayerId)?.name
    if (
      !applyUnoPlay(
        room.unoFull,
        currentPlayerId,
        ids,
        color,
        actorName,
        targetPlayerId,
        swapHands,
      )
    )
      return
    emitMiniRoom(room)
  })

  socket.on('unoDraw', () => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.unoFull || !room.started) return
    const actorName = room.players.find((p) => p.id === currentPlayerId)?.name
    if (!applyUnoDraw(room.unoFull, currentPlayerId, actorName)) return
    emitMiniRoom(room)
  })

  socket.on('unoRematch', () => {
    if (!currentRoomId || !inMini) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.unoFull) return
    room.unoFull = rematchUno(room.unoFull, room.players)
    emitMiniRoom(room)
  })

  socket.on('epiPlay', (payload) => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.epiFull || !room.started) return
    if (!payload?.cardId) return
    if (
      !applyEpiPlay(
        room.epiFull,
        currentPlayerId,
        payload.cardId,
        payload.targetPlayerId,
        payload.targetIndex,
        payload.sourceIndex,
      )
    ) {
      return
    }
    emitMiniRoom(room)
  })

  socket.on('epiDiscard', (payload) => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    const cardIds: string[] = Array.isArray(payload?.cardIds) ? payload.cardIds : []
    if (!room?.epiFull || !room.started || cardIds.length === 0) return
    if (!applyEpiDiscard(room.epiFull, currentPlayerId, cardIds)) return
    emitMiniRoom(room)
  })

  socket.on('epiRematch', () => {
    if (!currentRoomId || !inMini) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.epiFull) return
    room.epiFull = rematchEpidemia(room.epiFull, room.players)
    emitMiniRoom(room)
  })

  socket.on('bowlThrowStart', (payload) => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.bowlFull || !room.started) return
    if (room.bowlFull.phase !== 'playing' || room.bowlFull.turnPlayerId !== currentPlayerId) return
    const releasePosition = Number(payload?.releasePosition)
    const releaseVelocity = Number(payload?.releaseVelocity)
    const releaseAngle = Number(payload?.releaseAngle)
    const pinsBefore = Array.isArray(payload?.pinsBefore)
      ? payload.pinsBefore.map((v: unknown) => Boolean(v)).slice(0, 10)
      : null
    if (
      !Number.isFinite(releasePosition) ||
      !Number.isFinite(releaseVelocity) ||
      !Number.isFinite(releaseAngle) ||
      !pinsBefore ||
      pinsBefore.length !== 10
    ) {
      return
    }
    // Solo al rival: anima en paralelo mientras el tirador termina la física.
    socket.to(currentRoomId).emit('bowlThrowStart', {
      playerId: currentPlayerId,
      pinsBefore,
      releasePosition,
      releaseVelocity,
      releaseAngle,
    })
  })

  socket.on('bowlThrow', (payload) => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.bowlFull || !room.started) return
    const aim = Number(payload?.aim)
    const power = Number(payload?.power)
    if (!Number.isFinite(aim) || !Number.isFinite(power)) return
    if (
      !applyBowlThrow(room.bowlFull, currentPlayerId, {
        aim,
        power,
        hook: Number(payload?.hook ?? 0),
        knocked: payload?.knocked,
        standingAfter: payload?.standingAfter,
        gutter: payload?.gutter,
        releasePosition: payload?.releasePosition,
        releaseVelocity: payload?.releaseVelocity,
        releaseAngle: payload?.releaseAngle,
      })
    )
      return
    emitMiniRoom(room)
  })

  socket.on('bowlRematch', () => {
    if (!currentRoomId || !inMini) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.bowlFull) return
    room.bowlFull = rematchBowling(room.bowlFull, room.players)
    emitMiniRoom(room)
  })

  const MINI_REACT_OK = new Set(['😈', '😡', '😎', '😴', '😍', '😉', '😭', '😂', '👏', '🔥'])
  const miniReactAt = new Map<string, number>()

  function emitMiniReaction(event: 'bowlReaction' | 'miniReaction', emojiRaw: unknown) {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room.started) return
    if (event === 'bowlReaction' && (room.kind !== 'bowling' || !room.bowlFull)) return
    const emoji = String(emojiRaw ?? '')
    if (!MINI_REACT_OK.has(emoji)) return
    const now = Date.now()
    const prev = miniReactAt.get(currentPlayerId) ?? 0
    if (now - prev < 1800) return
    miniReactAt.set(currentPlayerId, now)
    const name = room.players.find((p) => p.id === currentPlayerId)?.name ?? 'Jugador'
    // Solo el rival; el emisor no recibe su propia reacción.
    socket.to(currentRoomId).emit(event, {
      playerId: currentPlayerId,
      name,
      emoji,
    })
  }

  socket.on('bowlReact', (payload) => {
    emitMiniReaction('bowlReaction', payload?.emoji)
  })

  socket.on('miniReact', (payload) => {
    emitMiniReaction('miniReaction', payload?.emoji)
  })

  socket.on('ahGuess', (payload) => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.ahFull || !room.started) return
    if (!applyAhGuess(room.ahFull, room.players, currentPlayerId, payload?.letter ?? '')) return
    emitMiniRoom(room)
  })

  socket.on('ahPickCard', (payload) => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.ahFull || !room.started) return
    if (!applyAhPickCard(room.ahFull, room.players, currentPlayerId, payload?.cardId ?? '')) return
    emitMiniRoom(room)
  })

  socket.on('ahRematch', (payload) => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.ahFull) return
    if (room.hostId !== currentPlayerId) return
    const mode: AhMode | undefined =
      payload?.mode === 'versus' || payload?.mode === 'coop' ? payload.mode : undefined
    room.ahFull = rematchAhorcado(room.ahFull, room.players, mode)
    emitMiniRoom(room)
  })

  socket.on('aqPick', (payload) => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.aqFull || !room.started) return
    if (!applyAdivinaPick(room.aqFull, room.players, currentPlayerId, payload?.characterId ?? ''))
      return
    emitMiniRoom(room)
  })

  socket.on('aqFlip', (payload) => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.aqFull || !room.started) return
    if (
      !applyAdivinaFlip(
        room.aqFull,
        currentPlayerId,
        payload?.characterId ?? '',
        payload?.faceUp,
      )
    )
      return
    emitMiniRoom(room)
  })

  socket.on('aqAsk', (payload) => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.aqFull || !room.started) return
    const questionId =
      typeof payload?.questionId === 'string' && payload.questionId.trim()
        ? payload.questionId.trim()
        : undefined
    const customText =
      typeof payload?.customText === 'string' ? payload.customText : undefined
    if (!applyAdivinaAsk(room.aqFull, room.players, currentPlayerId, questionId, customText))
      return
    emitMiniRoom(room)
  })

  socket.on('aqAnswer', (payload) => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.aqFull || !room.started) return
    if (typeof payload?.answer !== 'boolean') return
    if (!applyAdivinaAnswer(room.aqFull, room.players, currentPlayerId, payload.answer)) return
    emitMiniRoom(room)
  })

  socket.on('aqGuess', (payload) => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.aqFull || !room.started) return
    if (!applyAdivinaGuess(room.aqFull, room.players, currentPlayerId, payload?.characterId ?? ''))
      return
    emitMiniRoom(room)
  })

  socket.on('aqRematch', () => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.aqFull) return
    if (room.hostId !== currentPlayerId) return
    room.aqFull = rematchAdivina(room.aqFull, room.players)
    emitMiniRoom(room)
  })

  socket.on('empaquetadosTakePackage', (payload) => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.empaquetadosFull || !room.started) return
    const packageId = typeof payload?.packageId === 'string' ? payload.packageId : ''
    if (!packageId) return
    const me = room.players.find((p) => p.id === currentPlayerId)
    const ok = applyEmpTakePackage(room.empaquetadosFull, currentPlayerId, packageId, me?.name)
    if (!ok) {
      console.warn('[empaquetados] takePackage rejected', {
        playerId: currentPlayerId,
        packageId,
        turn: room.empaquetadosFull.turnPlayerId,
        phase: room.empaquetadosFull.phase,
        pending: room.empaquetadosFull.pendingByPlayer[currentPlayerId] ?? null,
        market: room.empaquetadosFull.packageMarketIds,
      })
      return
    }
    emitMiniRoom(room)
  })

  socket.on('empaquetadosPlay', (payload) => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.empaquetadosFull || !room.started) return
    const cardId = typeof payload?.cardId === 'string' ? payload.cardId : ''
    if (!cardId) return
    const me = room.players.find((p) => p.id === currentPlayerId)
    if (
      !applyEmpPlay(
        room.empaquetadosFull,
        currentPlayerId,
        cardId,
        {
          targetPlayerId:
            typeof payload?.targetPlayerId === 'string' ? payload.targetPlayerId : undefined,
          targetPlayerIds: Array.isArray(payload?.targetPlayerIds)
            ? payload.targetPlayerIds.filter((id: unknown): id is string => typeof id === 'string')
            : undefined,
          targetPackageId:
            typeof payload?.targetPackageId === 'string' ? payload.targetPackageId : undefined,
        },
        me?.name,
      )
    ) {
      return
    }
    emitMiniRoom(room)
  })

  socket.on('empaquetadosChange', (payload) => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.empaquetadosFull || !room.started) return
    const cardId = typeof payload?.cardId === 'string' ? payload.cardId : ''
    if (!cardId) return
    const me = room.players.find((p) => p.id === currentPlayerId)
    if (!applyEmpChange(room.empaquetadosFull, currentPlayerId, cardId, me?.name)) return
    emitMiniRoom(room)
  })

  socket.on('empaquetadosPass', () => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.empaquetadosFull || !room.started) return
    const me = room.players.find((p) => p.id === currentPlayerId)
    if (!applyEmpPass(room.empaquetadosFull, currentPlayerId, me?.name)) return
    emitMiniRoom(room)
  })

  socket.on('empaquetadosRespond', (payload) => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.empaquetadosFull || !room.started) return
    const windowId = typeof payload?.windowId === 'string' ? payload.windowId : ''
    const response = payload?.response === 'use' || payload?.response === 'pass' ? payload.response : null
    if (!windowId || !response) return
    const me = room.players.find((p) => p.id === currentPlayerId)
    const ok = applyEmpRespond(
      room.empaquetadosFull,
      currentPlayerId,
      windowId,
      response,
      typeof payload?.cardId === 'string' ? payload.cardId : undefined,
      me?.name,
    )
    if (!ok) {
      const w = room.empaquetadosFull.pendingResolution
      console.warn('[empaquetados] respond rejected', {
        playerId: currentPlayerId,
        windowId,
        response,
        cardId: payload?.cardId,
        phase: room.empaquetadosFull.phase,
        pendingWindow: w
          ? { id: w.id, kind: w.kind, responding: w.respondingPlayerId }
          : null,
      })
      return
    }
    emitMiniRoom(room)
  })

  socket.on('empaquetadosTrimHand', (payload) => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.empaquetadosFull || !room.started) return
    const cardIds = Array.isArray(payload?.cardIds)
      ? payload.cardIds.filter((id: unknown): id is string => typeof id === 'string')
      : []
    if (cardIds.length === 0) return
    const me = room.players.find((p) => p.id === currentPlayerId)
    if (!applyEmpTrimHand(room.empaquetadosFull, currentPlayerId, cardIds, me?.name)) return
    emitMiniRoom(room)
  })

  socket.on('empaquetadosRematch', () => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.empaquetadosFull) return
    if (room.hostId !== currentPlayerId) return
    room.empaquetadosFull = rematchEmpaquetados(room.empaquetadosFull, room.players)
    emitMiniRoom(room)
  })

  socket.on('unoSetRules', (payload) => {
    if (!currentRoomId || !inMini || !currentPlayerId) return
    const room = miniRooms.get(currentRoomId)
    if (!room || miniPausedForRejoin(room)) return
    if (!room?.unoFull) return
    if (room.hostId !== currentPlayerId) return
    const cur = room.unoFull.rules ?? DEFAULT_UNO_RULES
    const next: UnoHouseRules = {
      stackPlus: Boolean(payload?.stackPlus ?? cur.stackPlus),
      insane: Boolean(payload?.insane ?? cur.insane),
      swapCard: Boolean(payload?.swapCard ?? cur.swapCard),
      drawUntilPlayable: Boolean(payload?.drawUntilPlayable ?? cur.drawUntilPlayable),
    }
    room.unoFull = applyUnoRules(room.unoFull, room.players, next)
    room.started = true
    emitMiniRoom(room)
  })

  socket.on('startGame', () => {
    if (!currentRoomId) return
    const room = rooms.get(currentRoomId)
    if (!room || room.hostId !== currentPlayerId) return
    room.started = true
    io.to(currentRoomId).emit('roomUpdated', publicRoom(room))
  })

  socket.on('restartPuzzle', () => {
    if (!currentRoomId) return
    const room = rooms.get(currentRoomId)
    if (!room) return

    const layout = buildPuzzleLayout(room.cols, room.rows, room.imageAspect, room.viewAspect)
    Object.assign(room, layout, { completed: false, started: true })
    io.to(currentRoomId).emit('roomUpdated', publicRoom(room))
  })

  socket.on('adaptView', (payload) => {
    if (!currentRoomId || !currentPlayerId) return
    const room = rooms.get(currentRoomId)
    if (!room || !room.started) return
    // Solo el anfitrión redefine el lienzo compartido (evita que un móvil
    // en vertical deje el puzzle “en columna” al compañero en PC).
    if (room.hostId !== currentPlayerId) return

    const viewAspect = normalizeViewAspect(payload.viewAspect)
    if (Math.abs(viewAspect - room.viewAspect) < 0.08) return

    const old = {
      boardWidth: room.boardWidth,
      boardHeight: room.boardHeight,
      pieceWidth: room.pieceWidth,
      pieceHeight: room.pieceHeight,
    }
    const metrics = computeBoardMetrics(room.cols, room.rows, room.imageAspect, viewAspect)
    if (
      Math.abs(metrics.boardWidth - old.boardWidth) < 24 &&
      Math.abs(metrics.boardHeight - old.boardHeight) < 24 &&
      Math.abs(metrics.pieceWidth - old.pieceWidth) < 3 &&
      Math.abs(metrics.pieceHeight - old.pieceHeight) < 3
    ) {
      room.viewAspect = viewAspect
      return
    }

    const pieces = adaptPiecesToMetrics(room.pieces, room.cols, room.rows, old, metrics)
    Object.assign(room, metrics, { viewAspect, pieces })
    io.to(currentRoomId).emit('roomUpdated', publicRoom(room))
  })

  socket.on('changePuzzle', (payload) => {
    if (!currentRoomId) return
    const room = rooms.get(currentRoomId)
    if (!room) return
    if (!isValidGrid(payload.cols, payload.rows)) return
    if (!payload.imageUrl?.trim() || !payload.imageId?.trim()) return

    const previousImageId = room.imageId
    const imageAspect = normalizeAspect(payload.imageAspect)
    const viewAspect = normalizeViewAspect(payload.viewAspect ?? room.viewAspect)
    const layout = buildPuzzleLayout(payload.cols, payload.rows, imageAspect, viewAspect)
    Object.assign(room, layout, {
      imageId: payload.imageId,
      imageUrl: payload.imageUrl,
      imageAspect,
      viewAspect,
      cols: payload.cols,
      rows: payload.rows,
      completed: false,
      started: true,
    })

    if (previousImageId !== payload.imageId) {
      releaseImage(previousImageId)
    }

    io.to(currentRoomId).emit('roomUpdated', publicRoom(room))
  })

  socket.on('claimPieces', (payload) => {
    if (!currentRoomId || !currentPlayerId) return
    const room = rooms.get(currentRoomId)
    if (!room || !payload?.pieceIds?.length) return
    const ids = new Set(payload.pieceIds)
    const blocked = room.pieces.some(
      (p) => ids.has(p.id) && ((p.heldBy && p.heldBy !== currentPlayerId) || p.locked),
    )
    if (blocked) return
    room.pieces = room.pieces.map((p) =>
      ids.has(p.id) ? { ...p, heldBy: currentPlayerId } : p,
    )
    io.to(currentRoomId).emit('piecesUpdated', {
      pieces: room.pieces,
      completed: room.completed,
      fromId: currentPlayerId,
    })
  })

  socket.on('releasePieces', (payload) => {
    if (!currentRoomId || !currentPlayerId) return
    const room = rooms.get(currentRoomId)
    if (!room) return
    const ids = new Set(payload?.pieceIds ?? [])
    room.pieces = room.pieces.map((p) =>
      p.heldBy === currentPlayerId && (ids.size === 0 || ids.has(p.id))
        ? { ...p, heldBy: null }
        : p,
    )
    io.to(currentRoomId).emit('piecesUpdated', {
      pieces: room.pieces,
      completed: room.completed,
      fromId: currentPlayerId,
    })
  })

  socket.on('updatePieces', (payload) => {
    if (!currentRoomId || !currentPlayerId) return
    const room = rooms.get(currentRoomId)
    if (!room) return

    const incoming = payload.pieces ?? []
    const byIncoming = new Map(incoming.map((p) => [p.id, p]))
    room.pieces = room.pieces.map((prev) => {
      const next = byIncoming.get(prev.id)
      // No pisar piezas que otro jugador tiene agarradas
      if (prev.heldBy && prev.heldBy !== currentPlayerId) return prev
      if (!next) return { ...prev, heldBy: prev.heldBy === currentPlayerId ? null : prev.heldBy }
      return {
        ...next,
        heldBy: next.locked ? null : prev.heldBy === currentPlayerId ? prev.heldBy : (next.heldBy ?? null),
      }
    })
    // Piezas nuevas del payload (por si cambia el layout)
    for (const p of incoming) {
      if (!room.pieces.some((x) => x.id === p.id)) room.pieces.push(p)
    }
    if (payload.completed) room.completed = true

    socket.to(currentRoomId).emit('piecesUpdated', {
      pieces: room.pieces,
      completed: room.completed,
      fromId: currentPlayerId,
    })
  })

  socket.on('cursorMove', (payload) => {
    if (!currentRoomId || !currentPlayerId) return
    const room = rooms.get(currentRoomId)
    if (!room) return
    const player = room.players.find((p) => p.id === currentPlayerId)
    if (!player) return

    socket.to(currentRoomId).emit('playerCursor', {
      playerId: currentPlayerId,
      x: payload.x,
      y: payload.y,
      color: player.color,
    })
  })

  socket.on('disconnect', () => {
    if (!currentRoomId) return

    if (inMini) {
      const room = miniRooms.get(currentRoomId)
      if (!room || !currentPlayerId) return
      // Solo soltar el socket: en partida el estado NO se reinicia
      room.sockets.delete(socket.id)
      const stillHere = [...room.sockets.values()].includes(currentPlayerId)
      if (!stillHere) {
        scheduleMiniPlayerRemoval(currentRoomId, currentPlayerId)
        emitMiniRoom(room)
      }
      return
    }

    const room = rooms.get(currentRoomId)
    if (!room) return

    room.sockets.delete(socket.id)
    room.players = room.players.filter((p) => p.id !== currentPlayerId)
    if (currentPlayerId) {
      room.pieces = room.pieces.map((p) =>
        p.heldBy === currentPlayerId ? { ...p, heldBy: null } : p,
      )
    }

    if (room.players.length === 0) {
      releaseRoomImage(room)
      rooms.delete(currentRoomId)
      return
    }

    if (room.hostId === currentPlayerId) {
      room.hostId = room.players[0].id
    }

    io.to(currentRoomId).emit('roomUpdated', publicRoom(room))
    if (currentPlayerId) {
      io.to(currentRoomId).emit('playerLeft', { playerId: currentPlayerId })
    }
  })
})

// En producción: un solo proceso sirve API + cliente (mismo origen → Socket.IO sin proxy)
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const distPath = path.resolve(__dirname, '..', 'dist')
if (fs.existsSync(distPath)) {
  app.use(
    express.static(distPath, {
      setHeaders(res, filePath) {
        if (filePath.endsWith('index.html')) {
          // La página principal nunca se cachea: así cada deploy se refleja al instante
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate')
          res.setHeader('Pragma', 'no-cache')
          res.setHeader('Expires', '0')
        } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          // JS/CSS con hash en el nombre: si cambia el contenido cambia el archivo
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
        } else {
          // Imágenes y demás archivos públicos: caché corta (las rutas llevan ?v=)
          res.setHeader('Cache-Control', 'public, max-age=3600')
        }
      },
    }),
  )
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next()
      return
    }
    if (
      req.path.startsWith('/api') ||
      req.path.startsWith('/socket.io') ||
      req.path === '/health'
    ) {
      next()
      return
    }
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate')
    res.setHeader('Pragma', 'no-cache')
    res.setHeader('Expires', '0')
    res.sendFile(path.join(distPath, 'index.html'))
  })
  console.log(`Serving client from ${distPath}`)
}

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`Puzzle server listening on http://0.0.0.0:${PORT}`)
})
