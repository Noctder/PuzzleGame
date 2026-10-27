import type { PieceState } from '../types'

/** Tolerancia para unir piezas vecinas o encajar en el tablero */
const SNAP_DISTANCE = 36

/**
 * Origen del área de armado.
 * - Landscape: centrado.
 * - Portrait (lienzo alto): arriba, dejando la bandeja de piezas abajo.
 */
export function getBoardOrigin(
  boardWidth: number,
  boardHeight: number,
  cols: number,
  rows: number,
  pieceWidth: number,
  pieceHeight: number,
) {
  const targetW = cols * pieceWidth
  const targetH = rows * pieceHeight
  const originX = (boardWidth - targetW) / 2
  const tall = boardHeight / Math.max(1, boardWidth) >= 1.12
  if (!tall) {
    return { originX, originY: (boardHeight - targetH) / 2, targetW, targetH }
  }
  // Arriba del todo (con margen chico); el resto del alto es bandeja de piezas
  const topPad = Math.max(10, Math.round(pieceHeight * 0.16))
  const originY = Math.min(topPad, Math.max(0, boardHeight - targetH))
  return { originX, originY, targetW, targetH }
}

export function slotPosition(
  piece: Pick<PieceState, 'col' | 'row'>,
  originX: number,
  originY: number,
  pieceWidth: number,
  pieceHeight: number,
) {
  return {
    x: originX + piece.col * pieceWidth,
    y: originY + piece.row * pieceHeight,
  }
}

/**
 * Une el grupo movido con vecinos que encajen y, si ya está en su sitio, lo fija.
 */
export function resolveAfterDrop(
  pieces: PieceState[],
  movedGroupId: number,
  cols: number,
  rows: number,
  boardWidth: number,
  boardHeight: number,
  pieceWidth: number,
  pieceHeight: number,
): { pieces: PieceState[]; snapped: boolean } {
  const movedIds = new Set(pieces.filter((p) => p.groupId === movedGroupId).map((p) => p.id))

  const linked = trySnapGroup(pieces, movedGroupId, cols, pieceWidth, pieceHeight)
  const activeGroupId =
    linked.pieces.find((p) => movedIds.has(p.id))?.groupId ?? movedGroupId

  const locked = tryLockGroupToBoard(
    linked.pieces,
    activeGroupId,
    cols,
    rows,
    boardWidth,
    boardHeight,
    pieceWidth,
    pieceHeight,
  )

  return {
    pieces: locked.pieces,
    snapped: linked.snapped || locked.snapped,
  }
}

export function trySnapGroup(
  pieces: PieceState[],
  movedGroupId: number,
  cols: number,
  pieceWidth: number,
  pieceHeight: number,
): { pieces: PieceState[]; snapped: boolean } {
  const next = pieces.map((p) => ({ ...p }))
  const group = next.filter((p) => p.groupId === movedGroupId)
  if (group.length === 0) return { pieces: next, snapped: false }
  if (group.some((p) => p.locked)) return { pieces: next, snapped: false }
  if (group.some((p) => p.rotation % 360 !== 0)) {
    return { pieces: next, snapped: false }
  }

  for (const piece of group) {
    const neighbors = getNeighbors(piece, next)
    for (const neighbor of neighbors) {
      if (neighbor.groupId === movedGroupId) continue
      if (neighbor.rotation % 360 !== 0) continue

      const expected = expectedOffset(piece, neighbor, pieceWidth, pieceHeight)
      if (!expected) continue

      const dx = neighbor.x - piece.x
      const dy = neighbor.y - piece.y
      const err = Math.hypot(dx - expected.dx, dy - expected.dy)
      if (err > SNAP_DISTANCE) continue

      const fixX = neighbor.x - expected.dx - piece.x
      const fixY = neighbor.y - expected.dy - piece.y
      for (const g of next) {
        if (g.groupId !== movedGroupId) continue
        g.x += fixX
        g.y += fixY
      }

      const targetGroup = neighbor.groupId
      for (const p of next) {
        if (p.groupId === movedGroupId) p.groupId = targetGroup
      }

      if (neighbor.locked) {
        for (const p of next) {
          if (p.groupId === targetGroup) p.locked = true
        }
      }

      const nested = trySnapGroup(next, targetGroup, cols, pieceWidth, pieceHeight)
      return { pieces: nested.pieces, snapped: true }
    }
  }

  return { pieces: next, snapped: false }
}

