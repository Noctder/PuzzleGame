import assert from 'node:assert/strict'
import {
  EMPAQUETADOS_CARDS,
  EMP_ACTION_IDS,
  EMP_GOAL_COINS,
  EMP_HAND_SIZE,
  EMP_PACKAGE_IDS,
  applyEmpChange,
  applyEmpPass,
  applyEmpPlay,
  applyEmpRespond,
  applyEmpTakePackage,
  applyEmpTrimHand,
  cardDef,
  emptyEmpaquetados,
  publicEmpaquetados,
  rematchEmpaquetados,
  validateEmpState,
  type EmpState,
} from '../src/games/empaquetadosLogic.ts'

const two = [
  { id: 'a', name: 'Ana', color: '#f00' },
  { id: 'b', name: 'Luis', color: '#0ff' },
]
const three = [...two, { id: 'c', name: 'Carla', color: '#0f0' }]
const four = [...three, { id: 'd', name: 'Diego', color: '#ff0' }]

assert.equal(EMPAQUETADOS_CARDS.length, 64)
assert.equal(EMP_PACKAGE_IDS.length, 24)
assert.equal(EMP_ACTION_IDS.length, 40)

for (const n of [2, 3, 4] as const) {
  const players = n === 2 ? two : n === 3 ? three : four
  const state = emptyEmpaquetados(players)
  const errs = validateEmpState(state)
  assert.deepEqual(errs, [], `invariantes ${n}p: ${errs.join('; ')}`)
  assert.equal(state.seatOrder.length, n)
  assert.ok(state.turnPlayerId)
  assert.equal(state.packageMarketIds.length, 3)
  for (const p of players) {
    assert.equal(state.hands[p.id]?.length, EMP_HAND_SIZE)
    assert.equal(state.coins[p.id], 0)
  }

  // Privacidad: cada vista solo ve su mano
  for (const p of players) {
    const pub = publicEmpaquetados(state, p.id, players)
    assert.deepEqual(pub.myHand, state.hands[p.id])
    assert.equal(pub.opponents.every((o) => !('hand' in o)), true)
    assert.equal(pub.opponents.length, n - 1)
    assert.ok(!('hands' in pub))
    assert.ok(!('packageDrawIds' in pub))
    assert.ok(!('actionDrawIds' in pub))
  }
}

// Recoger paquete → entrega al iniciar el siguiente turno propio
{
  const state = emptyEmpaquetados(two)
  const actor = state.turnPlayerId!
  const other = state.seatOrder.find((id) => id !== actor)!
  const pkg = state.packageMarketIds[0]!
  const value = cardDef(pkg).coins!
  assert.equal(applyEmpTakePackage(state, actor, pkg), true)
  assert.equal(state.turnPlayerId, other)
  assert.equal(state.pendingByPlayer[actor], pkg)
  assert.equal(applyEmpPass(state, other), true)
  assert.equal(state.pendingByPlayer[actor], null)
  assert.equal(state.coins[actor], value)
  assert.ok(state.packageDiscardIds.includes(pkg))
  assert.deepEqual(validateEmpState(state), [])
}

// Pasar y cambiar carta
{
  const state = emptyEmpaquetados(two)
  const actor = state.turnPlayerId!
  const hand0 = state.hands[actor]![0]!
  assert.equal(applyEmpChange(state, actor, hand0), true)
  assert.ok(state.actionDiscardIds.includes(hand0))
  assert.deepEqual(validateEmpState(state), [])
}

