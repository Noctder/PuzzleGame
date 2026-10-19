import { useEffect, useRef, useState, type CSSProperties } from 'react'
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
import { MiniToolbar } from './MiniToolbar'
import { getStablePlayerId } from './playerId'
import type { MiniRoomSnapshot } from './minitypes'
import { useMiniResume } from './useMiniResume'

type Props = {
  socket: AppSocket
  connected: boolean
  onBack: () => void
}

const COLORS: UnoColor[] = ['R', 'B', 'G', 'Y']

type FlyFx = {
  src: string
  from: { x: number; y: number; w: number; h: number }
  to: { x: number; y: number; w: number; h: number }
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

function rectCenter(el: Element | null) {
  if (!el) return { x: 0, y: 0, w: 64, h: 96 }
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }
}

export function UnoApp({ socket, connected, onBack }: Props) {
  const [room, setRoom] = useState<MiniRoomSnapshot | null>(null)
  const [playerName, setPlayerName] = useState(() => localStorage.getItem('puzzle-name') ?? '')
  const [pendingWild, setPendingWild] = useState<UnoCard | null>(null)
  const [fly, setFly] = useState<FlyFx | null>(null)
  const [busy, setBusy] = useState(false)
  const [discardPop, setDiscardPop] = useState(false)
  const [reshuffling, setReshuffling] = useState(false)
  const [rulesOpen, setRulesOpen] = useState(false)
  const [combo, setCombo] = useState<string[]>([])
  /** Cartas al final de la mano aún no reveladas (van apareciendo con cada vuelo) */
  const [handHide, setHandHide] = useState(0)
  /** Cartas del rival aún no contadas visualmente */
  const [oppHide, setOppHide] = useState(0)
  const [handScroll, setHandScroll] = useState({ left: false, right: false })

  const discardRef = useRef<HTMLDivElement>(null)
  const drawRef = useRef<HTMLButtonElement>(null)
  const handRef = useRef<HTMLDivElement>(null)
  const handTrackRef = useRef<HTMLDivElement>(null)
  const oppRef = useRef<HTMLDivElement>(null)
  const prevTopId = useRef<string | null>(null)
  const prevHandLen = useRef<number | null>(null)
  const prevOppCount = useRef<number | null>(null)
  const prevReshuffleKey = useRef<string | null>(null)

  useEffect(() => {
    const onUpdate = (next: MiniRoomSnapshot) => {
      setRoom(next)
      setCombo([])
    }
    socket.on('miniRoomUpdated', onUpdate)
    return () => {
      socket.off('miniRoomUpdated', onUpdate)
    }
  }, [socket])

  useMiniResume(socket, room, setRoom, 'uno', playerName)

  useEffect(() => {
    const top = room?.uno?.topDiscard
    if (!top) return
    if (prevTopId.current === null) {
      prevTopId.current = top.id
      return
    }
    if (prevTopId.current === top.id) return
    prevTopId.current = top.id
    setDiscardPop(true)
    const t = window.setTimeout(() => setDiscardPop(false), 380)
    return () => window.clearTimeout(t)
  }, [room?.uno?.topDiscard?.id])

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

  useEffect(() => {
    const uno = room?.uno
    const len = uno?.myHand.length
    if (len == null) return
    if (prevHandLen.current === null) {
      prevHandLen.current = len
      return
    }
    const gained = len - prevHandLen.current
    prevHandLen.current = len
    if (gained <= 0) {
      if (gained < 0) setHandHide(0)
      return
    }

    const count = Math.min(Math.max(gained, uno?.lastDrawCount ?? gained), 12)
    setHandHide(count)
    const from = rectCenter(drawRef.current)
    let i = 0
    let cancelled = false
    const timers: number[] = []
    const startDelay = uno?.lastReshuffled ? 420 : 0
    const flyMs = 300
    const gapMs = 70

    const tick = () => {
      if (cancelled) return
      const to = rectCenter(handRef.current)
      setFly({ src: '/uno/back.png', from, to })
      i++
      timers.push(
        window.setTimeout(() => {
          if (cancelled) return
          setFly(null)
          setHandHide((h) => Math.max(0, h - 1))
          if (i < count) timers.push(window.setTimeout(tick, gapMs))
          else setBusy(false)
        }, flyMs),
      )
    }
    timers.push(window.setTimeout(tick, startDelay))
    return () => {
      cancelled = true
      timers.forEach((id) => window.clearTimeout(id))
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
    const gained = count - prevOppCount.current
    prevOppCount.current = count
    if (gained <= 0) {
      if (gained < 0) setOppHide(0)
      return
    }

    const n = Math.min(Math.max(gained, uno?.lastDrawCount ?? gained), 10)
    setOppHide(n)
    const from = rectCenter(drawRef.current)
    let i = 0
    let cancelled = false
    const timers: number[] = []
    const flyMs = 260
    const gapMs = 80

    const tick = () => {
      if (cancelled) return
      const to = rectCenter(oppRef.current)
      setFly({ src: '/uno/back.png', from, to })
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
  }, [room?.uno?.opponentCount, room?.uno?.lastDrawCount, room?.uno?.lastReshuffled])

  function syncHandScroll() {
    const el = handRef.current
    const track = handTrackRef.current
    if (!el) {
      setHandScroll({ left: false, right: false })
      return
    }
    // Si cabe en pantalla → centrar; si no → alinear al inicio (scroll completo en móvil)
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
    // Tras layout / nuevas cartas
    const t = window.setTimeout(syncHandScroll, 50)
    el.addEventListener('scroll', onScroll, { passive: true })
    const ro = new ResizeObserver(() => syncHandScroll())
    ro.observe(el)
    return () => {
      window.clearTimeout(t)
      el.removeEventListener('scroll', onScroll)
      ro.disconnect()
    }
  }, [room?.uno?.myHand.length, handHide, combo.length])

  if (!room) {
    return (
      <MiniLobby
        socket={socket}
        connected={connected}
        kind="uno"
        title="¡Uno!"
        blurb="El clásico de cartas a dos. Coincide color o número… y grita UNO."
        onJoined={(r, name) => {
          setPlayerName(name)
          setRoom(r)
        }}
        onBack={onBack}
      />
    )
  }

  const waiting = room.players.length < 2 && !room.started
  const uno = room.uno
  const myId = getStablePlayerId()
  const rules: UnoHouseRules = uno?.rules ?? DEFAULT_UNO_RULES
  const pendingDraw = uno?.pendingDraw ?? 0

  if (waiting) {
    return (
      <WaitingRoom
        roomId={room.roomId}
        onBack={onBack}
        hint="Comparte el código para que tu pareja se una. Puedes cambiar de app; la sala se mantiene unos minutos."
        theme="uno"
      />
    )
  }

  const myTurn = Boolean(uno && uno.phase === 'playing' && uno.turnPlayerId === myId)
  const top = uno?.topDiscard ?? null
  const currentColor = uno?.currentColor ?? 'R'
  const playable = playableIds(uno?.myHand ?? [], top, currentColor, pendingDraw)
  const hand = uno?.myHand ?? []

  const winnerName = uno?.winnerId
    ? room.players.find((p) => p.id === uno.winnerId)?.name ?? 'alguien'
    : null

  const status = !uno
    ? '…'
    : uno.phase === 'finished'
      ? `Gana ${winnerName}`
      : pendingDraw > 0 && myTurn
        ? `Defensa: +${pendingDraw}`
        : myTurn
          ? 'Tu turno'
          : 'Turno de tu pareja'

  function emitPlay(cardIds: string[], color?: UnoColor, fromEl?: Element | null, animate = true) {
    setBusy(true)
    setCombo([])
    const lastId = cardIds[cardIds.length - 1]
    const lastCard = hand.find((c) => c.id === lastId)
    if (animate && fromEl && lastCard && !needsColorChoice(lastCard)) {
      const from = rectCenter(fromEl)
      const to = rectCenter(discardRef.current)
      setFly({ src: spriteUrl(lastCard.sprite), from, to })
      window.setTimeout(() => {
        socket.emit('unoPlay', { cardIds, color })
        setFly(null)
        setBusy(false)
      }, 380)
      return
    }
    socket.emit('unoPlay', { cardIds, color })
    setBusy(false)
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

  function tryPlay(card: UnoCard, el: HTMLElement) {
    if (!myTurn || busy) return

    if (rules.insane && card.kind === 'num' && pendingDraw === 0) {
      // Quitar del combo (primera, última o intermedia)
      if (combo.includes(card.id)) {
        setCombo(combo.filter((id) => id !== card.id))
        return
      }
      if (canAddToCombo(card)) {
        setCombo([...combo, card.id])
        return
      }
      // Una sola del número → jugar al instante (sin barra de combo)
      if (combo.length === 0 && playable.has(card.id)) {
        if (sameNumberInHand(card) > 1) {
          setCombo([card.id])
          return
        }
        emitPlay([card.id], undefined, el, true)
        return
      }
      return
    }

    if (!playable.has(card.id)) return
    setCombo([])
    if (needsColorChoice(card)) {
      setPendingWild(card)
      return
    }
    emitPlay([card.id], undefined, el, true)
  }

  function confirmCombo() {
    if (!combo.length || busy) return
    const lastEl = handRef.current?.querySelector(`[data-card="${combo[combo.length - 1]}"]`)
    emitPlay(combo, undefined, lastEl ?? null, true)
  }

  function confirmWild(color: UnoColor) {
    if (!pendingWild || busy) return
    const card = pendingWild
    setPendingWild(null)
    emitPlay([card.id], color, null, false)
  }

  function onDraw() {
    if (!myTurn || busy || uno?.phase !== 'playing') return
    if (pendingDraw === 0 && playable.size > 0) return
    setBusy(true)
    setCombo([])
    socket.emit('unoDraw')
    window.setTimeout(() => setBusy(false), 3200)
  }

  function toggleRule(key: keyof UnoHouseRules) {
    const next = { ...rules, [key]: !rules[key] }
    setCombo([])
    socket.emit('unoSetRules', next)
    // El modal permanece abierto para poder marcar varias reglas seguidas
  }

  const iWon = Boolean(uno?.winnerId && uno.winnerId === myId)
  const oppCount = uno?.opponentCount ?? 0
  const oppShown = Math.max(0, oppCount - oppHide)
  const visibleHand = handHide > 0 ? hand.slice(0, Math.max(0, hand.length - handHide)) : hand
  const mustAbsorb = pendingDraw > 0 && myTurn
  const canDraw =
    myTurn &&
    !busy &&
    uno?.phase === 'playing' &&
    (mustAbsorb || playable.size === 0)

  return (
    <div className={`mini-game uno-theme ${combo.length > 0 ? 'has-combo-dock' : ''}`}>
      <MiniToolbar
        roomId={room.roomId}
        localPlayerId={myId}
        players={room.players}
        onMenu={onBack}
        center={status}
        playerLabel={(p) => `${p.name} (${uno?.scores[p.id] ?? 0})`}
        rightExtra={
          <button
            type="button"
            className="uno-rules-btn"
            onClick={() => setRulesOpen(true)}
            title="Reglas extras"
            aria-label="Reglas extras"
          >
            Reglas
          </button>
        }
      />

      <div className="uno-wrap">
        <p className="uno-action">{uno?.lastAction || '\u00a0'}</p>

        {pendingDraw > 0 && (
          <p className="uno-pending">
            Acumulado: <strong>+{pendingDraw}</strong>
            {mustAbsorb ? ' · Defiende con +2/+4 o tómalo del mazo' : ''}
          </p>
        )}

        <div className="uno-opponent" ref={oppRef} aria-label={`Rival: ${oppCount} cartas`}>
          {Array.from({ length: Math.min(oppShown, 12) }, (_, i) => (
            <img
              key={i}
              className="uno-card-back"
              src="/uno/back.png"
              alt=""
              style={{ ['--i' as string]: i }}
              draggable={false}
            />
          ))}
          {oppShown > 12 && <span className="uno-more">+{oppShown - 12}</span>}
          <span className="uno-count-badge">{oppShown} cartas</span>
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
                  : 'Robar hasta una jugable'
            }
          >
            <img src="/uno/back.png" alt="Mazo" draggable={false} />
            <span>{uno?.drawCount ?? 0}</span>
            {reshuffling && <em className="uno-reshuffle-tag">Barajando…</em>}
            {mustAbsorb && <em className="uno-absorb-tag">+{pendingDraw}</em>}
          </button>

          <div
            ref={discardRef}
            className={`uno-discard color-${currentColor} ${discardPop ? 'is-pop' : ''}`}
          >
            {top ? (
              <img src={spriteUrl(top.sprite)} alt="Descarte" draggable={false} />
            ) : (
              <span className="uno-empty">—</span>
            )}
            <span className="uno-color-chip" title={colorLabel(currentColor)}>
              {colorLabel(currentColor)}
            </span>
          </div>
        </div>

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
                    onClick={(e) => tryPlay(c, e.currentTarget)}
                  >
                    <img src={spriteUrl(c.sprite)} alt="" draggable={false} />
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

        <p className="uno-hint">
          {myTurn && uno?.phase === 'playing'
            ? mustAbsorb
              ? `Defiende con +2/+4 o toca el mazo (+${pendingDraw}).`
              : combo.length > 0
                ? 'Toca una seleccionada para quitarla · el dock de abajo confirma el combo.'
                : playable.size > 0
                  ? rules.insane
                    ? 'Toca una carta. Si tienes varias del mismo número, puedes hacer combo.'
                    : 'Toca una carta resaltada para jugar.'
                  : 'Sin jugada: toca el mazo (roba hasta una que sirva).'
            : '\u00a0'}
        </p>
      </div>

      {rules.insane && combo.length > 0 && myTurn && (
        <div className="uno-combo-dock" role="toolbar" aria-label="Confirmar combo">
          <button
            type="button"
            className="uno-combo-dock-x"
            onClick={() => setCombo([])}
            title="Cancelar selección"
          >
            ✕
          </button>
          <span className="uno-combo-dock-meta">
            {combo.length > 1 ? (
              <>
                Combo <strong>×{combo.length}</strong>
              </>
            ) : (
              '1 carta'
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
            } as CSSProperties
          }
        />
      )}

      {pendingWild && (
        <div className="uno-color-modal" role="dialog" aria-modal="true">
          <div className="uno-color-card">
            <p>
              {pendingWild.kind === 'swap'
                ? 'Intercambio · elige color'
                : 'Elige un color'}
            </p>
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
            <button type="button" className="ghost" onClick={() => setPendingWild(null)}>
              Cancelar
            </button>
          </div>
        </div>
      )}

      {rulesOpen && (
        <div
          className="uno-rules-modal"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRulesOpen(false)
          }}
        >
          <div className="uno-rules-card">
            <p className="uno-rules-eyebrow">Reglas extras</p>
            <h2>Emoción al gusto</h2>
            <p className="uno-rules-note">
              Al activar o desactivar una opción se reinicia la partida (se mantiene el marcador).
            </p>

            <label className="uno-rule-row">
              <input
                type="checkbox"
                checked={rules.stackPlus}
                onChange={() => toggleRule('stackPlus')}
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
                checked={rules.insane}
                onChange={() => toggleRule('insane')}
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
                checked={rules.swapCard}
                onChange={() => toggleRule('swapCard')}
              />
              <span>
                <strong>Carta intercambio</strong>
                <small>
                  Añade comodines ⇄ al mazo: cambias manos con el rival y eliges color. Si es tu
                  última carta, solo elige color (sin intercambio).
                </small>
              </span>
            </label>

            <button type="button" className="ghost" onClick={() => setRulesOpen(false)}>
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
              {iWon ? 'Te quedaste sin cartas.' : 'Tu pareja se quedó sin cartas.'}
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
