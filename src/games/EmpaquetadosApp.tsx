import { useEffect, useMemo, useRef, useState } from 'react'
import { WaitingRoom } from '../components/WaitingRoom'
import type { AppSocket } from '../socket'
import {
  EMPAQUETADOS_CARDS,
  EMP_GOAL_COINS,
  EMP_HAND_SIZE,
  cardDef,
  type EmpCardDef,
  type EmpCardKind,
  type EmpPublicPlayer,
} from './empaquetadosLogic'
import { MiniLobby } from './MiniLobby'
import { MiniReactDock, MiniReactFloat, useMiniReaction } from './MiniReact'
import { MiniToolbar } from './MiniToolbar'
import { getStablePlayerId } from './playerId'
import type { MiniRoomSnapshot } from './minitypes'
import { useMiniResume } from './useMiniResume'
import './empaquetadosArcade.css'

type Props = {
  socket: AppSocket
  connected: boolean
  onBack: () => void
  initialRoom?: MiniRoomSnapshot
  initialPlayerName?: string
}

type CtxMode =
  | null
  | { type: 'hand'; cardId: string }
  | { type: 'market'; packageId: string }
  | { type: 'pending'; playerId: string; packageId: string }

type TargetPick =
  | null
  | { kind: 'attack'; cardId: string }
  | { kind: 'express'; cardId: string }
  | { kind: 'market_one'; cardId: string }
  | { kind: 'swap_two'; cardId: string; firstId?: string }

const KIND_LABEL: Record<EmpCardKind, string> = {
  package: 'Paquete',
  robbery: 'Robo',
  loss: 'Extravío',
  express: 'Entrega Exprés',
  protection: 'Protección',
  event: 'Evento',
  quick_reaction: 'Reacción Rápida',
}

function EmpCardFace({
  card,
  compact = false,
  large = false,
  dimmed = false,
  selected = false,
  playable = false,
  onClick,
  title,
}: {
  card: EmpCardDef
  compact?: boolean
  /** Carta grande (mercado / mano / modal): se ve el arte completo con su texto. */
  large?: boolean
  dimmed?: boolean
  selected?: boolean
  playable?: boolean
  onClick?: () => void
  title?: string
}) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      className={`emp-card kind-${card.kind} ${compact ? 'is-compact' : ''} ${large ? 'is-large' : ''} ${dimmed ? 'is-dimmed' : ''} ${selected ? 'is-selected' : ''} ${playable ? 'is-playable' : ''}`}
      onClick={onClick}
      title={title ?? `${card.name}: ${card.text}`}
      aria-label={`${card.name}. ${card.text}`}
    >
      {/* La PNG ya incluye título, efecto y monedas: no overlay de texto. */}
      <img src={card.image} alt={card.name} draggable={false} />
    </Tag>
  )
}

function PlayerPanel({
  player,
  goal,
  isMe,
  isTurn,
  selectable,
  selected,
  onSelectPending,
  onSelectPlayer,
}: {
  player: EmpPublicPlayer
  goal: number
  isMe?: boolean
  isTurn?: boolean
  selectable?: boolean
  selected?: boolean
  onSelectPending?: () => void
  onSelectPlayer?: () => void
}) {
  const pending = player.pendingPackageId ? cardDef(player.pendingPackageId) : null
  return (
    <section
      className={`emp-player-panel ${isMe ? 'is-me' : ''} ${isTurn ? 'is-turn' : ''} ${selected ? 'is-selected' : ''}`}
    >
      <header className="emp-player-head">
        <button
          type="button"
          className={`emp-avatar ${selectable ? 'is-selectable' : ''}`}
          style={{ background: player.color || '#7c5cff' }}
          onClick={onSelectPlayer}
          disabled={!onSelectPlayer}
          aria-label={player.name}
        >
          {player.name.slice(0, 1).toUpperCase()}
        </button>
        <div className="emp-player-info">
          <strong>{isMe ? 'Tú' : player.name}</strong>
          <span>
            {player.coins}/{goal} monedas
            {player.wins > 0 ? ` · ${player.wins}★` : ''}
          </span>
        </div>
      </header>
      <div className="emp-pending-slot">
        <span className="emp-pending-label">Paquete pendiente</span>
        {pending ? (
          <EmpCardFace
            card={pending}
            compact
            onClick={onSelectPending}
            playable={Boolean(onSelectPending)}
          />
        ) : (
          <div className="emp-pending-empty">Sin paquete pendiente</div>
        )}
      </div>
      {!isMe && <span className="emp-hand-count">{player.handCount} cartas</span>}
    </section>
  )
}

