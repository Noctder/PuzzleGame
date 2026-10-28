import type { PieceState } from '../types'
import { getBoardOrigin } from './snap'

export type RoomGeom = {
  boardWidth: number
  boardHeight: number
  cols: number
  rows: number
  pieceWidth: number
  pieceHeight: number
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v))
}

/** ¿El punto (top-left de pieza) está fuera del área de armado? → bandeja lateral. */
export function isInSideTrayZone(
  x: number,
  y: number,
  room: RoomGeom,
  marginFactor = 0.35,
): boolean {
  const { originX, originY, targetW, targetH } = getBoardOrigin(
    room.boardWidth,
    room.boardHeight,
    room.cols,
    room.rows,
    room.pieceWidth,
    room.pieceHeight,
  )
  const m = Math.max(room.pieceWidth, room.pieceHeight) * marginFactor
  const cx = x + room.pieceWidth / 2
  const cy = y + room.pieceHeight / 2
  const onBoard =
    cx >= originX - m &&
    cx <= originX + targetW + m &&
    cy >= originY - m &&
    cy <= originY + targetH + m
  return !onBoard
}

type Slot = { x: number; y: number }

/**
 * Genera huecos en rejilla sin solapar cajas de piezas (izq/der en landscape).
 * Garantiza centros fuera del armado (si no, en móvil no entran a la bandeja).
 */
export function computeSideTraySlots(
  count: number,
  room: RoomGeom,
): Slot[] {
  const { pieceWidth: pw, pieceHeight: ph, boardWidth, boardHeight, cols, rows } = room
  const pad = Math.max(8, Math.ceil(Math.max(pw, ph) * 0.08))
  const gap = Math.max(4, Math.ceil(Math.max(pw, ph) * 0.06))
  const minX = pad
  const minY = pad
  const maxX = boardWidth - pw - pad
  const maxY = boardHeight - ph - pad

  const { originX, originY, targetW, targetH } = getBoardOrigin(
    boardWidth,
    boardHeight,
    cols,
    rows,
    pw,
    ph,
  )

  const leftMaxX = originX - gap - pw
  const rightMinX = originX + targetW + gap
  const leftBandW = Math.max(0, Math.min(maxX, leftMaxX) - minX)
  const rightBandW = Math.max(0, maxX - Math.max(minX, rightMinX))
  const wide = boardWidth / boardHeight >= 1.35
  const canSides = wide && leftBandW >= pw * 0.85 && rightBandW >= pw * 0.85

  let slots: Slot[]
  if (canSides) {
    const half = Math.ceil(count / 2)
    const left = packBand(half, minX, leftBandW, minY, maxY, pw, ph)
    const right = packBand(count - half, Math.max(minX, rightMinX), rightBandW, minY, maxY, pw, ph)
    slots = [...left, ...right]
  } else {
    slots = computeEdgeSlots(count, room, minX, minY, maxX, maxY, originX, originY, targetW, targetH, gap)
  }

  // Fácil / márgenes estrechos: el packer inferior puede dejar centros sobre el armado
  return slots.map((s, i) => nudgeSlotOffAssembly(s, i, count, room, minX, minY, maxX, maxY))
}

function packBand(
  count: number,
  x0: number,
  bandW: number,
  minY: number,
  maxY: number,
  pw: number,
  ph: number,
): Slot[] {
  if (count <= 0) return []
  const availH = Math.max(ph, maxY - minY)
  // Filas máximas sin solapar cajas (top-left en [minY, maxY])
  const maxRowsFit = Math.max(1, Math.floor(availH / ph) + 1)
  const maxColsComfort = Math.max(1, Math.floor(bandW / pw))
  // Columnas mínimas para respetar maxRowsFit; si hace falta, más columnas aunque strideX < pw
  let bandCols = Math.max(1, Math.ceil(count / maxRowsFit))
  if (bandCols < maxColsComfort) {
    bandCols = Math.min(maxColsComfort, Math.max(bandCols, Math.ceil(count / maxRowsFit)))
  }

  let sideRows = Math.ceil(count / bandCols)
  // Garantizar strideY >= ph aumentando columnas si hace falta
  while (sideRows > 1 && availH / (sideRows - 1) < ph - 0.5 && bandCols < count) {
    bandCols += 1
    sideRows = Math.ceil(count / bandCols)
  }

  const strideX = bandW / bandCols
  const strideY = sideRows <= 1 ? 0 : availH / (sideRows - 1)

  const slots: Slot[] = []
  for (let i = 0; i < count; i++) {
    const c = i % bandCols
    const r = Math.floor(i / bandCols)
    const x = x0 + c * strideX + Math.max(0, (strideX - pw) / 2)
    const y = minY + r * strideY
    slots.push({
      x: clamp(x, x0, x0 + Math.max(0, bandW - pw)),
      y: clamp(y, minY, maxY),
    })
  }
  return slots
}