// Robo + Protección
{
  const state = emptyEmpaquetados(two)
  const attacker = state.turnPlayerId!
  const defender = state.seatOrder.find((id) => id !== attacker)!
  // Preparar: defender con pendiente, attacker sin pendiente, attacker con robbery, defender con protection
  const robbery = EMP_ACTION_IDS.find((id) => cardDef(id).kind === 'robbery')!
  const protection = EMP_ACTION_IDS.find((id) => cardDef(id).kind === 'protection')!
  const pkg = EMP_PACKAGE_IDS[0]!
  // sacar esas cartas de donde estén y colocarlas
  forceCardInHand(state, attacker, robbery)
  forceCardInHand(state, defender, protection)
  // limpiar pendientes y dar paquete al defensor
  for (const id of state.seatOrder) state.pendingByPlayer[id] = null
  pullPackageToPending(state, defender, pkg)
  state.phase = 'playing'
  state.mainActionConsumed = false
  state.pendingResolution = null
  state.handTrim = null
  state.lockRobberyUntilPlayerTurnId = null
  state.turnPlayerId = attacker

  assert.equal(applyEmpPlay(state, attacker, robbery, { targetPlayerId: defender }), true)
  assert.equal(state.phase, 'awaiting_protection')
  const win = state.pendingResolution!
  assert.equal(win.respondingPlayerId, defender)
  assert.equal(applyEmpRespond(state, defender, win.id, 'use', protection), true)
  // Protección cancela el robo: el atacante no se queda el paquete.
  // Al cerrar el turno puede empezar el del defensor y entregarlo automáticamente.
  assert.equal(state.pendingByPlayer[attacker], null)
  assert.ok(
    state.pendingByPlayer[defender] === pkg || state.packageDiscardIds.includes(pkg),
    'el paquete sigue del defensor o se entregó en su turno',
  )
  assert.deepEqual(validateEmpState(state), [])
}

// Robo sin protección: se resuelve al instante (sin ventana / sin "Dejar pasar")
{
  const state = emptyEmpaquetados(two)
  const attacker = state.turnPlayerId!
  const defender = state.seatOrder.find((id) => id !== attacker)!
  const robbery = EMP_ACTION_IDS.find((id) => cardDef(id).kind === 'robbery')!
  const pkg = EMP_PACKAGE_IDS[1]!
  forceCardInHand(state, attacker, robbery)
  // Quitar protecciones del defensor para forzar auto-pass
  state.hands[defender] = (state.hands[defender] ?? []).filter(
    (id) => cardDef(id).kind !== 'protection',
  )
  for (const id of state.seatOrder) state.pendingByPlayer[id] = null
  pullPackageToPending(state, defender, pkg)
  state.phase = 'playing'
  state.mainActionConsumed = false
  state.pendingResolution = null
  state.lockRobberyUntilPlayerTurnId = null
  state.turnPlayerId = attacker
  assert.equal(applyEmpPlay(state, attacker, robbery, { targetPlayerId: defender }), true)
  assert.equal(state.pendingResolution, null)
  assert.equal(state.phase, 'playing')
  assert.equal(state.pendingByPlayer[attacker], pkg)
  assert.equal(state.pendingByPlayer[defender], null)
}

// Exprés + Reacción Rápida
{
  const state = emptyEmpaquetados(two)
  const actor = state.turnPlayerId!
  const other = state.seatOrder.find((id) => id !== actor)!
  const express = EMP_ACTION_IDS.find((id) => cardDef(id).kind === 'express')!
  const reaction = EMP_ACTION_IDS.find((id) => cardDef(id).kind === 'quick_reaction')!
  forceCardInHand(state, actor, express)
  forceCardInHand(state, other, reaction)
  for (const id of state.seatOrder) state.pendingByPlayer[id] = null
  // mercado con un paquete conocido
  const pkg = EMP_PACKAGE_IDS[2]!
  ensureInMarket(state, pkg)
  state.phase = 'playing'
  state.mainActionConsumed = false
  state.pendingResolution = null
  state.turnPlayerId = actor
  assert.equal(applyEmpPlay(state, actor, express, { targetPackageId: pkg }), true)
  assert.equal(state.phase, 'awaiting_reaction')
  const win = state.pendingResolution!
  assert.equal(win.respondingPlayerId, other)
  assert.equal(applyEmpRespond(state, other, win.id, 'use', reaction), true)
  assert.equal(state.pendingByPlayer[actor], pkg)
  assert.equal(state.coins[actor], 0)
  assert.ok(!state.packageMarketIds.includes(pkg))
}