export function EmpaquetadosApp({
  socket,
  connected,
  onBack,
  initialRoom,
  initialPlayerName,
}: Props) {
  const [room, setRoom] = useState<MiniRoomSnapshot | null>(initialRoom ?? null)
  const [playerName, setPlayerName] = useState(
    () => initialPlayerName || localStorage.getItem('puzzle-name') || '',
  )
  const [ctx, setCtx] = useState<CtxMode>(null)
  const [targetPick, setTargetPick] = useState<TargetPick>(null)
  const [trimIds, setTrimIds] = useState<string[]>([])
  const [historyOpen, setHistoryOpen] = useState(false)
  const [rulesOpen, setRulesOpen] = useState(false)
  const [cardsOpen, setCardsOpen] = useState(false)
  const handRef = useRef<HTMLDivElement>(null)
  const reaction = useMiniReaction(socket)

  useEffect(() => {
    const onUpdate = (next: MiniRoomSnapshot) => setRoom(next)
    socket.on('miniRoomUpdated', onUpdate)
    return () => {
      socket.off('miniRoomUpdated', onUpdate)
    }
  }, [socket])

  useMiniResume(socket, room, setRoom, 'empaquetados', playerName)

  const emp = room?.empaquetados
  const turnKey = emp?.turnPlayerId ?? ''
  const eventSeq = emp?.history[emp.history.length - 1]?.seq ?? 0

  useEffect(() => {
    setCtx(null)
    setTargetPick(null)
    setTrimIds([])
  }, [turnKey, eventSeq, emp?.phase])

  const myId = getStablePlayerId()
  const playable = useMemo(() => new Set(emp?.playableCardIds ?? []), [emp?.playableCardIds])

  if (!room) {
    return (
      <MiniLobby
        socket={socket}
        connected={connected}
        kind="empaquetados"
        title="Empaquetados"
        blurb="Recoge paquetes, frena robos y entrega exprés. Primero en 12 monedas gana. De 2 a 4 jugadores."
        maxPlayerOptions={[2, 3, 4]}
        onJoined={(r, name) => {
          setPlayerName(name)
          setRoom(r)
        }}
        onBack={onBack}
      />
    )
  }

  const maxPlayers = room.maxPlayers ?? 2
  const waiting = room.players.length < maxPlayers && !room.started
  if (waiting) {
    const need = maxPlayers - room.players.length
    return (
      <WaitingRoom
        roomId={room.roomId}
        onBack={onBack}
        title={`Esperando jugadores (${room.players.length}/${maxPlayers})`}
        hint={
          maxPlayers >= 3
            ? `Comparte el código. Falta${need === 1 ? '' : 'n'} ${need} jugador${need === 1 ? '' : 'es'} para empezar.`
            : 'Comparte el código para que tu pareja se una. La partida arranca cuando entren los dos.'
        }
        theme="empaquetados"
      />
    )
  }

  if (!emp) {
    return (
      <div className="mini-game emp-theme">
        <MiniToolbar
          roomId={room.roomId}
          localPlayerId={myId}
          players={room.players}
          onMenu={onBack}
          center="Cargando…"
        />
      </div>
    )
  }

  const game = emp
  const mePublic = game.players.find((p) => p.id === myId) ?? null
  const turnPlayer = game.players.find((p) => p.id === game.turnPlayerId) ?? null
  const winner = game.players.find((p) => p.id === game.winnerId) ?? null
  const myTurn = game.turnPlayerId === myId && game.phase === 'playing'
  const finished = game.phase === 'finished'
  const iWon = finished && game.winnerId === myId
  const window = game.responseWindow
  const canRespond = Boolean(window?.canRespond)
  const trim = game.handTrim
  const paused = Boolean(room.waitingRejoin)

  const status = finished
    ? iWon
      ? '¡Victoria!'
      : `Ganó ${winner?.name ?? 'otro jugador'}`
    : paused
      ? 'Partida en pausa'
      : game.phase === 'awaiting_protection'
        ? 'Esperando protección…'
        : game.phase === 'awaiting_reaction'
          ? 'Esperando reacción…'
          : game.phase === 'awaiting_hand_trim'
            ? 'Descarta cartas sobrantes'
            : myTurn
              ? 'Tu turno'
              : `Turno de ${turnPlayer?.name ?? 'otro'}`

  let hint = 'Toca un paquete del mercado o una carta de tu mano.'
  if (finished) hint = iWon ? 'Llegaste a 12 monedas. ¡Bien jugado!' : `${winner?.name ?? 'Otro'} alcanzó 12 monedas.`
  else if (paused) hint = 'Esperando a que vuelva el jugador desconectado…'
  else if (canRespond && window?.kind === 'protection') {
    hint = 'Te atacan: usa Protección o deja pasar.'
  } else if (canRespond && window?.kind === 'quick_reaction') {
    hint = 'Entrega exprés en curso: usa Reacción Rápida o deja pasar.'
  } else if (trim?.canTrim) {
    hint = `Elige ${trim.discardCount} carta${trim.discardCount === 1 ? '' : 's'} para descartar y quedar con ${EMP_HAND_SIZE}.`
  } else if (targetPick?.kind === 'attack') {
    hint = 'Toca el paquete pendiente del rival que quieres afectar.'
  } else if (targetPick?.kind === 'express' || targetPick?.kind === 'market_one') {
    hint = 'Toca un paquete del mercado.'
  } else if (targetPick?.kind === 'swap_two') {
    hint = targetPick.firstId
      ? 'Elige el segundo jugador para intercambiar pendientes.'
      : 'Elige el primer jugador del intercambio.'
  } else if (!myTurn) {
    hint = `Esperando a ${turnPlayer?.name ?? 'otro jugador'}…`
  } else if (game.robberyLocked) {
    hint = 'Huelga General: nadie puede jugar Robo.'
  }

  function clearUi() {
    setCtx(null)
    setTargetPick(null)
  }

  function playCard(cardId: string, opts?: { targetPlayerId?: string; targetPlayerIds?: string[]; targetPackageId?: string }) {
    socket.emit('empaquetadosPlay', { cardId, ...opts })
    clearUi()
  }

  function onHandTap(cardId: string) {
    if (trim?.canTrim) {
      setTrimIds((prev) =>
        prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId],
      )
      return
    }
    if (canRespond && window) {
      if (window.usableCardIds.includes(cardId)) {
        socket.emit('empaquetadosRespond', {
          windowId: window.id,
          response: 'use',
          cardId,
        })
      }
      return
    }
    if (!myTurn || paused) return
    const def = cardDef(cardId)
    if (def.kind === 'protection' || def.kind === 'quick_reaction') {
      setCtx({ type: 'hand', cardId })
      return
    }
    if (!playable.has(cardId)) {
      setCtx({ type: 'hand', cardId })
      return
    }
    if (def.kind === 'robbery' || def.kind === 'loss') {
      const rivals = game.opponents.filter((o) => o.pendingPackageId)
      if (rivals.length === 1) {
        playCard(cardId, { targetPlayerId: rivals[0]!.id })
        return
      }
      setTargetPick({ kind: 'attack', cardId })
      return
    }
    if (def.kind === 'express') {
      if (game.packageMarketIds.length === 1) {
        playCard(cardId, { targetPackageId: game.packageMarketIds[0] })
        return
      }
      setTargetPick({ kind: 'express', cardId })
      return
    }
    if (def.effectId === 'change_market_one') {
      if (game.packageMarketIds.length === 1) {
        playCard(cardId, { targetPackageId: game.packageMarketIds[0] })
        return
      }
      setTargetPick({ kind: 'market_one', cardId })
      return
    }
    if (def.effectId === 'swap_two_pending') {
      if (game.seatOrder.length === 2) {
        playCard(cardId, { targetPlayerIds: [...game.seatOrder] })
        return
      }
      setTargetPick({ kind: 'swap_two', cardId })
      return
    }
    playCard(cardId)
  }

  function onMarketTap(packageId: string) {
    if (targetPick?.kind === 'express' || targetPick?.kind === 'market_one') {
      playCard(targetPick.cardId, { targetPackageId: packageId })
      return
    }
    if (!myTurn || paused || !game.canTakePackage) {
      setCtx({ type: 'market', packageId })
      return
    }
    setCtx({ type: 'market', packageId })
  }

  function onPendingTap(playerId: string, packageId: string) {
    if (targetPick?.kind === 'attack') {
      playCard(targetPick.cardId, { targetPlayerId: playerId, targetPackageId: packageId })
      return
    }
    setCtx({ type: 'pending', playerId, packageId })
  }

  function onPlayerPick(playerId: string) {
    if (targetPick?.kind !== 'swap_two') return
    if (!targetPick.firstId) {
      setTargetPick({ ...targetPick, firstId: playerId })
      return
    }
    if (targetPick.firstId === playerId) return
    playCard(targetPick.cardId, { targetPlayerIds: [targetPick.firstId, playerId] })
  }

  function confirmMarketTake() {
    if (ctx?.type !== 'market') return
    socket.emit('empaquetadosTakePackage', { packageId: ctx.packageId })
    clearUi()
  }

  function confirmChangeCard() {
    if (ctx?.type !== 'hand') return
    socket.emit('empaquetadosChange', { cardId: ctx.cardId })
    clearUi()
  }

  function confirmTrim() {
    if (!trim?.canTrim) return
    if (trimIds.length !== trim.discardCount) return
    socket.emit('empaquetadosTrimHand', { cardIds: trimIds })
    setTrimIds([])
  }

  const ctxCard =
    ctx?.type === 'hand'
      ? cardDef(ctx.cardId)
      : ctx?.type === 'market'
        ? cardDef(ctx.packageId)
        : ctx?.type === 'pending'
          ? cardDef(ctx.packageId)
          : null

  return (
    <div className="mini-game emp-theme">
      <MiniToolbar
        roomId={room.roomId}
        localPlayerId={myId}
        players={room.players}
        waitingRejoin={paused}
        onMenu={onBack}
        center={status}
        hidePlayers
        rightExtra={
          <span className="emp-toolbar-actions">
            <button type="button" className="emp-icon-btn" onClick={() => setHistoryOpen(true)} title="Historial">
              ≡
            </button>
            <button type="button" className="emp-icon-btn" onClick={() => setCardsOpen(true)} title="Cartas">
              ♣
            </button>
            <button type="button" className="emp-icon-btn" onClick={() => setRulesOpen(true)} title="Reglas">
              ?
            </button>
          </span>
        }
      />

      <div className="emp-board">
        <div className="emp-top-banner" role="status">
          <span className="emp-brand" aria-label="Empaquetados"><span className="emp-brand-icon" aria-hidden="true">📦</span>Empaquetados</span>
          <span className="emp-turn-pill">
            {finished ? (iWon ? '¡Ganaste!' : `Ganó ${winner?.name ?? '…'}`) : `Turno: ${turnPlayer?.name ?? '…'}`}
          </span>
          <span className="emp-goal-pill">Objetivo: {EMP_GOAL_COINS} monedas</span>
        </div>

        <div className={`emp-rivals count-${emp.opponents.length}`}>
          {emp.opponents.map((op) => (
            <PlayerPanel
              key={op.id}
              player={op}
              goal={emp.goal}
              isTurn={emp.turnPlayerId === op.id}
              selectable={targetPick?.kind === 'swap_two'}
              selected={targetPick?.kind === 'swap_two' && targetPick.firstId === op.id}
              onSelectPlayer={
                targetPick?.kind === 'swap_two' ? () => onPlayerPick(op.id) : undefined
              }
              onSelectPending={
                op.pendingPackageId
                  ? () => onPendingTap(op.id, op.pendingPackageId!)
                  : undefined
              }
            />
          ))}
        </div>

        <section className="emp-market-zone" aria-label="Mercado de paquetes">
          <div className="emp-deck-stack" title="Mazo de acciones">
            <div className="emp-deck-back actions" />
            <span>Mazo ({emp.actionDrawCount})</span>
          </div>
          <div className="emp-market">
            <h2>Mercado de Paquetes</h2>
            <div className="emp-market-row">
              {emp.packageMarketIds.map((id) => {
                const card = cardDef(id)
                const targeting =
                  targetPick?.kind === 'express' || targetPick?.kind === 'market_one'
                return (
                  <EmpCardFace
                    key={id}
                    card={card}
                    large
                    playable={Boolean(myTurn && game.canTakePackage) || targeting}
                    selected={ctx?.type === 'market' && ctx.packageId === id}
                    onClick={() => onMarketTap(id)}
                  />
                )
              })}
              {emp.packageMarketIds.length === 0 && (
                <div className="emp-pending-empty">Mercado vacío</div>
              )}
            </div>
          </div>
          <div className="emp-deck-stack" title="Descartes">
            <div className="emp-deck-back discard" />
            <span>Descartes ({emp.actionDiscardIds.length + emp.packageDiscardIds.length})</span>
          </div>
        </section>

        <div className="emp-bottom">
          {mePublic && (
            <PlayerPanel
              player={mePublic}
              goal={emp.goal}
              isMe
              isTurn={emp.turnPlayerId === myId}
              selectable={targetPick?.kind === 'swap_two'}
              selected={targetPick?.kind === 'swap_two' && targetPick.firstId === myId}
              onSelectPlayer={
                targetPick?.kind === 'swap_two' ? () => onPlayerPick(myId) : undefined
              }
              onSelectPending={
                mePublic.pendingPackageId
                  ? () => onPendingTap(myId, mePublic.pendingPackageId!)
                  : undefined
              }
            />
          )}

          <section className="emp-hand-zone" aria-label="Tu mano">
            <div className="emp-hand-head">
              <h2>
                Tu Mano ({emp.myHand.length}/{EMP_HAND_SIZE})
              </h2>
              <p className="emp-hint">{hint}</p>
            </div>
            <div className="emp-hand" ref={handRef}>
              {emp.myHand.map((id) => {
                const card = cardDef(id)
                const selected =
                  (ctx?.type === 'hand' && ctx.cardId === id) || trimIds.includes(id)
                const canPlay =
                  (myTurn && playable.has(id)) ||
                  (canRespond && Boolean(window?.usableCardIds.includes(id))) ||
                  Boolean(trim?.canTrim)
                return (
                  <EmpCardFace
                    key={id}
                    card={card}
                    large
                    selected={selected}
                    playable={canPlay}
                    dimmed={myTurn && !playable.has(id) && !trim?.canTrim && !canRespond}
                    onClick={() => onHandTap(id)}
                  />
                )
              })}
            </div>
            <div className="emp-hand-actions">
              {trim?.canTrim ? (
                <button
                  type="button"
                  className="emp-btn primary"
                  disabled={trimIds.length !== trim.discardCount}
                  onClick={confirmTrim}
                >
                  Descartar ({trimIds.length}/{trim.discardCount})
                </button>
              ) : canRespond && window ? (
                <button
                  type="button"
                  className="emp-btn"
                  onClick={() =>
                    socket.emit('empaquetadosRespond', {
                      windowId: window.id,
                      response: 'pass',
                    })
                  }
                >
                  Dejar pasar
                </button>
              ) : (
                <>
                  {myTurn && emp.canPass && (
                    <button
                      type="button"
                      className="emp-btn primary"
                      disabled={paused}
                      onClick={() => socket.emit('empaquetadosPass')}
                    >
                      Pasar turno
                    </button>
                  )}
                  {targetPick && (
                    <button type="button" className="emp-btn" onClick={clearUi}>
                      Cancelar objetivo
                    </button>
                  )}
                </>
              )}
            </div>
          </section>
        </div>
      </div>

      {emp.lastAction && (
        <div className="emp-toast" role="status">
          {emp.lastAction}
        </div>
      )}

      {ctx && ctxCard && (
        <div className="emp-modal-backdrop" onClick={clearUi}>
          <div className="emp-modal" onClick={(e) => e.stopPropagation()}>
            <EmpCardFace card={ctxCard} large />
            <p className="emp-modal-kind">{KIND_LABEL[ctxCard.kind]}</p>
            <div className="emp-modal-actions">
              {ctx.type === 'market' && myTurn && emp.canTakePackage && (
                <button type="button" className="emp-btn primary" onClick={confirmMarketTake}>
                  Recoger paquete
                </button>
              )}
              {ctx.type === 'hand' && myTurn && emp.canChangeCard && (
                <button type="button" className="emp-btn" onClick={confirmChangeCard}>
                  Cambiar carta
                </button>
              )}
              <button type="button" className="emp-btn" onClick={clearUi}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {window && !canRespond && (
        <div className="emp-wait-banner" role="status">
          Esperando respuesta de{' '}
          {emp.players.find((p) => p.id === window.respondingPlayerId)?.name ?? 'otro jugador'}…
        </div>
      )}

      {finished && (
        <div className="emp-modal-backdrop">
          <div className="emp-modal emp-win">
            <h2>{iWon ? '¡Empaquetaste la victoria!' : `${winner?.name ?? 'Alguien'} gana`}</h2>
            <p>
              {iWon
                ? `Alcanzaste ${mePublic?.coins ?? EMP_GOAL_COINS} monedas.`
                : `${winner?.name ?? 'El rival'} llegó a ${winner?.coins ?? EMP_GOAL_COINS} monedas.`}
            </p>
            <ul className="emp-scoreboard">
              {emp.players.map((p) => (
                <li key={p.id}>
                  <span>{p.name}</span>
                  <strong>
                    {p.coins}★ {p.wins > 0 ? `(${p.wins} victorias)` : ''}
                  </strong>
                </li>
              ))}
            </ul>
            {room.hostId === myId && (
              <button
                type="button"
                className="emp-btn primary"
                onClick={() => socket.emit('empaquetadosRematch')}
              >
                Revancha
              </button>
            )}
            <button type="button" className="emp-btn" onClick={onBack}>
              Menú
            </button>
          </div>
        </div>
      )}

      {historyOpen && (
        <div className="emp-modal-backdrop" onClick={() => setHistoryOpen(false)}>
          <div className="emp-modal emp-wide" onClick={(e) => e.stopPropagation()}>
            <h3>Historial</h3>
            <ol className="emp-history">
              {[...emp.history].reverse().map((h) => (
                <li key={h.seq}>
                  <span className="emp-hist-turn">T{h.turn}</span> {h.result}
                </li>
              ))}
            </ol>
            <button type="button" className="emp-btn" onClick={() => setHistoryOpen(false)}>
              Cerrar
            </button>
          </div>
        </div>
      )}

      {rulesOpen && (
        <div className="emp-modal-backdrop" onClick={() => setRulesOpen(false)}>
          <div className="emp-modal emp-wide" onClick={(e) => e.stopPropagation()}>
            <h3>Reglas rápidas</h3>
            <ul className="emp-rules">
              <li>En tu turno: recoge 1 paquete del mercado, juega 1 acción, cambia 1 carta o pasa.</li>
              <li>Al empezar tu turno se entrega automáticamente tu paquete pendiente.</li>
              <li>Robo y Extravío permiten Protección al dueño del paquete.</li>
              <li>Entrega Exprés puede frenarse con Reacción Rápida (en orden de asientos).</li>
              <li>Primero en llegar a {EMP_GOAL_COINS} monedas gana.</li>
            </ul>
            <button type="button" className="emp-btn" onClick={() => setRulesOpen(false)}>
              Cerrar
            </button>
          </div>
        </div>
      )}

      {cardsOpen && (
        <div className="emp-modal-backdrop" onClick={() => setCardsOpen(false)}>
          <div className="emp-modal emp-wide" onClick={(e) => e.stopPropagation()}>
            <h3>Cartas ({EMPAQUETADOS_CARDS.length})</h3>
            <div className="emp-catalog">
              {EMPAQUETADOS_CARDS.map((c) => (
                <div key={c.id} className="emp-catalog-row">
                  <img src={c.image} alt="" />
                  <div>
                    <strong>{c.name}</strong>
                    <span>{KIND_LABEL[c.kind]}</span>
                    <p>{c.text}</p>
                  </div>
                </div>
              ))}
            </div>
            <button type="button" className="emp-btn" onClick={() => setCardsOpen(false)}>
              Cerrar
            </button>
          </div>
        </div>
      )}

      <MiniReactDock socket={socket} />
      <MiniReactFloat reaction={reaction} />
    </div>
  )
}
