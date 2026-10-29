import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { WaitingRoom } from '../components/WaitingRoom'
import type { AppSocket } from '../socket'
import { MiniLobby } from './MiniLobby'
import { MiniReactDock, MiniReactFloat, useMiniReaction } from './MiniReact'
import { MiniToolbar } from './MiniToolbar'
import { getStablePlayerId } from './playerId'
import type { MiniRoomSnapshot, WyrHistoryEntry } from './minitypes'
import { useMiniResume } from './useMiniResume'

type Props = {
  socket: AppSocket
  connected: boolean
  onBack: () => void
  initialRoom?: MiniRoomSnapshot
  initialPlayerName?: string
}

type WyrChoice = 'a' | 'b'

function compatibilityTone(pct: number) {
  if (pct >= 75) return { title: '¡Qué sintonía!', note: 'Casi siempre eligieron lo mismo.' }
  if (pct >= 50) return { title: 'Buen equilibrio', note: 'Coinciden en lo esencial y se retan en lo demás.' }
  if (pct >= 25) return { title: 'Opiniones distintas', note: 'Hay mucho de qué hablar — y eso también une.' }
  return { title: 'Mundos diferentes', note: 'Pocas coincidencias, pero ya se conocen mejor.' }
}

function answerLengthClass(text: string) {
  if (text.length > 46) return 'is-xlong'
  if (text.length > 30) return 'is-long'
  return ''
}

function WyrHistoryCard({
  entry,
  players,
}: {
  entry: WyrHistoryEntry
  players: MiniRoomSnapshot['players']
}) {
  return (
    <li className={`wyr-review-card ${entry.matched ? 'is-match' : 'is-diff'}`}>
      <span className="wyr-review-badge" aria-hidden>
        {entry.matched ? '✓' : '≠'}
      </span>
      <div className="wyr-review-body">
        <p className="wyr-review-prompt">
          <span>{entry.aLabel}</span>
          <span className="wyr-or-inline">o</span>
          <span>{entry.bLabel}</span>
        </p>
        <div className="wyr-review-votes">
          {players.map((p) => {
            const vote = entry.votes[p.id]
            return (
              <span key={p.id} className="wyr-review-vote">
                <span className="wyr-review-name" style={{ color: p.color }}>
                  {p.name}
                </span>
                {vote === 'a' ? entry.aLabel : vote === 'b' ? entry.bLabel : 'Sin respuesta'}
              </span>
            )
          })}
        </div>
      </div>
    </li>
  )
}

