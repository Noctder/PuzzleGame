import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { WaitingRoom } from '../components/WaitingRoom'
import type { AppSocket } from '../socket'
import {
  EPI_COLORS,
  EPI_ORGAN_META,
  EPI_TREATMENT_META,
  epiCanHitSlot,
  epiCardTitle,
  epiHasColor,
  epiNeedsRivalTarget,
  epiNeedsSlot,
  epiOrganCardImage,
  epiUserCardImage,
  EPI_CARD_BACK_IMAGE,
  type EpiBody,
  type EpiCard,
  type EpiSlot,
} from './epidemiaLogic'
import {
  createCardFlyQueue,
  type CardFlyFx,
  type CardRevealFx,
} from './cardFlyFx'
import './cardFlyFx.css'
import { MiniLobby } from './MiniLobby'
import { MiniReactDock, MiniReactFloat, useMiniReaction } from './MiniReact'
import { MiniToolbar } from './MiniToolbar'
import { getStablePlayerId } from './playerId'
import type { MiniRoomSnapshot } from './minitypes'
import { useMiniResume } from './useMiniResume'

function epiCardSrc(card: EpiCard): string {
  return epiUserCardImage(card) ?? EPI_CARD_BACK_IMAGE
}

function epiCardEl(cardId: string): Element | null {
  return document.querySelector(`[data-epi-card="${cardId}"]`)
}

function epiBodyEl(ownerId: string): Element | null {
  return document.querySelector(`[data-epi-body="${ownerId}"]`)
}

