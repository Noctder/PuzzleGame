import { useEffect, useRef, useState } from 'react'
import { WaitingRoom } from '../components/WaitingRoom'
import type { AppSocket } from '../socket'
import {
  EPI_COLORS,
  EPI_ORGAN_META,
  EPI_TREATMENT_META,
  epiCanHitSlot,
  epiCardTitle,
  epiHasColor,
  epiNeedsSlot,
  epiOrganCardImage,
  epiUserCardImage,
  EPI_CARD_BACK_IMAGE,
  type EpiBody,
  type EpiCard,
  type EpiSlot,
} from './epidemiaLogic'
import { MiniLobby } from './MiniLobby'
import { MiniReactDock, MiniReactFloat, useMiniReaction } from './MiniReact'
import { MiniToolbar } from './MiniToolbar'
import { getStablePlayerId } from './playerId'
import type { MiniRoomSnapshot } from './minitypes'
import { useMiniResume } from './useMiniResume'

type Props = {
  socket: AppSocket
  connected: boolean
  onBack: () => void
  initialRoom?: MiniRoomSnapshot
  initialPlayerName?: string
}

function slotStatus(slot: NonNullable<EpiSlot>): string {
  if (slot.infected) return 'Infectado'
  if (slot.shields >= 2) return 'Inmune'
  if (slot.shields === 1) return 'Protegido'
  return 'Sano'
}

export function EpiCardView({
  card,
  compact = false,
}: {
  card: EpiCard
  compact?: boolean
}) {
  const userImage = epiUserCardImage(card)
  if (userImage) {
    const isSpecial = userImage.includes('/epidemia/specials/')
    return (
      <span
        className={`epi-user-card-art ${compact ? 'is-compact' : ''} ${isSpecial ? 'is-special' : ''}`}
      >
        <img src={userImage} alt={epiCardTitle(card)} draggable={false} />
      </span>
    )
  }
  return (
    <span className={`epi-card-art ${compact ? 'is-compact' : ''}`}>
      <span className="epi-card-title">{epiCardTitle(card)}</span>
    </span>
  )
}

/** Catálogo completo para el modal «Cartas»: nombre y efecto de cada carta del juego. */
const EPI_CARD_CATALOG: {
  group: string
  /** Si hay efecto común del grupo, se muestra una sola vez debajo de las cartas. */
  sharedEffect?: string
  cards: { card: EpiCard; effect?: string }[]
}[] = [
  {
    group: 'Órganos',
    sharedEffect:
      'Se colocan en tu cuerpo. Ganas al tener los 4 órganos sanos; no puedes repetir color.',
    cards: EPI_COLORS.map((color) => ({
      card: { id: `catalog-organ-${color}`, kind: 'organ' as const, color },
    })),
  },
  {
    group: 'Dolencias',
    sharedEffect:
      'Infectan el órgano rival del mismo color. Si ya está infectado, lo destruyen; si tiene escudo, se lo rompen; si es inmune, no le hacen nada.',
    cards: EPI_COLORS.map((color) => ({
      card: { id: `catalog-virus-${color}`, kind: 'virus' as const, color },
    })),
  },
  {
    group: 'Remedios',
    sharedEffect:
      'Curan el órgano de tu cuerpo del mismo color si está infectado. Si está sano, le dan un escudo; con dos escudos queda inmune.',
    cards: EPI_COLORS.map((color) => ({
      card: { id: `catalog-medicine-${color}`, kind: 'medicine' as const, color },
    })),
  },
  {
    group: 'Especiales',
    cards: [
      {
        card: { id: 'catalog-superbrote', kind: 'virus', color: 'wild' },
        effect: 'Hiere cualquier órgano rival, sin importar su color. Si ya está infectado lo destruye; el escudo lo frena una vez y el inmune no se daña.',
      },
      {
        card: { id: 'catalog-supercura', kind: 'medicine', color: 'wild' },
        effect: 'Cura cualquier órgano de tu cuerpo, sin importar su color; si está sano, lo protege con un escudo.',
      },
      {
        card: { id: 'catalog-superorgano', kind: 'organ', color: 'wild' },
        effect: 'Sustituye cualquier órgano que te falte: se coloca como el primer color que no tengas.',
      },
      {
        card: { id: 'catalog-ladron', kind: 'treatment', color: null, treatment: 'steal' },
        effect: EPI_TREATMENT_META.steal.hint,
      },
      {
        card: { id: 'catalog-trasplante', kind: 'treatment', color: null, treatment: 'swap' },
        effect: EPI_TREATMENT_META.swap.hint,
      },
      {
        card: { id: 'catalog-guante', kind: 'treatment', color: null, treatment: 'glove' },
        effect: EPI_TREATMENT_META.glove.hint,
      },
      {
        card: { id: 'catalog-negligencia', kind: 'treatment', color: null, treatment: 'negligence' },
        effect: EPI_TREATMENT_META.negligence.hint,
      },
      {
        card: { id: 'catalog-donacion', kind: 'treatment', color: null, treatment: 'donation' },
        effect: EPI_TREATMENT_META.donation.hint,
      },
    ],
  },
]

