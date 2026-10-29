import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { WaitingRoom } from '../components/WaitingRoom'
import type { AppSocket } from '../socket'
import { AH_ALPHABET, AH_MAX_WRONG, type AhMode, type AhVersusCard } from './ahorcadoLogic'
import { MiniLobby } from './MiniLobby'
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

/** Mono ahorcado por etapas (0 = solo horca, 6 = completo). */
function HangmanFigure({ wrong, compact }: { wrong: number; compact?: boolean }) {
  const w = Math.max(0, Math.min(wrong, AH_MAX_WRONG))
  const gid = useId().replace(/:/g, '')
  return (
    <svg
      className={`ah-figure ${compact ? 'is-compact' : ''}`}
      viewBox="0 0 200 240"
      role="img"
      aria-label={`Fallos: ${w} de ${AH_MAX_WRONG}`}
    >
      <defs>
        <linearGradient id={`ah-wood-${gid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#c4a574" />
          <stop offset="100%" stopColor="#8b6914" />
        </linearGradient>
      </defs>
      <path
        d="M20 220 H180"
        stroke={`url(#ah-wood-${gid})`}
        strokeWidth="10"
        strokeLinecap="round"
      />
      <path
        d="M55 220 V30"
        stroke={`url(#ah-wood-${gid})`}
        strokeWidth="10"
        strokeLinecap="round"
      />
      <path
        d="M51 30 H100"
        stroke={`url(#ah-wood-${gid})`}
        strokeWidth="10"
        strokeLinecap="round"
      />
      <path d="M100 30 V58" stroke="#d4a574" strokeWidth="4" strokeLinecap="round" />

      {w >= 1 && (
        <circle cx="100" cy="78" r="18" fill="none" stroke="#f8fafc" strokeWidth="4" />
      )}
      {w >= 2 && (
        <path d="M100 96 V155" stroke="#f8fafc" strokeWidth="4" strokeLinecap="round" />
      )}
      {w >= 3 && (
        <path d="M100 110 L72 138" stroke="#f8fafc" strokeWidth="4" strokeLinecap="round" />
      )}
      {w >= 4 && (
        <path d="M100 110 L128 138" stroke="#f8fafc" strokeWidth="4" strokeLinecap="round" />
      )}
      {w >= 5 && (
        <path d="M100 155 L76 195" stroke="#f8fafc" strokeWidth="4" strokeLinecap="round" />
      )}
      {w >= 6 && (
        <path d="M100 155 L124 195" stroke="#f8fafc" strokeWidth="4" strokeLinecap="round" />
      )}
    </svg>
  )
}

function WordMask({
  mask,
  revealedWord,
  finished,
  label,
}: {
  mask: string[]
  revealedWord: string | null
  finished: boolean
  label: string
}) {
  return (
    <div className="ah-mask" aria-label={label}>
      {mask.map((ch, i) => (
        <span
          key={`${i}-${ch}`}
          className={`ah-slot ${ch !== '_' ? 'is-open' : ''} ${
            finished && ch === '_' ? 'is-missed' : ''
          }`}
        >
          {finished && revealedWord ? revealedWord[i] : ch === '_' ? '' : ch}
        </span>
      ))}
    </div>
  )
}

const AH_CARD_BACK = '/ah/reverso.jpg?v=1'
/** Retraso entre cartas + duración vuelo + giro (debe coincidir con CSS). */
const AH_DEAL_STAGGER_MS = 200
const AH_DEAL_FLY_MS = 560
const AH_DEAL_FLIP_MS = 480
const AH_DEAL_TOTAL_MS = (n: number) =>
  80 + Math.max(0, n - 1) * AH_DEAL_STAGGER_MS + AH_DEAL_FLY_MS + AH_DEAL_FLIP_MS

function VersusCard({
  card,
  selected,
  disabled,
  dealIndex,
  dealReady,
  animateDeal,
  dealDx,
  dealDy,
  dealScale,
  cardRef,
  onPick,
}: {
  card: AhVersusCard
  selected?: boolean
  disabled?: boolean
  dealIndex: number
  /** Ya se puede elegir (animación terminada o reduce-motion). */
  dealReady: boolean
  /** Lanza CSS de vuelo + giro 3D. */
  animateDeal: boolean
  dealDx: number
  dealDy: number
  /** Escala inicial ≈ tamaño del mazo / tamaño de la carta. */
  dealScale: number
  cardRef?: (el: HTMLButtonElement | null) => void
  onPick?: () => void
}) {
  const [imgFailed, setImgFailed] = useState(false)
  return (
    <button
      type="button"
      ref={cardRef}
      className={`ah-pick-card ${animateDeal ? 'is-deal-anim' : ''} ${
        dealReady ? 'is-deal-ready' : ''
      } ${selected ? 'is-selected' : ''} ${imgFailed ? 'is-img-failed' : ''}`}
      style={{
        ['--deal-i' as string]: dealIndex,
        ['--deal-dx' as string]: `${dealDx}px`,
        ['--deal-dy' as string]: `${dealDy}px`,
        ['--deal-scale' as string]: String(dealScale),
      }}
      disabled={disabled}
      onClick={onPick}
    >
      <span className="ah-pick-card-mover">
        <span className="ah-pick-card-scene">
          <span className="ah-pick-card-inner">
            <span className="ah-pick-card-face ah-pick-card-front">
              {!imgFailed ? (
                <img
                  src={card.image}
                  alt=""
                  className="ah-pick-card-img"
                  draggable={false}
                  onError={() => setImgFailed(true)}
                />
              ) : (
                <span className="ah-pick-card-fallback">
                  <span className="ah-pick-card-hint">{card.hint}</span>
                  <span className="ah-pick-card-word">{card.word}</span>
                </span>
              )}
            </span>
            <span className="ah-pick-card-face ah-pick-card-back" aria-hidden>
              <img
                src={AH_CARD_BACK}
                alt=""
                className="ah-pick-card-img"
                draggable={false}
              />
            </span>
          </span>
        </span>
      </span>
      <span className="ah-sr-only">
        {card.hint}: {card.word}
      </span>
    </button>
  )
}

function VersusDeck({
  dealtCount,
  deckRef,
}: {
  dealtCount: number
  deckRef?: (el: HTMLDivElement | null) => void
}) {
  const layers = 5
  return (
    <div className="ah-pick-deck" aria-hidden ref={deckRef}>
      {Array.from({ length: layers }, (_, i) => (
        <span
          key={i}
          className={`ah-pick-deck-layer ${
            i >= layers - Math.min(dealtCount, 4) ? 'is-dealt-away' : ''
          }`}
          style={{ ['--layer' as string]: i }}
        >
          <img src={AH_CARD_BACK} alt="" draggable={false} />
        </span>
      ))}
    </div>
  )
}

function VersusPickPhase({
  hand,
  myPickId,
  opponentPicked,
  onPick,
}: {
  hand: AhVersusCard[]
  myPickId: string | null
  opponentPicked: boolean
  onPick: (cardId: string) => void
}) {
  const handKey = useMemo(() => hand.map((c) => c.id).join('|'), [hand])
  const [dealReady, setDealReady] = useState(false)
  const [animateDeal, setAnimateDeal] = useState(false)
  const [leftDeck, setLeftDeck] = useState(0)
  const [origins, setOrigins] = useState<
    { dx: number; dy: number; scale: number }[]
  >(() => hand.map(() => ({ dx: 0, dy: 120, scale: 0.35 })))
  const deckEl = useRef<HTMLDivElement | null>(null)
  const cardEls = useRef<(HTMLButtonElement | null)[]>([])

  function measureOrigins() {
    const deck = deckEl.current
    if (!deck) return
    const dr = deck.getBoundingClientRect()
    const next = hand.map((_, i) => {
      const el = cardEls.current[i]
      if (!el) return { dx: 0, dy: 140, scale: 0.35 }
      const cr = el.getBoundingClientRect()
      const scale =
        cr.width > 1 ? Math.min(0.92, Math.max(0.22, dr.width / cr.width)) : 0.35
      return {
        dx: dr.left + dr.width / 2 - (cr.left + cr.width / 2),
        dy: dr.top + dr.height / 2 - (cr.top + cr.height / 2),
        scale,
      }
    })
    setOrigins(next)
  }

  useLayoutEffect(() => {
    cardEls.current = cardEls.current.slice(0, hand.length)
    if (myPickId || hand.length === 0) return
    measureOrigins()
  }, [handKey, hand.length, myPickId])

  useEffect(() => {
    if (myPickId || hand.length === 0) {
      setDealReady(true)
      setAnimateDeal(false)
      setLeftDeck(hand.length)
      return
    }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) {
      setDealReady(true)
      setAnimateDeal(false)
      setLeftDeck(hand.length)
      return
    }

    setDealReady(false)
    setLeftDeck(0)
    setAnimateDeal(false)
    measureOrigins()

    let startId = 0
    const boot = window.requestAnimationFrame(() => {
      measureOrigins()
      startId = window.requestAnimationFrame(() => setAnimateDeal(true))
    })

    const timers: number[] = []
    hand.forEach((_, i) => {
      timers.push(
        window.setTimeout(
          () => setLeftDeck(i + 1),
          80 + i * AH_DEAL_STAGGER_MS,
        ),
      )
    })
    timers.push(
      window.setTimeout(() => {
        setDealReady(true)
        setAnimateDeal(false)
      }, AH_DEAL_TOTAL_MS(hand.length)),
    )

    return () => {
      window.cancelAnimationFrame(boot)
      window.cancelAnimationFrame(startId)
      timers.forEach((t) => window.clearTimeout(t))
    }
  }, [handKey, hand.length, myPickId])

  return (
    <div className={`ah-pick-phase ${dealReady ? 'is-deal-done' : 'is-dealing'}`}>
      <p className="ah-hint">
        <span className="ah-hint-label">Versus</span>
        <strong>Elige la palabra que adivinará tu rival</strong>
      </p>

      <div className="ah-pick-stage">
        <div className="ah-pick-grid">
          {hand.map((card, i) => (
            <VersusCard
              key={card.id}
              card={card}
              dealIndex={i}
              animateDeal={animateDeal}
              dealReady={dealReady}
              dealDx={origins[i]?.dx ?? 0}
              dealDy={origins[i]?.dy ?? 140}
              dealScale={origins[i]?.scale ?? 0.35}
              cardRef={(el) => {
                cardEls.current[i] = el
              }}
              selected={myPickId === card.id}
              disabled={!dealReady || Boolean(myPickId)}
              onPick={() => onPick(card.id)}
            />
          ))}
        </div>

        <div className="ah-pick-deck-zone">
          <VersusDeck
            dealtCount={leftDeck}
            deckRef={(el) => {
              deckEl.current = el
            }}
          />
          <p className="ah-pick-deck-label">
            {dealReady ? 'Tu mano' : 'Repartiendo…'}
          </p>
        </div>
      </div>

      {myPickId && (
        <p className="ah-pick-wait">
          {opponentPicked
            ? 'Ambos eligieron. ¡A jugar!'
            : 'Carta lista. Esperando a que el rival elija…'}
        </p>
      )}
    </div>
  )
}

export function AhorcadoApp({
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
  const [rulesOpen, setRulesOpen] = useState(false)
  const [flash, setFlash] = useState<'hit' | 'miss' | null>(null)
  const [rematchMode, setRematchMode] = useState<AhMode>('coop')

  useEffect(() => {
    const onUpdate = (next: MiniRoomSnapshot) => setRoom(next)
    socket.on('miniRoomUpdated', onUpdate)
    return () => {
      socket.off('miniRoomUpdated', onUpdate)
    }
  }, [socket])

  useMiniResume(socket, room, setRoom, 'ahorcado', playerName)

  useEffect(() => {
    if (room?.ah?.mode) setRematchMode(room.ah.mode)
  }, [room?.ah?.mode])

  const lastKey = room?.ah?.lastGuess
    ? `${room.ah.lastGuess.by}:${room.ah.lastGuess.letter}:${room.ah.mode}:${
        room.ah.myBoard?.guessed.length ?? room.ah.guessed.length
      }`
    : null

  useEffect(() => {
    if (!room?.ah?.lastGuess) return
    setFlash(room.ah.lastGuess.hit ? 'hit' : 'miss')
    const t = window.setTimeout(() => setFlash(null), 650)
    return () => window.clearTimeout(t)
  }, [lastKey])

  if (!room) {
    return (
      <MiniLobby
        socket={socket}
        connected={connected}
        kind="ahorcado"
        title="Ahorcado"
        blurb="Cooperativo o versus: misma palabra en equipo, o cartas ilustradas cara a cara."
        showAhMode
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
  const ah = room.ah
  const waiting = room.players.length < 2 && !room.started

  if (waiting) {
    const modeLabel = ah?.mode === 'versus' ? 'Versus' : 'Cooperativo'
    return (
      <WaitingRoom
        roomId={room.roomId}
        onBack={onBack}
        hint={`Modo ${modeLabel}. Comparte el código. Cuando entren los dos, empieza la partida.`}
        theme="ahorcado"
      />
    )
  }

  const finished = ah?.phase === 'won' || ah?.phase === 'lost'
  const versus = ah?.mode === 'versus'
  const myTurn = Boolean(ah && ah.phase === 'playing' && ah.turnPlayerId === myId)
  const turnName =
    ah?.turnPlayerId
      ? room.players.find((p) => p.id === ah.turnPlayerId)?.name ?? '…'
      : '…'

  const myScore = ah?.scores?.[myId] ?? 0
  const opp = room.players.find((p) => p.id !== myId)
  const oppScore = opp && ah?.scores ? (ah.scores[opp.id] ?? 0) : 0

  // El turno / estado van en el banner del área de juego (no en el header).
  const status = ''

  type BannerTone = 'turn' | 'wait' | 'pick' | 'ready' | 'hit' | 'miss'
  let bannerText: string | null = null
  let bannerTone: BannerTone = 'wait'
  if (flash === 'hit') {
    bannerText = '¡Acertaste!'
    bannerTone = 'hit'
  } else if (flash === 'miss') {
    bannerText = 'Fallaste…'
    bannerTone = 'miss'
  } else if (ah?.phase === 'picking') {
    if (!ah.myPickId) {
      bannerText = 'Elige tu carta'
      bannerTone = 'pick'
    } else if (!ah.opponentPicked) {
      bannerText = 'Esperando al rival…'
      bannerTone = 'wait'
    } else {
      bannerText = '¡Listos!'
      bannerTone = 'ready'
    }
  } else if (ah?.phase === 'playing' && !finished) {
    if (myTurn) {
      bannerText = 'Tu turno · elige una letra'
      bannerTone = 'turn'
    } else {
      bannerText = `Turno de ${turnName}`
      bannerTone = 'wait'
    }
  }

  function guess(letter: string) {
    if (!ah || !myTurn || ah.phase !== 'playing') return
    const used = versus
      ? ah.myBoard?.guessed.includes(letter)
      : ah.guessed.includes(letter)
    if (used) return
    socket.emit('ahGuess', { letter })
  }

  function pickCard(cardId: string) {
    if (!ah || ah.phase !== 'picking' || ah.myPickId) return
    socket.emit('ahPickCard', { cardId })
  }

  function requestRematch() {
    if (!isHost) return
    socket.emit('ahRematch', { mode: rematchMode })
  }

  const keyboardGuessed = versus ? (ah?.myBoard?.guessed ?? []) : (ah?.guessed ?? [])
  const keyboardMask = versus ? (ah?.myBoard?.mask ?? []) : (ah?.mask ?? [])
  const showKeyboard = Boolean(ah && ah.phase === 'playing' && (!versus || ah.myBoard))
  const scoreLabel = ah
    ? versus
      ? `Tú ${myScore} · ${opp?.name ?? 'Rival'} ${oppScore}`
      : `✓ ${ah.wins} · ✗ ${ah.losses}`
    : ''

  const turnBanner = (
    <div className="ah-banner-slot" aria-live="polite">
      {bannerText ? (
        <p className={`ah-turn-banner is-${bannerTone}`}>{bannerText}</p>
      ) : (
        <p className="ah-turn-banner is-placeholder" aria-hidden>
          &nbsp;
        </p>
      )}
    </div>
  )

  return (
    <div className={`mini-game ah-theme ${flash ? `is-flash-${flash}` : ''}`}>
      <MiniToolbar
        roomId={room.roomId}
        localPlayerId={myId}
        players={room.players}
        waitingRejoin={Boolean(room.waitingRejoin)}
        onMenu={onBack}
        center={status}
        playerLabel={(p) => p.name}
        rightExtra={
          <span className="ah-toolbar-actions">
            <button
              type="button"
              className="ah-icon-btn"
              onClick={() => setRulesOpen(true)}
              title="Reglas"
              aria-label="Reglas del juego"
            >
              <span className="ah-icon-glyph" aria-hidden>
                ?
              </span>
            </button>
          </span>
        }
      />

      {ah && (
        <div
          className={`ah-wrap ${
            versus && ah.phase === 'playing' ? 'is-versus-play' : ''
          } ${versus && ah.phase === 'picking' ? 'is-versus-pick' : ''} ${
            finished ? 'is-finished' : ''
          }`}
        >
          <div className="ah-main">
            {ah.phase === 'picking' && (
              <VersusPickPhase
                hand={ah.myHand ?? []}
                myPickId={ah.myPickId}
                opponentPicked={Boolean(ah.opponentPicked)}
                onPick={pickCard}
              />
            )}

            {ah.phase === 'picking' && turnBanner}

            {ah.phase === 'playing' && !versus && (
              <>
                <p className="ah-hint" aria-live="polite">
                  <span className="ah-hint-label">Pista</span>
                  <strong>{ah.hint}</strong>
                </p>
                <div className="ah-stage">
                  <div className="ah-gallows">
                    <HangmanFigure wrong={ah.wrongCount} />
                    <p className="ah-lives">
                      Fallos {ah.wrongCount}/{ah.maxWrong}
                    </p>
                  </div>
                  <div className="ah-word-block">
                    <WordMask
                      mask={ah.mask}
                      revealedWord={ah.revealedWord}
                      finished={false}
                      label="Palabra"
                    />
                  </div>
                </div>
                {turnBanner}
              </>
            )}

            {ah.phase === 'playing' && versus && ah.myBoard && (
              <div className="ah-versus-boards">
                <section className="ah-board-panel is-mine">
                  <header className="ah-board-head">
                    <span>Tu palabra</span>
                    <span className="ah-lives">
                      {ah.myBoard.wrongCount}/{ah.myBoard.maxWrong}
                    </span>
                  </header>
                  <p className="ah-hint ah-hint-inline">
                    <span className="ah-hint-label">Pista</span>
                    <strong>{ah.myBoard.hint}</strong>
                  </p>
                  <div className="ah-board-body">
                    <HangmanFigure wrong={ah.myBoard.wrongCount} compact />
                    <WordMask
                      mask={ah.myBoard.mask}
                      revealedWord={null}
                      finished={false}
                      label="Tu palabra"
                    />
                  </div>
                </section>
                {turnBanner}
                <section className="ah-board-panel is-rival">
                  <header className="ah-board-head">
                    <span>{opp?.name ?? 'Rival'}</span>
                    <span className="ah-lives">
                      {ah.rivalBoard
                        ? `${ah.rivalBoard.wrongCount}/${ah.rivalBoard.maxWrong}`
                        : `0/${AH_MAX_WRONG}`}
                    </span>
                  </header>
                  {ah.rivalBoard ? (
                    <>
                      <p className="ah-hint ah-hint-inline">
                        <span className="ah-hint-label">Pista</span>
                        <strong>{ah.rivalBoard.hint}</strong>
                      </p>
                      <div className="ah-board-body">
                        <HangmanFigure wrong={ah.rivalBoard.wrongCount} compact />
                        <WordMask
                          mask={ah.rivalBoard.mask}
                          revealedWord={null}
                          finished={false}
                          label="Palabra del rival"
                        />
                      </div>
                    </>
                  ) : (
                    <p className="ah-pick-wait">Cargando tablero del rival…</p>
                  )}
                </section>
              </div>
            )}
          </div>

          <div className="ah-bottom">
            <div className="ah-keyboard-slot">
              {showKeyboard ? (
                <div className="ah-keyboard" role="group" aria-label="Teclado">
                  {AH_ALPHABET.map((letter) => {
                    const used = keyboardGuessed.includes(letter)
                    const hitVisible = used && keyboardMask.includes(letter)
                    return (
                      <button
                        key={letter}
                        type="button"
                        className={`ah-key ${used ? (hitVisible ? 'is-hit' : 'is-miss') : ''}`}
                        disabled={!myTurn || used}
                        onClick={() => guess(letter)}
                      >
                        {letter}
                      </button>
                    )
                  })}
                </div>
              ) : (
                <div className="ah-keyboard is-placeholder" aria-hidden>
                  &nbsp;
                </div>
              )}
            </div>
            <div className="ah-scoreline-slot">
              <p className="ah-scoreline">{scoreLabel || '\u00a0'}</p>
            </div>
          </div>
        </div>
      )}

      {ah && finished && (
        <div
          className={`ah-victory ${
            versus
              ? ah.winnerId === myId
                ? 'is-win'
                : 'is-lose'
              : ah.phase === 'won'
                ? 'is-win'
                : 'is-lose'
          }`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="ah-victory-title"
        >
          <div className="ah-victory-card">
            <p className="ah-victory-eyebrow">Fin de ronda</p>
            <h2 id="ah-victory-title" className="ah-victory-title">
              {versus
                ? ah.winnerId === myId
                  ? '¡Ganaste!'
                  : ah.winnerId
                    ? 'Perdiste'
                    : 'Fin de ronda'
                : ah.phase === 'won'
                  ? '¡Lo lograron!'
                  : 'Se ahorcaron…'}
            </h2>
            <p className="ah-victory-note">
              {versus
                ? ah.winnerId === myId
                  ? 'Completaste tu palabra antes que tu rival.'
                  : ah.winnerId
                    ? `${opp?.name ?? 'Tu rival'} completó su palabra primero.`
                    : 'La ronda terminó.'
                : ah.phase === 'won'
                  ? 'Misma palabra, mismo equipo. Bien jugado.'
                  : 'Se acabaron los intentos. La próxima sale.'}
            </p>

            <div className="ah-victory-words">
              {!versus && ah.revealedWord && (
                <div className="ah-victory-word">
                  <span className="ah-victory-word-label">Palabra</span>
                  <strong>{ah.revealedWord}</strong>
                </div>
              )}
              {versus && ah.myBoard?.revealedWord && (
                <div className="ah-victory-word">
                  <span className="ah-victory-word-label">Tu palabra</span>
                  <strong>{ah.myBoard.revealedWord}</strong>
                </div>
              )}
              {versus && ah.rivalBoard?.revealedWord && (
                <div className="ah-victory-word is-rival">
                  <span className="ah-victory-word-label">
                    {opp?.name ?? 'Rival'}
                  </span>
                  <strong>{ah.rivalBoard.revealedWord}</strong>
                </div>
              )}
            </div>

            {room.waitingRejoin ? (
              <div className="ah-victory-actions">
                <p className="ah-victory-wait">
                  Rival ausente. La partida está en pausa hasta que vuelva, o puedes salir al
                  menú.
                </p>
                <button type="button" className="ghost ah-victory-leave" onClick={onBack}>
                  Volver al menú
                </button>
              </div>
            ) : isHost ? (
              <div className="ah-victory-actions">
                <div className="ah-mode-toggle ah-rematch-modes">
                  <button
                    type="button"
                    className={rematchMode === 'coop' ? 'is-on' : ''}
                    onClick={() => setRematchMode('coop')}
                  >
                    Cooperativo
                  </button>
                  <button
                    type="button"
                    className={rematchMode === 'versus' ? 'is-on' : ''}
                    onClick={() => setRematchMode('versus')}
                  >
                    Versus
                  </button>
                </div>
                <button
                  type="button"
                  className="primary ah-victory-cta"
                  onClick={requestRematch}
                >
                  Otra ronda
                </button>
                <button type="button" className="ghost ah-victory-leave" onClick={onBack}>
                  Volver al menú
                </button>
              </div>
            ) : (
              <div className="ah-victory-actions">
                <p className="ah-victory-wait">
                  Esperando al anfitrión para la siguiente ronda…
                </p>
                <button type="button" className="ghost ah-victory-leave" onClick={onBack}>
                  Volver al menú
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {rulesOpen && (
        <div
          className="epi-rules ah-rules"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ah-rules-title"
        >
          <button
            type="button"
            className="epi-rules-backdrop"
            aria-label="Cerrar"
            onClick={() => setRulesOpen(false)}
          />
          <div className="epi-rules-panel ah-rules-panel">
            <div className="epi-rules-top">
              <h2 id="ah-rules-title">Cómo jugar Ahorcado</h2>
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
                  El anfitrión elige <strong>Cooperativo</strong> o <strong>Versus</strong> al
                  crear la sala (y en cada revancha).
                </li>
                <li>
                  <strong>Cooperativo:</strong> misma palabra y misma horca. Ganan o pierden
                  juntos.
                </li>
                <li>
                  <strong>Versus:</strong> cada uno ve 4 cartas con imagen y elige una; esa
                  palabra la adivina el <strong>rival</strong>.
                </li>
                <li>
                  En versus ven el progreso del otro (máscara y fallos). Gana quien
                  completa primero su palabra, o quien no se ahorque.
                </li>
                <li>
                  Con <strong>{AH_MAX_WRONG} fallos</strong> se pierde esa horca. El anfitrión
                  lanza la siguiente ronda.
                </li>
              </ol>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