function computeEdgeSlots(
  count: number,
  room: RoomGeom,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  originX: number,
  originY: number,
  targetW: number,
  targetH: number,
  gap: number,
): Slot[] {
  const pw = room.pieceWidth
  const ph = room.pieceHeight
  const bottomMinY = originY + targetH + gap
  // Solo usar franja inferior si cabe de verdad (si no, clamp mete piezas EN el armado)
  const bottomFits = bottomMinY <= maxY && maxY - bottomMinY >= ph * 0.15

  if (bottomFits) {
    const y0 = bottomMinY
    const bandW = Math.max(pw, maxX - minX)
    const bandH = Math.max(ph, maxY - y0)
    const maxCols = Math.max(1, Math.floor(bandW / Math.max(pw * 0.55, 1)))
    const maxRows = Math.max(1, Math.floor(bandH / Math.max(ph * 0.55, 1)) + 1)
    const cols = Math.min(maxCols, Math.max(1, Math.ceil(count / maxRows)))
    const rows = Math.ceil(count / cols)
    const strideX = bandW / cols
    const strideY = rows <= 1 ? 0 : bandH / Math.max(1, rows - 1)
    const slots: Slot[] = []
    for (let i = 0; i < count; i++) {
      const c = i % cols
      const r = Math.floor(i / cols)
      slots.push({
        x: clamp(minX + c * strideX + Math.max(0, (strideX - pw) / 2), minX, maxX),
        y: clamp(y0 + r * strideY, minY, maxY),
      })
    }
    return slots
  }

  // Sin hueco abajo (p. ej. Fácil con piezas grandes): amontonar izq/der fuera del armado
  const half = Math.ceil(count / 2)
  const leftW = Math.max(pw * 0.25, Math.min(maxX, originX - gap - pw) - minX)
  const rightX0 = Math.max(minX, originX + targetW + gap)
  const rightW = Math.max(pw * 0.25, maxX - rightX0)
  const left = packBand(half, minX, Math.max(leftW, 1), minY, maxY, pw, ph)
  const right = packBand(count - half, rightX0, Math.max(rightW, 1), minY, maxY, pw, ph)
  return [...left, ...right]
}

/** Empuja un hueco para que el centro de la pieza quede fuera del rectángulo de armado. */
function nudgeSlotOffAssembly(
  slot: Slot,
  index: number,
  count: number,
  room: RoomGeom,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
): Slot {
  const { pieceWidth: pw, pieceHeight: ph, boardWidth, boardHeight, cols, rows } = room
  const { originX, originY, targetW, targetH } = getBoardOrigin(
    boardWidth,
    boardHeight,
    cols,
    rows,
    pw,
    ph,
  )
  const m = Math.max(pw, ph) * 0.08
  const cx = slot.x + pw / 2
  const cy = slot.y + ph / 2
  const on =
    cx >= originX - m &&
    cx <= originX + targetW + m &&
    cy >= originY - m &&
    cy <= originY + targetH + m
  if (!on) return slot

  const preferLeft = index < Math.ceil(count / 2)
  let x = preferLeft ? minX : maxX
  let y = clamp(slot.y, minY, maxY)
  // Si aún el centro entra (pieza enorme), subir o bajar al borde
  const ncx = x + pw / 2
  const ncy = y + ph / 2
  const stillOn =
    ncx >= originX - m &&
    ncx <= originX + targetW + m &&
    ncy >= originY - m &&
    ncy <= originY + targetH + m
  if (stillOn) {
    const topY = clamp(originY - m - ph / 2 - 2, minY, maxY)
    const botY = clamp(originY + targetH + m - ph / 2 + 2, minY, maxY)
    y = Math.abs(ncy - (originY + targetH / 2)) < targetH / 4 ? topY : botY
    // Elegir el que deje el centro más fuera
    const topCy = topY + ph / 2
    const botCy = botY + ph / 2
    const topOut = topCy < originY - m || topCy > originY + targetH + m
    const botOut = botCy < originY - m || botCy > originY + targetH + m
    if (topOut && !botOut) y = topY
    else if (botOut && !topOut) y = botY
    else y = preferLeft ? topY : botY
  }
  return { x: clamp(x, minX, maxX), y: clamp(y, minY, maxY) }
}

function isStrictlyOnBoard(piece: PieceState, room: RoomGeom): boolean {
  if (piece.locked) return true
  const { originX, originY, targetW, targetH } = getBoardOrigin(
    room.boardWidth,
    room.boardHeight,
    room.cols,
    room.rows,
    room.pieceWidth,
    room.pieceHeight,
  )
  const m = Math.max(room.pieceWidth, room.pieceHeight) * 0.08
  const cx = piece.x + room.pieceWidth / 2
  const cy = piece.y + room.pieceHeight / 2
  return (
    cx >= originX - m &&
    cx <= originX + targetW + m &&
    cy >= originY - m &&
    cy <= originY + targetH + m
  )
}

/**
 * Reescribe posiciones de piezas libres (no locked / no en armado) en rejilla lateral
 * sin solapes. `trayOrder` = groupIds; el final de la lista queda al final.
 */
