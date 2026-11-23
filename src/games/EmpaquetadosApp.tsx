import {
  Component,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { WaitingRoom } from '../components/WaitingRoom'
import type { AppSocket } from '../socket'
import {
  EMPAQUETADOS_CARDS,
  EMP_GOAL_COINS,
  EMP_HAND_SIZE,
  cardDef,
  type EmpCardDef,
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
  | { type: 'pass' }

type TargetPick =
  | null
  | { kind: 'attack'; cardId: string }
  | { kind: 'express'; cardId: string }
  | { kind: 'market_one'; cardId: string }
  | { kind: 'swap_two'; cardId: string; firstId?: string }

const EMP_CARD_BACK = '/assets/empaquetados/carta-reverso.png'

/** No lanzar: un id raro de red/historial no debe tumbar toda la UI (pantalla azul). */
function safeCard(id: string | null | undefined): EmpCardDef | null {
  if (!id) return null
  try {
    return cardDef(id)
  } catch {
    return null
  }
}

type EmpFlyBox = { x: number; y: number; w: number; h: number }
type EmpFlyFx = {
  id: string
  src: string
  from: EmpFlyBox
  to: EmpFlyBox
  ms: number
}
type EmpRevealFx = {
  id: string
  src: string
  title?: string
  /** Quién activó (solo partidas 3–4) */
  actor?: string
}

type EmpFlyTarget = Element | null | (() => Element | null)

const EMP_REVEAL_MS = 1800

function resolveEmpEl(target: EmpFlyTarget): Element | null {
  return typeof target === 'function' ? target() : target
}

function cssAttrEscape(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') return CSS.escape(value)
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

/** Prefiere el slot pendiente visible (ignora nodos display:none / tamaño 0). */
function pendingSlotEl(playerId: string, fallback?: Element | null): Element | null {
  const safe = cssAttrEscape(playerId)
  const nodes = document.querySelectorAll(`[data-emp-pending="${safe}"]`)
  let best: Element | null = null
  let bestArea = 0
  for (const el of nodes) {
    const r = el.getBoundingClientRect()
    const area = r.width * r.height
    if (area > bestArea) {
      best = el
      bestArea = area
    }
  }
  if (best && bestArea >= 64) return best
  if (fallback) {
    const r = fallback.getBoundingClientRect()
    if (r.width * r.height >= 64) return fallback
  }
  return document.querySelector(`[data-emp-player="${safe}"]`) ?? fallback ?? null
}

function empRectCenter(el: Element | null): EmpFlyBox {
  if (!el) return { x: 0, y: 0, w: 72, h: 100 }
  const r = el.getBoundingClientRect()
  if (r.width < 2 && r.height < 2) return { x: 0, y: 0, w: 72, h: 100 }
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }
}

/** Tamaño visual de carta 5:7 a partir de un nodo (slot, img o carta). */
function empCardSize(sizeEl: Element | null, fallbackH = 110): { w: number; h: number } {
  if (!sizeEl) return { w: fallbackH * (5 / 7), h: fallbackH }
  const preferred =
    sizeEl.querySelector?.('.emp-card, .emp-deck-art.is-card, .emp-deck-art, img') ?? null
  const r = (preferred ?? sizeEl).getBoundingClientRect()
  if (r.width >= 18 && r.height >= 24) {
    // Contenedor ancho (botón descarte): forzar proporción de carta
    if (r.width / r.height > 1.15) {
      const h = Math.max(r.height, 36)
      return { w: h * (5 / 7), h }
    }
    if (r.height / r.width < 1.15) {
      const w = r.width
      return { w, h: w * (7 / 5) }
    }
    return { w: r.width, h: r.height }
  }
  return { w: fallbackH * (5 / 7), h: fallbackH }
}

/** Origen y destino con tamaños distintos (mercado grande → pendiente/descarte chico). */
function empFlyBetween(fromEl: Element | null, toEl: Element | null, _sizeEl?: Element | null) {
  const from = empRectCenter(fromEl)
  const to = empRectCenter(toEl)
  const fromSize = empCardSize(fromEl, 120)
  const toSize = empCardSize(toEl, 52)
  const fallbackX = typeof window !== 'undefined' ? window.innerWidth / 2 : 200
  const fallbackY = typeof window !== 'undefined' ? window.innerHeight * 0.4 : 200
  const fromSafe =
    from.x < 8 && from.y < 8
      ? { x: fallbackX, y: fallbackY, w: fromSize.w, h: fromSize.h }
      : { x: from.x, y: from.y, w: fromSize.w, h: fromSize.h }
  const toSafe =
    to.x < 8 && to.y < 8
      ? { x: fallbackX, y: fallbackY * 0.95, w: toSize.w, h: toSize.h }
      : { x: to.x, y: to.y, w: toSize.w, h: toSize.h }
  return { from: fromSafe, to: toSafe }
}

/** Si una animación/efecto tira, no dejar pantalla azul vacía. */
class EmpBoardGuard extends Component<
  { children: ReactNode; onReset?: () => void },
  { crashed: boolean }
> {
  state = { crashed: false }

  static getDerivedStateFromError() {
    return { crashed: true }
  }

  componentDidCatch(err: unknown) {
    console.error('[empaquetados] UI crash', err)
  }

  render() {
    if (this.state.crashed) {
      return (
        <div className="emp-crash-fallback" role="alert">
          <p>Hubo un fallo visual. La partida sigue en el servidor.</p>
          <button
            type="button"
            className="emp-btn primary"
            onClick={() => {
              this.props.onReset?.()
              this.setState({ crashed: false })
            }}
          >
            Reintentar vista
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

const PLAY_ACTIONS = new Set([
  'play_robbery',
  'play_loss',
  'play_express',
  'change_card',
  'protect',
  'quick_reaction',
  'event_change_market_one',
  'event_pause_robo',
  'event_swap_two_pending',
  'event_rotate_pending',
  'event_refresh_market',
  'event_draw_two_actions',
])

type EmpCardAction = {
  label: string
  kind?: 'confirm' | 'cancel' | 'secondary'
  onClick: () => void
}

function EmpCardSlot({
  card,
  size = 'compact',
  dimmed = false,
  selected = false,
  playable = false,
  actions = null,
  onClick,
  onInspectStart,
  onInspectEnd,
}: {
  card: EmpCardDef
  size?: 'compact' | 'market' | 'hand' | 'zoom'
  dimmed?: boolean
  selected?: boolean
  playable?: boolean
  actions?: EmpCardAction[] | null
  onClick?: () => void
  onInspectStart?: () => void
  onInspectEnd?: () => void
}) {
  return (
    <div
      className={`emp-card-slot is-${size} ${actions?.length ? 'has-actions' : ''}`}
      data-emp-card={card.id}
    >
      <EmpCardFace
        card={card}
        size={size}
        dimmed={dimmed}
        selected={selected || Boolean(actions?.length)}
        playable={playable}
        onClick={onClick}
        onInspectStart={actions?.length ? undefined : onInspectStart}
        onInspectEnd={onInspectEnd}
      />
      {actions && actions.length > 0 && (
        <div
          className="emp-card-actions"
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              className={`emp-btn emp-card-action-btn ${action.kind ?? ''}`}
              onPointerDown={(e) => {
                // Evita que el hold-inspect del padre se coma el gesto en móvil
                e.stopPropagation()
              }}
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                action.onClick()
              }}
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function EmpCardFace({
  card,
  size = 'compact',
  dimmed = false,
  selected = false,
  playable = false,
  onClick,
  onInspectStart,
  onInspectEnd,
}: {
  card: EmpCardDef
  size?: 'compact' | 'market' | 'hand' | 'zoom'
  dimmed?: boolean
  selected?: boolean
  playable?: boolean
  onClick?: () => void
  onInspectStart?: () => void
  onInspectEnd?: () => void
}) {
  const holdTimer = useRef(0)
  const suppressClick = useRef(false)
  const holdingInspect = useRef(false)
  const activePointer = useRef<number | null>(null)
  const watchingPress = useRef(false)
  const pressOrigin = useRef({ x: 0, y: 0 })
  const scrollMoved = useRef(false)
  const onInspectStartRef = useRef(onInspectStart)
  const onInspectEndRef = useRef(onInspectEnd)
  onInspectStartRef.current = onInspectStart
  onInspectEndRef.current = onInspectEnd
  const canInspect = Boolean(onInspectStart)
  const Tag = onClick || canInspect ? 'button' : 'div'

  const blockTouchMoveRef = useRef((e: TouchEvent) => {
    // Solo bloquea el scroll cuando ya estamos inspeccionando (hold activo).
    if (!holdingInspect.current) return
    e.preventDefault()
  })

  const onWindowPointerMoveRef = useRef((e: PointerEvent) => {
    if (activePointer.current !== e.pointerId) return
    if (holdingInspect.current || scrollMoved.current) return
    const dx = e.clientX - pressOrigin.current.x
    const dy = e.clientY - pressOrigin.current.y
    if (dx * dx + dy * dy < 64) return // ~8px: todavía es un toque
    // El usuario está haciendo scroll / arrastre: cancela el hold.
    scrollMoved.current = true
    window.clearTimeout(holdTimer.current)
    holdTimer.current = 0
  })

  const onWindowPointerUpRef = useRef((e: PointerEvent) => {
    if (activePointer.current !== e.pointerId) return
    finishPressRef.current()
  })

  const finishPressRef = useRef(() => {
    const wasInspecting = holdingInspect.current
    window.clearTimeout(holdTimer.current)
    holdTimer.current = 0
    if (watchingPress.current) {
      watchingPress.current = false
      window.removeEventListener('pointerup', onWindowPointerUpRef.current)
      window.removeEventListener('pointermove', onWindowPointerMoveRef.current)
      window.removeEventListener('touchmove', blockTouchMoveRef.current, true)
    }
    activePointer.current = null
    holdingInspect.current = false
    scrollMoved.current = false
    if (!wasInspecting) return
    onInspectEndRef.current?.()
    window.setTimeout(() => {
      suppressClick.current = false
    }, 350)
  })

  useEffect(() => () => finishPressRef.current(), [])

  function startHold(e: ReactPointerEvent) {
    if (!onInspectStartRef.current) return
    if (e.pointerType === 'mouse' && e.button !== 0) return

    finishPressRef.current()
    suppressClick.current = false
    holdingInspect.current = false
    scrollMoved.current = false
    activePointer.current = e.pointerId
    pressOrigin.current = { x: e.clientX, y: e.clientY }
    watchingPress.current = true
    window.addEventListener('pointerup', onWindowPointerUpRef.current)
    window.addEventListener('pointermove', onWindowPointerMoveRef.current)
    window.addEventListener('touchmove', blockTouchMoveRef.current, {
      capture: true,
      passive: false,
    })

    const pointerId = e.pointerId
    holdTimer.current = window.setTimeout(() => {
      if (activePointer.current !== pointerId || scrollMoved.current) return
      suppressClick.current = true
      holdingInspect.current = true
      onInspectStartRef.current?.()
    }, 420)
  }

  return (
    <Tag
      type={onClick || canInspect ? 'button' : undefined}
      className={`emp-card is-${size} kind-${card.kind} ${dimmed ? 'is-dimmed' : ''} ${selected ? 'is-selected' : ''} ${playable ? 'is-playable' : ''}`}
      onClick={() => {
        if (suppressClick.current) {
          suppressClick.current = false
          return
        }
        onClick?.()
      }}
      onPointerDown={startHold}
      onContextMenu={(e) => {
        if (!canInspect) return
        e.preventDefault()
      }}
      title={`${card.name}: ${card.text}`}
      aria-label={`${card.name}. ${card.text}`}
    >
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
  pendingPlayable,
  pendingSlotRef,
  onSelectPending,
  onInspectPendingStart,
  onInspectPendingEnd,
  onSelectPlayer,
}: {
  player: EmpPublicPlayer
  goal: number
  isMe?: boolean
  isTurn?: boolean
  selectable?: boolean
  selected?: boolean
  pendingPlayable?: boolean
  pendingSlotRef?: (el: HTMLDivElement | null) => void
  onSelectPending?: () => void
  onInspectPendingStart?: () => void
  onInspectPendingEnd?: () => void
  onSelectPlayer?: () => void
}) {
  // Siempre el estado del servidor (no ocultar con holds de animación)
  const pending = safeCard(player.pendingPackageId)
  const displayName = isMe ? (isTurn ? player.name : 'Tú') : player.name
  return (
    <section
      className={`emp-player-panel ${isMe ? 'is-me' : ''} ${isTurn ? 'is-turn' : ''} ${selected ? 'is-selected' : ''}`}
      data-emp-player={player.id}
    >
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
        <strong>{displayName}</strong>
        <span className="emp-coin-chip">
          {player.coins}/{goal}
          {player.wins > 0 ? ` · ${player.wins}★` : ''}
        </span>
      </div>
      <div
        className="emp-pending-slot"
        title="Paquete pendiente"
        ref={pendingSlotRef}
        data-emp-pending={player.id}
      >
        {pending ? (
          <EmpCardFace
            card={pending}
            size="compact"
            onClick={onSelectPending}
            onInspectStart={onInspectPendingStart}
            onInspectEnd={onInspectPendingEnd}
            playable={Boolean(pendingPlayable)}
          />
        ) : (
          <div className="emp-pending-empty" aria-label="Sin paquete pendiente" />
        )}
      </div>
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
  const [inspectCard, setInspectCard] = useState<EmpCardDef | null>(null)
  const [inspectHold, setInspectHold] = useState(false)
  const [targetPick, setTargetPick] = useState<TargetPick>(null)
  const [trimIds, setTrimIds] = useState<string[]>([])
  const [historyOpen, setHistoryOpen] = useState(false)
  const [discardOpen, setDiscardOpen] = useState(false)
  const [rulesOpen, setRulesOpen] = useState(false)
  const [cardsOpen, setCardsOpen] = useState(false)
  const [fly, setFly] = useState<EmpFlyFx | null>(null)
  const [revealFx, setRevealFx] = useState<EmpRevealFx | null>(null)
  const [flyingOut, setFlyingOut] = useState<Set<string>>(() => new Set())
  /** Cartas nuevas del mazo aún “en vuelo”: no pintarlas en la mano hasta que lleguen */
  const [handHide, setHandHide] = useState(0)
  /** Oculta del mercado (optimistic); NO reinserta cartas → evita mercado con 4 */
  const [hiddenMarketIds, setHiddenMarketIds] = useState<string[]>([])
  const reaction = useMiniReaction(socket)
  const historyReady = useRef(false)

  const handRef = useRef<HTMLDivElement | null>(null)
  const marketRef = useRef<HTMLDivElement | null>(null)
  const drawRef = useRef<HTMLDivElement | null>(null)
  const discardRef = useRef<HTMLButtonElement | null>(null)
  const pendingRefs = useRef<Map<string, HTMLDivElement | null>>(new Map())
  const lastHistSeq = useRef(0)
  const prevHandLen = useRef<number | null>(null)
  const flyTimers = useRef<number[]>([])
  const flyQueue = useRef<Array<() => void>>([])
  const flyBusy = useRef(false)

  function openInspect(card: EmpCardDef, opts?: { hold?: boolean }) {
    setCtx(null)
    setInspectCard(card)
    setInspectHold(Boolean(opts?.hold))
  }

  function closeInspect() {
    setInspectCard(null)
    setInspectHold(false)
  }

  function clearFlyTimers() {
    for (const t of flyTimers.current) globalThis.clearTimeout(t)
    flyTimers.current = []
  }

  function runNextFly() {
    if (flyBusy.current) return
    const next = flyQueue.current.shift()
    if (!next) return
    flyBusy.current = true
    try {
      next()
    } catch (err) {
      console.error('[empaquetados] fly task', err)
      flyBusy.current = false
      runNextFly()
    }
  }

  /** Carta grande en el centro con brillo (antes del vuelo al descarte / pendiente). */
  function enqueueReveal(src: string, opts?: { ms?: number; title?: string; actor?: string }) {
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const ms = reduceMotion ? 450 : (opts?.ms ?? EMP_REVEAL_MS)
    flyQueue.current.push(() => {
      let finished = false
      const done = () => {
        if (finished) return
        finished = true
        setRevealFx(null)
        flyBusy.current = false
        runNextFly()
      }
      try {
        closeInspect()
        const id = `emp-reveal-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
        setRevealFx({
          id,
          src,
          ...(opts?.title ? { title: opts.title } : {}),
          ...(opts?.actor ? { actor: opts.actor } : {}),
        })
        flyTimers.current.push(globalThis.setTimeout(done, ms))
        flyTimers.current.push(globalThis.setTimeout(done, ms + 900))
      } catch (err) {
        console.error('[empaquetados] enqueueReveal', err)
        done()
      }
    })
    runNextFly()
  }

  /** Vuelo estilo Uno: mide ya, escala origen→destino, portal fixed, siempre limpia. */
  function launchFly(
    src: string,
    fromEl: EmpFlyTarget,
    toEl: EmpFlyTarget,
    _sizeEl: EmpFlyTarget,
    ms: number,
    onDone?: () => void,
  ) {
    flyQueue.current.push(() => {
      let finished = false
      const done = () => {
        if (finished) return
        finished = true
        setFly(null)
        try {
          onDone?.()
        } finally {
          flyBusy.current = false
          runNextFly()
        }
      }
      try {
        const from = resolveEmpEl(fromEl)
        const to = resolveEmpEl(toEl)
        const path = empFlyBetween(from, to)
        const id = `emp-fly-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
        setFly({ id, src, ...path, ms })
        flyTimers.current.push(globalThis.setTimeout(done, ms + 40))
        // Watchdog: nunca dejar la carta flotando ni la cola trabada
        flyTimers.current.push(globalThis.setTimeout(done, ms + 900))
      } catch (err) {
        console.error('[empaquetados] launchFly', err)
        done()
      }
    })
    runNextFly()
  }

  function revealThenFly(
    src: string,
    fromEl: EmpFlyTarget,
    toEl: EmpFlyTarget,
    sizeEl: EmpFlyTarget,
    ms: number,
    onDone?: () => void,
    revealOpts?: { title?: string; actor?: string; ms?: number },
  ) {
    enqueueReveal(src, revealOpts)
    launchFly(src, fromEl, toEl, sizeEl, ms, onDone)
  }

  function setPendingRef(playerId: string, el: HTMLDivElement | null) {
    if (!el) {
      const cur = pendingRefs.current.get(playerId)
      if (cur && !cur.isConnected) pendingRefs.current.delete(playerId)
      return
    }
    // No pisar un slot visible con uno oculto (panel duplicado display:none)
    const prev = pendingRefs.current.get(playerId)
    if (prev?.isConnected) {
      const prevArea = prev.getBoundingClientRect().width * prev.getBoundingClientRect().height
      const nextArea = el.getBoundingClientRect().width * el.getBoundingClientRect().height
      if (prevArea >= 64 && nextArea < 64) return
    }
    pendingRefs.current.set(playerId, el)
  }

  function cardEl(cardId: string): Element | null {
    return document.querySelector(`[data-emp-card="${cardId}"]`)
  }

  useEffect(() => {
    const onUpdate = (next: MiniRoomSnapshot) => setRoom(next)
    socket.on('miniRoomUpdated', onUpdate)
    return () => {
      socket.off('miniRoomUpdated', onUpdate)
      clearFlyTimers()
      flyQueue.current = []
      flyBusy.current = false
    }
  }, [socket])

  useMiniResume(socket, room, setRoom, 'empaquetados', playerName)

  const emp = room?.empaquetados
  const turnKey = emp?.turnPlayerId ?? ''
  const myIdEarly = getStablePlayerId()

  useEffect(() => {
    setCtx(null)
    setInspectCard(null)
    setInspectHold(false)
    setTargetPick(null)
    setTrimIds([])
  }, [turnKey, emp?.phase])

  // Al entrar en descarte por Ruta Alternativa, centrar/avisar la mano
  useEffect(() => {
    if (emp?.phase !== 'awaiting_hand_trim') return
    setTrimIds([])
    setCtx(null)
    closeInspect()
  }, [emp?.phase, emp?.handTrim?.discardCount])

  // Precarga las 64 cartas (+ reverso) para que mano/modales no parpadeen al abrir
  useEffect(() => {
    const urls = new Set<string>([EMP_CARD_BACK, ...EMPAQUETADOS_CARDS.map((c) => c.image)])
    const loaders: HTMLImageElement[] = []
    for (const url of urls) {
      const img = new Image()
      img.decoding = 'async'
      img.src = url
      loaders.push(img)
    }
    return () => {
      for (const img of loaders) img.src = ''
    }
  }, [])

  // Nueva sala: reset animaciones
  useEffect(() => {
    historyReady.current = false
    lastHistSeq.current = 0
    setHiddenMarketIds([])
    setFlyingOut(new Set())
    setHandHide(0)
    setFly(null)
    setRevealFx(null)
    clearFlyTimers()
    flyQueue.current = []
    flyBusy.current = false
    prevHandLen.current = null
  }, [room?.roomId])

  // Rematch (historial reiniciado): no quedar con seq viejo ni ghosts
  useEffect(() => {
    if (!emp?.history.length) return
    const maxSeq = emp.history[emp.history.length - 1]!.seq
    if (lastHistSeq.current <= maxSeq) return
    lastHistSeq.current = maxSeq
    historyReady.current = true
    setHiddenMarketIds([])
    setFlyingOut(new Set())
    setHandHide(0)
    setFly(null)
    setRevealFx(null)
    prevHandLen.current = emp.myHand.length
  }, [emp?.history])

  // Deal / robo a la mano (como Uno): oculta las nuevas hasta que termine el vuelo
  useEffect(() => {
    if (!emp) return
    const len = emp.myHand.length
    const prev = prevHandLen.current
    if (prev == null) {
      prevHandLen.current = len
      return
    }
    prevHandLen.current = len
    if (len < prev) {
      setHandHide(0)
      return
    }
    if (len <= prev) return
    const gained = len - prev
    // En Ruta Alternativa hay que ver/ descartar de inmediato
    if (emp.phase === 'awaiting_hand_trim') {
      setHandHide(0)
      return
    }
    setHandHide(gained)
    const flyMs = gained >= 3 ? 240 : 280
    for (let i = 0; i < gained; i++) {
      launchFly(
        EMP_CARD_BACK,
        () => drawRef.current,
        () => handRef.current,
        () => drawRef.current ?? handRef.current,
        flyMs,
        () => setHandHide((h) => Math.max(0, h - 1)),
      )
    }
  }, [emp?.myHand.length, emp?.phase])

  // Si el servidor ya quitó la carta, no dejarla “atrapada” fuera de la mano
  useEffect(() => {
    if (!emp) return
    const hand = new Set(emp.myHand)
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
  }, [emp?.myHand])

  // Quitar ocultos cuando el servidor ya no los tiene
  useEffect(() => {
    if (!emp) return
    const market = new Set(emp.packageMarketIds)
    setHiddenMarketIds((prev) => {
      if (!prev.length) return prev
      const next = prev.filter((id) => market.has(id))
      return next.length === prev.length ? prev : next
    })
  }, [emp?.packageMarketIds])

  // Historial rival: como máximo UNA animación por update (evita colapsar la UI)
  useEffect(() => {
    if (!emp) return
    const hist = emp.history
    if (!hist.length) {
      lastHistSeq.current = 0
      historyReady.current = true
      return
    }
    if (!historyReady.current) {
      lastHistSeq.current = hist[hist.length - 1]!.seq
      historyReady.current = true
      return
    }
    const fresh = hist.filter((h) => h.seq > lastHistSeq.current)
    if (!fresh.length) return
    lastHistSeq.current = hist[hist.length - 1]!.seq
    const me = myIdEarly

    // Encadenar TODAS las animaciones del lote (cola), para que el rival
    // también vea Exprés / Extravío / Protección / Reacción, no solo el último evento.
    for (const pick of fresh) {
      if (!pick.cardId || !pick.actorId) continue

      // Ya se animó en local (optimistic): no repetir para el actor
      const selfOptimistic =
        pick.actorId === me &&
        (pick.action === 'take_package' ||
          pick.action === 'event_market_take' ||
          pick.action === 'protect' ||
          pick.action === 'quick_reaction' ||
          PLAY_ACTIONS.has(pick.action))
      if (selfOptimistic) continue

      const card = safeCard(pick.cardId)
      const src = card?.image
      if (!src) continue
      const actorName =
        emp.players.find((p) => p.id === pick.actorId)?.name?.trim() ||
        (pick.actorId === me ? 'Tú' : 'Alguien')
      const multiSeat = (emp.seatOrder?.length ?? emp.players.length) >= 3
      const isDeliver =
        pick.action === 'deliver' || pick.action === 'express_delivered'
      const revealTitle = isDeliver ? `¡Entrega de ${actorName}!` : card?.name
      /** En 3–4 jugadores, quién activó (entregas ya llevan el nombre en el título) */
      const revealActor = !isDeliver && multiSeat ? actorName : undefined
      const fromPlayer =
        pendingSlotEl(pick.actorId, pendingRefs.current.get(pick.actorId) ?? null) ??
        document.querySelector(`[data-emp-player="${cssAttrEscape(pick.actorId)}"]`)

      try {
        if (pick.action === 'take_package' || pick.action === 'event_market_take') {
          launchFly(
            src,
            marketRef.current,
            pendingSlotEl(pick.actorId, pendingRefs.current.get(pick.actorId) ?? null),
            null,
            320,
          )
          continue
        }
        if (pick.action === 'robbery_resolved' && pick.targetIds?.[0]) {
          const victim = pick.targetIds[0]
          launchFly(
            src,
            pendingSlotEl(victim, pendingRefs.current.get(victim) ?? null),
            pendingSlotEl(pick.actorId, pendingRefs.current.get(pick.actorId) ?? null),
            null,
            340,
          )
          continue
        }
        if (pick.action === 'loss_resolved' && pick.targetIds?.[0]) {
          launchFly(
            src,
            pendingSlotEl(pick.targetIds[0], pendingRefs.current.get(pick.targetIds[0]) ?? null),
            discardRef.current,
            null,
            300,
          )
          continue
        }
        if (isDeliver) {
          revealThenFly(
            src,
            pick.action === 'deliver'
              ? pendingSlotEl(pick.actorId, pendingRefs.current.get(pick.actorId) ?? null)
              : marketRef.current,
            discardRef.current,
            null,
            300,
            undefined,
            { title: revealTitle },
          )
          continue
        }
        if (
          pick.action === 'protect' ||
          pick.action === 'quick_reaction' ||
          PLAY_ACTIONS.has(pick.action)
        ) {
          revealThenFly(
            src,
            fromPlayer,
            discardRef.current,
            null,
            280,
            undefined,
            { title: revealTitle, ...(revealActor ? { actor: revealActor } : {}) },
          )
        }
      } catch (err) {
        console.error('[empaquetados] history fly', err)
      }
    }
  }, [emp?.history, myIdEarly])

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
      <div className="empaquetados mini-game">
        <MiniToolbar
          roomId={room.roomId}
          localPlayerId={myId}
          players={room.players}
          onMenu={onBack}
          center="Cargando…"
          waitingRejoin={Boolean(room.waitingRejoin)}
        />
      </div>
    )
  }

  const game = emp
  const mePublic = game.players.find((p) => p.id === myId) ?? null
  const turnPlayer = game.players.find((p) => p.id === game.turnPlayerId) ?? null
  const winner = game.players.find((p) => p.id === game.winnerId) ?? null
  const marketTake = game.marketTake
  const mustTakeMarket = Boolean(marketTake?.canTake)
  const myTurn =
    (game.turnPlayerId === myId && game.phase === 'playing') || mustTakeMarket
  const finished = game.phase === 'finished'
  const iWon = finished && game.winnerId === myId
  // NUNCA llamar esto `window`: tapa el window del navegador y rompe setTimeout (pantalla azul)
  const respWin = game.responseWindow
  const canRespond = Boolean(respWin?.canRespond)
  const topDiscardId =
    game.resolvingActionIds[game.resolvingActionIds.length - 1] ??
    game.actionDiscardIds[game.actionDiscardIds.length - 1] ??
    game.packageDiscardIds[game.packageDiscardIds.length - 1] ??
    null
  const topDiscard = safeCard(topDiscardId)
  const discardCount =
    game.actionDiscardIds.length + game.packageDiscardIds.length + game.resolvingActionIds.length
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
            : game.phase === 'awaiting_market_take'
              ? mustTakeMarket
                ? 'Toma un paquete del mercado'
                : `Esperando a ${turnPlayer?.name ?? 'otro'}…`
              : myTurn
                ? 'Tu turno'
                : `Turno de ${turnPlayer?.name ?? 'otro'}`

  let hint = 'Toca un paquete del mercado o una carta de tu mano.'
  if (finished) hint = iWon ? 'Llegaste a 12 monedas.' : `${winner?.name ?? 'Otro'} alcanzó 12 monedas.`
  else if (paused) hint = 'Esperando reconexión…'
  else if (canRespond && respWin?.kind === 'protection')
    hint = 'Te atacan: toca una Protección de tu mano, o deja pasar.'
  else if (canRespond && respWin?.kind === 'quick_reaction')
    hint = 'Exprés en curso: toca una Reacción Rápida de tu mano, o deja pasar.'
  else if (trim?.canTrim)
    hint = `Elige ${trim.discardCount} carta${trim.discardCount === 1 ? '' : 's'} para descartar.`
  else if (mustTakeMarket) hint = 'El evento te obliga a tomar 1 paquete del mercado.'
  else if (targetPick?.kind === 'attack') hint = 'Toca el paquete pendiente del rival.'
  else if (targetPick?.kind === 'market_one') hint = 'Elige qué paquete del mercado sustituir.'
  else if (targetPick?.kind === 'express') hint = 'Toca un paquete del mercado.'
  else if (targetPick?.kind === 'swap_two')
    hint = targetPick.firstId ? 'Elige el segundo jugador.' : 'Elige el primer jugador del intercambio.'
  else if (!myTurn) hint = `Esperando a ${turnPlayer?.name ?? 'otro'}…`
  else if (game.robberyLocked) hint = 'Huelga General: nadie puede jugar Robo.'

  function clearUi() {
    setCtx(null)
    closeInspect()
    setTargetPick(null)
  }

  function playCard(
    cardId: string,
    opts?: { targetPlayerId?: string; targetPlayerIds?: string[]; targetPackageId?: string },
  ) {
    const played = safeCard(cardId)
    const src = played?.image ?? cardDef(cardId).image
    const revealActor =
      game.seatOrder.length >= 3 ? mePublic?.name?.trim() || 'Tú' : undefined
    setFlyingOut((prev) => new Set(prev).add(cardId))
    revealThenFly(
      src,
      () => cardEl(cardId) ?? handRef.current,
      () => discardRef.current,
      () => cardEl(cardId) ?? handRef.current ?? discardRef.current,
      300,
      () => {
        setFlyingOut((prev) => {
          const next = new Set(prev)
          next.delete(cardId)
          return next
        })
      },
      { title: played?.name, ...(revealActor ? { actor: revealActor } : {}) },
    )
    socket.emit('empaquetadosPlay', { cardId, ...opts })
    clearUi()
  }

  function beginPlayFromHand(cardId: string) {
    const def = cardDef(cardId)
    if (def.kind === 'robbery' || def.kind === 'loss') {
      const rivals = game.opponents.filter((o) => o.pendingPackageId)
      if (rivals.length === 1) {
        playCard(cardId, { targetPlayerId: rivals[0]!.id })
        return
      }
      setTargetPick({ kind: 'attack', cardId })
      setCtx(null)
      return
    }
    if (def.kind === 'express') {
      if (game.packageMarketIds.length === 1) {
        playCard(cardId, { targetPackageId: game.packageMarketIds[0] })
        return
      }
      setTargetPick({ kind: 'express', cardId })
      setCtx(null)
      return
    }
    if (def.effectId === 'change_market_one') {
      if (game.packageMarketIds.length === 1) {
        playCard(cardId, { targetPackageId: game.packageMarketIds[0] })
        return
      }
      setTargetPick({ kind: 'market_one', cardId })
      setCtx(null)
      return
    }
    if (def.effectId === 'swap_two_pending') {
      if (game.seatOrder.length === 2) {
        playCard(cardId, { targetPlayerIds: [...game.seatOrder] })
        return
      }
      setTargetPick({ kind: 'swap_two', cardId })
      setCtx(null)
      return
    }
    playCard(cardId)
  }

  function respondWithCard(cardId: string) {
    if (!respWin?.canRespond) return
    if (!respWin.usableCardIds.includes(cardId)) return
    // Primero servidor; la animación no puede impedir la respuesta
    socket.emit('empaquetadosRespond', {
      windowId: respWin.id,
      response: 'use',
      cardId,
    })
    const played = safeCard(cardId)
    const src = played?.image
    if (!src) return
    const revealActor =
      game.seatOrder.length >= 3 ? mePublic?.name?.trim() || 'Tú' : undefined
    setFlyingOut((prev) => new Set(prev).add(cardId))
    revealThenFly(
      src,
      () => cardEl(cardId) ?? handRef.current,
      () => discardRef.current,
      () => cardEl(cardId) ?? handRef.current,
      280,
      () => {
        setFlyingOut((prev) => {
          const next = new Set(prev)
          next.delete(cardId)
          return next
        })
      },
      { title: played?.name, ...(revealActor ? { actor: revealActor } : {}) },
    )
  }

  function onHandTap(cardId: string) {
    if (trim?.canTrim) {
      setTrimIds((prev) =>
        prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId],
      )
      return
    }
    if (canRespond && respWin) {
      respondWithCard(cardId)
      return
    }
    const canAct =
      myTurn && !paused && (playable.has(cardId) || game.canChangeCard)
    if (!canAct) return
    if (ctx?.type === 'hand' && ctx.cardId === cardId) {
      clearUi()
      return
    }
    closeInspect()
    setCtx({ type: 'hand', cardId })
  }

  function onMarketTap(packageId: string) {
    if (targetPick?.kind === 'express' || targetPick?.kind === 'market_one') {
      playCard(targetPick.cardId, { targetPackageId: packageId })
      return
    }
    if (!(myTurn && game.canTakePackage && !paused)) return
    if (ctx?.type === 'market' && ctx.packageId === packageId) {
      clearUi()
      return
    }
    closeInspect()
    setCtx({ type: 'market', packageId })
  }

  function onPendingTap(playerId: string, packageId: string) {
    if (targetPick?.kind !== 'attack') return
    playCard(targetPick.cardId, { targetPlayerId: playerId, targetPackageId: packageId })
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

  function confirmTrim() {
    if (!trim?.canTrim) return
    if (trimIds.length !== trim.discardCount) return
    socket.emit('empaquetadosTrimHand', { cardIds: trimIds })
    setTrimIds([])
  }

  const flyPortal =
    fly &&
    createPortal(
      <img
        key={fly.id}
        className="emp-fly"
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
    )

  const revealPortal =
    revealFx &&
    createPortal(
      <div className="emp-reveal-backdrop" aria-live="polite">
        <div
          className="emp-reveal"
          role="status"
          aria-label={
            revealFx.actor && revealFx.title
              ? `${revealFx.actor} activó ${revealFx.title}`
              : (revealFx.title ?? 'Carta jugada')
          }
        >
          {revealFx.actor ? (
            <p className="emp-reveal-actor">
              <span className="emp-reveal-actor-label">Activó</span> {revealFx.actor}
            </p>
          ) : null}
          {revealFx.title ? <p className="emp-reveal-title">{revealFx.title}</p> : null}
          <img className="emp-reveal-card" src={revealFx.src} alt="" draggable={false} />
        </div>
      </div>,
      document.body,
    )

  return (
    <div className="empaquetados mini-game">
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

      <EmpBoardGuard
        onReset={() => {
          setFly(null)
          setRevealFx(null)
          setFlyingOut(new Set())
          setHandHide(0)
          setHiddenMarketIds([])
          clearFlyTimers()
          flyQueue.current = []
          flyBusy.current = false
        }}
      >
      <div className="emp-board">
        <div className="emp-react-stage" aria-hidden={!reaction}>
          <MiniReactFloat reaction={reaction} />
        </div>

        <div className="emp-players-bar">
          <div className={`emp-rivals count-${game.opponents.length}`}>
            {game.opponents.map((op) => (
              <PlayerPanel
                key={op.id}
                player={op}
                goal={game.goal}
                isTurn={game.turnPlayerId === op.id}
                selectable={targetPick?.kind === 'swap_two'}
                selected={targetPick?.kind === 'swap_two' && targetPick.firstId === op.id}
                onSelectPlayer={targetPick?.kind === 'swap_two' ? () => onPlayerPick(op.id) : undefined}
                pendingPlayable={targetPick?.kind === 'attack' && Boolean(op.pendingPackageId)}
                pendingSlotRef={(el) => setPendingRef(op.id, el)}
                onSelectPending={
                  op.pendingPackageId ? () => onPendingTap(op.id, op.pendingPackageId!) : undefined
                }
                onInspectPendingStart={
                  op.pendingPackageId
                    ? () => {
                        const c = safeCard(op.pendingPackageId)
                        if (c) openInspect(c, { hold: true })
                      }
                    : undefined
                }
                onInspectPendingEnd={op.pendingPackageId ? closeInspect : undefined}
              />
            ))}
          </div>
          {mePublic && (
            <PlayerPanel
              player={mePublic}
              goal={game.goal}
              isMe
              isTurn={game.turnPlayerId === myId}
              selectable={targetPick?.kind === 'swap_two'}
              selected={targetPick?.kind === 'swap_two' && targetPick.firstId === myId}
              onSelectPlayer={targetPick?.kind === 'swap_two' ? () => onPlayerPick(myId) : undefined}
              pendingPlayable={
                targetPick?.kind === 'attack' && Boolean(mePublic.pendingPackageId)
              }
              pendingSlotRef={(el) => setPendingRef(myId, el)}
              onSelectPending={
                mePublic.pendingPackageId
                  ? () => onPendingTap(myId, mePublic.pendingPackageId!)
                  : undefined
              }
              onInspectPendingStart={
                mePublic.pendingPackageId
                  ? () => {
                      const c = safeCard(mePublic.pendingPackageId)
                      if (c) openInspect(c, { hold: true })
                    }
                  : undefined
              }
              onInspectPendingEnd={mePublic.pendingPackageId ? closeInspect : undefined}
            />
          )}
        </div>

        <section className="emp-market-zone emp-framed" aria-label="Mercado de paquetes">
          <h2 className="emp-market-title">Mercado de Paquetes</h2>
          <div className="emp-market-stage">
            <div className="emp-deck-stack" title="Mazo de acciones" ref={drawRef}>
              <img
                className="emp-deck-art actions"
                src="/assets/empaquetados/carta-reverso.png"
                alt=""
                draggable={false}
              />
              <span>Mazo ({game.actionDrawCount})</span>
            </div>
            <div className="emp-market-row" ref={marketRef}>
              {game.packageMarketIds
                .filter((id) => !hiddenMarketIds.includes(id))
                .map((id) => {
                const card = safeCard(id)
                if (!card) return null
                const targeting =
                  targetPick?.kind === 'express' || targetPick?.kind === 'market_one'
                const selected = ctx?.type === 'market' && ctx.packageId === id
                const marketActions: EmpCardAction[] | null =
                  selected && myTurn && game.canTakePackage
                    ? [
                        {
                          label: mustTakeMarket ? 'Tomar' : 'Recoger',
                          kind: 'confirm',
                          onClick: () => {
                            const fromEl = cardEl(id) ?? marketRef.current
                            // Primero el servidor: la animación nunca debe bloquear la jugada
                            socket.emit('empaquetadosTakePackage', { packageId: id })
                            clearUi()
                            // Ocultar del mercado (no reinsertar como 4ª carta)
                            setHiddenMarketIds((g) => (g.includes(id) ? g : [...g, id]))
                            const clear = () => {
                              setHiddenMarketIds((g) => g.filter((x) => x !== id))
                            }
                            launchFly(
                              card.image,
                              fromEl,
                              () => pendingSlotEl(myId, pendingRefs.current.get(myId) ?? null),
                              fromEl,
                              320,
                              clear,
                            )
                            flyTimers.current.push(globalThis.setTimeout(clear, 900))
                          },
                        },
                        ...(mustTakeMarket
                          ? []
                          : [{ label: 'Cancelar', kind: 'cancel' as const, onClick: clearUi }]),
                      ]
                    : null
                return (
                  <EmpCardSlot
                    key={id}
                    card={card}
                    size="market"
                    playable={Boolean(myTurn && game.canTakePackage) || targeting}
                    selected={selected}
                    actions={marketActions}
                    onClick={() => onMarketTap(id)}
                    onInspectStart={() => openInspect(card, { hold: true })}
                    onInspectEnd={closeInspect}
                  />
                )
              })}
              {game.packageMarketIds.filter((id) => !hiddenMarketIds.includes(id)).length === 0 && (
                <div className="emp-pending-empty emp-market-empty">Mercado vacío</div>
              )}
            </div>
            <button
              type="button"
              className="emp-deck-stack emp-discard-btn"
              title={topDiscard ? `Descarte: ${topDiscard.name}` : 'Ver descartes'}
              ref={discardRef}
              onClick={() => setDiscardOpen(true)}
            >
              <img
                className={`emp-deck-art discard ${topDiscard ? 'is-card' : 'is-empty'}`}
                src={topDiscard ? topDiscard.image : '/assets/empaquetados/icon-descarte.png'}
                alt={topDiscard ? topDiscard.name : 'Descarte vacío'}
                draggable={false}
              />
              <span>Descarte ({discardCount})</span>
            </button>
          </div>
        </section>

        <div className="emp-bottom">
          <section
            className={`emp-hand-zone emp-framed ${trim?.canTrim ? 'is-trimming' : ''}`}
            aria-label={`Tu mano (${game.myHand.length}/${EMP_HAND_SIZE})`}
          >
            <div className="emp-hand-head">
              <h2>
                Tu Mano ({game.myHand.length}/{EMP_HAND_SIZE})
              </h2>
              <p className="emp-hint">{hint}</p>
            </div>
            <div className="emp-hand" ref={handRef}>
              {(() => {
                const handIds = game.myHand.filter((id) => !flyingOut.has(id))
                const visibleIds =
                  handHide > 0
                    ? handIds.slice(0, Math.max(0, handIds.length - handHide))
                    : handIds
                return visibleIds
              })().map((id) => {
                const card = safeCard(id)
                if (!card) return null
                const ctxSelected = ctx?.type === 'hand' && ctx.cardId === id
                const selected = ctxSelected || trimIds.includes(id)
                const canPlay =
                  (myTurn && playable.has(id) && handHide === 0) ||
                  (canRespond && Boolean(respWin?.usableCardIds.includes(id))) ||
                  Boolean(trim?.canTrim)
                const handActions: EmpCardAction[] | null =
                  ctxSelected && !trim?.canTrim
                  ? [
                      ...(myTurn && playable.has(id) && !paused
                        ? [
                            {
                              label: 'Jugar',
                              kind: 'confirm' as const,
                              onClick: () => beginPlayFromHand(id),
                            },
                          ]
                        : []),
                      ...(myTurn && game.canChangeCard
                        ? [
                            {
                              label: 'Cambiar',
                              kind: 'secondary' as const,
                              onClick: () => {
                                const revealActor =
                                  game.seatOrder.length >= 3
                                    ? mePublic?.name?.trim() || 'Tú'
                                    : undefined
                                setFlyingOut((prev) => new Set(prev).add(id))
                                revealThenFly(
                                  card.image,
                                  () => cardEl(id) ?? handRef.current,
                                  () => discardRef.current,
                                  () => cardEl(id) ?? handRef.current,
                                  280,
                                  () => {
                                    setFlyingOut((prev) => {
                                      const next = new Set(prev)
                                      next.delete(id)
                                      return next
                                    })
                                  },
                                  {
                                    title: card.name,
                                    ...(revealActor ? { actor: revealActor } : {}),
                                  },
                                )
                                socket.emit('empaquetadosChange', { cardId: id })
                                clearUi()
                              },
                            },
                          ]
                        : []),
                      { label: 'Cancelar', kind: 'cancel' as const, onClick: clearUi },
                    ]
                  : null
                return (
                  <EmpCardSlot
                    key={id}
                    card={card}
                    size="hand"
                    selected={selected}
                    playable={canPlay}
                    dimmed={
                      trim?.canTrim
                        ? !trimIds.includes(id) && trimIds.length >= trim.discardCount
                        : myTurn && !playable.has(id) && !canRespond
                    }
                    actions={handActions}
                    onClick={() => onHandTap(id)}
                    onInspectStart={
                      canRespond || trim?.canTrim
                        ? undefined
                        : () => openInspect(card, { hold: true })
                    }
                    onInspectEnd={
                      canRespond || trim?.canTrim ? undefined : closeInspect
                    }
                  />
                )
              })}
            </div>
          </section>

          <div className="emp-pass-col">
            {trim?.canTrim ? (
              <button
                type="button"
                className="emp-btn primary"
                disabled={trimIds.length !== trim.discardCount}
                onClick={confirmTrim}
              >
                Descartar ({trimIds.length}/{trim.discardCount})
              </button>
            ) : canRespond && respWin ? (
              <button
                type="button"
                className="emp-btn"
                onClick={() =>
                  socket.emit('empaquetadosRespond', {
                    windowId: respWin.id,
                    response: 'pass',
                  })
                }
              >
                Dejar pasar
              </button>
            ) : (
              <>
                {targetPick ? (
                  <button type="button" className="emp-btn" onClick={clearUi}>
                    Cancelar
                  </button>
                ) : (
                  myTurn &&
                  game.canPass && (
                    <button
                      type="button"
                      className="emp-btn primary"
                      disabled={paused}
                      onClick={() => setCtx({ type: 'pass' })}
                    >
                      Pasar turno
                    </button>
                  )
                )}
              </>
            )}
          </div>
        </div>

        {respWin && !canRespond && (
          <div className="emp-wait-banner" role="status">
            Esperando respuesta de{' '}
            {game.players.find((p) => p.id === respWin.respondingPlayerId)?.name ?? 'otro'}…
          </div>
        )}
      </div>

      {ctx?.type === 'pass' && (
        <div className="emp-modal-backdrop" onClick={clearUi}>
          <div className="emp-modal" onClick={(e) => e.stopPropagation()}>
            <h3>¿Pasar turno?</h3>
            <p>No jugarás carta ni recogerás paquete en este turno.</p>
            <div className="emp-modal-actions">
              <button
                type="button"
                className="emp-btn confirm"
                onClick={() => {
                  socket.emit('empaquetadosPass')
                  clearUi()
                }}
              >
                Confirmar
              </button>
              <button type="button" className="emp-btn cancel" onClick={clearUi}>
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {inspectCard && (
        <div
          className={`emp-inspect-backdrop ${inspectHold ? 'is-hold' : ''}`}
          onClick={inspectHold ? undefined : closeInspect}
        >
          <div className="emp-inspect" role="dialog" aria-label={inspectCard.name}>
            <EmpCardFace card={inspectCard} size="zoom" />
          </div>
        </div>
      )}

      {finished && (
        <div className="emp-modal-backdrop">
          <div className="emp-modal">
            <h2>{iWon ? '¡Empaquetaste la victoria!' : `${winner?.name ?? 'Alguien'} gana`}</h2>
            <ul className="emp-scoreboard">
              {game.players.map((p) => (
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
              {[...game.history].reverse().map((h) => (
                <li key={h.seq}>
                  <span>T{h.turn}</span> {h.result}
                </li>
              ))}
            </ol>
            <button type="button" className="emp-btn" onClick={() => setHistoryOpen(false)}>
              Cerrar
            </button>
          </div>
        </div>
      )}

      {discardOpen && (
        <div className="emp-modal-backdrop" onClick={() => setDiscardOpen(false)}>
          <div
            className="emp-modal emp-wide emp-catalog-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <h3>
              Descartes ({game.actionDiscardIds.length + game.packageDiscardIds.length})
            </h3>
            <p className="emp-catalog-hint">Mantén pulsada una carta para verla grande</p>
            {game.actionDiscardIds.length + game.packageDiscardIds.length === 0 ? (
              <p className="emp-hint">Aún no hay cartas en el descarte.</p>
            ) : (
              <div className="emp-catalog">
                {[...game.packageDiscardIds, ...game.actionDiscardIds].map((id, i) => {
                  const card = safeCard(id)
                  if (!card) return null
                  return (
                    <div key={`${id}-${i}`} className="emp-catalog-card" title={card.name}>
                      <EmpCardFace
                        card={card}
                        size="compact"
                        onInspectStart={() => openInspect(card, { hold: true })}
                        onInspectEnd={closeInspect}
                      />
                    </div>
                  )
                })}
              </div>
            )}
            <button type="button" className="emp-btn" onClick={() => setDiscardOpen(false)}>
              Cerrar
            </button>
          </div>
        </div>
      )}

      {rulesOpen && (
        <div className="emp-modal-backdrop" onClick={() => setRulesOpen(false)}>
          <div
            className="emp-modal emp-wide emp-rules-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <h3>Cómo se juega</h3>
            <div className="emp-rules">
              <section className="emp-rules-block">
                <h4>Objetivo</h4>
                <p>
                  Sé el primero en llegar a <strong>{EMP_GOAL_COINS} monedas</strong>. Solo sumas
                  monedas cuando <strong>entregas</strong> un paquete.
                </p>
              </section>

              <section className="emp-rules-block">
                <h4>La idea</h4>
                <p>
                  En el centro hay un <strong>mercado</strong> con 3 paquetes. En tu turno puedes
                  recoger uno y dejarlo en tu zona como <strong>pendiente</strong>.
                </p>
                <p>
                  Al <strong>empezar tu siguiente turno</strong>, ese paquete se entrega solo y
                  ganas sus monedas… si nadie te lo robó o extravió antes.
                </p>
              </section>

              <section className="emp-rules-block">
                <h4>En tu turno (elige una)</h4>
                <ul>
                  <li>
                    <strong>Recoger</strong> un paquete del mercado (si no tienes pendiente).
                  </li>
                  <li>
                    <strong>Jugar una carta</strong> de tu mano: Robo, Extravío, Entrega Exprés o
                    Evento.
                  </li>
                  <li>
                    <strong>Cambiar</strong> una carta que no te sirva, o <strong>pasar</strong>.
                  </li>
                </ul>
                <p className="emp-rules-note">
                  Al terminar el turno vuelves a tener hasta 3 cartas en la mano.
                </p>
              </section>

              <section className="emp-rules-block">
                <h4>Cartas útiles</h4>
                <ul>
                  <li>
                    <strong>Robo</strong>: te quedas con el pendiente de un rival.
                  </li>
                  <li>
                    <strong>Extravío</strong>: tiras a la basura el pendiente de un rival.
                  </li>
                  <li>
                    <strong>Entrega Exprés</strong>: entregas ya un paquete del mercado y cobras al
                    instante.
                  </li>
                  <li>
                    <strong>Evento</strong>: cada una hace algo distinto (mira el texto).
                  </li>
                </ul>
              </section>

              <section className="emp-rules-block">
                <h4>Cómo defenderte</h4>
                <ul>
                  <li>
                    Si te atacan con Robo o Extravío, usa <strong>Protección</strong> para
                    cancelarlo.
                  </li>
                  <li>
                    Si un rival juega Entrega Exprés, usa <strong>Reacción Rápida</strong> para
                    frenarla: el paquete le queda pendiente y no cobra todavía.
                  </li>
                </ul>
                <p className="emp-rules-note">
                  Protección y Reacción se usan solo cuando te toca responder, no en tu turno
                  normal.
                </p>
              </section>

              <section className="emp-rules-block">
                <h4>Consejo rápido</h4>
                <p>
                  Recoge paquetes buenos, protégelos hasta tu próximo turno y usa Robo/Extravío
                  para frenar a quien esté cerca de ganar.
                </p>
              </section>
            </div>
            <button type="button" className="emp-btn" onClick={() => setRulesOpen(false)}>
              Cerrar
            </button>
          </div>
        </div>
      )}

      {cardsOpen && (
        <div className="emp-modal-backdrop" onClick={() => setCardsOpen(false)}>
          <div
            className="emp-modal emp-wide emp-catalog-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <h3>Cartas ({EMPAQUETADOS_CARDS.length})</h3>
            <p className="emp-catalog-hint">Mantén pulsada una carta para verla grande</p>
            <div className="emp-catalog">
              {EMPAQUETADOS_CARDS.map((c) => (
                <div key={c.id} className="emp-catalog-card" title={c.name}>
                  <EmpCardFace
                    card={c}
                    size="compact"
                    onInspectStart={() => openInspect(c, { hold: true })}
                    onInspectEnd={closeInspect}
                  />
                </div>
              ))}
            </div>
            <button type="button" className="emp-btn" onClick={() => setCardsOpen(false)}>
              Cerrar
            </button>
          </div>
        </div>
      )}

      </EmpBoardGuard>

      {revealPortal}
      {flyPortal}

      <MiniReactDock socket={socket} />
    </div>
  )
}
