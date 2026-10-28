/**
 * Smoke de lógica del rompecabezas (sin browser).
 * Ejecutar: npx tsx scripts/smoke-puzzle.ts
 */
import assert from 'node:assert/strict'
import {
  ensureTrayOrder,
  isolateConnectedGroup,
  isOnAssemblyStrict,
} from '../src/puzzle/portraitLayout.ts'
import { isPuzzleComplete, resolveAfterDrop } from '../src/puzzle/snap.ts'
import {
  captureTrayHomes,
  returnGroupToTrayHomes,
  scatterPiecesNeat,
} from '../src/puzzle/trayLayout.ts'

const room = {
  boardWidth: 1280,
  boardHeight: 720,
  cols: 6,
  rows: 6,
  pieceWidth: 80,
  pieceHeight: 80,
}

const pieces = scatterPiecesNeat(6, 6, 1280, 720, 80, 80, 42)
assert.equal(pieces.length, 36)
assert.equal(new Set(pieces.map((p) => p.id)).size, 36)

const homes = captureTrayHomes(pieces)
assert.equal(homes.size, 36)

const order = ensureTrayOrder(pieces, room, [], 42)
assert.equal(order.length, 36)
const sorted = [...order].sort((a, b) => a - b)
assert.notDeepEqual(
  order,
  sorted,
  'bandeja móvil no debe verse ya armada por id',
)

const moved = pieces.map((p) => (p.id === 0 ? { ...p, x: 400, y: 300 } : p))
const back = returnGroupToTrayHomes(moved, 0, homes, room, 0)
const p0 = back.find((p) => p.id === 0)
const home0 = homes.get(0)
assert.ok(p0 && home0)
assert.equal(p0.x, home0.x)
assert.equal(p0.y, home0.y)

// Grupo unido: al volver a bandeja deben seguir juntos (mismo offset)
const glued = pieces.map((p) => {
  if (p.id === 0) return { ...p, groupId: 0, x: 500, y: 300 }
  if (p.id === 1) return { ...p, groupId: 0, x: 500 + room.pieceWidth, y: 300 }
  return p
})
const shelved = returnGroupToTrayHomes(glued, 0, homes, room, 0)
const s0 = shelved.find((p) => p.id === 0)!
const s1 = shelved.find((p) => p.id === 1)!
assert.equal(s0.groupId, 0)
assert.equal(s1.groupId, 0)
assert.ok(Math.abs(s1.x - s0.x - room.pieceWidth) < 1)
assert.ok(Math.abs(s1.y - s0.y) < 1)

const fake = pieces.map((p) => {
  if (p.id === 1) return { ...p, groupId: 0, x: 20, y: 20 }
  if (p.id === 0) return { ...p, groupId: 0, x: 900, y: 500 }
  return p
})
const iso = isolateConnectedGroup(fake, 0, 80, 80)
assert.ok(iso.groupIds.includes(0))
const p1 = iso.pieces.find((p) => p.id === 1)
assert.ok(p1 && (p1.groupId === 1 || iso.groupIds.includes(1) === false))

assert.equal(isPuzzleComplete(pieces), false)
assert.equal(
  isPuzzleComplete(pieces.map((p) => ({ ...p, locked: true, rotation: 0 }))),
  true,
)

const slotX = (1280 - 6 * 80) / 2
const slotY = (720 - 6 * 80) / 2
const near = pieces.map((p) =>
  p.id === 0 ? { ...p, x: slotX, y: slotY, rotation: 0 } : p,
)
const drop = resolveAfterDrop(near, 0, 6, 6, 1280, 720, 80, 80)
assert.ok(drop.pieces.some((p) => p.id === 0 && p.locked))

// Insano 10×10 con márgenes amplios (como computeBoardMetrics ≥100)
const insane = scatterPiecesNeat(10, 10, 1600, 780, 40, 40, 99)
assert.equal(insane.length, 100)
const posKeys = new Set(insane.map((p) => `${Math.round(p.x)}:${Math.round(p.y)}`))
assert.ok(
  posKeys.size >= 60,
  `esperaba ≥60 posiciones distintas en bandeja, hay ${posKeys.size}`,
)

// Fácil 3×3 en canvas tipo tablet: ninguna pieza libre sobre el armado
// (si no, en móvil solo se ven ~3 en la bandeja y el resto “fuera”)
{
  const easyRoom = {
    boardWidth: 1188,
    boardHeight: 880,
    cols: 3,
    rows: 3,
    pieceWidth: 210,
    pieceHeight: 210,
  }
  for (const seed of [0, 1, 7, 42, 99]) {
    const easy = scatterPiecesNeat(3, 3, 1188, 880, 210, 210, seed)
    const onBoard = easy.filter((p) => isOnAssemblyStrict(p, easyRoom))
    assert.equal(
      onBoard.length,
      0,
      `fácil seed ${seed}: ${onBoard.length} piezas sobre el armado`,
    )
  }
}

console.log('ok lógica puzzle')