export function reflowFreePiecesToSides(
  pieces: PieceState[],
  room: RoomGeom,
  trayOrder: number[],
  isTrayGroup: (groupId: number) => boolean = () => false,
): PieceState[] {
  const freeLeaders: PieceState[] = []
  const seen = new Set<number>()
  for (const p of pieces) {
    if (p.locked) continue
    // Forzadas a bandeja o fuera del armado real (incluye amontonadas a los lados)
    if (!isTrayGroup(p.groupId) && isStrictlyOnBoard(p, room)) continue
    if (seen.has(p.groupId)) continue
    seen.add(p.groupId)
    freeLeaders.push(p)
  }

  const orderIndex = new Map(trayOrder.map((g, i) => [g, i]))
  freeLeaders.sort((a, b) => {
    const ia = orderIndex.has(a.groupId) ? orderIndex.get(a.groupId)! : 10_000 + a.id
    const ib = orderIndex.has(b.groupId) ? orderIndex.get(b.groupId)! : 10_000 + b.id
    return ia - ib
  })

  const slots = computeSideTraySlots(freeLeaders.length, room)
  const byGroup = new Map<number, { dx: number; dy: number }>()
  freeLeaders.forEach((leader, i) => {
    const slot = slots[i] ?? { x: 8, y: 8 }
    byGroup.set(leader.groupId, {
      dx: slot.x - leader.x,
      dy: slot.y - leader.y,
    })
  })

  return pieces.map((p) => {
    const delta = byGroup.get(p.groupId)
    if (!delta || p.locked) return p
    return { ...p, x: p.x + delta.dx, y: p.y + delta.dy }
  })
}

/** Guarda la “casa” de cada pieza libre (posición inicial en bandeja). */
export function captureTrayHomes(pieces: PieceState[]): Map<number, { x: number; y: number }> {
  const m = new Map<number, { x: number; y: number }>()
  for (const p of pieces) {
    if (p.locked) continue
    m.set(p.id, { x: p.x, y: p.y })
  }
  return m
}

/**
 * Devuelve un grupo a la bandeja.
 * - 1 pieza: a su casa inicial.
 * - Varias unidas (snap): se mueven juntas (misma forma) ancladas a la casa del
 *   ancla; si cada una volviera a su casa suelta, se “despegan” al volver a agarrar.
 */
export function returnGroupToTrayHomes(
  pieces: PieceState[],
  groupId: number,
  homes: Map<number, { x: number; y: number }>,
  room?: RoomGeom,
  anchorId?: number,
): PieceState[] {
  const group = pieces.filter((p) => p.groupId === groupId && !p.locked)
  if (group.length === 0) return pieces

  if (group.length === 1) {
    const only = group[0]
    const home = homes.get(only.id)
    if (!home) return pieces
    return pieces.map((p) => (p.id === only.id ? { ...p, x: home.x, y: home.y } : p))
  }

  const anchor =
    (anchorId != null ? group.find((p) => p.id === anchorId) : null) ??
    group.reduce((a, b) => (a.id < b.id ? a : b))
  const home = homes.get(anchor.id)
  if (!home) return pieces

  let dx = home.x - anchor.x
  let dy = home.y - anchor.y

  if (room) {
    const pad = Math.max(8, Math.ceil(Math.max(room.pieceWidth, room.pieceHeight) * 0.12))
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const p of group) {
      minX = Math.min(minX, p.x + dx)
      minY = Math.min(minY, p.y + dy)
      maxX = Math.max(maxX, p.x + dx + room.pieceWidth)
      maxY = Math.max(maxY, p.y + dy + room.pieceHeight)
    }
    if (minX < pad) dx += pad - minX
    if (minY < pad) dy += pad - minY
    if (maxX > room.boardWidth - pad) dx -= maxX - (room.boardWidth - pad)
    if (maxY > room.boardHeight - pad) dy -= maxY - (room.boardHeight - pad)
  }

  return pieces.map((p) =>
    p.groupId === groupId && !p.locked ? { ...p, x: p.x + dx, y: p.y + dy } : p,
  )
}

/** Baraja ids y coloca en rejilla lateral sin solapes (inicio de partida). */
export function scatterPiecesNeat(
  cols: number,
  rows: number,
  boardWidth: number,
  boardHeight: number,
  pieceWidth: number,
  pieceHeight: number,
  seed: number,
): PieceState[] {
  let s = seed >>> 0
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 0x100000000
  }

  const ids: { id: number; col: number; row: number }[] = []
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      ids.push({ id: row * cols + col, col, row })
    }
  }
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
  }

  const room: RoomGeom = {
    boardWidth,
    boardHeight,
    cols,
    rows,
    pieceWidth,
    pieceHeight,
  }
  const slots = computeSideTraySlots(ids.length, room)

  return ids.map((item, i) => {
    const slot = slots[i] ?? { x: 8, y: 8 }
    return {
      id: item.id,
      col: item.col,
      row: item.row,
      x: slot.x,
      y: slot.y,
      rotation: Math.floor(rand() * 4) * 90,
      groupId: item.id,
      locked: false,
      heldBy: null,
    }
  })
}
