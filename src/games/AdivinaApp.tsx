import { useEffect, useState } from 'react'
import { WaitingRoom } from '../components/WaitingRoom'
import type { AppSocket } from '../socket'
import { ADIVINA_CHARACTERS, type AdivinaCharacter } from './adivinaRoster'
import { AQ_QUESTIONS, aqCharacter } from './adivinaLogic'
import { MiniLobby } from './MiniLobby'
import { MiniReactDock, MiniReactFloat, useMiniReaction } from './MiniReact'
import { MiniToolbar } from './MiniToolbar'
import { getStablePlayerId } from './playerId'
import type { MiniRoomSnapshot } from './minitypes'
import { useMiniResume } from './useMiniResume'
import './adivina.css'

type Props = {
  socket: AppSocket
  connected: boolean
  onBack: () => void
  initialRoom?: MiniRoomSnapshot
  initialPlayerName?: string
}

type Mode = 'flip' | 'ask' | 'guess'

function FaceSprite({
  character,
  className = '',
}: {
  character: AdivinaCharacter
  className?: string
}) {
  return (
    <img
      className={`aq-sprite ${className}`.trim()}
      src={character.src}
      alt={character.name}
      draggable={false}
    />
  )
}

export function AdivinaApp({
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
  const [mode, setMode] = useState<Mode>('flip')
  const [helpOpen, setHelpOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [pendingAsk, setPendingAsk] = useState<string | null>(null)
  const [customAsk, setCustomAsk] = useState('')
  /** Reloj local para caducar banner sin esperar otro evento. */
  const [nowMs, setNowMs] = useState(() => Date.now())
  const reaction = useMiniReaction(socket)

  useEffect(() => {
    const onUpdate = (next: MiniRoomSnapshot) => setRoom(next)
    socket.on('miniRoomUpdated', onUpdate)
    return () => {
      socket.off('miniRoomUpdated', onUpdate)
    }
  }, [socket])

  useMiniResume(socket, room, setRoom, 'adivina', playerName)

  useEffect(() => {
    if (room?.aq?.phase === 'picking') setMode('flip')
    if (room?.aq?.phase === 'playing') setMode((m) => (m === 'flip' ? 'ask' : m))
  }, [room?.aq?.phase])

  const lastAnswerAt = room?.aq?.lastAnswer?.at ?? 0
  useEffect(() => {
    if (!lastAnswerAt) return
    setNowMs(Date.now())
    const t1 = window.setTimeout(() => setNowMs(Date.now()), 4500)
    return () => {
      window.clearTimeout(t1)
    }
  }, [lastAnswerAt])

  const stableId = getStablePlayerId()
  const pendingBy = room?.aq?.pendingQuestion?.by
  const pendingAt = room?.aq?.pendingQuestion?.at
  // Cierra el modal de preguntar solo cuando el server confirma la pregunta pendiente
  useEffect(() => {
    if (!pendingAsk) return
    if (pendingBy === stableId && pendingAt) {
      setCustomAsk('')
      setPendingAsk(null)
      setMode('flip')
      return
    }
    const t = window.setTimeout(() => setPendingAsk(null), 1200)
    return () => window.clearTimeout(t)
  }, [pendingAsk, pendingBy, pendingAt, stableId])

  if (!room) {
    return (
      <MiniLobby
        socket={socket}
        connected={connected}
        kind="adivina"
        title="Adivina quién"
        blurb="Elige un personaje en secreto. Pregunta a tu rival y responde Sí o No."
        onJoined={(r, name) => {
          setPlayerName(name)
          setRoom(r)
        }}
        onBack={onBack}
      />
    )
  }

  const myId = getStablePlayerId()
  const isHost = room.hostId === myId
  const aq = room.aq
  const waiting = room.players.length < 2 && !room.started

  if (waiting) {
    return (
      <WaitingRoom
        roomId={room.roomId}
        onBack={onBack}
        hint="Comparte el código. Cuando entren los dos, cada uno elige su personaje secreto."
        theme="adivina"
      />
    )
  }

  const mySecret = aqCharacter(aq?.mySecretId)
  const pending = aq?.pendingQuestion ?? null
  const waitingAnswer = Boolean(pending)
  const iMustAnswer = Boolean(pending && pending.by !== myId)
  const iAskedPending = Boolean(pending && pending.by === myId)
  const myTurn = Boolean(
    aq && aq.phase === 'playing' && aq.turnPlayerId === myId && !waitingAnswer,
  )
  const picking = aq?.phase === 'picking'
  const finished = aq?.phase === 'finished'
  const iWon = Boolean(finished && aq?.winnerId === myId)
  const winnerName =
    aq?.winnerId ? room.players.find((p) => p.id === aq.winnerId)?.name ?? '…' : null
  const opp = room.players.find((p) => p.id !== myId)
  const askerName =
    pending ? room.players.find((p) => p.id === pending.by)?.name ?? 'Tu rival' : null
  const myScore = aq?.scores?.[myId] ?? 0
  const oppScore = opp && aq?.scores ? (aq.scores[opp.id] ?? 0) : 0
  const oppSecret =
    finished && aq?.secrets && opp ? aqCharacter(aq.secrets[opp.id]) : undefined
  const history = aq?.history ?? []

  let bannerText: string | null = null
  let bannerTone: 'turn' | 'wait' | 'pick' | 'ready' | 'yes' | 'no' | 'win' | 'lose' = 'wait'

  if (finished) {
    bannerText = iWon ? '¡Adivinaste!' : `${winnerName ?? 'Rival'} acertó`
    bannerTone = iWon ? 'win' : 'lose'
  } else if (picking) {
    if (!aq?.mySecretId) {
      bannerText = 'Elige tu personaje secreto'
      bannerTone = 'pick'
    } else if (!aq.opponentReady) {
      bannerText = 'Esperando al rival…'
      bannerTone = 'wait'
    } else {
      bannerText = '¡Listos!'
      bannerTone = 'ready'
    }
  } else if (iMustAnswer && pending) {
    bannerText = `${askerName ?? 'Tu rival'} pregunta`
    bannerTone = 'pick'
  } else if (iAskedPending) {
    bannerText = `Esperando respuesta de ${opp?.name ?? 'tu rival'}…`
    bannerTone = 'wait'
  } else if (aq?.lastAnswer && nowMs - aq.lastAnswer.at < 4500) {
    bannerText = `${aq.lastAnswer.label} → ${aq.lastAnswer.answer ? 'Sí' : 'No'}`
    bannerTone = aq.lastAnswer.answer ? 'yes' : 'no'
  } else if (aq?.lastGuess && !aq.lastGuess.hit) {
    const name = aqCharacter(aq.lastGuess.characterId)?.name ?? '…'
    bannerText =
      aq.lastGuess.by === myId ? `No es ${name}` : `Falló con ${name}`
    bannerTone = 'no'
  } else if (myTurn) {
    bannerText = mode === 'guess' ? 'Elige a quién adivinas' : 'Tu turno · pregunta o adivina'
    bannerTone = 'turn'
  } else {
    bannerText = `Turno de ${opp?.name ?? 'tu rival'}`
    bannerTone = 'wait'
  }

  function onFaceClick(character: AdivinaCharacter) {
    if (!aq || finished || room?.waitingRejoin) return

    if (picking) {
      if (aq.mySecretId) return
      socket.emit('aqPick', { characterId: character.id })
      return
    }

    if (mode === 'guess') {
      if (!myTurn) return
      socket.emit('aqGuess', { characterId: character.id })
      setMode('ask')
      return
    }

    // flip siempre disponible (también mientras esperas respuesta)
    socket.emit('aqFlip', { characterId: character.id })
  }

  function askQuestion(questionId: string) {
    if (!myTurn || finished || room?.waitingRejoin || waitingAnswer || pendingAsk) return
    setPendingAsk(questionId)
    socket.emit('aqAsk', { questionId })
  }

  function askCustomQuestion() {
    if (!myTurn || finished || room?.waitingRejoin || waitingAnswer || pendingAsk) return
    const text = customAsk.trim()
    if (text.length < 2) return
    setPendingAsk('custom')
    socket.emit('aqAsk', { customText: text })
  }

  function answerQuestion(answer: boolean) {
    if (!iMustAnswer || finished || room?.waitingRejoin) return
    socket.emit('aqAnswer', { answer })
  }

  const upCount = aq
    ? Object.values(aq.myBoard).filter(Boolean).length
    : ADIVINA_CHARACTERS.length
  const myOrderIds = aq?.myBoardOrder?.length
    ? aq.myBoardOrder
    : ADIVINA_CHARACTERS.map((c) => c.id)
  const myOrderedFaces = myOrderIds
    .map((id) => aqCharacter(id))
    .filter((c): c is AdivinaCharacter => Boolean(c))
  const mystery = aq?.opponentMystery ?? []
  const showRivalBoard = Boolean(aq && !picking && mystery.length > 0)

  return (
    <div className="mini-game aq-theme">
      <MiniToolbar
        roomId={room.roomId}
        localPlayerId={myId}
        players={room.players}
        waitingRejoin={Boolean(room.waitingRejoin)}
        onMenu={onBack}
        center=""
        playerLabel={(p) => `${p.name} (${aq?.scores?.[p.id] ?? 0})`}
        rightExtra={
          <span className="aq-toolbar-actions">
            <button
              type="button"
              className="aq-icon-btn"
              onClick={() => setHistoryOpen(true)}
              title="Historial"
              aria-label="Historial de preguntas"
              disabled={history.length === 0 && !pending}
            >
              <span className="aq-icon-glyph" aria-hidden>
                ≡
              </span>
            </button>
            <button
              type="button"
              className="aq-icon-btn"
              onClick={() => setHelpOpen(true)}
              title="Reglas"
              aria-label="Reglas del juego"
            >
              <span className="aq-icon-glyph" aria-hidden>
                ?
              </span>
            </button>
          </span>
        }
      />

      <div className="aq-wrap">
        <div className="aq-react-stage" aria-hidden={!reaction}>
          <MiniReactFloat reaction={reaction} />
        </div>

        <div className="aq-banner-slot" aria-live="polite">
          {bannerText ? (
            <p className={`aq-turn-banner is-${bannerTone}`}>{bannerText}</p>
          ) : (
            <p className="aq-turn-banner is-placeholder" aria-hidden>
              &nbsp;
            </p>
          )}
        </div>

        {history.length > 0 && !finished && !picking && (
          <div className="aq-history-strip" aria-label="Últimas preguntas">
            {[...history].reverse().slice(0, 3).map((h) => {
              const who = room.players.find((p) => p.id === h.by)?.name ?? '…'
              return (
                <span key={`${h.at}-${h.questionId}`} className="aq-history-chip">
                  <em>{who}</em> {h.label.replace(/^¿/, '').replace(/\?$/, '')} →{' '}
                  <strong className={h.answer ? 'is-yes' : 'is-no'}>
                    {h.answer ? 'Sí' : 'No'}
                  </strong>
                </span>
              )
            })}
          </div>
        )}

        <div className="aq-tray">
          <div className="aq-hud">
            <div className="aq-secret">
              <span className="aq-hud-label">Tu secreto</span>
              {mySecret ? (
                <div className="aq-secret-card">
                  <FaceSprite character={mySecret} />
                  <span className="aq-secret-name">{mySecret.name}</span>
                </div>
              ) : (
                <div className="aq-secret-card is-empty">
                  <span className="aq-secret-placeholder">?</span>
                  <span className="aq-secret-name">Sin elegir</span>
                </div>
              )}
            </div>

            <div className="aq-hud-center">
              {!picking && !finished && (
                <div className="aq-modes" role="group" aria-label="Modo">
                  <button
                    type="button"
                    className={mode === 'flip' ? 'is-on' : ''}
                    onClick={() => setMode('flip')}
                  >
                    Bajar
                  </button>
                  <button
                    type="button"
                    className={mode === 'ask' ? 'is-on' : ''}
                    disabled={!myTurn}
                    onClick={() => setMode('ask')}
                  >
                    Preguntar
                  </button>
                  <button
                    type="button"
                    className={mode === 'guess' ? 'is-on' : ''}
                    disabled={!myTurn}
                    onClick={() => setMode('guess')}
                  >
                    Adivinar
                  </button>
                </div>
              )}
              {mode === 'guess' && myTurn && !finished && (
                <p className="aq-guess-hint">Toca una cara. Si fallas, pierdes el turno.</p>
              )}
              {iAskedPending && (
                <p className="aq-guess-hint">
                  Ya preguntaste. Baja caras si quieres mientras te responden.
                </p>
              )}
            </div>

            <div className="aq-stats">
              <div className="aq-stat">
                <span className="aq-hud-label">Marcador</span>
                <strong>
                  {myScore}–{oppScore}
                </strong>
              </div>
              <div className="aq-stat">
                <span className="aq-hud-label">Alzadas</span>
                <strong>
                  {upCount}
                  <span className="aq-stat-sep">/</span>
                  {aq?.opponentUpCount ?? '—'}
                </strong>
              </div>
            </div>
          </div>

          {showRivalBoard && (
            <section
              className="aq-rival-board"
              aria-label={`Tablero de ${opp?.name ?? 'rival'}: ${aq?.opponentUpCount ?? 0} alzadas`}
            >
              <div className="aq-rival-board-head">
                <span className="aq-hud-label">Rival · {opp?.name ?? '…'}</span>
                <strong>
                  {aq?.opponentUpCount ?? 0}
                  <span className="aq-stat-sep">/</span>
                  {mystery.length || 24}
                </strong>
              </div>
              <div className="aq-rival-grid" role="list">
                {mystery.map((up, i) => (
                  <div
                    key={i}
                    role="listitem"
                    className={`aq-mystery ${up ? 'is-up' : 'is-down'}`}
                    title={up ? 'Alzada' : 'Bajada'}
                    aria-label={up ? 'Cara alzada' : 'Cara bajada'}
                  >
                    <span aria-hidden>{up ? '?' : '·'}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="aq-board-label aq-hud-label">Tu tablero</div>
          <div className="aq-board-frame">
            <div className="aq-board" role="list">
              {myOrderedFaces.map((c) => {
                const up = aq?.myBoard?.[c.id] !== false
                const isSecretPick = picking && !aq?.mySecretId
                const isGuessTarget = mode === 'guess' && myTurn
                const dim = !up && !picking
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="listitem"
                    className={[
                      'aq-face',
                      dim ? 'is-down' : '',
                      isSecretPick ? 'is-pickable' : '',
                      isGuessTarget && up ? 'is-guessable' : '',
                      aq?.mySecretId === c.id ? 'is-mine' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    disabled={
                      finished ||
                      Boolean(room.waitingRejoin) ||
                      (picking && Boolean(aq?.mySecretId)) ||
                      (mode === 'guess' && (!myTurn || !up))
                    }
                    onClick={() => onFaceClick(c)}
                    title={c.name}
                    aria-label={c.name}
                  >
                    <FaceSprite character={c} />
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        <MiniReactDock socket={socket} />
      </div>

      {finished && (
        <div
          className={`aq-victory ${iWon ? 'is-win' : 'is-lose'}`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="aq-victory-title"
        >
          <div className="aq-victory-card">
            <p className="mini-result-eyebrow">Fin de la ronda</p>
            <h2 id="aq-victory-title" className="mini-result-title">
              {iWon ? '¡Ganaste!' : `Gana ${winnerName ?? 'el rival'}`}
            </h2>
            <p className="mini-result-note">
              {iWon
                ? 'Adivinaste el personaje secreto.'
                : `${winnerName ?? 'Tu rival'} acertó antes que tú.`}
            </p>
            <div className="aq-victory-faces">
              {mySecret && (
                <div className="aq-victory-face">
                  <span className="aq-hud-label">Tu secreto</span>
                  <FaceSprite character={mySecret} />
                  <strong>{mySecret.name}</strong>
                </div>
              )}
              {oppSecret && (
                <div className="aq-victory-face">
                  <span className="aq-hud-label">Secreto rival</span>
                  <FaceSprite character={oppSecret} />
                  <strong>{oppSecret.name}</strong>
                </div>
              )}
            </div>
            <p className="aq-victory-score">
              Marcador {myScore}–{oppScore}
            </p>
            <div className="aq-victory-actions">
              {isHost ? (
                <button
                  type="button"
                  className="primary"
                  onClick={() => socket.emit('aqRematch')}
                >
                  Otra ronda
                </button>
              ) : (
                <p className="aq-side-hint">Espera a que el anfitrión reinicie.</p>
              )}
              <button type="button" className="ghost" onClick={onBack}>
                Salir de la sala
              </button>
            </div>
          </div>
        </div>
      )}

      {iMustAnswer && pending && !finished && (
        <div className="aq-modal aq-answer-modal" role="dialog" aria-modal="true">
          <div className="aq-modal-card aq-answer-card">
            <p className="aq-answer-eyebrow">Te pregunta {askerName ?? 'tu rival'}</p>
            <h2>{pending.label}</h2>
            <p className="aq-answer-hint">
              Mira tu secreto y responde con honestidad. Luego te tocará preguntar.
            </p>
            <div className="aq-answer-actions">
              <button type="button" className="primary aq-answer-yes" onClick={() => answerQuestion(true)}>
                Sí
              </button>
              <button type="button" className="ghost aq-answer-no" onClick={() => answerQuestion(false)}>
                No
              </button>
            </div>
          </div>
        </div>
      )}

      {mode === 'ask' && myTurn && !finished && !picking && (
        <div className="aq-modal aq-ask-modal" role="dialog" aria-modal="true">
          <div className="aq-modal-card aq-ask-card">
            <div className="aq-ask-sheet-head">
              <h2>Preguntas</h2>
              <button type="button" className="aq-ask-close" onClick={() => setMode('flip')}>
                Cerrar
              </button>
            </div>
            <p className="aq-ask-note">
              Escribe tu pregunta o elige una de la lista. Tu rival responderá Sí o No.
            </p>
            <form
              className="aq-custom-ask"
              onSubmit={(e) => {
                e.preventDefault()
                askCustomQuestion()
              }}
            >
              <input
                type="text"
                value={customAsk}
                maxLength={80}
                placeholder="Ej. ¿Tiene el pelo largo?"
                aria-label="Escribe tu pregunta"
                onChange={(e) => setCustomAsk(e.target.value)}
                autoComplete="off"
              />
              <button
                type="submit"
                className="primary"
                disabled={customAsk.trim().length < 2 || pendingAsk === 'custom'}
              >
                Preguntar
              </button>
            </form>
            <p className="aq-ask-or">o elige una rápida</p>
            <div className="aq-question-list">
              {AQ_QUESTIONS.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  className={pendingAsk === q.id ? 'is-pending' : ''}
                  onClick={() => askQuestion(q.id)}
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            className="aq-modal-backdrop"
            aria-label="Cerrar"
            onClick={() => setMode('flip')}
          />
        </div>
      )}

      {historyOpen && (
        <div className="aq-modal" role="dialog" aria-modal="true">
          <div className="aq-modal-card aq-history-modal">
            <h2>Historial</h2>
            {history.length === 0 ? (
              <p className="aq-side-hint">Aún no hay preguntas respondidas.</p>
            ) : (
              <ol className="aq-history-list">
                {[...history].reverse().map((h) => {
                  const who = room.players.find((p) => p.id === h.by)?.name ?? '…'
                  const answered =
                    room.players.find((p) => p.id === h.answeredBy)?.name ?? '…'
                  return (
                    <li key={`${h.at}-${h.questionId}-${h.by}`}>
                      <span className="aq-history-who">{who}</span> preguntó{' '}
                      <em>{h.label}</em>
                      <br />
                      <span className="aq-history-reply">
                        {answered}:{' '}
                        <strong className={h.answer ? 'is-yes' : 'is-no'}>
                          {h.answer ? 'Sí' : 'No'}
                        </strong>
                      </span>
                    </li>
                  )
                })}
              </ol>
            )}
            <button type="button" className="primary" onClick={() => setHistoryOpen(false)}>
              Cerrar
            </button>
          </div>
          <button
            type="button"
            className="aq-modal-backdrop"
            aria-label="Cerrar"
            onClick={() => setHistoryOpen(false)}
          />
        </div>
      )}

      {helpOpen && (
        <div className="aq-modal" role="dialog" aria-modal="true">
          <div className="aq-modal-card">
            <h2>Cómo jugar</h2>
            <ol>
              <li>Cada uno elige un personaje en secreto.</li>
              <li>
                En tu turno lanzas una pregunta; <strong>tu rival responde Sí o No</strong>.
              </li>
              <li>Baja a mano las caras que no encajen (no se bajan solas).</li>
              <li>
                Arriba ves el tablero del rival solo con <strong>?</strong> (alzadas/bajadas), sin
                saber qué caras son.
              </li>
              <li>Quien adivine el secreto del rival gana la ronda.</li>
            </ol>
            <button type="button" className="primary" onClick={() => setHelpOpen(false)}>
              Entendido
            </button>
          </div>
          <button
            type="button"
            className="aq-modal-backdrop"
            aria-label="Cerrar"
            onClick={() => setHelpOpen(false)}
          />
        </div>
      )}
    </div>
  )
}