function BodyBoard({
  title,
  color,
  body,
  side,
  selectedCard,
  swapSource,
  swapSourceColor,
  eventSeq,
  eventTargetId,
  eventIndex,
  ownerId,
  onSlot,
}: {
  title: string
  color?: string
  body: EpiBody
  side: 'mine' | 'opponent'
  selectedCard: EpiCard | null
  swapSource: number | null
  swapSourceColor: string | null
  eventSeq: number
  eventTargetId: string | null
  eventIndex: number | null
  ownerId: string
  onSlot: (side: 'mine' | 'opponent', index: number) => void
}) {
  const healthy = body.filter((s) => s && !s.infected).length
  return (
    <section className={`epi-body-panel is-${side}`} aria-label={`Cuerpo de ${title}`}>
      <header>
        <strong style={{ color }}>{title}</strong>
        <span>{healthy}/4 órganos sanos</span>
      </header>
      <div className="epi-body-grid">
        {body.map((slot, index) => {
          let valid = false
          if (selectedCard) {
            if (selectedCard.kind === 'treatment' && selectedCard.treatment === 'swap') {
              if (side === 'mine') {
                valid = Boolean(slot)
              } else if (slot && swapSourceColor) {
                // Solo resalta el mismo órgano (mismo color) del rival
                valid = slot.color === swapSourceColor
              }
            } else if (side === 'mine') {
              valid = epiCanHitSlot(selectedCard, slot, 'mine')
            } else {
              valid = epiCanHitSlot(selectedCard, slot, 'opponent')
            }
          }
          const hit = eventTargetId === ownerId && eventIndex === index
          return (
            <button
              key={`${index}-${hit ? eventSeq : 'idle'}`}
              type="button"
              className={`epi-slot ${slot ? `slot-${slot.color}` : 'is-empty'} ${
                slot?.infected ? 'is-infected' : ''
              } ${slot && slot.shields >= 2 ? 'is-immune' : ''} ${valid ? 'is-valid' : ''} ${
                swapSource === index && side === 'mine' ? 'is-source' : ''
              } ${hit ? 'is-event' : ''}`}
              onClick={() => onSlot(side, index)}
              disabled={!slot && !valid}
              aria-label={
                slot
                  ? `${EPI_ORGAN_META[slot.color].name}, ${slotStatus(slot)}`
                  : `Espacio vacío ${index + 1}`
              }
            >
              {slot ? (
                <span className="epi-slot-card">
                  <img src={epiOrganCardImage(slot.color)} alt="" draggable={false} />
                  {slot.infected ? (
                    <span className="epi-slot-badge" aria-hidden>
                      🦠
                    </span>
                  ) : slot.shields >= 2 ? (
                    <span className="epi-slot-badge" aria-hidden>
                      🛡️✨
                    </span>
                  ) : slot.shields === 1 ? (
                    <span className="epi-slot-badge" aria-hidden>
                      🛡️
                    </span>
                  ) : null}
                </span>
              ) : (
                <span className="epi-slot-card is-placeholder" aria-hidden>
                  +
                </span>
              )}
            </button>
          )
        })}
      </div>
    </section>
  )
}