// Victoria a 12
{
  const state = emptyEmpaquetados(two)
  const actor = state.turnPlayerId!
  const pkg = EMP_PACKAGE_IDS.find((id) => cardDef(id).coins === 3)!
  for (const id of state.seatOrder) state.pendingByPlayer[id] = null
  pullPackageToPending(state, actor, pkg)
  state.coins[actor] = EMP_GOAL_COINS - 3
  state.phase = 'playing'
  state.mainActionConsumed = false
  // Simular fin de turno del rival → begin delivery del actor
  const other = state.seatOrder.find((id) => id !== actor)!
  state.turnPlayerId = other
  assert.equal(applyEmpPass(state, other), true)
  assert.equal(state.phase, 'finished')
  assert.equal(state.winnerId, actor)
  assert.ok((state.coins[actor] ?? 0) >= EMP_GOAL_COINS)
}

// Rematch conserva victorias
{
  const state = emptyEmpaquetados(two)
  state.wins.a = 2
  const next = rematchEmpaquetados(state, two)
  assert.equal(next.wins.a, 2)
  assert.equal(next.coins.a, 0)
  assert.deepEqual(validateEmpState(next), [])
}

// Trim de Ruta Alternativa
{
  const state = emptyEmpaquetados(two)
  const actor = state.turnPlayerId!
  const ruta = 'event_60_ruta_alternativa'
  forceCardInHand(state, actor, ruta)
  state.phase = 'playing'
  state.mainActionConsumed = false
  state.pendingResolution = null
  state.handTrim = null
  state.marketTake = null
  assert.equal(applyEmpPlay(state, actor, ruta), true)
  if (state.phase === 'awaiting_hand_trim') {
    const trim = state.handTrim!
    assert.equal(trim.playerId, actor)
    const discard = state.hands[actor]!.slice(0, trim.discardCount)
    assert.equal(applyEmpTrimHand(state, actor, discard), true)
    assert.equal(state.hands[actor]!.length, EMP_HAND_SIZE)
  }
  assert.deepEqual(validateEmpState(state), [])
}

// Día de Ofertas: sustituye 1 y luego obliga a tomar del mercado
{
  const state = emptyEmpaquetados(two)
  const actor = state.turnPlayerId!
  const other = state.seatOrder.find((id) => id !== actor)!
  const ofertas = 'event_55_dia_de_ofertas'
  forceCardInHand(state, actor, ofertas)
  for (const id of state.seatOrder) state.pendingByPlayer[id] = null
  // Asegurar reemplazo posible
  if (state.packageDrawIds.length + state.packageDiscardIds.length === 0) {
    const spare = EMP_PACKAGE_IDS.find((id) => !state.packageMarketIds.includes(id))!
    removeEverywhere(state, spare)
    state.packageDrawIds.push(spare)
  }
  const target = state.packageMarketIds[0]!
  state.phase = 'playing'
  state.mainActionConsumed = false
  state.pendingResolution = null
  state.marketTake = null
  state.turnPlayerId = actor
  assert.equal(applyEmpPlay(state, actor, ofertas, { targetPackageId: target }), true)
  assert.equal(state.phase, 'awaiting_market_take')
  assert.equal(state.marketTake?.playerId, actor)
  assert.ok(!state.packageMarketIds.includes(target))
  assert.ok(state.packageDiscardIds.includes(target))
  const takeId = state.packageMarketIds[0]!
  assert.equal(applyEmpTakePackage(state, actor, takeId), true)
  assert.equal(state.pendingByPlayer[actor], takeId)
  assert.equal(state.turnPlayerId, other)
  assert.deepEqual(validateEmpState(state), [])
}

