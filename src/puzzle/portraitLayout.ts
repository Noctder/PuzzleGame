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

/** Factor de pestaña (mismo TAB que edges): el dibujo real es mayor que el núcleo. */
const TRAY_TAB = 0.22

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

  // Pocas piezas = más grandes: necesitan más alto de bandeja (si no, se salen)
  const trayRatio =
    total <= 9 ? 0.44 : total <= 16 ? 0.42 : total <= 25 ? 0.43 : total <= 36 ? 0.45 : total <= 64 ? 0.47 : 0.48
  const trayH = Math.round(
    clamp(viewH * trayRatio, Math.min(190, viewH * 0.34), viewH * 0.52),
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
  const labelGap = 18
  const trayBottomPad = 8
  const trayY = viewH - trayH + labelGap
  const trayW = viewW - pad * 2
  const usableTrayH = Math.max(72, trayH - labelGap - trayBottomPad)

  // Núcleo + pestañas deben caber en la celda (Insano ok; Fácil/Medio se salían)
  const tabFoot = 1 + 2 * TRAY_TAB * 0.9
  const aspect = room.pieceWidth / Math.max(1, room.pieceHeight)
  let bestCols = Math.min(4, total)
  let bestCore = 0
  const minCols = Math.min(total, total <= 9 ? 3 : 3)
  const maxCols = Math.min(total, total <= 16 ? 8 : 12)
  for (let c = minCols; c <= maxCols; c++) {
    const r = Math.ceil(total / c)
    const cellW = trayW / c
    const cellH = usableTrayH / r
    const gap = Math.max(2, Math.min(cellW, cellH) * 0.06)
    const coreW = (cellW - gap) / tabFoot
    const coreH = (cellH - gap) / tabFoot
    const core = Math.min(coreW, coreH * aspect)
    if (core > bestCore) {
      bestCore = core
      bestCols = c
    }
  }

  const trayRows = Math.ceil(total / bestCols)
  const cellW = trayW / bestCols
  const cellH = usableTrayH / trayRows
  const gap = Math.max(2, Math.min(cellW, cellH) * 0.06)
  const maxCoreW = Math.max(12, (cellW - gap) / tabFoot)
  const maxCoreH = Math.max(12, (cellH - gap) / tabFoot)
  const trayPieceW = Math.min(maxCoreW, maxCoreH * aspect, bestCore || maxCoreW)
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

/** Margen amplio: útil para “¿está cerca del tablero?”. */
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

/** Centro dentro del rectángulo de armado (casi sin margen): realmente en el tablero. */
export function isOnAssemblyStrict(piece: PieceState, room: RoomGeom): boolean {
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
 * Huecos de bandeja estables: reserva sitio aunque la pieza esté agarrada
 * (así la bandeja del compañero no “salta” al tomar una pieza).
 */
export function buildTraySlots(
  pieces: PieceState[],
  room: RoomGeom,
  layout: PortraitLayout,
  trayOrder: number[] = [],
): Map<number, { x: number; y: number }> {
  // Todas las no fijadas y que no estén realmente sobre el armado
  const free = pieces.filter((p) => !p.locked && !isOnAssemblyStrict(p, room))

  const seen = new Set<number>()
  const leaders: PieceState[] = []
  for (const p of free.sort((a, b) => a.id - b.id)) {
    if (seen.has(p.groupId)) continue
    seen.add(p.groupId)
    leaders.push(p)
  }

  const orderIndex = new Map(trayOrder.map((g, i) => [g, i]))
  leaders.sort((a, b) => {
    const ia = orderIndex.has(a.groupId) ? orderIndex.get(a.groupId)! : 10_000 + a.id
    const ib = orderIndex.has(b.groupId) ? orderIndex.get(b.groupId)! : 10_000 + b.id
    return ia - ib
  })

  const slots = new Map<number, { x: number; y: number }>()
  const offsetX = (layout.cellW - layout.trayPieceW) / 2
  const offsetY = (layout.cellH - layout.trayPieceH) / 2
  // Margen visual de pestañas para no pintar fuera de la bandeja
  const tabPad = Math.max(layout.trayPieceW, layout.trayPieceH) * TRAY_TAB
  const minX = layout.trayX + 1
  const maxX = layout.trayX + layout.trayW - layout.trayPieceW - 1
  const minY = layout.trayY + tabPad * 0.35
  const maxY = layout.trayY + layout.trayH - layout.trayPieceH - tabPad * 0.35

  function place(x: number, y: number) {
    return {
      x: clamp(x, minX, Math.max(minX, maxX)),
      y: clamp(y, minY, Math.max(minY, maxY)),
    }
  }

  leaders.forEach((leader, index) => {
    const col = index % layout.trayCols
    const row = Math.floor(index / layout.trayCols)
    const base = place(
      layout.trayX + col * layout.cellW + offsetX,
      layout.trayY + row * layout.cellH + offsetY,
    )
    // Solo el líder en la celda (grupos grandes se dibujan en tablero al arrastrar)
    slots.set(leader.id, base)
    for (const p of free) {
      if (p.groupId !== leader.groupId || p.id === leader.id) continue
      // Miembros conectados: offset relativo pequeño; si están lejos, misma celda
      const dist = Math.hypot(p.x - leader.x, p.y - leader.y)
      const lim = Math.max(room.pieceWidth, room.pieceHeight) * 1.6
      if (dist <= lim) {
        slots.set(
          p.id,
          place(
            base.x + (p.x - leader.x) * layout.trayScale,
            base.y + (p.y - leader.y) * layout.trayScale,
          ),
        )
      } else {
        slots.set(p.id, base)
      }
    }
  })
  return slots
}

function shuffleIds(ids: number[], seed: number): number[] {
  const arr = [...ids]
  let s = seed >>> 0
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 0x100000000
  }
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

/**
 * Orden de la bandeja móvil (solo visual).
 * Si `prev` está vacío, baraja con `seed` para no mostrar la imagen ya armada.
 */
export function ensureTrayOrder(
  pieces: PieceState[],
  room: RoomGeom,
  prev: number[],
  seed = 1,
): number[] {
  const freeGroups: number[] = []
  const seen = new Set<number>()
  for (const p of pieces) {
    if (p.locked || isOnAssemblyStrict(p, room)) continue
    if (seen.has(p.groupId)) continue
    seen.add(p.groupId)
    freeGroups.push(p.groupId)
  }
  if (prev.length === 0) {
    return shuffleIds(freeGroups, seed)
  }
  const kept = prev.filter((g) => seen.has(g))
  const missing = freeGroups.filter((g) => !kept.includes(g))
  return [...kept, ...shuffleIds(missing, seed + kept.length * 17)]
}

/**
 * Si un groupId juntó piezas lejanas (bug / snap), separa las no conectadas.
 * Devuelve piezas + ids del grupo realmente agarrado.
 */
export function isolateConnectedGroup(
  pieces: PieceState[],
  hitId: number,
  pieceWidth: number,
  pieceHeight: number,
): { pieces: PieceState[]; groupIds: number[]; groupId: number } {
  const hit = pieces.find((p) => p.id === hitId)
  if (!hit) return { pieces, groupIds: [], groupId: -1 }

  const members = pieces.filter((p) => p.groupId === hit.groupId)
  const lim = Math.max(pieceWidth, pieceHeight) * 1.55
  const connected = new Set<number>([hit.id])
  const queue = [hit.id]
  while (queue.length) {
    const id = queue.pop()!
    const a = members.find((p) => p.id === id)
    if (!a) continue
    for (const b of members) {
      if (connected.has(b.id)) continue
      if (Math.hypot(a.x - b.x, a.y - b.y) <= lim) {
        connected.add(b.id)
        queue.push(b.id)
      }
    }
  }

  const next = pieces.map((p) => {
    if (p.groupId !== hit.groupId) return p
    if (connected.has(p.id)) return p
    return { ...p, groupId: p.id, heldBy: null }
  })

  return {
    pieces: next,
    groupIds: [...connected],
    groupId: hit.groupId,
  }
}

/** Mueve un grupo al final de la bandeja (al devolver una pieza). */
export function moveGroupToTrayEnd(order: number[], groupId: number): number[] {
  return [...order.filter((g) => g !== groupId), groupId]
}

/** Aparca un grupo fuera del armado; el reflow en bandeja lo acomoda sin solapes. */
export function parkGroupOnSide(
  pieces: PieceState[],
  groupId: number,
  room: RoomGeom,
): PieceState[] {
  const group = pieces.filter((p) => p.groupId === groupId)
  if (group.length === 0) return pieces
  const leader = group.reduce((a, b) => (a.id < b.id ? a : b))
  const pad = Math.max(12, Math.ceil(Math.max(room.pieceWidth, room.pieceHeight) * 0.12))
  const { originX, targetW } = getBoardOrigin(
    room.boardWidth,
    room.boardHeight,
    room.cols,
    room.rows,
    room.pieceWidth,
    room.pieceHeight,
  )
  const left = pad
  const right = room.boardWidth - room.pieceWidth - pad
  // Preferir el lado donde ya estaba (o el más cercano)
  const mid = originX + targetW / 2
  const useLeft = leader.x + room.pieceWidth / 2 < mid
  const parkX = useLeft ? left : right
  const parkY = clamp(
    leader.y,
    pad,
    room.boardHeight - room.pieceHeight - pad,
  )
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
