import type { PieceState } from '../types'
import { getBoardOrigin } from './snap'

export type PortraitLayout = {
  viewW: number
  viewH: number
  /** Zona de armado (arriba), en coords de vista */
  ax: number
  ay: number
  aw: number
  ah: number
  scale: number
  originX: number
  originY: number
  targetW: number
  targetH: number
  /** Tamaño de pieza sobre el tablero */
  pieceW: number
  pieceH: number
  /** Bandeja inferior (piezas pueden ser más chicas para caber todas) */
  trayX: number
  trayY: number
  trayW: number
  trayH: number
  trayCols: number
  cellW: number
  cellH: number
  trayPieceW: number
  trayPieceH: number
  trayScale: number
}

type RoomGeom = {
  boardWidth: number
  boardHeight: number
  cols: number
  rows: number
  pieceWidth: number
  pieceHeight: number
}

/** Layout pantalla completa: tablero arriba, bandeja abajo (solo vista local). */
export function computePortraitLayout(viewW: number, viewH: number, room: RoomGeom): PortraitLayout {
  const { originX, originY, targetW, targetH } = getBoardOrigin(
    room.boardWidth,
    room.boardHeight,
    room.cols,
    room.rows,
    room.pieceWidth,
    room.pieceHeight,
  )

  const total = Math.max(1, room.cols * room.rows)
  const pad = 8

  // Más piezas → más alto de bandeja (sin comerse el tablero)
  const trayRatio = total <= 16 ? 0.36 : total <= 25 ? 0.4 : total <= 36 ? 0.45 : 0.48
  const trayH = Math.round(
    clamp(viewH * trayRatio, Math.min(170, viewH * 0.32), viewH * 0.5),
  )
  const boardAreaH = Math.max(150, viewH - trayH)

  const innerW = Math.max(80, viewW - pad * 2)
  const innerH = Math.max(80, boardAreaH - pad * 2)
  const scale = Math.min(innerW / targetW, innerH / targetH)
  const aw = targetW * scale
  const ah = targetH * scale
  const ax = (viewW - aw) / 2
  const ay = pad + Math.max(0, (innerH - ah) / 2)

  const pieceW = room.pieceWidth * scale
  const pieceH = room.pieceHeight * scale

  const trayX = pad
  const labelGap = 14
  const trayY = viewH - trayH + labelGap
  const trayW = viewW - pad * 2
  const usableTrayH = Math.max(80, trayH - labelGap - 6)

  // Elegir columnas/tamaño para que QUEPAN todas las piezas en la bandeja
  const aspect = room.pieceWidth / Math.max(1, room.pieceHeight)
  let bestCols = 4
  let bestCell = 0
  const minCols = 3
  const maxCols = Math.min(10, total)
  for (let c = minCols; c <= maxCols; c++) {
    const r = Math.ceil(total / c)
    const cellW = trayW / c
    const cellH = usableTrayH / r
    // Celda limitada por el aspecto de la pieza
    const byW = cellW
    const byH = cellH * aspect
    const cell = Math.min(byW, byH)
    if (cell > bestCell) {
      bestCell = cell
      bestCols = c
    }
  }

  const trayRows = Math.ceil(total / bestCols)
  const cellW = trayW / bestCols
  const cellH = usableTrayH / trayRows
  const gap = Math.max(3, Math.min(cellW, cellH) * 0.08)
  const trayPieceW = Math.max(22, Math.min(cellW - gap, (cellH - gap) * aspect))
  const trayPieceH = trayPieceW / aspect
  const trayScale = trayPieceW / room.pieceWidth

  return {
    viewW,
    viewH,
    ax,
    ay,
    aw,
    ah,
    scale,
    originX,
    originY,
    targetW,
    targetH,
    pieceW,
    pieceH,
    trayX,
    trayY,
    trayW,
    trayH: usableTrayH,
    trayCols: bestCols,
    cellW,
    cellH,
    trayPieceW,
    trayPieceH,
    trayScale,
  }
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v))
}

