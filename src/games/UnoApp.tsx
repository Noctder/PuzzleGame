import { Fragment, useEffect, useRef, useState, type CSSProperties } from 'react'
import { WaitingRoom } from '../components/WaitingRoom'
import type { AppSocket } from '../socket'
import {
  canPlayUnoCard,
  colorLabel,
  DEFAULT_UNO_RULES,
  needsColorChoice,
  sameInsaneGroup,
  spriteUrl,
  type UnoCard,
  type UnoColor,
  type UnoHouseRules,
} from './unoLogic'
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

const COLORS: UnoColor[] = ['R', 'B', 'G', 'Y']

type FlyFx = {
  id: string
  src: string
  from: { x: number; y: number; w: number; h: number }
  to: { x: number; y: number; w: number; h: number }
  ms: number
}

type PlayShot = {
  id: string
  src: string
  from: { x: number; y: number; w: number; h: number }
  card: UnoCard
}

function playableIds(
  hand: UnoCard[],
  top: UnoCard | null,
  currentColor: UnoColor,
  pendingDraw: number,
): Set<string> {
  const set = new Set<string>()
  if (!top) return set
  for (const c of hand) {
    if (canPlayUnoCard(c, top, currentColor, pendingDraw)) set.add(c.id)
  }
  return set
}

type Box = { x: number; y: number; w: number; h: number }

function rectCenter(el: Element | null): Box {
  if (!el) return { x: 0, y: 0, w: 64, h: 96 }
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }
}

/** Tamaño de carta (2:3). Evita usar contenedores anchos (mano/rival) como tamaño del fly. */
function cardSize(sizeEl: Element | null): { w: number; h: number } {
  const s = rectCenter(sizeEl)
  if (s.w >= 24 && s.h >= 36 && s.w / s.h <= 1.15) return { w: s.w, h: s.h }
  const h = s.h >= 36 && s.h / (s.w || 1) >= 1.2 ? s.h : 96
  return { w: h * (2 / 3), h }
}

function flyBetween(fromEl: Element | null, toEl: Element | null, sizeEl: Element | null) {
  const size = cardSize(sizeEl)
  const from = rectCenter(fromEl)
  const to = rectCenter(toEl)
  return {
    from: { x: from.x, y: from.y, w: size.w, h: size.h },
    to: { x: to.x, y: to.y, w: size.w, h: size.h },
  }
}

function parseComboCount(lastAction: string | null | undefined): number {
  if (!lastAction) return 0
  const m = lastAction.match(/Combo.*?×\s*(\d+)/i)
  return m ? Number(m[1]) || 0 : 0
}

/** Imagen de carta con placeholder de carga (evita hueco vacío en móvil). */
function UnoCardImg({
  sprite,
  alt = '',
  className = '',
}: {
  sprite: string
  alt?: string
  className?: string
}) {
  const src = spriteUrl(sprite)
  const [ready, setReady] = useState(() => {
    if (typeof window === 'undefined') return false
    const probe = new Image()
    probe.src = src
    return probe.complete && probe.naturalWidth > 0
  })

  useEffect(() => {
    let alive = true
    const probe = new Image()
    const mark = () => {
      if (alive) setReady(true)
    }
    if (probe.complete && probe.naturalWidth > 0) {
      setReady(true)
      return () => {
        alive = false
      }
    }
    setReady(false)
    probe.onload = mark
    probe.onerror = mark
    probe.src = src
    return () => {
      alive = false
      probe.onload = null
      probe.onerror = null
    }
  }, [src])

  return (
    <span className={`uno-card-face ${ready ? 'is-ready' : 'is-loading'} ${className}`.trim()}>
      {!ready && <span className="uno-card-spinner" aria-hidden />}
      <img
        src={src}
        alt={alt}
        draggable={false}
        className={ready ? '' : 'is-pending'}
        onLoad={() => setReady(true)}
      />
    </span>
  )
}