function tryLockGroupToBoard(
  pieces: PieceState[],
  groupId: number,
  cols: number,
  rows: number,
  boardWidth: number,
  boardHeight: number,
  pieceWidth: number,
  pieceHeight: number,
): { pieces: PieceState[]; snapped: boolean } {
  const next = pieces.map((p) => ({ ...p }))
  const group = next.filter((p) => p.groupId === groupId)
  if (group.length === 0) return { pieces: next, snapped: false }
  if (group.every((p) => p.locked)) return { pieces: next, snapped: false }
  if (group.some((p) => p.rotation % 360 !== 0)) return { pieces: next, snapped: false }

  const { originX, originY } = getBoardOrigin(
    boardWidth,
    boardHeight,
    cols,
    rows,
    pieceWidth,
    pieceHeight,
  )

  const ref = group[0]
  const slot = slotPosition(ref, originX, originY, pieceWidth, pieceHeight)
  const fixX = slot.x - ref.x
  const fixY = slot.y - ref.y
  if (Math.hypot(fixX, fixY) > SNAP_DISTANCE) {
    return { pieces: next, snapped: false }
  }

  for (const p of group) {
    const expected = slotPosition(p, originX, originY, pieceWidth, pieceHeight)
    if (Math.hypot(p.x + fixX - expected.x, p.y + fixY - expected.y) > 2) {
      return { pieces: next, snapped: false }
    }
  }

  for (const p of group) {
    const expected = slotPosition(p, originX, originY, pieceWidth, pieceHeight)
    p.x = expected.x
    p.y = expected.y
    p.locked = true
  }

  return { pieces: next, snapped: true }
}

function getNeighbors(piece: PieceState, all: PieceState[]) {
  const result: PieceState[] = []
  const left = all.find((p) => p.row === piece.row && p.col === piece.col - 1)
  const right = all.find((p) => p.row === piece.row && p.col === piece.col + 1)
  const up = all.find((p) => p.row === piece.row - 1 && p.col === piece.col)
  const down = all.find((p) => p.row === piece.row + 1 && p.col === piece.col)
  if (left) result.push(left)
  if (right) result.push(right)
  if (up) result.push(up)
  if (down) result.push(down)
  return result
}

function expectedOffset(
  a: PieceState,
  b: PieceState,
  pieceWidth: number,
  pieceHeight: number,
): { dx: number; dy: number } | null {
  if (a.row === b.row && a.col + 1 === b.col) return { dx: pieceWidth, dy: 0 }
  if (a.row === b.row && a.col - 1 === b.col) return { dx: -pieceWidth, dy: 0 }
  if (a.col === b.col && a.row + 1 === b.row) return { dx: 0, dy: pieceHeight }
  if (a.col === b.col && a.row - 1 === b.row) return { dx: 0, dy: -pieceHeight }
  return null
}

export function isPuzzleComplete(pieces: PieceState[]): boolean {
  if (pieces.length === 0) return false
  return pieces.every((p) => p.locked && p.rotation % 360 === 0)
}

export function rotateGroup(pieces: PieceState[], groupId: number): PieceState[] {
  const next = pieces.map((p) => ({ ...p }))
  const group = next.filter((p) => p.groupId === groupId)
  if (group.length === 0 || group.some((p) => p.locked)) return next

  const cx = group.reduce((s, p) => s + p.x, 0) / group.length
  const cy = group.reduce((s, p) => s + p.y, 0) / group.length

  for (const p of group) {
    const dx = p.x - cx
    const dy = p.y - cy
    p.x = cx - dy
    p.y = cy + dx
    p.rotation = (p.rotation + 90) % 360
  }

  return next
}
