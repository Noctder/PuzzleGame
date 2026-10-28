import assert from 'node:assert/strict'
import {
  emptySheet,
  frameIsSpare,
  frameIsStrike,
  fullPins,
  resolveBowlThrow,
  scoreSheet,
  standingCount,
} from '../src/games/bowlingLogic.ts'
import { applyBowlThrow, emptyBowling, rematchBowling } from '../server/bowling.ts'

const players = [
  { id: 'a', name: 'Ana', color: '#f00' },
  { id: 'b', name: 'Luis', color: '#0ff' },
]

// Strike perfecto razonable con aim centrado y potencia alta
let best = 0
for (let i = 0; i < 30; i++) {
  const aim = (i - 15) / 40
  const { knocked } = resolveBowlThrow(fullPins(), aim, 0.95, 0)
  best = Math.max(best, knocked)
}
assert.ok(best >= 8, `esperaba poder tumbar muchos pinos, max=${best}`)

// Canal extremo
const gutter = resolveBowlThrow(fullPins(), 0.99, 0.9, 0)
assert.equal(gutter.gutter, true)
assert.equal(gutter.knocked, 0, `canal debe ser 0, knocked=${gutter.knocked}`)

const sheet = emptySheet(10)
sheet[0]!.throws = [10]
sheet[1]!.throws = [3, 6]
assert.equal(frameIsStrike(sheet[0]!), true)
assert.equal(scoreSheet(sheet), 28) // 10+3+6 + 3+6

const spareSheet = emptySheet(10)
spareSheet[0]!.throws = [4, 6]
spareSheet[1]!.throws = [5, 2]
assert.equal(frameIsSpare(spareSheet[0]!), true)
assert.equal(scoreSheet(spareSheet), 22) // 10+5 + 5+2

const state = emptyBowling(players)
assert.ok(state.turnPlayerId)
assert.equal(standingCount(state.pins), 10)
const turn = state.turnPlayerId!
assert.equal(applyBowlThrow(state, turn, 0, 0.9, 0), true)
assert.ok((state.sheets[turn]![0]!.throws[0] ?? -1) >= 0)

const rematch = rematchBowling(state, players)
assert.equal(rematch.frameIndex, 0)
assert.equal(standingCount(rematch.pins), 10)

console.log('ok boliche', { bestKnock: best, gutter: gutter.knocked })