// Cambio de Bodega: renueva mercado y luego obliga a tomar 1
{
  const state = emptyEmpaquetados(two)
  const actor = state.turnPlayerId!
  const bodega = 'event_59_cambio_de_bodega'
  forceCardInHand(state, actor, bodega)
  for (const id of state.seatOrder) state.pendingByPlayer[id] = null
  const oldMarket = [...state.packageMarketIds]
  // Dejar stock para el refresco
  if (state.packageDrawIds.length < 3) {
    for (const id of EMP_PACKAGE_IDS) {
      if (state.packageMarketIds.includes(id) || state.packageDrawIds.includes(id)) continue
      removeEverywhere(state, id)
      state.packageDrawIds.push(id)
      if (state.packageDrawIds.length >= 6) break
    }
  }
  state.phase = 'playing'
  state.mainActionConsumed = false
  state.pendingResolution = null
  state.marketTake = null
  state.turnPlayerId = actor
  assert.equal(applyEmpPlay(state, actor, bodega), true)
  assert.equal(state.phase, 'awaiting_market_take')
  assert.ok(state.packageMarketIds.length > 0)
  for (const id of oldMarket) assert.ok(state.packageDiscardIds.includes(id))
  const takeId = state.packageMarketIds[0]!
  assert.equal(applyEmpTakePackage(state, actor, takeId), true)
  assert.equal(state.pendingByPlayer[actor], takeId)
  assert.deepEqual(validateEmpState(state), [])
}

// Textos de carta actualizados
{
  assert.match(cardDef('event_55_dia_de_ofertas').text, /Después, toma 1 paquete/)
  assert.match(cardDef('event_57_error_del_sistema').text, /Si uno no tiene/)
  assert.match(cardDef('event_58_intercambio_masivo').text, /aunque no reciban/)
  assert.match(cardDef('event_59_cambio_de_bodega').text, /Después, toma 1 paquete/)
}

console.log('ok empaquetados', {
  cards: EMPAQUETADOS_CARDS.length,
  packages: EMP_PACKAGE_IDS.length,
  actions: EMP_ACTION_IDS.length,
  goal: EMP_GOAL_COINS,
})

/* ── helpers de test (mutan zonas con cuidado de unicidad) ── */

function removeEverywhere(state: EmpState, cardId: string) {
  const zones: Array<string[] | null | undefined> = [
    state.packageDrawIds,
    state.packageMarketIds,
    state.packageDiscardIds,
    state.actionDrawIds,
    state.actionDiscardIds,
    state.resolvingActionIds,
  ]
  for (const z of zones) {
    if (!z) continue
    const i = z.indexOf(cardId)
    if (i >= 0) z.splice(i, 1)
  }
  for (const id of state.seatOrder) {
    if (state.pendingByPlayer[id] === cardId) state.pendingByPlayer[id] = null
    const hand = state.hands[id]
    if (!hand) continue
    const i = hand.indexOf(cardId)
    if (i >= 0) hand.splice(i, 1)
  }
}

function forceCardInHand(state: EmpState, playerId: string, cardId: string) {
  removeEverywhere(state, cardId)
  const hand = state.hands[playerId]!
  if (hand.length >= EMP_HAND_SIZE) {
    const dropped = hand.pop()!
    if (cardDef(dropped).deck === 'actions') state.actionDiscardIds.push(dropped)
    else state.packageDiscardIds.push(dropped)
  }
  hand.push(cardId)
}

function pullPackageToPending(state: EmpState, playerId: string, packageId: string) {
  removeEverywhere(state, packageId)
  state.pendingByPlayer[playerId] = packageId
}

function ensureInMarket(state: EmpState, packageId: string) {
  removeEverywhere(state, packageId)
  if (state.packageMarketIds.length >= 3) {
    const old = state.packageMarketIds.pop()!
    state.packageDiscardIds.push(old)
  }
  state.packageMarketIds.push(packageId)
}