function epiSlotEl(ownerId: string, index: number): Element | null {
  return document.querySelector(`[data-epi-slot="${ownerId}-${index}"]`)
}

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
      'Infectan el órgano de un rival del mismo color. Si ya está infectado, lo destruyen; si tiene escudo, se lo rompen; si es inmune, no le hacen nada. Con 3 jugadores eliges a quién atacar.',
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
        effect:
          'Hiere cualquier órgano de un rival, sin importar su color. Si ya está infectado lo destruye; el escudo lo frena una vez y el inmune no se daña.',
      },
      {
        card: { id: 'catalog-supercura', kind: 'medicine', color: 'wild' },
        effect:
          'Cura cualquier órgano de tu cuerpo, sin importar su color; si está sano, lo protege con un escudo.',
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
  compact = false,
  targetable = false,
  focused = false,
  acceptSlots = true,
  selectedCard,
  swapSource,
  swapSourceColor,
  eventSeq,
  eventTargetId,
  eventIndex,
  ownerId,
  /** Slots ocultos mientras vuela el órgano (`ownerId-index`) */
  holdSlots,
  onFocus,
  onSlot,
}: {
  title: string
  color?: string
  body: EpiBody
  side: 'mine' | 'opponent'
  compact?: boolean
  targetable?: boolean
  focused?: boolean
  /** Si false (rival no enfocado en 3P), no resalta ni acepta slots */
  acceptSlots?: boolean
  selectedCard: EpiCard | null
  swapSource: number | null
  swapSourceColor: string | null
  eventSeq: number
  eventTargetId: string | null
  eventIndex: number | null
  ownerId: string
  holdSlots?: Set<string>
  onFocus?: () => void
  onSlot: (side: 'mine' | 'opponent', index: number, ownerId: string) => void
}) {
  const visibleBody = body.map((s, i) =>
    holdSlots?.has(`${ownerId}-${i}`) ? null : s,
  )
  const healthy = visibleBody.filter((s) => s && !s.infected).length
  return (
    <section
      className={`epi-body-panel is-${side} ${compact ? 'is-compact' : ''} ${
        targetable ? 'is-targetable' : ''
      } ${focused ? 'is-focused' : ''}`}
      data-epi-body={ownerId}
      aria-label={`Cuerpo de ${title}`}
      onClick={
        targetable && onFocus
          ? (e) => {
              // Clic en el panel (header / vacío) elige rival; los slots hacen stopPropagation
              if (e.target === e.currentTarget || (e.target as HTMLElement).closest('header')) {
                onFocus()
              }
            }
          : undefined
      }
    >
      <header
        role={targetable ? 'button' : undefined}
        tabIndex={targetable ? 0 : undefined}
        onClick={targetable && onFocus ? () => onFocus() : undefined}
        onKeyDown={
          targetable && onFocus
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onFocus()
                }
              }
            : undefined
        }
      >
        <strong style={{ color }}>{title}</strong>
        <span>{healthy}/4 órganos sanos</span>
      </header>
      <div className="epi-body-grid">
        {visibleBody.map((slot, index) => {
          const realSlot = body[index] ?? null
          let valid = false
          if (selectedCard && acceptSlots) {
            if (selectedCard.kind === 'treatment' && selectedCard.treatment === 'swap') {
              if (side === 'mine') {
                valid = Boolean(realSlot)
              } else if (realSlot && swapSourceColor) {
                valid = realSlot.color === swapSourceColor
              }
            } else if (side === 'mine') {
              valid = epiCanHitSlot(selectedCard, realSlot, 'mine')
            } else {
              valid = epiCanHitSlot(selectedCard, realSlot, 'opponent')
            }
          }
          const hit = eventTargetId === ownerId && eventIndex === index
          return (
            <button
              key={`${index}-${hit ? eventSeq : 'idle'}`}
              type="button"
              data-epi-slot={`${ownerId}-${index}`}
              className={`epi-slot ${slot ? `slot-${slot.color}` : 'is-empty'} ${
                slot?.infected ? 'is-infected' : ''
              } ${slot && slot.shields >= 2 ? 'is-immune' : ''} ${valid ? 'is-valid' : ''} ${
                swapSource === index && side === 'mine' ? 'is-source' : ''
              } ${hit ? 'is-event' : ''}`}
              onClick={(e) => {
                e.stopPropagation()
                if (targetable && onFocus && !focused) {
                  onFocus()
                  // Misma pulsación: si el slot vale, onSlot jugará con este rival
                }
                onSlot(side, index, ownerId)
              }}
              disabled={
                targetable && !focused
                  ? false // permiten elegir rival tocando un slot
                  : !realSlot && !valid
              }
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
  const [targetRivalId, setTargetRivalId] = useState<string | null>(null)
  const [discardMode, setDiscardMode] = useState(false)
  const [discardIds, setDiscardIds] = useState<string[]>([])
  const [rulesOpen, setRulesOpen] = useState(false)
  const [cardsOpen, setCardsOpen] = useState(false)
  const [fly, setFly] = useState<CardFlyFx | null>(null)
  const [revealFx, setRevealFx] = useState<CardRevealFx | null>(null)
  /** Cartas jugadas/descartadas aún en vuelo: no pintarlas en la mano */
  const [flyingOut, setFlyingOut] = useState<Set<string>>(() => new Set())
  /** Cartas nuevas del mazo aún en vuelo: ocultarlas hasta que lleguen */
  const [handHide, setHandHide] = useState(0)
  /** Órganos ya en estado pero ocultos hasta que termine el vuelo (`ownerId-index`) */
  const [bodyHold, setBodyHold] = useState<Set<string>>(() => new Set())
  /**
   * Tope de descarte durante la animación multi-carta.
   * `undefined` = usar el del servidor; si hay valor, congelamos y vamos revelando.
   */
  const [discardFxTop, setDiscardFxTop] = useState<EpiCard | null | undefined>(undefined)
  const handRef = useRef<HTMLDivElement>(null)
  const deckRef = useRef<HTMLSpanElement>(null)
  const discardRef = useRef<HTMLDivElement>(null)
  const rivalHandRefs = useRef<Map<string, HTMLDivElement>>(new Map())
  const prevHandIds = useRef<string[] | null>(null)
  const prevDiscardTop = useRef<EpiCard | null>(null)
  const lastEventSeq = useRef(0)
  const eventReady = useRef(false)
  const selfAnimSeq = useRef(0)
  const flyApi = useRef(
    createCardFlyQueue({
      setFly,
      setReveal: setRevealFx,
    }),
  )
  const [handScroll, setHandScroll] = useState({ left: false, right: false })
  const reaction = useMiniReaction(socket)

  useEffect(() => {
    const onUpdate = (next: MiniRoomSnapshot) => setRoom(next)
    socket.on('miniRoomUpdated', onUpdate)
    return () => {
      socket.off('miniRoomUpdated', onUpdate)
      flyApi.current.clearAll()
    }
  }, [socket])

  useMiniResume(socket, room, setRoom, 'epidemia', playerName)

  const epi = room?.epi
  const turnKey = epi?.turnPlayerId ?? ''
  const eventSeq = epi?.lastEvent?.seq ?? 0
  const handLen = epi?.myHand.length ?? 0
  const myIdEarly = getStablePlayerId()

  useEffect(() => {
    setSelectedId(null)
    setSwapSource(null)
    setTargetRivalId(null)
    setDiscardMode(false)
    setDiscardIds([])
  }, [turnKey, eventSeq])

  // Nueva sala: reset animaciones
  useEffect(() => {
    eventReady.current = false
    lastEventSeq.current = 0
    selfAnimSeq.current = 0
    prevHandIds.current = null
    setFlyingOut(new Set())
    setHandHide(0)
    setBodyHold(new Set())
    setDiscardFxTop(undefined)
    prevDiscardTop.current = null
    flyApi.current.clearAll()
  }, [room?.roomId])

  // Tope estable del descarte (no pisar mientras animamos un lote)
  useEffect(() => {
    if (discardFxTop !== undefined) return
    prevDiscardTop.current = epi?.discardTop ?? null
  }, [epi?.discardTop, discardFxTop])

  function holdBodySlot(ownerId: string, index: number) {
    const key = `${ownerId}-${index}`
    setBodyHold((prev) => new Set(prev).add(key))
    return key
  }

  function releaseBodySlot(key: string) {
    setBodyHold((prev) => {
      if (!prev.has(key)) return prev
      const next = new Set(prev)
      next.delete(key)
      return next
    })
  }

  // Deal / robo a la mano (hasta 5): oculta nuevas hasta que termine el vuelo
  useEffect(() => {
    if (!epi) return
    const ids = epi.myHand.map((c) => c.id)
    const prev = prevHandIds.current
    if (prev == null) {
      prevHandIds.current = ids
      if (ids.length > 0) {
        const gained = ids.length
        setHandHide(gained)
        const flyMs = gained >= 3 ? 220 : 280
        for (let i = 0; i < gained; i++) {
          flyApi.current.launchFly(
            EPI_CARD_BACK_IMAGE,
            () => deckRef.current,
            () => handRef.current,
            flyMs,
            () => setHandHide((h) => Math.max(0, h - 1)),
          )
        }
      }
      return
    }
    const prevSet = new Set(prev)
    const gainedIds = ids.filter((id) => !prevSet.has(id))
    prevHandIds.current = ids
    if (gainedIds.length === 0) {
      if (ids.length < prev.length) setHandHide(0)
      return
    }
    const gained = gainedIds.length
    setHandHide((h) => h + gained)
    const flyMs = gained >= 3 ? 220 : 280
    for (let i = 0; i < gained; i++) {
      flyApi.current.launchFly(
        EPI_CARD_BACK_IMAGE,
        () => deckRef.current,
        () => handRef.current,
        flyMs,
        () => setHandHide((h) => Math.max(0, h - 1)),
      )
    }
  }, [epi?.myHand])

  // Si el servidor ya quitó la carta, no dejarla atrapada fuera de la mano
  useEffect(() => {
    if (!epi) return
    const hand = new Set(epi.myHand.map((c) => c.id))
    setFlyingOut((prev) => {
      if (prev.size === 0) return prev
      let changed = false
      const next = new Set<string>()
      for (const id of prev) {
        if (hand.has(id)) next.add(id)
        else changed = true
      }
      return changed ? next : prev
    })
  }, [epi?.myHand])

  // Rival jugó: reveal + vuelo (propias ya se animaron en local)
  useEffect(() => {
    if (!epi) return
    const ev = epi.lastEvent
    if (!ev) {
      lastEventSeq.current = 0
      eventReady.current = true
      return
    }
    if (!eventReady.current) {
      lastEventSeq.current = ev.seq
      eventReady.current = true
      return
    }
    if (ev.seq <= lastEventSeq.current) return
    lastEventSeq.current = ev.seq
    if (ev.seq <= selfAnimSeq.current) return
    if (ev.playerId === myIdEarly) return

    const src = epiCardSrc(ev.card)
    const actorName =
      room?.players.find((p) => p.id === ev.playerId)?.name?.trim() || 'Rival'
    const showActor = (epi.opponents?.length ?? 0) >= 2
    const fromRival = () =>
      rivalHandRefs.current.get(ev.playerId) ?? deckRef.current
    if (ev.effect === 'discard') {
      const pile = ev.discarded?.length ? ev.discarded : [ev.card]
      // Congela el tope anterior y revela cada carta al aterrizar
      setDiscardFxTop(prevDiscardTop.current)
      let left = pile.length
      for (const card of pile) {
        flyApi.current.launchFly(
          epiCardSrc(card),
          fromRival,
          () => discardRef.current,
          500,
          () => {
            setDiscardFxTop(card)
            left -= 1
            if (left <= 0) {
              prevDiscardTop.current = card
              setDiscardFxTop(undefined)
            }
          },
        )
      }
      return
    }

    const isOrgan = ev.card.kind === 'organ' || ev.effect === 'organ'
    let holdKey: string | null = null
    if (isOrgan && ev.targetIndex != null) {
      holdKey = holdBodySlot(ev.playerId, ev.targetIndex)
    }
    const toEl = () => {
      if (isOrgan && ev.targetIndex != null) {
        return (
          epiSlotEl(ev.playerId, ev.targetIndex) ??
          epiBodyEl(ev.playerId) ??
          discardRef.current
        )
      }
      return discardRef.current
    }

    flyApi.current.revealThenFly(
      src,
      fromRival,
      toEl,
      300,
      () => {
        if (holdKey) releaseBodySlot(holdKey)
      },
      {
        title: epiCardTitle(ev.card),
        ...(showActor ? { actor: actorName } : {}),
      },
    )
  }, [epi?.lastEvent, myIdEarly, room?.players])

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
        blurb="Completa tu cuerpo con órganos sanos mientras infectas a los rivales. De 2 a 3 jugadores."
        maxPlayerOptions={[2, 3]}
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
            ? `Comparte el código. Falta${need === 1 ? '' : 'n'} ${need} jugador${need === 1 ? '' : 'es'} para empezar el brote.`
            : 'Comparte el código para que tu pareja se una al brote. La partida arranca cuando entren los dos.'
        }
        theme="epidemia"
      />
    )
  }

  const myId = getStablePlayerId()
  const me = room.players.find((p) => p.id === myId) ?? null
  const opponents = epi?.opponents ?? []
  const isTrio = opponents.length >= 2
  const singleOpp = !isTrio ? opponents[0] ?? null : null
  const playersById = new Map(room.players.map((p) => [p.id, p]))
  const turnPlayer = room.players.find((p) => p.id === epi?.turnPlayerId) ?? null
  const winner = room.players.find((p) => p.id === epi?.winnerId) ?? null
  const myTurn = Boolean(epi && epi.turnPlayerId === myId && epi.phase === 'playing')
  const finished = epi?.phase === 'finished'
  const iWon = finished && epi?.winnerId === myId
  const selected = epi?.myHand.find((c) => c.id === selectedId) ?? null
  const needsRival = Boolean(selected && epiNeedsRivalTarget(selected))
  const instantRivalPlay =
    selected?.kind === 'treatment' &&
    (selected.treatment === 'glove' ||
      selected.treatment === 'negligence' ||
      selected.treatment === 'donation')

  const status = finished
    ? iWon
      ? '¡Ganaste la partida!'
      : `Ganó ${winner?.name ?? 'otro jugador'}`
    : myTurn
      ? 'Tu turno'
      : `Turno de ${turnPlayer?.name ?? 'otro'}`

  let hint = 'Elige una carta de tu mano.'
  if (finished) hint = iWon ? 'Cuerpo completo. ¡Bien jugado!' : `${winner?.name ?? 'Otro'} completó su cuerpo primero.`
  else if (!myTurn) hint = `Esperando a ${turnPlayer?.name ?? 'otro jugador'}…`
  else if (discardMode) {
    hint =
      discardIds.length === 0
        ? 'Toca todas las cartas que quieras descartar; al terminar tu turno robarás hasta tener 5.'
        : `Descartarás ${discardIds.length} ${discardIds.length === 1 ? 'carta' : 'cartas'}. Pulsa «Terminar turno» para robar hasta tener 5.`
  } else if (selected && needsRival && instantRivalPlay) {
    hint = isTrio && !targetRivalId
      ? 'Elige a quién afectar: toca el panel del rival.'
      : 'Toca el panel del rival para confirmar y jugar la carta.'
  } else if (selected && needsRival && isTrio && !targetRivalId) {
    hint = 'Elige a quién atacar: toca el panel o el cuerpo del rival.'
  } else if (selected?.kind === 'treatment' && selected.treatment === 'swap') {
    hint =
      swapSource === null
        ? 'Toca uno de tus órganos para ofrecerlo en el trasplante.'
        : 'Ahora toca el mismo órgano del rival elegido (mismo color).'
  } else if (selected) {
    const needs = epiNeedsSlot(selected)
    if (needs === 'mine') hint = 'Ahora toca uno de tus órganos resaltados.'
    else if (needs === 'opponent') hint = 'Ahora toca un órgano rival resaltado.'
    else hint = epiCardTitle(selected)
  }

  function clearSelection() {
    setSelectedId(null)
    setSwapSource(null)
    setTargetRivalId(null)
    setDiscardMode(false)
    setDiscardIds([])
  }

  function confirmDiscard() {
    if (discardIds.length === 0) return
    const ids = [...discardIds]
    const cards = ids
      .map((id) => epi?.myHand.find((c) => c.id === id))
      .filter((c): c is EpiCard => Boolean(c))
    setFlyingOut((prev) => {
      const next = new Set(prev)
      for (const id of ids) next.add(id)
      return next
    })
    // Marca para no re-animar el lastEvent propio de descarte
    selfAnimSeq.current = Math.max(selfAnimSeq.current, eventSeq + 1)
    // Congela el tope actual; cada aterrizaje revela esa carta en el descarte
    setDiscardFxTop(prevDiscardTop.current ?? epi?.discardTop ?? null)
    let left = cards.length
    for (const card of cards) {
      flyApi.current.launchFly(
        epiCardSrc(card),
        () => epiCardEl(card.id) ?? handRef.current,
        () => discardRef.current,
        500,
        () => {
          setDiscardFxTop(card)
          setFlyingOut((prev) => {
            const next = new Set(prev)
            next.delete(card.id)
            return next
          })
          left -= 1
          if (left <= 0) {
            prevDiscardTop.current = card
            setDiscardFxTop(undefined)
          }
        },
      )
    }
    socket.emit('epiDiscard', { cardIds: ids })
    clearSelection()
  }

  function play(card: EpiCard, targetPlayerId?: string, targetIndex?: number, sourceIndex?: number) {
    const src = epiCardSrc(card)
    const actor = isTrio && me?.name?.trim() ? me.name.trim() : undefined
    // Predice el slot vacío donde caerá el órgano (mismo criterio que el servidor)
    const organSlotIdx =
      card.kind === 'organ' && epi
        ? epi.myBody.findIndex((s) => s === null)
        : -1
    let holdKey: string | null = null
    if (card.kind === 'organ' && organSlotIdx >= 0) {
      holdKey = holdBodySlot(myId, organSlotIdx)
    }
    // Órgano → slot concreto; el resto (tras el brillo) → descarte
    const toEl = () => {
      if (card.kind === 'organ') {
        const idx = organSlotIdx >= 0 ? organSlotIdx : targetIndex
        if (idx != null && idx >= 0) {
          return epiSlotEl(myId, idx) ?? epiBodyEl(myId) ?? discardRef.current
        }
        return epiBodyEl(myId) ?? discardRef.current
      }
      return discardRef.current
    }
    setFlyingOut((prev) => new Set(prev).add(card.id))
    selfAnimSeq.current = Math.max(selfAnimSeq.current, eventSeq + 1)
    flyApi.current.revealThenFly(
      src,
      () => epiCardEl(card.id) ?? handRef.current,
      toEl,
      320,
      () => {
        if (holdKey) releaseBodySlot(holdKey)
        setFlyingOut((prev) => {
          const next = new Set(prev)
          next.delete(card.id)
          return next
        })
      },
      { title: epiCardTitle(card), ...(actor ? { actor } : {}) },
    )
    socket.emit('epiPlay', { cardId: card.id, targetPlayerId, targetIndex, sourceIndex })
    clearSelection()
  }

  function focusRival(rivalId: string) {
    setTargetRivalId(rivalId)
    if (!selected || !instantRivalPlay) return
    // Guante / Negligencia / Donación: al elegir rival se juega al instante
    play(selected, rivalId)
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
        setTargetRivalId(null)
        return
      }
      play(card)
      return
    }
    if (
      card.kind === 'treatment' &&
      (card.treatment === 'glove' ||
        card.treatment === 'negligence' ||
        card.treatment === 'donation')
    ) {
      // Nunca jugar al primer toque: primero seleccionar, luego confirmar en el rival
      // (evita disparar el reveal solo por tocar la carta).
      setSelectedId(card.id)
      setSwapSource(null)
      setTargetRivalId(isTrio ? null : singleOpp?.id ?? null)
      return
    }
    setSelectedId(card.id)
    setSwapSource(null)
    setTargetRivalId(isTrio ? null : singleOpp?.id ?? null)
  }

  function clickSlot(side: 'mine' | 'opponent', index: number, ownerId: string) {
    if (!myTurn || !epi || !selected) return
    if (selected.kind === 'treatment' && selected.treatment === 'swap') {
      if (side === 'mine') {
        if (epi.myBody[index]) setSwapSource(index)
        return
      }
      // En 3P el slot del rival también fija el objetivo
      const rivalId = isTrio ? ownerId : singleOpp?.id ?? null
      if (swapSource !== null && rivalId) {
        const mine = epi.myBody[swapSource]
        const theirs = opponents.find((o) => o.id === rivalId)?.body[index] ?? null
        if (mine && theirs && mine.color === theirs.color) {
          play(selected, rivalId, index, swapSource)
        }
      }
      return
    }
    const needs = epiNeedsSlot(selected)
    if (needs === 'mine' && side === 'mine') play(selected, myId, index)
    if (needs === 'opponent' && side === 'opponent') {
      const rivalId = isTrio ? ownerId : singleOpp?.id ?? null
      if (!rivalId) return
      if (!epiCanHitSlot(selected, opponents.find((o) => o.id === rivalId)?.body[index] ?? null, 'opponent')) {
        return
      }
      play(selected, rivalId, index)
    }
  }

  const scoreParts = [
    `Tú ${epi?.scores[myId] ?? 0}`,
    ...opponents.map((o) => {
      const name = playersById.get(o.id)?.name ?? 'Rival'
      return `${name} ${epi?.scores[o.id] ?? 0}`
    }),
    `Mazo ${epi?.drawCount ?? 0}`,
  ]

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
        <div className="epi-wrap">
          <p className="mini-play-note">Preparando el brote…</p>
        </div>
      ) : (
        <main className={`epi-wrap ${isTrio ? 'is-trio' : ''}`}>
          <div className={`epi-rivals-row ${isTrio ? 'is-duo' : 'is-solo'}`}>
            {opponents.map((opp) => {
              const info = playersById.get(opp.id)
              const targeting = Boolean(
                myTurn && selected && (instantRivalPlay || (needsRival && isTrio)),
              )
              return (
                <div key={opp.id} className="epi-rival-col">
                  <BodyBoard
                    title={info?.name ?? 'Rival'}
                    color={info?.color}
                    body={opp.body}
                    side="opponent"
                    compact={isTrio}
                    targetable={targeting}
                    focused={targeting && targetRivalId === opp.id}
                    acceptSlots={!needsRival || !isTrio || Boolean(selected)}
                    selectedCard={selected}
                    swapSource={swapSource}
                    swapSourceColor={
                      swapSource !== null ? epi.myBody[swapSource]?.color ?? null : null
                    }
                    eventSeq={eventSeq}
                    eventTargetId={epi.lastEvent?.targetPlayerId ?? null}
                    eventIndex={epi.lastEvent?.targetIndex ?? null}
                    ownerId={opp.id}
                    holdSlots={bodyHold}
                    onFocus={() => focusRival(opp.id)}
                    onSlot={clickSlot}
                  />
                  <div
                    className="epi-opponent-hand"
                    ref={(el) => {
                      if (el) rivalHandRefs.current.set(opp.id, el)
                      else rivalHandRefs.current.delete(opp.id)
                    }}
                    aria-label={`Cartas de ${info?.name ?? 'rival'}: ${opp.handCount}`}
                  >
                    {Array.from({ length: Math.min(opp.handCount, 8) }).map((_, i) => (
                      <span
                        key={i}
                        className="epi-mini-back"
                        style={{ '--i': i } as React.CSSProperties}
                        aria-hidden
                      >
                        <img src={EPI_CARD_BACK_IMAGE} alt="" draggable={false} />
                      </span>
                    ))}
                    <span className="epi-opp-count">
                      {info?.name ?? 'Rival'} · {opp.handCount}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>

          <section className="epi-center" aria-live="polite">
            <div className="epi-piles">
              <div className="epi-pile">
                <span className="epi-deck-card" aria-hidden ref={deckRef}>
                  <img src={EPI_CARD_BACK_IMAGE} alt="" draggable={false} />
                </span>
                <span>Mazo</span>
              </div>
              <div className="epi-pile" ref={discardRef}>
                {(() => {
                  const shown =
                    discardFxTop !== undefined ? discardFxTop : epi.discardTop
                  return shown ? (
                    <div key={shown.id} className="epi-discard-pop">
                      <EpiCardView card={shown} compact />
                    </div>
                  ) : (
                    <span className="epi-deck-card is-empty" aria-hidden>
                      ·
                    </span>
                  )
                })()}
                <span>Descarte</span>
              </div>
            </div>
            <p className="epi-scoreline">{scoreParts.join(' · ')}</p>
            <div className="epi-action-slot">
              <MiniReactFloat reaction={reaction} />
              {!finished && (
                <p className="epi-action">{epi.lastAction ?? 'Que empiece el brote.'}</p>
              )}
            </div>
            {!finished && <p className={`epi-hint ${myTurn ? 'is-turn' : ''}`}>{hint}</p>}
          </section>

          <BodyBoard
            title={`${me?.name ?? 'Tú'} · Tú`}
            color={me?.color}
            body={epi.myBody}
            side="mine"
            selectedCard={selected}
            swapSource={swapSource}
            swapSourceColor={swapSource !== null ? epi.myBody[swapSource]?.color ?? null : null}
            eventSeq={eventSeq}
            eventTargetId={epi.lastEvent?.targetPlayerId ?? null}
            eventIndex={epi.lastEvent?.targetIndex ?? null}
            ownerId={myId}
            holdSlots={bodyHold}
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
                        setTargetRivalId(null)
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
                {(() => {
                  const kept = epi.myHand.filter((c) => !flyingOut.has(c.id))
                  const visible =
                    handHide > 0 ? kept.slice(0, Math.max(0, kept.length - handHide)) : kept
                  return visible
                })().map((card, i) => {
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
                      data-epi-card={card.id}
                      className={`epi-hand-card ${selectedId === card.id ? 'is-selected' : ''} ${isDiscardSelected ? 'is-discard-selected' : ''} ${alreadyOrgan ? 'is-blocked' : ''} ${isSpecialCard ? 'has-special' : ''}`}
                      style={{ '--i': i } as CSSProperties}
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

      {finished &&
        createPortal(
          <div
            className={`epi-victory ${iWon ? 'is-win' : 'is-lose'}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="epi-victory-title"
          >
            <div className="epi-victory-card">
              <p className="epi-victory-eyebrow">{iWon ? 'Cuerpo completo' : 'Fin del brote'}</p>
              <div className="epi-victory-badge" aria-hidden>
                {iWon ? '🧬' : '🦠'}
              </div>
              <h2 id="epi-victory-title" className="epi-victory-title">
                {iWon ? '¡Ganaste!' : `${winner?.name ?? 'Otro'} ganó`}
              </h2>
              <p className="epi-victory-note">
                {iWon
                  ? 'Tus 4 órganos quedaron sanos. El brote no pudo contigo.'
                  : `${winner?.name ?? 'Otro jugador'} completó su cuerpo primero.`}
              </p>
              <div className="epi-victory-scores" aria-label="Marcador">
                <span>
                  Tú <strong>{epi?.scores[myId] ?? 0}</strong>
                </span>
                {opponents.map((o) => (
                  <span key={o.id}>
                    {playersById.get(o.id)?.name ?? 'Rival'}{' '}
                    <strong>{epi?.scores[o.id] ?? 0}</strong>
                  </span>
                ))}
              </div>
              <button
                type="button"
                className="epi-victory-cta"
                onClick={() => socket.emit('epiRematch')}
              >
                Revancha
              </button>
              <button type="button" className="epi-victory-leave" onClick={onBack}>
                Volver al menú
              </button>
            </div>
          </div>,
          document.body,
        )}

      {fly &&
        createPortal(
          <img
            key={fly.id}
            className="card-fly"
            src={fly.src}
            alt=""
            draggable={false}
            style={
              {
                ['--fx' as string]: `${fly.from.x}px`,
                ['--fy' as string]: `${fly.from.y}px`,
                ['--tx' as string]: `${fly.to.x}px`,
                ['--ty' as string]: `${fly.to.y}px`,
                ['--fw' as string]: `${fly.from.w}px`,
                ['--fh' as string]: `${fly.from.h}px`,
                ['--tw' as string]: `${fly.to.w}px`,
                ['--th' as string]: `${fly.to.h}px`,
                animationDuration: `${fly.ms}ms`,
              } as CSSProperties
            }
          />,
          document.body,
        )}

      {revealFx &&
        createPortal(
          <div className="card-reveal-backdrop" aria-live="polite">
            <div
              className="card-reveal"
              role="status"
              aria-label={
                revealFx.actor && revealFx.title
                  ? `${revealFx.actor} activó ${revealFx.title}`
                  : (revealFx.title ?? 'Carta jugada')
              }
            >
              {revealFx.actor ? (
                <p className="card-reveal-actor">
                  <span className="card-reveal-actor-label">Activó</span> {revealFx.actor}
                </p>
              ) : null}
              {revealFx.title ? <p className="card-reveal-title">{revealFx.title}</p> : null}
              <img className="card-reveal-card" src={revealFx.src} alt="" draggable={false} />
            </div>
          </div>,
          document.body,
        )}

      {cardsOpen && (
        <div
          className="epi-rules epi-instructions"
          role="dialog"
          aria-modal="true"
          aria-labelledby="epi-cards-title"
        >
          <button
            type="button"
            className="epi-rules-backdrop"
            aria-label="Cerrar"
            onClick={() => setCardsOpen(false)}
          />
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
          <button
            type="button"
            className="epi-rules-backdrop"
            aria-label="Cerrar"
            onClick={() => setRulesOpen(false)}
          />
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
                <li>
                  De <strong>2 a 3 jugadores</strong>. Gana quien complete primero los 4 órganos
                  sanos.
                </li>
                <li>
                  En tu turno juegas <strong>una carta</strong>, o descartas todas las que quieras y
                  robas hasta tener <strong>5</strong> (solo una acción por turno).
                </li>
                <li>
                  Completa tu cuerpo con <strong>Corazón, Cerebro, Pulmones y Hueso</strong>, todos
                  sanos.
                </li>
                <li>
                  Los <strong>virus</strong> y tratamientos ofensivos afectan a{' '}
                  <strong>un rival</strong>; con 3 jugadores eliges a quién.
                </li>
                <li>
                  Las <strong>medicinas</strong> curan; si el órgano ya está sano, le dan escudo. Dos
                  escudos = inmune.
                </li>
              </ol>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
