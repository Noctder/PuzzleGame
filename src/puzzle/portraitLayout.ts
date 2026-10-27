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
  pieceW: number
  pieceH: number
  /** Bandeja inferior */
  trayX: number
  trayY: number
  trayW: number
  trayH: number
  trayCols: number
  cellW: number
  cellH: number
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

  const pad = 10
  const trayMin = Math.max(150, Math.round(viewH * 0.34))
  const trayH = Math.min(Math.round(viewH * 0.42), Math.max(trayMin, viewH - 220))
  const boardAreaH = Math.max(160, viewH - trayH)

  const innerW = Math.max(80, viewW - pad * 2)
  const innerH = Math.max(80, boardAreaH - pad * 2)
  const scale = Math.min(innerW / targetW, innerH / targetH)
  const aw = targetW * scale
  const ah = targetH * scale
  const ax = (viewW - aw) / 2
  const ay = pad + Math.max(0, (innerH - ah) / 2)

  const pieceW = room.pieceWidth * scale
  const pieceH = room.pieceHeight * scale
  const gap = Math.max(6, Math.round(Math.min(pieceW, pieceH) * 0.12))
  const trayX = pad
  const trayY = viewH - trayH + 8
  const trayW = viewW - pad * 2
  const usableTrayH = trayH - 16
  const cellW = pieceW + gap
  const cellH = pieceH + gap
  const trayCols = Math.max(2, Math.floor((trayW + gap) / cellW))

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
    trayCols,
    cellW,
    cellH,
  }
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

  // Una sola entrada por grupo (pieza representativa = menor id)
  const seen = new Set<number>()
  const leaders: PieceState[] = []
  for (const p of free) {
    if (seen.has(p.groupId)) continue
    seen.add(p.groupId)
    leaders.push(p)
  }

  const slots = new Map<number, { x: number; y: number }>()
  leaders.forEach((leader, index) => {
    const col = index % layout.trayCols
    const row = Math.floor(index / layout.trayCols)
    const x = layout.trayX + col * layout.cellW
    const y = layout.trayY + row * layout.cellH
    for (const p of free) {
      if (p.groupId !== leader.groupId) continue
      const dx = (p.x - leader.x) * layout.scale
      const dy = (p.y - leader.y) * layout.scale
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
  // Distribuir en Y según id para no apilar todo igual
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