export function sharedToView(x: number, y: number, layout: PortraitLayout) {
  return {
    x: layout.ax + (x - layout.originX) * layout.scale,
    y: layout.ay + (y - layout.originY) * layout.scale,
  }
}

export function viewToShared(x: number, y: number, layout: PortraitLayout) {
  return {
    x: layout.originX + (x - layout.ax) / layout.scale,
    y: layout.originY + (y - layout.ay) / layout.scale,
  }
}

/** ¿La pieza está (o va) en la zona de armado del tablero compartido? */
export function isNearAssembly(
  piece: PieceState,
  room: RoomGeom,
  marginFactor = 0.65,
): boolean {
  if (piece.locked) return true
  const { originX, originY, targetW, targetH } = getBoardOrigin(
    room.boardWidth,
    room.boardHeight,
    room.cols,
    room.rows,
    room.pieceWidth,
    room.pieceHeight,
  )
  const m = Math.max(room.pieceWidth, room.pieceHeight) * marginFactor
  const cx = piece.x + room.pieceWidth / 2
  const cy = piece.y + room.pieceHeight / 2
  return (
    cx >= originX - m &&
    cx <= originX + targetW + m &&
    cy >= originY - m &&
    cy <= originY + targetH + m
  )
}

export function buildTraySlots(
  pieces: PieceState[],
  room: RoomGeom,
  layout: PortraitLayout,
  draggingGroupId: number | null,
): Map<number, { x: number; y: number }> {
  const free = pieces
    .filter((p) => !p.locked && !isNearAssembly(p, room) && p.groupId !== draggingGroupId)
    .sort((a, b) => a.id - b.id)

  const seen = new Set<number>()
  const leaders: PieceState[] = []
  for (const p of free) {
    if (seen.has(p.groupId)) continue
    seen.add(p.groupId)
    leaders.push(p)
  }

  const slots = new Map<number, { x: number; y: number }>()
  const offsetX = (layout.cellW - layout.trayPieceW) / 2
  const offsetY = (layout.cellH - layout.trayPieceH) / 2

  leaders.forEach((leader, index) => {
    const col = index % layout.trayCols
    const row = Math.floor(index / layout.trayCols)
    const x = layout.trayX + col * layout.cellW + offsetX
    const y = layout.trayY + row * layout.cellH + offsetY
    for (const p of free) {
      if (p.groupId !== leader.groupId) continue
      const dx = (p.x - leader.x) * layout.trayScale
      const dy = (p.y - leader.y) * layout.trayScale
      slots.set(p.id, { x: x + dx, y: y + dy })
    }
  })
  return slots
}

/** Aparca piezas libres en bandejas laterales del tablero compartido (para PC). */
export function parkGroupOnSide(
  pieces: PieceState[],
  groupId: number,
  room: RoomGeom,
): PieceState[] {
  const group = pieces.filter((p) => p.groupId === groupId)
  if (group.length === 0) return pieces
  const leader = group.reduce((a, b) => (a.id < b.id ? a : b))
  const pad = Math.max(12, Math.ceil(Math.max(room.pieceWidth, room.pieceHeight) * 0.12))
  const left = pad
  const right = room.boardWidth - room.pieceWidth - pad
  const useLeft = leader.id % 2 === 0
  const parkX = useLeft ? left : right
  const span = Math.max(40, room.boardHeight - room.pieceHeight - pad * 2)
  const parkY = pad + ((leader.id * 47) % Math.max(1, Math.floor(span)))
  const dx = parkX - leader.x
  const dy = parkY - leader.y
  return pieces.map((p) =>
    p.groupId === groupId && !p.locked
      ? {
          ...p,
          x: Math.max(pad, Math.min(right, p.x + dx)),
          y: Math.max(pad, Math.min(room.boardHeight - room.pieceHeight - pad, p.y + dy)),
        }
      : p,
  )
}

export function pointInRect(
  x: number,
  y: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
) {
  return x >= rx && x <= rx + rw && y >= ry && y <= ry + rh
}
