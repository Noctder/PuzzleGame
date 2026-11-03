import { useEffect, useState } from 'react'
import { WaitingRoom } from '../components/WaitingRoom'
import type { AppSocket } from '../socket'
import { ADIVINA_CHARACTERS, type AdivinaCharacter } from './adivinaRoster'
import { AQ_QUESTIONS, aqCharacter, aqShouldFlipDown } from './adivinaLogic'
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
  const [pendingAsk, setPendingAsk] = useState<string | null>(null)
  /** Reloj local para caducar brillo / banner sin esperar otro evento. */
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
    const t2 = window.setTimeout(() => setNowMs(Date.now()), 12000)
    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
    }
  }, [lastAnswerAt])

  if (!room) {
    return (
      <MiniLobby
        socket={socket}
        connected={connected}
        kind="adivina"
        title="Adivina quién"
        blurb="Elige un personaje en secreto, pregunta por rasgos y adivina el del rival."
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
  const myTurn = Boolean(aq && aq.phase === 'playing' && aq.turnPlayerId === myId)
  const picking = aq?.phase === 'picking'
  const finished = aq?.phase === 'finished'
  const iWon = Boolean(finished && aq?.winnerId === myId)
  const winnerName =
    aq?.winnerId ? room.players.find((p) => p.id === aq.winnerId)?.name ?? '…' : null
  const opp = room.players.find((p) => p.id !== myId)
  const myScore = aq?.scores?.[myId] ?? 0
  const oppScore = opp && aq?.scores ? (aq.scores[opp.id] ?? 0) : 0
  const oppSecret =
    finished && aq?.secrets && opp
      ? aqCharacter(aq.secrets[opp.id])
      : undefined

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
    bannerText = `Turno de ${opp?.name ?? 'tu pareja'}`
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

    // flip siempre disponible en playing
    socket.emit('aqFlip', { characterId: character.id })
  }

  function askQuestion(questionId: string) {
    if (!myTurn || finished || room?.waitingRejoin) return
    setPendingAsk(questionId)
    socket.emit('aqAsk', { questionId })
    window.setTimeout(() => setPendingAsk(null), 400)
  }

  const upCount = aq
    ? Object.values(aq.myBoard).filter(Boolean).length
    : ADIVINA_CHARACTERS.length

  /** Brillo en caras a bajar: solo quien preguntó, unos segundos tras la respuesta. */
  const hintAnswer =
    aq?.lastAnswer &&
    aq.lastAnswer.by === myId &&
    aq.phase === 'playing' &&
    nowMs - aq.lastAnswer.at < 12000
      ? aq.lastAnswer
      : null

  const hintFlipIds = hintAnswer
    ? new Set(
        ADIVINA_CHARACTERS.filter(
          (c) =>
            aq?.myBoard?.[c.id] !== false &&
            aqShouldFlipDown(c, hintAnswer.questionId, hintAnswer.answer),
        ).map((c) => c.id),
      )
    : null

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

          <div className="aq-board-frame">
            <div className="aq-board" role="list">
              {ADIVINA_CHARACTERS.map((c) => {
                const up = aq?.myBoard?.[c.id] !== false
                const isSecretPick = picking && !aq?.mySecretId
                const isGuessTarget = mode === 'guess' && myTurn
                const dim = !up && !picking
                const shouldFlip = Boolean(up && hintFlipIds?.has(c.id))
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
                      shouldFlip ? 'is-flip-hint' : '',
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
                : `${winnerName ?? 'Tu pareja'} acertó antes que tú.`}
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

      {mode === 'ask' && myTurn && !finished && !picking && (
        <div className="aq-modal aq-ask-modal" role="dialog" aria-modal="true">
          <div className="aq-modal-card aq-ask-card">
            <div className="aq-ask-sheet-head">
              <h2>Preguntas</h2>
              <button type="button" className="aq-ask-close" onClick={() => setMode('flip')}>
                Cerrar
              </button>
            </div>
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

      {helpOpen && (
        <div className="aq-modal" role="dialog" aria-modal="true">
          <div className="aq-modal-card">
            <h2>Cómo jugar</h2>
            <ol>
              <li>Cada uno elige un personaje en secreto.</li>
              <li>En tu turno pregunta por un rasgo (sí/no) o intenta adivinar.</li>
              <li>Baja las caras que no encajan con las respuestas.</li>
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