export function WyrApp({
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
  const [reviewTab, setReviewTab] = useState<'matches' | 'diffs'>('diffs')
  const [rulesOpen, setRulesOpen] = useState(false)
  const reaction = useMiniReaction(socket)
  const [leavingChoice, setLeavingChoice] = useState<WyrChoice | null>(null)
  const [duelEntered, setDuelEntered] = useState(false)
  const [countdown, setCountdown] = useState<number | null>(null)
  const [opponentFaceUp, setOpponentFaceUp] = useState(false)

  const timersRef = useRef<number[]>([])
  const processedRevealRef = useRef<string | null>(null)
  const dragRef = useRef<{
    pointerId: number
    el: HTMLElement
    startX: number
    startY: number
    left: number
    top: number
    moved: boolean
  } | null>(null)
  const suppressClickUntilRef = useRef(0)
  const [dragScrolling, setDragScrolling] = useState(false)

  // Scroll con arrastre de mouse (la barra queda oculta, como en la mano de Uno).
  function onDragScrollDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse' || event.button !== 0) return
    const target = event.target as HTMLElement
    const el =
      (target.closest('.wyr-review-list') as HTMLElement | null) ?? event.currentTarget
    dragRef.current = {
      pointerId: event.pointerId,
      el,
      startX: event.clientX,
      startY: event.clientY,
      left: el.scrollLeft,
      top: el.scrollTop,
      moved: false,
    }
  }

  function onDragScrollMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    if (!drag.moved && Math.hypot(dx, dy) < 7) return
    if (!drag.moved) {
      drag.moved = true
      setDragScrolling(true)
      if (!drag.el.hasPointerCapture(event.pointerId)) {
        drag.el.setPointerCapture(event.pointerId)
      }
    }
    drag.el.scrollLeft = drag.left - dx
    drag.el.scrollTop = drag.top - dy
  }

  function onDragScrollUp(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    dragRef.current = null
    setDragScrolling(false)
    if (drag.moved) suppressClickUntilRef.current = Date.now() + 250
    if (drag.el.hasPointerCapture(event.pointerId)) {
      drag.el.releasePointerCapture(event.pointerId)
    }
  }

  const dragScrollProps = {
    onPointerDown: onDragScrollDown,
    onPointerMove: onDragScrollMove,
    onPointerUp: onDragScrollUp,
    onPointerCancel: onDragScrollUp,
  }

  function clearTimers() {
    timersRef.current.forEach((id) => window.clearTimeout(id))
    timersRef.current = []
  }

  function later(ms: number, fn: () => void) {
    const id = window.setTimeout(fn, ms)
    timersRef.current.push(id)
    return id
  }

  useEffect(() => {
    const onUpdate = (next: MiniRoomSnapshot) => setRoom(next)
    socket.on('miniRoomUpdated', onUpdate)
    return () => {
      socket.off('miniRoomUpdated', onUpdate)
    }
  }, [socket])

  useMiniResume(socket, room, setRoom, 'wyr', playerName)

  useEffect(() => {
    if (room?.wyr?.phase !== 'finished') return
    const hist = room.wyr.history ?? []
    const hasDiffs = hist.some((h) => !h.matched)
    setReviewTab(hasDiffs ? 'diffs' : 'matches')
  }, [room?.wyr?.phase, room?.wyr?.history])

  const wyrForKey = room?.wyr
  const questionKey = wyrForKey
    ? `${room?.roomId ?? ''}:${wyrForKey.questionIndex}:${wyrForKey.question?.id ?? ''}`
    : null
  const myIdForKey = getStablePlayerId()
  const myVoteForKey = wyrForKey?.votes[myIdForKey] ?? null
  const revealedForKey = Boolean(wyrForKey?.revealed)
  const waitingForKey = Boolean(room && room.players.length < 2 && !room.started)

  // Si la sala vuelve a espera (pareja salió definitivamente), limpiar el FX local.
  useEffect(() => {
    if (!waitingForKey) return
    clearTimers()
    processedRevealRef.current = null
    setLeavingChoice(null)
    setCountdown(null)
    setOpponentFaceUp(false)
    setDuelEntered(false)
  }, [waitingForKey, questionKey])

  // Reset local por pregunta
  useEffect(() => {
    if (!questionKey) return
    clearTimers()
    processedRevealRef.current = null
    setLeavingChoice(null)
    setCountdown(null)
    setOpponentFaceUp(false)
    setDuelEntered(Boolean(myVoteForKey))
    // Solo al cambiar de pregunta; myVote se gestiona en otros efectos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questionKey])

  // Si ya tenía voto (reanudar / recarga a media pregunta), entrar directo al duelo.
  useEffect(() => {
    if (myVoteForKey && !leavingChoice) setDuelEntered(true)
  }, [myVoteForKey, leavingChoice])

  // Al revelarse, saltar la salida de opciones y mostrar ya el duelo.
  useEffect(() => {
    if (revealedForKey) setDuelEntered(true)
  }, [revealedForKey])

  // Cuenta atrás al recibir la revelación. Se guarda el inicio en sessionStorage
  // para recuperar correctamente tras recargar o volver de segundo plano.
  useEffect(() => {
    if (!revealedForKey || !questionKey || !duelEntered) return
    if (processedRevealRef.current === questionKey) return
    processedRevealRef.current = questionKey
    setOpponentFaceUp(false)
    setCountdown(null)

    const storageKey = `wyr-reveal:${questionKey}:${wyrForKey?.revealedAt ?? 'local'}`
    let startedAt = Date.now()
    try {
      const stored = Number(window.sessionStorage.getItem(storageKey))
      if (Number.isFinite(stored) && stored > 0 && stored <= startedAt && startedAt - stored <= 30_000) {
        startedAt = stored
      } else {
        window.sessionStorage.setItem(storageKey, String(startedAt))
      }
    } catch {
      // Sin sessionStorage: la cuenta funciona solo en esta pestaña.
    }

    const elapsed = Date.now() - startedAt
    if (elapsed >= 3300) {
      setOpponentFaceUp(true)
      return
    }

    const at = (moment: number, fn: () => void) => {
      const delay = moment - elapsed
      if (delay <= 0) fn()
      else later(delay, fn)
    }

    at(350, () => setCountdown(3))
    at(1000, () => setCountdown(2))
    at(1650, () => setCountdown(1))
    at(2300, () => setCountdown(0))
    at(3300, () => {
      setCountdown(null)
      setOpponentFaceUp(true)
    })
  }, [revealedForKey, questionKey, duelEntered, wyrForKey?.revealedAt])

  // Recuperación si el navegador suspendió los timers (móvil en segundo plano).
  useEffect(() => {
    if (!revealedForKey || !questionKey || opponentFaceUp) return
    const storageKey = `wyr-reveal:${questionKey}:${wyrForKey?.revealedAt ?? 'local'}`
    const check = () => {
      try {
        const stored = Number(window.sessionStorage.getItem(storageKey))
        if (Number.isFinite(stored) && stored > 0 && Date.now() - stored >= 3300) {
          clearTimers()
          setCountdown(null)
          setOpponentFaceUp(true)
        }
      } catch {
        // Sin almacenamiento disponible; quedan los timers normales.
      }
    }
    const id = window.setInterval(check, 400)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', check)
    }
  }, [revealedForKey, questionKey, opponentFaceUp, wyrForKey?.revealedAt])

  useEffect(() => {
    return () => clearTimers()
  }, [])

  if (!room) {
    return (
      <MiniLobby
        socket={socket}
        connected={connected}
        kind="wyr"
        title="¿Qué prefieres?"
        blurb="Responden la misma pregunta y descubren si coinciden."
        onJoined={(r, name) => {
          setPlayerName(name)
          setRoom(r)
        }}
        onBack={onBack}
      />
    )
  }

  const waiting = room.players.length < 2 && !room.started
  const wyr = room.wyr
  const myId = getStablePlayerId()
  const myPlayer = room.players.find((p) => p.id === myId) ?? null
  const opponent = room.players.find((p) => p.id !== myId) ?? null
  const serverMyVote = wyr?.votes[myId] ?? null
  const myVote = serverMyVote ?? leavingChoice
  const finished = wyr?.phase === 'finished'
  const lastIsFinal =
    Boolean(wyr?.revealed) && (wyr?.questionIndex ?? 0) >= (wyr?.total ?? 1) - 1

  const streak = wyr?.streak ?? 0
  const matches = wyr?.matches ?? 0
  const answered = wyr?.answered ?? 0
  const bestStreak = wyr?.bestStreak ?? 0

  const bothPlayers = room.players.length === 2
  const opponentVote = opponent ? wyr?.votes[opponent.id] ?? null : null
  const matched =
    bothPlayers && serverMyVote && opponentVote ? serverMyVote === opponentVote : false
  const revealPending = Boolean(wyr?.revealed && !opponentFaceUp)
  const revealDone = Boolean(wyr?.revealed && opponentFaceUp)

  // El estado de ronda no va en el header (misma idea que los otros minijuegos).
  const status = ''

  const compatibility = answered > 0 ? Math.round((matches / answered) * 100) : 0
  const history = wyr?.history ?? []
  const agreements = history.filter((h) => h.matched)
  const disagreements = history.filter((h) => !h.matched)
  const tone = compatibilityTone(compatibility)
  const reviewItems = reviewTab === 'matches' ? agreements : disagreements
  const diffsCount = disagreements.length
  const ringStyle = {
    background: `conic-gradient(#7ec8a3 ${compatibility}%, rgba(255,255,255,0.12) 0)`,
  }

  if (waiting) {
    return (
      <WaitingRoom
        roomId={room.roomId}
        onBack={onBack}
        hint="Comparte el código para que tu pareja se una. Puedes cambiar de app; la sala se mantiene unos minutos."
        theme="wyr"
      />
    )
  }

  function vote(choice: WyrChoice) {
    if (Date.now() < suppressClickUntilRef.current) return
    if (!connected || serverMyVote || leavingChoice || wyr?.revealed || finished) return
    setLeavingChoice(choice)
    later(280, () => setDuelEntered(true))
    socket.emit('wyrVote', { choice })
  }

  const myAnswerText = myVote
    ? myVote === 'a'
      ? wyr?.question.a
      : wyr?.question.b
    : null
  const opponentAnswerText = opponentVote
    ? opponentVote === 'a'
      ? wyr?.question.a
      : wyr?.question.b
    : null

  return (
    <div className="mini-game wyr-theme">
      <MiniToolbar
        roomId={room.roomId}
        localPlayerId={myId}
        players={room.players}
        waitingRejoin={Boolean(room.waitingRejoin)}
        onMenu={onBack}
        center={status}
        rightExtra={
          <span className="wyr-toolbar-actions">
            <button
              type="button"
              className="wyr-icon-btn"
              onClick={() => setRulesOpen(true)}
              title="Reglas"
              aria-label="Reglas del juego"
            >
              <span className="wyr-icon-glyph" aria-hidden>
                ?
              </span>
            </button>
          </span>
        }
      />

      {finished && wyr ? (
        <div
          className={`wyr-summary ${dragScrolling ? 'drag-scrolling' : ''}`}
          {...dragScrollProps}
        >
          <header className="wyr-summary-hero">
            <div className="wyr-compat-ring" style={ringStyle} aria-hidden>
              <div className="wyr-compat-core">
                <span className="wyr-compat-pct">{compatibility}%</span>
                <span className="wyr-compat-label">compatibles</span>
              </div>
            </div>
            <div className="wyr-summary-copy">
              <h2 className="wyr-summary-title">{tone.title}</h2>
              <p className="wyr-summary-note">{tone.note}</p>
            </div>
          </header>

          <div className="wyr-stat-row" role="list">
            <div className="wyr-stat" role="listitem">
              <span className="wyr-stat-value">{matches}</span>
              <span className="wyr-stat-label">Coincidencias</span>
            </div>
            <div className="wyr-stat" role="listitem">
              <span className="wyr-stat-value">{diffsCount}</span>
              <span className="wyr-stat-label">Distintas</span>
            </div>
            <div className="wyr-stat" role="listitem">
              <span className="wyr-stat-value">{bestStreak}</span>
              <span className="wyr-stat-label">Mejor racha</span>
            </div>
          </div>

          <div className="wyr-review">
            <div className="wyr-review-tabs" role="tablist" aria-label="Revisar respuestas">
              <button
                type="button"
                id="wyr-tab-matches"
                role="tab"
                aria-selected={reviewTab === 'matches'}
                aria-controls="wyr-review-panel"
                className={reviewTab === 'matches' ? 'active' : ''}
                onClick={() => setReviewTab('matches')}
              >
                Coincidieron ({matches})
              </button>
              <button
                type="button"
                id="wyr-tab-diffs"
                role="tab"
                aria-selected={reviewTab === 'diffs'}
                aria-controls="wyr-review-panel"
                className={reviewTab === 'diffs' ? 'active' : ''}
                onClick={() => setReviewTab('diffs')}
              >
                Distintas ({diffsCount})
              </button>
            </div>

            {reviewItems.length > 0 ? (
              <ul
                className="wyr-review-list"
                id="wyr-review-panel"
                role="tabpanel"
                aria-labelledby={reviewTab === 'matches' ? 'wyr-tab-matches' : 'wyr-tab-diffs'}
              >
                {reviewItems.map((entry) => (
                  <WyrHistoryCard key={entry.questionId} entry={entry} players={room.players} />
                ))}
              </ul>
            ) : (
              <p className="wyr-review-empty">
                {reviewTab === 'matches'
                  ? 'No hubo coincidencias en esta ronda.'
                  : '¡Coincidieron en todas las preguntas!'}
              </p>
            )}
          </div>

          <div className="wyr-summary-actions">
            <button type="button" className="primary" onClick={() => socket.emit('wyrRestart')}>
              Otra ronda
            </button>
            <button type="button" className="ghost" onClick={onBack}>
              Menú
            </button>
          </div>
        </div>
      ) : !wyr ? (
        <div className="wyr-wrap">
          <p className="mini-play-note">Cargando pregunta…</p>
        </div>
      ) : (
        <div
          className={`wyr-wrap wyr-card-wrap ${dragScrolling ? 'drag-scrolling' : ''}`}
          {...dragScrollProps}
        >
          <div className="wyr-react-stage" aria-hidden={!reaction}>
            <MiniReactFloat reaction={reaction} />
          </div>
          <p className="wyr-question-eyebrow">
            Pregunta {(wyr.questionIndex ?? 0) + 1} / {wyr.total}
          </p>
          <h2 className="wyr-prompt">¿Qué prefieres?</h2>

          {!myVote || (leavingChoice && !duelEntered) ? (
            <div
              className={`wyr-card-row is-choosing ${leavingChoice ? 'is-leaving' : ''}`}
              role="group"
              aria-label="Elige una opción"
            >
              {(['a', 'b'] as WyrChoice[]).map((choice) => {
                const text = choice === 'a' ? wyr.question.a : wyr.question.b
                const selected = leavingChoice === choice || serverMyVote === choice
                return (
                  <button
                    key={choice}
                    type="button"
                    className={`wyr-play-card wyr-choice-card ${answerLengthClass(text)} ${
                      selected ? 'is-selected' : ''
                    }`}
                    disabled={Boolean(serverMyVote || leavingChoice || !connected)}
                    aria-pressed={selected}
                    onClick={() => vote(choice)}
                  >
                    <span className="wyr-card-ornament" aria-hidden />
                    <span className="wyr-card-answer">{text}</span>
                    <span className="wyr-card-action">
                      {!connected ? 'Sin conexión…' : selected ? 'Elegida' : 'Toca para elegir'}
                    </span>
                  </button>
                )
              })}
              <span className="wyr-card-vs" aria-hidden>
                o
              </span>
            </div>
          ) : (
            <div className="wyr-duel-stage">
              <div
                className={`wyr-card-row is-duel ${
                  revealDone ? (matched ? 'is-match' : 'is-diff') : ''
                }`}
              >
                <div className="wyr-duel-slot">
                  <span className="wyr-player-label" style={{ color: myPlayer?.color }}>
                    {myPlayer?.name ?? 'Tú'} · Tú
                  </span>
                  <article
                    className={`wyr-play-card wyr-duel-card is-mine ${answerLengthClass(
                      myAnswerText ?? '',
                    )}`}
                    aria-label={`Tu respuesta: ${myAnswerText ?? 'Sin respuesta'}`}
                  >
                    <span className="wyr-card-ornament" aria-hidden />
                    <span className="wyr-card-answer">{myAnswerText ?? 'Sin respuesta'}</span>
                    <span className="wyr-card-action">Tu elección</span>
                  </article>
                </div>

                <div className="wyr-duel-slot">
                  <span className="wyr-player-label" style={{ color: opponent?.color }}>
                    {opponent?.name ?? 'Tu pareja'}
                  </span>
                  <article
                    className={`wyr-play-card wyr-flip-card ${opponentFaceUp ? 'is-face-up' : ''}`}
                    aria-label={
                      opponentFaceUp
                        ? `Respuesta de ${opponent?.name ?? 'tu pareja'}: ${opponentAnswerText ?? 'Sin respuesta'}`
                        : `Carta boca abajo de ${opponent?.name ?? 'tu pareja'}`
                    }
                  >
                    <div className="wyr-flip-inner">
                      <div className="wyr-card-face wyr-card-back" aria-hidden={opponentFaceUp}>
                        <span className="wyr-back-pattern" aria-hidden />
                        <span className="wyr-back-mark" aria-hidden>
                          ?
                        </span>
                        <span className="wyr-card-action">
                          {wyr.revealed ? 'Lista para revelar' : 'Esperando elección…'}
                        </span>
                      </div>
                      <div className="wyr-card-face wyr-card-front" aria-hidden={!opponentFaceUp}>
                        {opponentFaceUp && (
                          <>
                            <span className="wyr-card-ornament" aria-hidden />
                            <span
                              className={`wyr-card-answer ${answerLengthClass(opponentAnswerText ?? '')}`}
                            >
                              {opponentAnswerText ?? 'Sin respuesta'}
                            </span>
                            <span className="wyr-card-action">Su elección</span>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                </div>

                {countdown !== null && (
                  <div className="wyr-countdown" role="status" aria-live="polite" aria-label={`Revelando en ${countdown}`}>
                    <span key={countdown} className="wyr-countdown-number">
                      {countdown}
                    </span>
                  </div>
                )}
              </div>

              <p className="wyr-stage-note" aria-live="polite">
                {revealDone
                  ? matched
                    ? streak > 1
                      ? `¡Coincidieron! · Racha ×${streak}`
                      : '¡Coincidieron!'
                    : 'Opiniones distintas'
                  : wyr.revealed
                    ? 'Ambas cartas están listas…'
                    : 'Tu carta está lista. Esperando a tu pareja…'}
              </p>

              <div className="wyr-next-slot">
                {revealDone && (
                  <button type="button" className="primary wyr-next-btn" onClick={() => socket.emit('wyrNext')}>
                    {lastIsFinal ? 'Ver resumen' : 'Siguiente pregunta'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {wyr && <MiniReactDock socket={socket} />}

      {rulesOpen && (
        <div
          className="wyr-rules-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Reglas del juego"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRulesOpen(false)
          }}
        >
          <div className="wyr-rules-card">
            <p className="wyr-rules-eyebrow">¿Qué prefieres?</p>
            <h2>Cómo jugar</h2>
            <ol className="wyr-help-list">
              <li>
                En cada ronda aparecen <strong>dos opciones</strong>. Elige la que más te
                convenza.
              </li>
              <li>
                Cuando ambos han elegido, se <strong>revelan</strong> las cartas a la vez.
              </li>
              <li>
                Si coinciden, suman una coincidencia (y racha). Si no, quedan como opiniones
                distintas.
              </li>
              <li>
                Al terminar todas las preguntas verán el <strong>resumen</strong> de
                compatibilidad.
              </li>
            </ol>
            <button type="button" className="primary" onClick={() => setRulesOpen(false)}>
              Entendido
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