export function EpidemiaApp({ socket, connected, onBack, initialRoom, initialPlayerName }: Props) {
  const [room, setRoom] = useState<MiniRoomSnapshot | null>(initialRoom ?? null)
  const [playerName, setPlayerName] = useState(
    () => initialPlayerName || localStorage.getItem('puzzle-name') || '',
  )
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [swapSource, setSwapSource] = useState<number | null>(null)
  const [discardMode, setDiscardMode] = useState(false)
  const [discardIds, setDiscardIds] = useState<string[]>([])
  const [rulesOpen, setRulesOpen] = useState(false)
  const [cardsOpen, setCardsOpen] = useState(false)
  const handRef = useRef<HTMLDivElement>(null)
  const [handScroll, setHandScroll] = useState({ left: false, right: false })
  const reaction = useMiniReaction(socket)

  useEffect(() => {
    const onUpdate = (next: MiniRoomSnapshot) => setRoom(next)
    socket.on('miniRoomUpdated', onUpdate)
    return () => {
      socket.off('miniRoomUpdated', onUpdate)
    }
  }, [socket])

  useMiniResume(socket, room, setRoom, 'epidemia', playerName)

  const epi = room?.epi
  const turnKey = epi?.turnPlayerId ?? ''
  const eventSeq = epi?.lastEvent?.seq ?? 0
  const handLen = epi?.myHand.length ?? 0

  useEffect(() => {
    setSelectedId(null)
    setSwapSource(null)
    setDiscardMode(false)
    setDiscardIds([])
  }, [turnKey, eventSeq])

  useEffect(() => {
    const el = handRef.current
    if (!el) return

    const sync = () => {
      const max = el.scrollWidth - el.clientWidth
      if (max <= 4) {
        setHandScroll({ left: false, right: false })
        return
      }
      setHandScroll({
        left: el.scrollLeft > 4,
        right: el.scrollLeft < max - 4,
      })
    }

    sync()
    el.addEventListener('scroll', sync, { passive: true })
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null
    ro?.observe(el)
    window.addEventListener('resize', sync)
    // Tras pintar cartas nuevas (animación / layout)
    const t = window.setTimeout(sync, 80)
    return () => {
      window.clearTimeout(t)
      el.removeEventListener('scroll', sync)
      ro?.disconnect()
      window.removeEventListener('resize', sync)
    }
  }, [handLen, room?.roomId])

  if (!room) {
    return (
      <MiniLobby
        socket={socket}
        connected={connected}
        kind="epidemia"
        title="¡Epidemia!"
        blurb="Completa tu cuerpo con órganos sanos mientras infectas el cuerpo rival."
        onJoined={(r, name) => {
          setPlayerName(name)
          setRoom(r)
        }}
        onBack={onBack}
      />
    )
  }

  const waiting = room.players.length < 2 && !room.started
  if (waiting) {
    return (
      <WaitingRoom
        roomId={room.roomId}
        onBack={onBack}
        hint="Comparte el código para que tu pareja se una al brote. La partida arranca cuando entren los dos."
        theme="epidemia"
      />
    )
  }

  const myId = getStablePlayerId()
  const me = room.players.find((p) => p.id === myId) ?? null
  const opponent = room.players.find((p) => p.id !== myId) ?? null
  const myTurn = Boolean(epi && epi.turnPlayerId === myId && epi.phase === 'playing')
  const finished = epi?.phase === 'finished'
  const iWon = finished && epi?.winnerId === myId
  const selected = epi?.myHand.find((c) => c.id === selectedId) ?? null

  const status = finished
    ? iWon
      ? '¡Ganaste la partida!'
      : `Ganó ${opponent?.name ?? 'tu rival'}`
    : myTurn
      ? 'Tu turno'
      : `Turno de ${opponent?.name ?? 'tu rival'}`

  let hint = 'Elige una carta de tu mano.'
  if (finished) hint = iWon ? 'Cuerpo completo. ¡Bien jugado!' : 'Tu rival completó su cuerpo primero.'
  else if (!myTurn) hint = `Esperando a ${opponent?.name ?? 'tu rival'}…`
  else if (discardMode) {
    hint =
      discardIds.length === 0
        ? 'Toca todas las cartas que quieras descartar; al terminar tu turno robarás hasta tener 5.'
        : `Descartarás ${discardIds.length} ${discardIds.length === 1 ? 'carta' : 'cartas'}. Pulsa «Terminar turno» para robar hasta tener 5.`
  }
  else if (selected?.kind === 'treatment' && selected.treatment === 'swap') {
    hint =
      swapSource === null
        ? 'Toca uno de tus órganos para ofrecerlo en el trasplante.'
        : 'Ahora toca el mismo órgano del rival (mismo color).'
  } else if (selected) {
    const needs = epiNeedsSlot(selected)
    if (needs === 'mine') hint = 'Ahora toca uno de tus órganos resaltados.'
    else if (needs === 'opponent') hint = 'Ahora toca un órgano rival resaltado.'
    else hint = epiCardTitle(selected)
  }

  function clearSelection() {
    setSelectedId(null)
    setSwapSource(null)
    setDiscardMode(false)
    setDiscardIds([])
  }

  function confirmDiscard() {
    if (discardIds.length === 0) return
    socket.emit('epiDiscard', { cardIds: discardIds })
    clearSelection()
  }

  function play(card: EpiCard, targetPlayerId?: string, targetIndex?: number, sourceIndex?: number) {
    socket.emit('epiPlay', { cardId: card.id, targetPlayerId, targetIndex, sourceIndex })
    clearSelection()
  }

  function clickCard(card: EpiCard) {
    if (!myTurn || !epi) return
    if (discardMode) {
      setDiscardIds((prev) =>
        prev.includes(card.id) ? prev.filter((id) => id !== card.id) : [...prev, card.id],
      )
      return
    }
    if (selectedId === card.id) {
      clearSelection()
      return
    }
    if (card.kind === 'organ') {
      if (card.color && card.color !== 'wild' && epiHasColor(epi.myBody, card.color)) {
        setSelectedId(card.id)
        setSwapSource(null)
        return
      }
      play(card)
      return
    }
    if (
      card.kind === 'treatment' &&
      (card.treatment === 'glove' || card.treatment === 'negligence' || card.treatment === 'donation')
    ) {
      play(card)
      return
    }
    setSelectedId(card.id)
    setSwapSource(null)
  }

  function clickSlot(side: 'mine' | 'opponent', index: number) {
    if (!myTurn || !epi || !selected) return
    if (selected.kind === 'treatment' && selected.treatment === 'swap') {
      if (side === 'mine') {
        if (epi.myBody[index]) setSwapSource(index)
        return
      }
      if (swapSource !== null && opponent) {
        const mine = epi.myBody[swapSource]
        const theirs = epi.opponentBody[index]
        if (mine && theirs && mine.color === theirs.color) {
          play(selected, opponent.id, index, swapSource)
        }
      }
      return
    }
    const needs = epiNeedsSlot(selected)
    if (needs === 'mine' && side === 'mine') play(selected, myId, index)
    if (needs === 'opponent' && side === 'opponent' && opponent) play(selected, opponent.id, index)
  }

  return (
    <div className="mini-game epi-theme">
      <MiniToolbar
        roomId={room.roomId}
        localPlayerId={myId}
        players={room.players}
        waitingRejoin={Boolean(room.waitingRejoin)}
        onMenu={onBack}
        center={status}
        rightExtra={
          <span className="epi-toolbar-actions">
            <button
              type="button"
              className="epi-icon-btn"
              onClick={() => setRulesOpen(true)}
              title="Reglas"
              aria-label="Reglas del juego"
            >
              <span className="epi-icon-glyph" aria-hidden>
                ?
              </span>
            </button>
            <button
              type="button"
              className="epi-icon-btn"
              onClick={() => setCardsOpen(true)}
              title="Cartas"
              aria-label="Cartas del juego"
            >
              <span className="epi-icon-cards" aria-hidden>
                <span className="epi-icon-card is-back" />
                <span className="epi-icon-card is-front" />
              </span>
            </button>
          </span>
        }
      />

      {!epi ? (
        <div className="epi-wrap"><p className="mini-play-note">Preparando el brote…</p></div>
      ) : (
        <main className="epi-wrap">
          <BodyBoard
            title={opponent?.name ?? 'Rival'}
            color={opponent?.color}
            body={epi.opponentBody}
            side="opponent"
            selectedCard={selected}
            swapSource={swapSource}
            swapSourceColor={
              swapSource !== null ? epi.myBody[swapSource]?.color ?? null : null
            }
            eventSeq={eventSeq}
            eventTargetId={epi.lastEvent?.targetPlayerId ?? null}
            eventIndex={epi.lastEvent?.targetIndex ?? null}
            ownerId={opponent?.id ?? ''}
            onSlot={clickSlot}
          />

          <div className="epi-opponent-hand" aria-label={`Cartas del rival: ${epi.opponentCount}`}>
            {Array.from({ length: epi.opponentCount }).map((_, i) => (
              <span key={i} className="epi-mini-back" style={{ '--i': i } as React.CSSProperties} aria-hidden>
                <img src={EPI_CARD_BACK_IMAGE} alt="" draggable={false} />
              </span>
            ))}
            <span className="epi-opp-count">{opponent?.name ?? 'Rival'} · {epi.opponentCount} cartas</span>
          </div>

          <section className="epi-center" aria-live="polite">
            <div className="epi-piles">
              <div className="epi-pile">
                <span className="epi-deck-card" aria-hidden>
                  <img src={EPI_CARD_BACK_IMAGE} alt="" draggable={false} />
                </span>
                <span>Mazo</span>
              </div>
              <div className="epi-pile">
                {epi.discardTop ? (
                  <div key={eventSeq} className="epi-discard-pop">
                    <EpiCardView card={epi.discardTop} compact />
                  </div>
                ) : (
                  <span className="epi-deck-card is-empty" aria-hidden>·</span>
                )}
                <span>Descarte</span>
              </div>
            </div>
            <p className="epi-scoreline">
              Tú {epi.scores[myId] ?? 0} · {opponent?.name ?? 'Rival'}{' '}
              {opponent ? (epi.scores[opponent.id] ?? 0) : 0} · Mazo {epi.drawCount}
            </p>
            <div className="epi-action-slot">
              <MiniReactFloat reaction={reaction} />
              <p className="epi-action">{epi.lastAction ?? 'Que empiece el brote.'}</p>
            </div>
            <p className={`epi-hint ${myTurn ? 'is-turn' : ''}`}>{hint}</p>
            {finished && (
              <div className="epi-finish">
                <strong>{iWon ? '🏆 ¡Ganaste!' : '🦠 Fin del brote'}</strong>
                <span>{iWon ? 'Tu cuerpo quedó completo y sano.' : 'El otro cuerpo se completó primero.'}</span>
                <button type="button" className="primary" onClick={() => socket.emit('epiRematch')}>
                  Revancha
                </button>
              </div>
            )}
          </section>

          <BodyBoard
            title={`${me?.name ?? 'Tú'} · Tú`}
            color={me?.color}
            body={epi.myBody}
            side="mine"
            selectedCard={selected}
            swapSource={swapSource}
            swapSourceColor={
              swapSource !== null ? epi.myBody[swapSource]?.color ?? null : null
            }
            eventSeq={eventSeq}
            eventTargetId={epi.lastEvent?.targetPlayerId ?? null}
            eventIndex={epi.lastEvent?.targetIndex ?? null}
            ownerId={myId}
            onSlot={clickSlot}
          />

          <section className="epi-hand-zone">
            <div className="epi-hand-head">
              <span>
                Tu mano{' '}
                <span className="epi-hand-count" aria-label={`${epi.myHand.length} cartas`}>
                  · {epi.myHand.length}
                </span>
              </span>
              <div className="epi-hand-actions">
                {discardMode ? (
                  <>
                    <button type="button" className="ghost" onClick={clearSelection}>
                      Cancelar
                    </button>
                    <button
                      type="button"
                      className="primary"
                      disabled={!myTurn || finished || discardIds.length === 0}
                      onClick={confirmDiscard}
                    >
                      Terminar turno{discardIds.length > 0 ? ` · descarta ${discardIds.length}` : ''}
                    </button>
                  </>
                ) : (
                  <>
                    {selected && (
                      <button type="button" className="ghost" onClick={clearSelection}>
                        Cancelar
                      </button>
                    )}
                    <button
                      type="button"
                      className="ghost"
                      disabled={!myTurn || finished}
                      onClick={() => {
                        setSelectedId(null)
                        setSwapSource(null)
                        setDiscardIds([])
                        setDiscardMode(true)
                      }}
                    >
                      Descartar
                    </button>
                  </>
                )}
              </div>
            </div>
            <div className="epi-hand-scroll-wrap">
              <button
                type="button"
                className={`epi-hand-arrow is-left ${handScroll.left ? 'is-lit' : ''}`}
                disabled={!handScroll.left}
                aria-label="Ver cartas a la izquierda"
                onClick={() => {
                  const el = handRef.current
                  if (!el) return
                  el.scrollBy({ left: -Math.min(220, el.clientWidth * 0.75), behavior: 'smooth' })
                }}
              >
                ‹
              </button>
              <div
                ref={handRef}
                className={`epi-hand ${discardMode ? 'is-discarding' : ''}`}
                role="group"
                aria-label={`Tu mano, ${epi.myHand.length} cartas`}
              >
                {epi.myHand.map((card, i) => {
                  const alreadyOrgan =
                    card.kind === 'organ' && card.color && card.color !== 'wild'
                      ? epiHasColor(epi.myBody, card.color)
                      : false
                  const isSpecialCard =
                    epiUserCardImage(card)?.includes('/epidemia/specials/') ?? false
                  const isDiscardSelected = discardMode && discardIds.includes(card.id)
                  return (
                    <button
                      key={card.id}
                      type="button"
                      className={`epi-hand-card ${selectedId === card.id ? 'is-selected' : ''} ${isDiscardSelected ? 'is-discard-selected' : ''} ${alreadyOrgan ? 'is-blocked' : ''} ${isSpecialCard ? 'has-special' : ''}`}
                      style={{ '--i': i } as React.CSSProperties}
                      disabled={!myTurn || finished}
                      onClick={() => clickCard(card)}
                      aria-pressed={discardMode ? isDiscardSelected : selectedId === card.id}
                      title={alreadyOrgan ? 'Ya tienes ese órgano' : epiCardTitle(card)}
                    >
                      <EpiCardView card={card} />
                    </button>
                  )
                })}
              </div>
              <button
                type="button"
                className={`epi-hand-arrow is-right ${handScroll.right ? 'is-lit' : ''}`}
                disabled={!handScroll.right}
                aria-label="Ver cartas a la derecha"
                onClick={() => {
                  const el = handRef.current
                  if (!el) return
                  el.scrollBy({ left: Math.min(220, el.clientWidth * 0.75), behavior: 'smooth' })
                }}
              >
                ›
              </button>
            </div>
          </section>
        </main>
      )}

      {epi && <MiniReactDock socket={socket} />}

      {cardsOpen && (
        <div className="epi-rules epi-instructions" role="dialog" aria-modal="true" aria-labelledby="epi-cards-title">
          <button type="button" className="epi-rules-backdrop" aria-label="Cerrar" onClick={() => setCardsOpen(false)} />
          <div className="epi-rules-panel epi-instructions-panel">
            <div className="epi-rules-top">
              <h2 id="epi-cards-title">Cartas del juego</h2>
              <button
                type="button"
                className="epi-rules-close"
                aria-label="Cerrar"
                onClick={() => setCardsOpen(false)}
              >
                ×
              </button>
            </div>
            <div className="epi-rules-scroll">
              <p className="epi-instructions-goal">
                Estas son todas las cartas de <strong>¡Epidemia!</strong> y lo que hace cada una.
              </p>
              {EPI_CARD_CATALOG.map(({ group, cards, sharedEffect }) => (
                <section key={group} className="epi-catalog-group">
                  <h3>{group}</h3>
                  <div className="epi-example-grid">
                    {cards.map(({ card, effect }) => (
                      <figure key={card.id} className="epi-example">
                        <div className="epi-example-card">
                          <EpiCardView card={card} />
                        </div>
                        <strong className="epi-catalog-name">{epiCardTitle(card)}</strong>
                        {effect && <figcaption>{effect}</figcaption>}
                      </figure>
                    ))}
                  </div>
                  {sharedEffect && <p className="epi-catalog-shared">{sharedEffect}</p>}
                </section>
              ))}
            </div>
          </div>
        </div>
      )}

      {rulesOpen && (
        <div className="epi-rules" role="dialog" aria-modal="true" aria-labelledby="epi-rules-title">
          <button type="button" className="epi-rules-backdrop" aria-label="Cerrar" onClick={() => setRulesOpen(false)} />
          <div className="epi-rules-panel">
            <div className="epi-rules-top">
              <h2 id="epi-rules-title">Cómo jugar ¡Epidemia!</h2>
              <button
                type="button"
                className="epi-rules-close"
                aria-label="Cerrar"
                onClick={() => setRulesOpen(false)}
              >
                ×
              </button>
            </div>
            <div className="epi-rules-scroll">
              <ol>
                <li>En tu turno juegas <strong>una carta</strong>, o descartas todas las que quieras y robas hasta tener <strong>5</strong> (solo puedes realizar una acción por turno).</li>
                <li>Completa tu cuerpo con <strong>Corazón, Cerebro, Pulmones y Hueso</strong>, todos sanos.</li>
                <li>Los <strong>virus</strong> infectan órganos rivales; un segundo virus sobre el mismo órgano lo destruye.</li>
                <li>Las <strong>medicinas</strong> curan; si el órgano ya está sano, le dan escudo. Dos escudos = inmune.</li>
                <li>Si un órgano protegido recibe un virus, pierde un escudo antes de infectarse.</li>
              </ol>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