export function UnoApp({ socket, connected, onBack, initialRoom, initialPlayerName }: Props) {
  const [room, setRoom] = useState<MiniRoomSnapshot | null>(initialRoom ?? null)
  const [playerName, setPlayerName] = useState(
    () => initialPlayerName || localStorage.getItem('puzzle-name') || '',
  )
  const [pendingWild, setPendingWild] = useState<UnoCard | null>(null)
  /** Intercambio: null = eligiendo modo; 'hands' | 'color' = ya decidido */
  const [pendingSwapMode, setPendingSwapMode] = useState<'hands' | 'color' | null>(null)
  /** Rival elegido para ⇄ (solo con 3+ jugadores y modo manos) */
  const [pendingSwapTarget, setPendingSwapTarget] = useState<string | null>(null)
  const [fly, setFly] = useState<FlyFx | null>(null)
  const [busy, setBusy] = useState(false)
  const [discardPop, setDiscardPop] = useState(false)
  const [reshuffling, setReshuffling] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [combo, setCombo] = useState<string[]>([])
  /** Cartas al final de la mano aún no reveladas (van apareciendo con cada vuelo) */
  const [handHide, setHandHide] = useState(0)
  /** Cartas del rival aún no contadas visualmente */
  const [oppHide, setOppHide] = useState(0)
  /** Cartas que ya “salieron” en animación de jugada (aún en estado servidor) */
  const [flyingOut, setFlyingOut] = useState<Set<string>>(() => new Set())
  /** Carta que acaba de aterrizar en el FX (aún no “cerramos” al servidor) */
  const [localTop, setLocalTop] = useState<UnoCard | null>(null)
  /** Carta en el descarte ANTES del vuelo (evita ver la nueva ya puesta mientras vuela) */
  const [heldTop, setHeldTop] = useState<UnoCard | null>(null)
  /** Mensaje de acción congelado durante el FX */
  const [heldAction, setHeldAction] = useState<string | null>(null)
  /** true mientras corre animación de descarte */
  const [discardFx, setDiscardFx] = useState(false)
  /** Chip ×N sobre el descarte */
  const [comboChip, setComboChip] = useState<number | null>(null)
  /** Borrador de reglas: solo se aplica al cerrar el modal */
  const [draftRules, setDraftRules] = useState<UnoHouseRules | null>(null)
  /** Mantener el conteo visual del rival mientras vuelan cartas del combo */
  const [oppVisualPad, setOppVisualPad] = useState(0)
  const [handScroll, setHandScroll] = useState({ left: false, right: false })
  const reaction = useMiniReaction(socket)

  const discardRef = useRef<HTMLDivElement>(null)
  const drawRef = useRef<HTMLButtonElement>(null)
  const handRef = useRef<HTMLDivElement>(null)
  const handTrackRef = useRef<HTMLDivElement>(null)
  const oppRef = useRef<HTMLDivElement>(null)
  const prevTopId = useRef<string | null>(null)
  const prevTopCard = useRef<UnoCard | null>(null)
  /** Top/acción anteriores al último cambio de servidor (FX del rival) */
  const topBeforeChange = useRef<UnoCard | null>(null)
  const actionBeforeChange = useRef<string | null>(null)
  const prevLastAction = useRef<string | null>(null)
  const prevHandLen = useRef<number | null>(null)
  const prevOppCount = useRef<number | null>(null)
  const prevReshuffleKey = useRef<string | null>(null)
  /** Evita pops/doble animación mientras corre una secuencia de jugada */
  const playSeqActive = useRef(false)
  const playTimers = useRef<number[]>([])

  function clearPlayTimers() {
    playTimers.current.forEach((id) => window.clearTimeout(id))
    playTimers.current = []
  }

  function schedulePlay(ms: number, fn: () => void) {
    const id = window.setTimeout(fn, ms)
    playTimers.current.push(id)
    return id
  }

  function bumpDiscardPop() {
    setDiscardPop(true)
    schedulePlay(320, () => setDiscardPop(false))
  }

  /** Cierra busy/fly; flyingOut/localTop se limpian al confirmar la mano del servidor. */
  function endPlaySeq() {
    playSeqActive.current = false
    setFly(null)
    setComboChip(null)
    setOppVisualPad(0)
    setBusy(false)
  }

  function clearHandGhosts() {
    setFlyingOut(new Set())
    setLocalTop(null)
    setHeldTop(null)
    setHeldAction(null)
    setDiscardFx(false)
    setComboChip(null)
  }

  function beginDiscardFx(fromTop: UnoCard | null, fromAction: string | null) {
    setHeldTop(fromTop)
    setHeldAction(fromAction)
    setLocalTop(null)
    setDiscardFx(true)
  }

  useEffect(() => {
    const onUpdate = (next: MiniRoomSnapshot) => {
      setRoom(next)
      if (!playSeqActive.current) {
        setCombo([])
        // Servidor manda: alinear descarte (por si quedó un localTop colgado)
        setLocalTop(null)
      }
    }
    socket.on('miniRoomUpdated', onUpdate)
    return () => {
      socket.off('miniRoomUpdated', onUpdate)
    }
  }, [socket])

  useMiniResume(socket, room, setRoom, 'uno', playerName)

  useEffect(() => {
    return () => clearPlayTimers()
  }, [])

  useEffect(() => {
    const top = room?.uno?.topDiscard
    const action = room?.uno?.lastAction ?? null
    if (!top) {
      prevLastAction.current = action
      return
    }
    if (prevTopId.current === null) {
      prevTopId.current = top.id
      prevTopCard.current = top
      prevLastAction.current = action
      return
    }
    if (prevTopId.current === top.id) {
      prevLastAction.current = action
      return
    }
    // Snapshots del estado anterior (el rival aún no ha “visto” aterrizar la carta)
    topBeforeChange.current = prevTopCard.current
    actionBeforeChange.current = prevLastAction.current
    prevTopId.current = top.id
    prevTopCard.current = top
    prevLastAction.current = action

    if (playSeqActive.current) return
    // Jugadas del rival: el FX de opp hace el pop; evita adelantar visualmente
    if ((room?.uno?.lastPlayedCards?.length ?? 0) > 0) return

    setDiscardPop(true)
    const t = window.setTimeout(() => setDiscardPop(false), 380)
    return () => window.clearTimeout(t)
  }, [room?.uno?.topDiscard?.id, room?.uno?.lastAction, room?.uno?.lastPlayedCards?.length])

  useEffect(() => {
    const uno = room?.uno
    if (!uno?.lastReshuffled) return
    const key = `${uno.lastAction}|${uno.lastDrawCount}|${uno.drawCount}`
    if (prevReshuffleKey.current === key) return
    prevReshuffleKey.current = key
    setReshuffling(true)
    const t = window.setTimeout(() => setReshuffling(false), 900)
    return () => window.clearTimeout(t)
  }, [room?.uno?.lastReshuffled, room?.uno?.lastAction, room?.uno?.lastDrawCount, room?.uno?.drawCount])

  const handSpriteKey = room?.uno?.myHand.map((c) => c.sprite).join('|') ?? ''

  // Precargar sprites de la mano (móvil / red lenta: evita “cartas vacías”)
  useEffect(() => {
    if (!handSpriteKey) return
    for (const sprite of handSpriteKey.split('|')) {
      if (!sprite) continue
      const img = new Image()
      img.src = spriteUrl(sprite)
    }
  }, [handSpriteKey])

  useEffect(() => {
    const uno = room?.uno
    const len = uno?.myHand.length
    if (len == null) return
    // Primera vez: tratar como mano vacía para animar el reparto inicial
    if (prevHandLen.current === null) {
      prevHandLen.current = 0
    }
    const gained = len - prevHandLen.current
    prevHandLen.current = len
    if (gained <= 0) {
      if (gained < 0) {
        setHandHide(0)
        clearHandGhosts()
        playSeqActive.current = false
        setBusy(false)
      }
      return
    }

    // Robo real: lastDrawCount alineado. Reparto/rematch: gained (p. ej. 7).
    const drawN = uno?.lastDrawCount ?? 0
    const fromDraw = drawN > 0 && Math.abs(drawN - gained) <= 1
    const count = Math.min(fromDraw ? Math.max(gained, drawN) : gained, 12)

    clearHandGhosts()
    setHandHide(count)

    const sizeEl = drawRef.current
    let i = 0
    let cancelled = false
    let finished = false
    const timers: number[] = []
    const startDelay = uno?.lastReshuffled ? 420 : 0
    const flyMs = count >= 5 ? 220 : 300
    const gapMs = count >= 5 ? 55 : 70

    const tick = () => {
      if (cancelled) return
      const { from, to } = flyBetween(drawRef.current, handRef.current, sizeEl)
      setFly({ id: `deal-${i}`, src: '/uno/back.jpg', from, to, ms: flyMs })
      i++
      timers.push(
        window.setTimeout(() => {
          if (cancelled) return
          setFly(null)
          setHandHide((h) => Math.max(0, h - 1))
          if (i < count) timers.push(window.setTimeout(tick, gapMs))
          else {
            finished = true
            setBusy(false)
          }
        }, flyMs),
      )
    }
    timers.push(window.setTimeout(tick, startDelay))
    return () => {
      cancelled = true
      timers.forEach((id) => window.clearTimeout(id))
      if (!finished) setHandHide(0)
    }
  }, [room?.uno?.myHand.length, room?.uno?.lastDrawCount, room?.uno?.lastReshuffled])

  useEffect(() => {
    const uno = room?.uno
    const count = uno?.opponentCount
    if (count == null) return
    if (prevOppCount.current === null) {
      prevOppCount.current = count
      return
    }
    const delta = count - prevOppCount.current
    prevOppCount.current = count

    if (delta > 0) {
      const n = Math.min(Math.max(delta, uno?.lastDrawCount ?? delta), 10)
      setOppHide(n)
      const sizeEl = drawRef.current
      let i = 0
      let cancelled = false
      const timers: number[] = []
      const flyMs = 260
      const gapMs = 80

      const tick = () => {
        if (cancelled) return
        const { from, to } = flyBetween(drawRef.current, oppRef.current, sizeEl)
        setFly({ id: `opp-draw-${i}`, src: '/uno/back.jpg', from, to, ms: flyMs })
        i++
        timers.push(
          window.setTimeout(() => {
            if (cancelled) return
            setFly(null)
            setOppHide((h) => Math.max(0, h - 1))
            if (i < n) timers.push(window.setTimeout(tick, gapMs))
          }, flyMs),
        )
      }
      timers.push(window.setTimeout(tick, uno?.lastReshuffled ? 420 : 0))
      return () => {
        cancelled = true
        timers.forEach((id) => window.clearTimeout(id))
      }
    }

    if (delta >= 0) return

    const lost = -delta
    setOppHide(0)

    if (playSeqActive.current) return

    const played = uno?.lastPlayedCards ?? []
    const comboN = parseComboCount(uno?.lastAction)
    const n = Math.min(Math.max(lost, played.length || comboN || lost), 10)
    if (n < 1) return

    // Rival jugó: cada carta del combo con su sprite real
    playSeqActive.current = true
    setBusy(true)
    clearPlayTimers()
    beginDiscardFx(topBeforeChange.current, actionBeforeChange.current)
    setComboChip(null)
    setOppVisualPad(n)

    const flyMs = n > 1 ? 240 : 280
    const gapMs = 80
    const sizeEl = discardRef.current
    let i = 0
    let cancelled = false

    const finishRemote = () => {
      const topCard = uno?.topDiscard ?? null
      if (topCard) {
        prevTopId.current = topCard.id
        prevTopCard.current = topCard
      }
      clearHandGhosts()
      setOppVisualPad(0)
      setFly(null)
      playSeqActive.current = false
      setBusy(false)
    }

    const tick = () => {
      if (cancelled) return
      const card = played[i]
      const src = card ? spriteUrl(card.sprite) : '/uno/back.jpg'
      const { from, to } = flyBetween(oppRef.current, discardRef.current, sizeEl)
      setFly({ id: `opp-play-${i}-${card?.id ?? i}`, src, from, to, ms: flyMs })
      const landed = card
      i++
      schedulePlay(flyMs, () => {
        if (cancelled) return
        setFly(null)
        if (landed) setLocalTop(landed)
        setOppVisualPad((p) => Math.max(0, p - 1))
        if (n > 1) setComboChip(i)
        bumpDiscardPop()
        if (i >= n) schedulePlay(100, finishRemote)
        else schedulePlay(gapMs, tick)
      })
    }
    tick()

    return () => {
      cancelled = true
      clearPlayTimers()
      playSeqActive.current = false
      setBusy(false)
      setFly(null)
      setOppVisualPad(0)
      clearHandGhosts()
      const topCard = room?.uno?.topDiscard
      if (topCard) {
        prevTopId.current = topCard.id
        prevTopCard.current = topCard
      }
    }
  }, [room?.uno?.opponentCount, room?.uno?.lastDrawCount, room?.uno?.lastReshuffled])

  function syncHandScroll() {
    const el = handRef.current
    const track = handTrackRef.current
    if (!el) {
      setHandScroll({ left: false, right: false })
      return
    }
    if (track) {
      const fits = track.scrollWidth <= el.clientWidth + 2
      track.classList.toggle('is-centered', fits)
      if (fits) el.scrollLeft = 0
    }
    const max = el.scrollWidth - el.clientWidth
    setHandScroll({
      left: el.scrollLeft > 4,
      right: max > 4 && el.scrollLeft < max - 4,
    })
  }

  function scrollHand(dir: -1 | 1) {
    const el = handRef.current
    if (!el) return
    const step = Math.max(el.clientWidth * 0.65, 120)
    el.scrollBy({ left: dir * step, behavior: 'smooth' })
  }

  useEffect(() => {
    const el = handRef.current
    if (!el) return
    const onScroll = () => syncHandScroll()
    syncHandScroll()
    const t = window.setTimeout(syncHandScroll, 50)
    el.addEventListener('scroll', onScroll, { passive: true })
    const ro = new ResizeObserver(() => syncHandScroll())
    ro.observe(el)
    return () => {
      window.clearTimeout(t)
      el.removeEventListener('scroll', onScroll)
      ro.disconnect()
    }
  }, [room?.uno?.myHand.length, handHide, combo.length, flyingOut.size])

  if (!room) {
    return (
      <MiniLobby
        socket={socket}
        connected={connected}
        kind="uno"
        title="¡Uno!"
        blurb="El clásico de cartas. Coincide color o número… y grita UNO. De 2 a 4 jugadores."
        showUnoPlayers
        onJoined={(r, name) => {
          setPlayerName(name)
          setRoom(r)
        }}
        onBack={onBack}
      />
    )
  }

  // Const local: TS no estrecha `room` (estado) dentro de funciones anidadas
  const live = room
  const maxPlayers = live.maxPlayers ?? 2
  const waiting = live.players.length < maxPlayers && !live.started
  const uno = live.uno
  const myId = getStablePlayerId()
  const rules: UnoHouseRules = { ...DEFAULT_UNO_RULES, ...(uno?.rules ?? {}) }
  const pendingDraw = uno?.pendingDraw ?? 0

  if (waiting) {
    const need = maxPlayers - live.players.length
    const names = live.players.map((p) => p.name).join(', ')
    return (
      <WaitingRoom
        roomId={live.roomId}
        title={`Esperando jugadores (${live.players.length}/${maxPlayers})`}
        onBack={onBack}
        hint={
          need <= 0
            ? 'Casi listos…'
            : `En la sala: ${names}. Falta${need === 1 ? '' : 'n'} ${need}. Comparte el código; la sala se mantiene unos minutos.`
        }
        theme="uno"
      />
    )
  }

  const myTurn = Boolean(uno && uno.phase === 'playing' && uno.turnPlayerId === myId)
  const top = uno?.topDiscard ?? null
  // Durante el vuelo: carta anterior (held) → al aterrizar: localTop → luego servidor
  const displayTop = discardFx ? localTop ?? heldTop ?? top : top
  const displayAction = discardFx ? heldAction ?? uno?.lastAction : uno?.lastAction
  const currentColor = uno?.currentColor ?? 'R'
  const playable = playableIds(uno?.myHand ?? [], top, currentColor, pendingDraw)
  const hand = uno?.myHand ?? []

  const winnerName = uno?.winnerId
    ? room.players.find((p) => p.id === uno.winnerId)?.name ?? 'alguien'
    : null

  const turnName =
    uno?.turnPlayerId && uno.turnPlayerId !== myId
      ? room.players.find((p) => p.id === uno.turnPlayerId)?.name ?? 'otro'
      : null
  const status = !uno
    ? '…'
    : uno.phase === 'finished'
      ? `Gana ${winnerName}`
      : pendingDraw > 0 && myTurn
        ? `Defensa: +${pendingDraw}`
        : myTurn
          ? 'Tu turno'
          : turnName
            ? `Turno de ${turnName}`
            : 'Turno rival'

  function emitPlay(
    cardIds: string[],
    color?: UnoColor,
    animate = true,
    targetPlayerId?: string,
    swapHands?: boolean,
  ) {
    setBusy(true)
    setCombo([])

    const shots: PlayShot[] = []
    for (const id of cardIds) {
      const card = hand.find((c) => c.id === id)
      if (!card) continue
      const el = handRef.current?.querySelector(`[data-card="${id}"]`) ?? null
      shots.push({
        id,
        src: spriteUrl(card.sprite),
        from: rectCenter(el),
        card,
      })
    }

    const lastCard = shots[shots.length - 1]?.card
    const skipAnim =
      !animate ||
      shots.length === 0 ||
      Boolean(lastCard && needsColorChoice(lastCard) && color == null)

    if (skipAnim) {
      socket.emit('unoPlay', { cardIds, color, targetPlayerId, swapHands })
      setBusy(false)
      return
    }

    playSeqActive.current = true
    clearPlayTimers()
    beginDiscardFx(top, uno?.lastAction ?? null)
    setComboChip(null)
    setFlyingOut(new Set())

    const multi = shots.length > 1
    const flyMs = multi ? 260 : 300
    const gapMs = 90
    let i = 0

    const finish = () => {
      socket.emit('unoPlay', { cardIds, color, targetPlayerId, swapHands })
      setFly(null)
      const last = shots[shots.length - 1]
      if (last) {
        prevTopId.current = last.card.id
        prevTopCard.current = last.card
      }
      schedulePlay(80, () => {
        endPlaySeq()
        setCombo([])
        // Quitar held: el servidor ya trae el top nuevo
        setHeldTop(null)
        setHeldAction(null)
        setDiscardFx(false)
        setLocalTop(null)
      })
      schedulePlay(2500, () => {
        clearHandGhosts()
      })
    }

    const tick = () => {
      const shot = shots[i]
      if (!shot) {
        finish()
        return
      }
      setFlyingOut((prev) => {
        const next = new Set(prev)
        next.add(shot.id)
        return next
      })
      const toPos = rectCenter(discardRef.current)
      const size = cardSize(discardRef.current)
      // key/id nuevo por carta → reinicia animación y el src correcto (azul vs verde)
      setFly({
        id: `play-${shot.id}-${i}`,
        src: shot.src,
        from: { x: shot.from.x, y: shot.from.y, w: size.w, h: size.h },
        to: { x: toPos.x, y: toPos.y, w: size.w, h: size.h },
        ms: flyMs,
      })
      schedulePlay(flyMs, () => {
        setFly(null)
        setLocalTop(shot.card)
        prevTopId.current = shot.card.id
        prevTopCard.current = shot.card
        if (multi) setComboChip(i + 1)
        bumpDiscardPop()
        i++
        if (i < shots.length) schedulePlay(gapMs, tick)
        else schedulePlay(60, finish)
      })
    }

    tick()
  }

  function sameNumberInHand(card: UnoCard): number {
    if (card.kind !== 'num') return 0
    return hand.filter((c) => sameInsaneGroup(card, c)).length
  }

  function canAddToCombo(card: UnoCard): boolean {
    if (!rules.insane || card.kind !== 'num') return false
    if (combo.length === 0) return playable.has(card.id) && sameNumberInHand(card) > 1
    const first = hand.find((c) => c.id === combo[0])
    if (!first) return false
    return sameInsaneGroup(first, card) && !combo.includes(card.id)
  }

  function tryPlay(card: UnoCard) {
    if (!room || !myTurn || busy) return

    if (rules.insane && card.kind === 'num' && pendingDraw === 0) {
      if (combo.includes(card.id)) {
        setCombo(combo.filter((id) => id !== card.id))
        return
      }
      if (canAddToCombo(card)) {
        setCombo([...combo, card.id])
        return
      }
      if (combo.length === 0 && playable.has(card.id)) {
        if (sameNumberInHand(card) > 1) {
          setCombo([card.id])
          return
        }
        emitPlay([card.id], undefined, true)
        return
      }
      return
    }

    if (!playable.has(card.id)) return
    setCombo([])
    if (needsColorChoice(card)) {
      setPendingWild(card)
      setPendingSwapTarget(null)
      setPendingSwapMode(null)
      return
    }
    emitPlay([card.id], undefined, true)
  }

  function chooseSwapMode(mode: 'hands' | 'color') {
    if (!room || !pendingWild || pendingWild.kind !== 'swap') return
    setPendingSwapMode(mode)
    if (mode === 'hands' && room.players.length <= 2) {
      const only = room.players.find((p) => p.id !== myId)?.id ?? null
      setPendingSwapTarget(only)
    } else {
      setPendingSwapTarget(null)
    }
  }

  function confirmCombo() {
    if (!combo.length || busy) return
    emitPlay([...combo], undefined, true)
  }

  function confirmWild(color: UnoColor) {
    if (!room || !pendingWild || busy) return
    const wantsHands = pendingWild.kind === 'swap' && pendingSwapMode === 'hands'
    if (wantsHands && room.players.length > 2 && !pendingSwapTarget) return
    if (pendingWild.kind === 'swap' && pendingSwapMode == null) return
    const card = pendingWild
    const target = wantsHands ? pendingSwapTarget ?? undefined : undefined
    const swapHands = pendingWild.kind === 'swap' ? pendingSwapMode === 'hands' : undefined
    setPendingWild(null)
    setPendingSwapTarget(null)
    setPendingSwapMode(null)
    // Misma animación de vuelo que el resto (antes iba con animate=false)
    emitPlay([card.id], color, true, target, swapHands)
  }

  function cancelWild() {
    setPendingWild(null)
    setPendingSwapTarget(null)
    setPendingSwapMode(null)
  }

  function onDraw() {
    if (!myTurn || busy || uno?.phase !== 'playing') return
    if (pendingDraw === 0 && playable.size > 0) return
    setBusy(true)
    setCombo([])
    socket.emit('unoDraw')
    window.setTimeout(() => setBusy(false), 3200)
  }

  function openSettings() {
    if (room?.hostId !== getStablePlayerId()) return
    setDraftRules({ ...DEFAULT_UNO_RULES, ...rules })
    setSettingsOpen(true)
  }

  function toggleDraftRule(key: keyof UnoHouseRules) {
    setDraftRules((prev) => {
      const base = prev ?? rules
      return { ...base, [key]: !base[key] }
    })
  }

  function closeSettings() {
    const draft = draftRules
    setSettingsOpen(false)
    setDraftRules(null)
    if (!draft || room?.hostId !== getStablePlayerId()) return
    const changed =
      draft.stackPlus !== rules.stackPlus ||
      draft.insane !== rules.insane ||
      draft.swapCard !== rules.swapCard ||
      draft.drawUntilPlayable !== rules.drawUntilPlayable
    if (!changed) return
    setCombo([])
    socket.emit('unoSetRules', draft)
  }

  const iWon = Boolean(uno?.winnerId && uno.winnerId === myId)
  const opponents =
    uno?.opponents ??
    (uno
      ? room.players
          .filter((p) => p.id !== myId)
          .map((p) => ({ id: p.id, count: 0 }))
      : [])
  const oppCount = uno?.opponentCount ?? opponents.reduce((s, o) => s + o.count, 0)
  const oppShown = Math.max(0, oppCount - oppHide + oppVisualPad)
  const multiOpp = opponents.length > 1
  const isQuad = opponents.length >= 3
  const isTrio = opponents.length === 2
  const seatIds = room.players.map((p) => p.id)
  const mySeatIdx = seatIds.indexOf(myId)
  const oppById = (id: string) =>
    opponents.find((o) => o.id === id) ?? { id, count: 0 }
  const quadSeats =
    opponents.length === 3 && mySeatIdx >= 0 && seatIds.length === 4
      ? {
          right: oppById(seatIds[(mySeatIdx + 1) % 4]!),
          across: oppById(seatIds[(mySeatIdx + 2) % 4]!),
          left: oppById(seatIds[(mySeatIdx + 3) % 4]!),
        }
      : null
  const handAfterFly = hand.filter((c) => !flyingOut.has(c.id))
  const visibleHand =
    handHide > 0 ? handAfterFly.slice(0, Math.max(0, handAfterFly.length - handHide)) : handAfterFly
  const mustAbsorb = pendingDraw > 0 && myTurn
  const canDraw =
    myTurn &&
    !busy &&
    uno?.phase === 'playing' &&
    (mustAbsorb || playable.size === 0)

  const comboCards = combo
    .map((id) => hand.find((c) => c.id === id))
    .filter((c): c is UnoCard => Boolean(c))
  // Usar `busy` (estado) en render; `playSeqActive` solo en handlers/efectos
  const showComboDock = rules.insane && combo.length > 0 && myTurn && !busy
  const hideHint = showComboDock || busy || flyingOut.size > 0
  const isHost = live.hostId === myId

  function renderOppSeat(
    opp: { id: string; count: number },
    opts?: { seatClass?: string; maxBacks?: number },
  ) {
    const name = live.players.find((p) => p.id === opp.id)?.name ?? 'Rival'
    const score = uno?.scores[opp.id] ?? 0
    const isTurn = uno?.turnPlayerId === opp.id
    const maxBacks = opts?.maxBacks ?? 8
    const shown = Math.min(Math.max(opp.count, 0), maxBacks)
    return (
      <div
        className={`uno-opponent is-seat ${isTurn ? 'is-turn' : ''} ${opts?.seatClass ?? ''}`.trim()}
        aria-label={`${name}: ${opp.count} cartas`}
      >
        <div className="uno-opp-stack" style={{ ['--n' as string]: Math.max(shown, 1) }}>
          {Array.from({ length: shown }, (_, i) => (
            <img
              key={i}
              className="uno-card-back"
              src="/uno/back.jpg"
              alt=""
              style={{ ['--i' as string]: i }}
              draggable={false}
            />
          ))}
        </div>
        <span className="uno-count-badge">
          {name} ({score}) · {opp.count} cartas
        </span>
      </div>
    )
  }

  const boardMid = (
    <div className="uno-mid">
      <div className="uno-react-stage" aria-hidden={!reaction}>
        <MiniReactFloat reaction={reaction} />
      </div>

      <div
        className={`uno-board-msg ${myTurn ? 'is-mine' : ''} ${
          uno?.phase === 'finished' ? 'is-done' : ''
        }`}
        role="status"
        aria-live="polite"
      >
        <p className="uno-board-turn">{status}</p>
        {displayAction ? <p className="uno-board-action">{displayAction}</p> : null}
        {pendingDraw > 0 && (
          <p className="uno-pending">
            Acumulado: <strong>+{pendingDraw}</strong>
            {mustAbsorb ? ' · Defiende con +2/+4 o tómalo del mazo' : ''}
          </p>
        )}
      </div>

      <div className="uno-table">
        <button
          ref={drawRef}
          type="button"
          className={`uno-draw-pile ${reshuffling ? 'is-reshuffling' : ''} ${
            mustAbsorb ? 'is-danger' : ''
          }`}
          disabled={!canDraw}
          onClick={onDraw}
          title={
            mustAbsorb
              ? `Tomar +${pendingDraw}`
              : playable.size > 0
                ? 'Tienes cartas jugables'
                : rules.drawUntilPlayable
                  ? 'Robar hasta una jugable'
                  : 'Robar 1 carta'
          }
        >
          <img src="/uno/back.jpg" alt="Mazo" draggable={false} />
          <span>{uno?.drawCount ?? 0}</span>
          {reshuffling && <em className="uno-reshuffle-tag">Barajando…</em>}
          {mustAbsorb && <em className="uno-absorb-tag">+{pendingDraw}</em>}
        </button>

        <div
          ref={discardRef}
          className={`uno-discard color-${currentColor} ${discardPop ? 'is-pop' : ''}`}
        >
          {displayTop ? (
            <UnoCardImg sprite={displayTop.sprite} alt="Descarte" />
          ) : (
            <span className="uno-empty">—</span>
          )}
          {comboChip != null && comboChip > 0 && (
            <em className="uno-combo-chip" aria-hidden>
              ×{comboChip}
            </em>
          )}
          <span className="uno-color-chip" title={colorLabel(currentColor)}>
            {colorLabel(currentColor)}
          </span>
        </div>
      </div>
    </div>
  )

  return (
    <div
      className={`mini-game uno-theme ${showComboDock ? 'has-combo-dock' : ''} ${
        isQuad ? 'is-quad' : isTrio ? 'is-trio' : ''
      }`}
    >
      <MiniToolbar
        roomId={room.roomId}
        localPlayerId={myId}
        players={room.players}
        waitingRejoin={Boolean(room.waitingRejoin)}
        onMenu={onBack}
        center=""
        hidePlayers
        rightExtra={
          <span className="uno-toolbar-actions">
            <button
              type="button"
              className="uno-icon-btn"
              onClick={() => setHelpOpen(true)}
              title="Reglas"
              aria-label="Reglas del juego"
            >
              <span className="uno-icon-glyph" aria-hidden>
                ?
              </span>
            </button>
            {isHost && (
              <button
                type="button"
                className="uno-icon-btn"
                onClick={openSettings}
                title="Ajustes"
                aria-label="Ajustes de partida"
              >
                <span className="uno-icon-glyph is-gear" aria-hidden>
                  ⚙
                </span>
              </button>
            )}
          </span>
        }
      />

      <div className={`uno-wrap ${quadSeats ? 'is-quad-table' : ''}`.trim()}>
        {quadSeats ? (
          <>
            <div className="uno-opp-rail is-across" ref={oppRef} aria-label="Rival enfrente">
              {renderOppSeat(quadSeats.across, { seatClass: 'is-across', maxBacks: 5 })}
            </div>
            <div className="uno-mid-row">
              <div className="uno-opp-rail is-left" aria-label="Rival izquierda">
                {renderOppSeat(quadSeats.left, { seatClass: 'is-side', maxBacks: 5 })}
              </div>
              {boardMid}
              <div className="uno-opp-rail is-right" aria-label="Rival derecha">
                {renderOppSeat(quadSeats.right, { seatClass: 'is-side', maxBacks: 5 })}
              </div>
            </div>
          </>
        ) : multiOpp ? (
          <>
            <div className="uno-opponents" ref={oppRef} aria-label="Rivales">
              {opponents.map((opp) => (
                <Fragment key={opp.id}>{renderOppSeat(opp)}</Fragment>
              ))}
            </div>
            {boardMid}
          </>
        ) : (
          <>
            <div className="uno-opponent" ref={oppRef} aria-label={`Rival: ${oppCount} cartas`}>
              {(() => {
                const opp = opponents[0]
                const name = opp
                  ? room.players.find((p) => p.id === opp.id)?.name ?? 'Rival'
                  : 'Rival'
                const score = opp ? (uno?.scores[opp.id] ?? 0) : 0
                const shown = Math.min(oppShown, 12)
                return (
                  <>
                    <div
                      className="uno-opp-stack"
                      style={{ ['--n' as string]: Math.max(shown, 1) }}
                    >
                      {Array.from({ length: shown }, (_, i) => (
                        <img
                          key={i}
                          className="uno-card-back"
                          src="/uno/back.jpg"
                          alt=""
                          style={{ ['--i' as string]: i }}
                          draggable={false}
                        />
                      ))}
                    </div>
                    {oppShown > 12 && <span className="uno-more">+{oppShown - 12}</span>}
                    <span className="uno-count-badge">
                      {name} ({score}) · {oppCount} cartas
                    </span>
                  </>
                )
              })()}
            </div>
            {boardMid}
          </>
        )}

        <div className="uno-hand-shell">
          {handScroll.left && (
            <button
              type="button"
              className="uno-hand-nav is-left"
              aria-label="Ver cartas a la izquierda"
              onClick={() => scrollHand(-1)}
            >
              ‹
            </button>
          )}
          <div
            className={`uno-hand ${combo.length > 0 ? 'is-picking-combo' : ''}`}
            ref={handRef}
            aria-label="Tu mano"
            style={{ ['--hand-n' as string]: visibleHand.length } as CSSProperties}
          >
            <div className="uno-hand-track" ref={handTrackRef}>
              {visibleHand.map((c) => {
                const inCombo = combo.includes(c.id)
                const ok =
                  myTurn &&
                  !busy &&
                  handHide === 0 &&
                  (inCombo ||
                    (combo.length > 0 ? canAddToCombo(c) : playable.has(c.id)))
                return (
                  <button
                    key={c.id}
                    type="button"
                    data-card={c.id}
                    className={`uno-hand-card ${ok ? 'is-playable' : ''} ${
                      myTurn && !ok ? 'is-dim' : ''
                    } ${inCombo ? 'is-combo' : ''}`}
                    disabled={!ok && !inCombo}
                    onClick={() => tryPlay(c)}
                  >
                    <UnoCardImg sprite={c.sprite} />
                    {inCombo && (
                      <span className="uno-combo-n">{combo.indexOf(c.id) + 1}</span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
          {handScroll.right && (
            <button
              type="button"
              className="uno-hand-nav is-right"
              aria-label="Ver cartas a la derecha"
              onClick={() => scrollHand(1)}
            >
              ›
            </button>
          )}
        </div>

        <p className={`uno-hint ${hideHint ? 'is-quiet' : ''}`}>
          {hideHint
            ? '\u00a0'
            : myTurn && uno?.phase === 'playing'
              ? mustAbsorb
                ? `Defiende con +2/+4 o toca el mazo (+${pendingDraw}).`
                : playable.size > 0
                  ? rules.insane
                    ? 'Toca una carta. Si tienes varias del mismo número, puedes hacer combo.'
                    : 'Toca una carta resaltada para jugar.'
                  : rules.drawUntilPlayable
                    ? 'Sin jugada: toca el mazo (roba hasta una que sirva).'
                    : 'Sin jugada: toca el mazo (robas 1 carta).'
              : '\u00a0'}
        </p>
      </div>

      <MiniReactDock socket={socket} />

      {showComboDock && (
        <div className="uno-combo-dock" role="toolbar" aria-label="Confirmar combo">
          <button
            type="button"
            className="uno-combo-dock-x"
            onClick={() => setCombo([])}
            title="Cancelar selección"
          >
            ✕
          </button>
          <div className="uno-combo-dock-minis" aria-hidden>
            {comboCards.map((c, i) => (
              <img
                key={c.id}
                src={spriteUrl(c.sprite)}
                alt=""
                className="uno-combo-dock-mini"
                style={{ zIndex: i + 1 }}
                draggable={false}
              />
            ))}
          </div>
          <span className="uno-combo-dock-meta">
            {combo.length > 1 ? (
              <>
                Combo <strong>×{combo.length}</strong>
              </>
            ) : (
              'Toca más'
            )}
          </span>
          <button
            type="button"
            className="uno-combo-dock-go"
            disabled={busy}
            onClick={confirmCombo}
          >
            Jugar
          </button>
        </div>
      )}

      {fly && (
        <img
          key={fly.id}
          className="uno-fly"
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
              animationDuration: `${fly.ms}ms`,
            } as CSSProperties
          }
        />
      )}

      {pendingWild && (
        <div className="uno-color-modal" role="dialog" aria-modal="true">
          <div className="uno-color-card">
            {pendingWild.kind === 'swap' && pendingSwapMode == null ? (
              <>
                <p>Intercambio · ¿qué quieres hacer?</p>
                <div className="uno-swap-targets">
                  <button
                    type="button"
                    className="uno-swap-target"
                    onClick={() => chooseSwapMode('hands')}
                  >
                    Cambiar manos
                    <small>Intercambias tu mano con un rival</small>
                  </button>
                  <button
                    type="button"
                    className="uno-swap-target"
                    onClick={() => chooseSwapMode('color')}
                  >
                    Solo cambiar color
                    <small>Como un comodín, sin tocar las manos</small>
                  </button>
                </div>
                <button type="button" className="ghost" onClick={cancelWild}>
                  Cancelar
                </button>
              </>
            ) : pendingWild.kind === 'swap' &&
              pendingSwapMode === 'hands' &&
              room.players.length > 2 &&
              !pendingSwapTarget ? (
              <>
                <p>Intercambio · ¿con quién?</p>
                <div className="uno-swap-targets">
                  {room.players
                    .filter((p) => p.id !== myId)
                    .map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className="uno-swap-target"
                        style={{ borderColor: p.color }}
                        onClick={() => setPendingSwapTarget(p.id)}
                      >
                        {p.name}
                        <small>
                          {uno?.opponents.find((o) => o.id === p.id)?.count ?? '?'} cartas
                        </small>
                      </button>
                    ))}
                </div>
                <button
                  type="button"
                  className="ghost uno-swap-back"
                  onClick={() => setPendingSwapMode(null)}
                >
                  ← Volver
                </button>
                <button type="button" className="ghost" onClick={cancelWild}>
                  Cancelar
                </button>
              </>
            ) : (
              <>
                <p>
                  {pendingWild.kind === 'swap'
                    ? pendingSwapMode === 'hands'
                      ? pendingSwapTarget
                        ? `Intercambio con ${
                            room.players.find((p) => p.id === pendingSwapTarget)?.name ?? 'rival'
                          } · elige color`
                        : 'Intercambio · elige color'
                      : 'Solo color · elige color'
                    : 'Elige un color'}
                </p>
                {pendingWild.kind === 'swap' && (
                  <button
                    type="button"
                    className="ghost uno-swap-back"
                    onClick={() => {
                      if (pendingSwapMode === 'hands' && room.players.length > 2) {
                        setPendingSwapTarget(null)
                      } else {
                        setPendingSwapMode(null)
                        setPendingSwapTarget(null)
                      }
                    }}
                  >
                    ← Volver
                  </button>
                )}
                <div className="uno-color-grid">
                  {COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`uno-color-btn color-${c}`}
                      onClick={() => confirmWild(c)}
                    >
                      {colorLabel(c)}
                    </button>
                  ))}
                </div>
                <button type="button" className="ghost" onClick={cancelWild}>
                  Cancelar
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {helpOpen && (
        <div
          className="uno-rules-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Reglas del juego"
          onClick={(e) => {
            if (e.target === e.currentTarget) setHelpOpen(false)
          }}
        >
          <div className="uno-rules-card uno-help-card">
            <p className="uno-rules-eyebrow">¡Uno!</p>
            <h2>Cómo jugar</h2>
            <ol className="uno-help-list">
              <li>
                En tu turno juega una carta que coincida en <strong>color</strong> o{' '}
                <strong>número/símbolo</strong> con el descarte.
              </li>
              <li>
                Si no tienes jugada, toca el <strong>mazo</strong> y robas <strong>1 carta</strong>.
                Si sirve, puedes jugarla; si no, pasa el turno. (Con +2/+4 acumulado tomas esa
                pena.)
              </li>
              <li>
                Especiales: <strong>Salto</strong>, <strong>Reversa</strong>, <strong>+2</strong>,{' '}
                <strong>Comodín</strong> y <strong>+4</strong> (elige color).
              </li>
              <li>
                Quien se quede sin cartas gana la ronda. El marcador suma puntos según las cartas
                del rival.
              </li>
            </ol>
            <p className="uno-rules-note uno-help-host-note">
              <strong>El anfitrión puede agregar nuevas reglas</strong>
            </p>
            <button type="button" className="primary" onClick={() => setHelpOpen(false)}>
              Entendido
            </button>
          </div>
        </div>
      )}

      {settingsOpen && draftRules && isHost && (
        <div
          className="uno-rules-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Ajustes de partida"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeSettings()
          }}
        >
          <div className="uno-rules-card">
            <p className="uno-rules-eyebrow">Ajustes</p>
            <h2>Reglas extras</h2>
            <p className="uno-rules-note">
              Solo el anfitrión puede cambiarlas. Al cerrar se aplica y se reinicia la ronda (se
              mantiene el marcador).
            </p>

            <label className="uno-rule-row">
              <input
                type="checkbox"
                checked={draftRules.stackPlus}
                onChange={() => toggleDraftRule('stackPlus')}
              />
              <span>
                <strong>Defensa contra cartas +</strong>
                <small>
                  Puedes responder un +2 o +4 con otro +2/+4 y acumular la pena al rival.
                </small>
              </span>
            </label>

            <label className="uno-rule-row">
              <input
                type="checkbox"
                checked={draftRules.insane}
                onChange={() => toggleDraftRule('insane')}
              />
              <span>
                <strong>Modo insano</strong>
                <small>
                  Juega varias cartas del mismo número en un turno; la última queda boca arriba.
                </small>
              </span>
            </label>

            <label className="uno-rule-row">
              <input
                type="checkbox"
                checked={draftRules.swapCard}
                onChange={() => toggleDraftRule('swapCard')}
              />
              <span>
                <strong>Carta intercambio</strong>
                <small>
                  Añade comodines ⇄ al mazo. Al jugarla eliges: cambiar manos con un rival, o solo
                  cambiar color (como comodín). Con 3+ jugadores eliges con quién. Si es tu última
                  carta, solo elige color (sin intercambio).
                </small>
              </span>
            </label>

            <label className="uno-rule-row">
              <input
                type="checkbox"
                checked={draftRules.drawUntilPlayable}
                onChange={() => toggleDraftRule('drawUntilPlayable')}
              />
              <span>
                <strong>Robar hasta jugable</strong>
                <small>
                  Si no puedes jugar, sigues robando del mazo hasta sacar una carta que sirva (en
                  lugar de solo 1, como en Uno clásico).
                </small>
              </span>
            </label>

            <button type="button" className="ghost" onClick={closeSettings}>
              Cerrar
            </button>
          </div>
        </div>
      )}

      {uno?.phase === 'finished' && (
        <div className="uno-victory" role="dialog" aria-modal="true">
          <div className="uno-victory-card">
            <p className="mini-result-eyebrow">Fin de la ronda</p>
            <h2 className="mini-result-title">{iWon ? '¡Ganaste!' : `Gana ${winnerName}`}</h2>
            <p className="mini-result-note">
              {iWon
                ? 'Te quedaste sin cartas.'
                : `${winnerName ?? 'Alguien'} se quedó sin cartas.`}
            </p>
            <div className="uno-victory-actions">
              <button type="button" className="primary" onClick={() => socket.emit('unoRematch')}>
                Otra ronda
              </button>
              <button type="button" className="ghost" onClick={onBack}>
                Salir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
