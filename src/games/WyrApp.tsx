import { useEffect, useState } from 'react'
import { WaitingRoom } from '../components/WaitingRoom'
import type { AppSocket } from '../socket'
import { MiniLobby } from './MiniLobby'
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

function compatibilityTone(pct: number) {
  if (pct >= 75) return { title: '¡Qué sintonía!', note: 'Casi siempre eligieron lo mismo.' }
  if (pct >= 50) return { title: 'Buen equilibrio', note: 'Coinciden en lo esencial y se retan en lo demás.' }
  if (pct >= 25) return { title: 'Opiniones distintas', note: 'Hay mucho de qué hablar — y eso también une.' }
  return { title: 'Mundos diferentes', note: 'Pocas coincidencias, pero ya se conocen mejor.' }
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
          {players.map((p) => (
            <span key={p.id} className="wyr-review-vote">
              <span className="wyr-review-name" style={{ color: p.color }}>
                {p.name}
              </span>
              {entry.votes[p.id] === 'a' ? entry.aLabel : entry.bLabel}
            </span>
          ))}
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
  const myVote = wyr?.votes[myId] ?? null
  const finished = wyr?.phase === 'finished'
  const lastIsFinal =
    Boolean(wyr?.revealed) && (wyr?.questionIndex ?? 0) >= (wyr?.total ?? 1) - 1

  const streak = wyr?.streak ?? 0
  const matches = wyr?.matches ?? 0
  const answered = wyr?.answered ?? 0
  const bestStreak = wyr?.bestStreak ?? 0

  const status = waiting
    ? 'Esperando pareja…'
    : finished
      ? 'Fin de la ronda'
      : wyr?.revealed
        ? room.players.length === 2 &&
          wyr.votes[room.players[0].id] === wyr.votes[room.players[1].id]
          ? streak > 1
            ? `¡Coincidieron! · Racha ${streak}`
            : '¡Coincidieron!'
          : 'Opiniones distintas'
        : myVote
          ? 'Esperando a tu pareja…'
          : 'Elige una opción'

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

  return (
    <div className="mini-game wyr-theme">
      <MiniToolbar
        roomId={room.roomId}
        localPlayerId={myId}
        players={room.players}
        onMenu={onBack}
        center={status}
        leftExtra={
          <span className="timer subtle">
            {finished
              ? `${matches}/${answered} · ${compatibility}%`
              : answered > 0
                ? `${(wyr?.questionIndex ?? 0) + 1}/${wyr?.total ?? 0} · ${matches}/${answered}${
                    streak > 0 ? ` · racha ${streak}` : ''
                  }`
                : `${(wyr?.questionIndex ?? 0) + 1}/${wyr?.total ?? 0}`}
          </span>
        }
      />

      {finished && wyr ? (
        <div className="wyr-summary">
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
                role="tab"
                aria-selected={reviewTab === 'matches'}
                className={reviewTab === 'matches' ? 'active' : ''}
                onClick={() => setReviewTab('matches')}
              >
                Coincidieron ({matches})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={reviewTab === 'diffs'}
                className={reviewTab === 'diffs' ? 'active' : ''}
                onClick={() => setReviewTab('diffs')}
              >
                Distintas ({diffsCount})
              </button>
            </div>

            {reviewItems.length > 0 ? (
              <ul className="wyr-review-list" role="tabpanel">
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
      ) : (
        <div className="wyr-wrap">
          {!wyr?.revealed ? (
            <>
              <h2 className="wyr-prompt">¿Qué prefieres?</h2>
              {myVote && (
                <p className="mini-play-note">Listo. Esperando a tu pareja…</p>
              )}
              <div className={`wyr-choices ${myVote ? 'is-locked' : ''}`}>
                <button
                  type="button"
                  className={`wyr-option ${myVote === 'a' ? 'active' : ''}`}
                  disabled={Boolean(myVote)}
                  onClick={() => socket.emit('wyrVote', { choice: 'a' })}
                >
                  {wyr?.question.a}
                </button>
                <span className="wyr-or">o</span>
                <button
                  type="button"
                  className={`wyr-option ${myVote === 'b' ? 'active' : ''}`}
                  disabled={Boolean(myVote)}
                  onClick={() => socket.emit('wyrVote', { choice: 'b' })}
                >
                  {wyr?.question.b}
                </button>
              </div>
            </>
          ) : (
            <div
              className={`wyr-reveal ${
                room.players.length === 2 &&
                wyr.votes[room.players[0].id] === wyr.votes[room.players[1].id]
                  ? 'is-match'
                  : 'is-diff'
              }`}
            >
              <div className="mini-result">
                <p className="mini-result-eyebrow">
                  Pregunta {(wyr.questionIndex ?? 0) + 1} / {wyr.total}
                </p>
                <h2 className="mini-result-title">
                  {room.players.length === 2 &&
                  wyr.votes[room.players[0].id] === wyr.votes[room.players[1].id]
                    ? streak > 1
                      ? `¡Coincidieron! · Racha ×${streak}`
                      : '¡Coincidieron!'
                    : 'Opiniones distintas'}
                </h2>
                <p className="mini-result-note">
                  {room.players.length === 2 &&
                  wyr.votes[room.players[0].id] === wyr.votes[room.players[1].id]
                    ? 'Misma vibra en esta.'
                    : 'Buen tema para charlar un rato.'}
                </p>
              </div>
              <ul className="wyr-reveal-list">
                {room.players.map((p) => (
                  <li key={p.id}>
                    <span className="wyr-reveal-name" style={{ color: p.color }}>
                      {p.name}
                    </span>
                    <span>{wyr.votes[p.id] === 'a' ? wyr.question.a : wyr.question.b}</span>
                  </li>
                ))}
              </ul>
              <button type="button" className="primary" onClick={() => socket.emit('wyrNext')}>
                {lastIsFinal ? 'Ver resumen' : 'Siguiente pregunta'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
