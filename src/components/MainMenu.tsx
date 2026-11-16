import { useEffect, useState } from 'react'
import { GAMES, type GameId } from '../games/catalog'
import type { MiniKind, MiniRoomSnapshot } from '../games/minitypes'
import { clearMiniSession, getStablePlayerId, saveMiniSession } from '../games/playerId'
import type { AppSocket } from '../socket'
import type { RoomSnapshot } from '../types'

type Props = {
  socket: AppSocket
  connected: boolean
  onSelect: (id: GameId) => void
  onQuickJoin: (room: MiniRoomSnapshot, playerName: string) => void
  onQuickJoinPuzzle: (room: RoomSnapshot, playerName: string) => void
}

const KIND_TO_GAME: Record<MiniKind, GameId> = {
  connect4: 'connect4',
  battleship: 'battleship',
  wyr: 'wyr',
  uno: 'uno',
  epidemia: 'epidemia',
  bowling: 'bowling',
  ahorcado: 'ahorcado',
  adivina: 'adivina',
  empaquetados: 'empaquetados',
}

export function MainMenu({
  socket,
  connected,
  onSelect,
  onQuickJoin,
  onQuickJoinPuzzle,
}: Props) {
  const [howOpen, setHowOpen] = useState(false)
  const [joinOpen, setJoinOpen] = useState(false)
  const [playerName, setPlayerName] = useState(() => localStorage.getItem('puzzle-name') ?? '')
  const [roomCode, setRoomCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [activeRoom, setActiveRoom] = useState<MiniRoomSnapshot | null>(null)

  function persistName(name: string) {
    setPlayerName(name)
    localStorage.setItem('puzzle-name', name)
  }

  useEffect(() => {
    if (!connected) return
    socket.emit('findMyMiniRoom', { playerId: getStablePlayerId() }, (result) => {
      if (!result.ok || !result.room) {
        setActiveRoom(null)
        if (result.ok) clearMiniSession()
        return
      }
      setActiveRoom(result.room)
      saveMiniSession({
        roomId: result.room.roomId,
        kind: result.room.kind,
        playerName: playerName.trim() || localStorage.getItem('puzzle-name') || '',
      })
    })
  }, [socket, connected, joinOpen, playerName])

  function submitJoin() {
    const code = roomCode.trim().toUpperCase()
    const name = playerName.trim()
    if (!name || code.length < 4) return
    setBusy(true)
    setError(null)
    // Primero minijuegos; si el código no existe ahí, prueba rompecabezas
    socket.emit(
      'quickJoinMiniRoom',
      { roomId: code, playerName: name, playerId: getStablePlayerId() },
      (result) => {
        if (result.ok) {
          if (!(result.room.kind in KIND_TO_GAME)) {
            setBusy(false)
            setError('Esa sala no se puede abrir desde aquí.')
            return
          }
          setBusy(false)
          setJoinOpen(false)
          setRoomCode('')
          onQuickJoin(result.room, name)
          return
        }
        // Solo si el código no es de un minijuego, probar rompecabezas
        const missing = /no existe/i.test(result.error)
        if (!missing) {
          setBusy(false)
          setError(result.error)
          return
        }
        socket.emit('joinRoom', { roomId: code, playerName: name }, (puzzleResult) => {
          setBusy(false)
          if (!puzzleResult.ok) {
            setError(puzzleResult.error)
            return
          }
          setJoinOpen(false)
          setRoomCode('')
          onQuickJoinPuzzle(puzzleResult.room, name)
        })
      },
    )
  }

  function returnToRoom() {
    const name = playerName.trim()
    if (!name || !activeRoom) return
    setBusy(true)
    setError(null)
    socket.emit(
      'resumeMiniRoom',
      {
        roomId: activeRoom.roomId,
        playerId: getStablePlayerId(),
        playerName: name,
        kind: activeRoom.kind,
      },
      (result) => {
        setBusy(false)
        if (!result.ok) {
          setError(result.error)
          setActiveRoom(null)
          clearMiniSession()
          return
        }
        setJoinOpen(false)
        setRoomCode('')
        onQuickJoin(result.room, name)
      },
    )
  }

  return (
    <div className="hub">
      <div className="hub-atmosphere" aria-hidden>
        <span className="hub-orb hub-orb-a" />
        <span className="hub-orb hub-orb-b" />
        <span className="hub-orb hub-orb-c" />
        <span className="hub-grain" />
      </div>

      <header className="hub-chrome">
        <div className="hub-brand">
          <img className="hub-mark" src="/favicon.svg?v=2" alt="" width={32} height={32} />
          <div>
            <p className="hub-brand-name">Dos a Distancia</p>
            <p className="hub-brand-tag">Juegos para ustedes dos</p>
          </div>
        </div>

        <div className="hub-chrome-actions">
          <span className={`hub-conn ${connected ? 'is-on' : ''}`}>
            {connected ? 'En línea' : 'Conectando…'}
          </span>
          <button
            type="button"
            className="hub-how-btn hub-join-btn"
            disabled={!connected}
            onClick={() => {
              setError(null)
              setJoinOpen(true)
            }}
          >
            Unirme
          </button>
          <button type="button" className="hub-how-btn" onClick={() => setHowOpen(true)}>
            Cómo jugar
          </button>
        </div>
      </header>

      <main className="hub-stage">
        <div className="hub-hero">
          <p className="eyebrow">Para dos · a distancia</p>
          <h1>Juegos en pareja</h1>
          <p className="hub-lead">
            Elige un juego, crea una sala y comparte el código. Un rato juntos, aunque estén lejos.
          </p>
        </div>

        <div className="game-grid">
          {GAMES.map((game) => (
            <button
              key={game.id}
              type="button"
              className={`game-card has-banner ${game.accent}`}
              disabled={!connected || !game.ready}
              onClick={() => onSelect(game.id)}
              aria-label={`${game.title}. ${game.blurb}`}
            >
              <img
                className="game-card-art"
                src={game.banner}
                alt=""
                width={800}
                height={498}
                loading="lazy"
                decoding="async"
                draggable={false}
              />
              <span className="game-card-shade" aria-hidden />
              <span className="visually-hidden">
                {game.tag}. {game.title}. {game.blurb}
              </span>
              <span className="game-cta">{connected ? 'Jugar' : 'Conectando…'}</span>
            </button>
          ))}
        </div>
      </main>

      <p className="hub-foot">Crea sala · Comparte el código · Jueguen juntos</p>

      {joinOpen && (
        <div className="hub-how" role="dialog" aria-modal="true" aria-labelledby="join-title">
          <button
            type="button"
            className="hub-how-backdrop"
            aria-label="Cerrar"
            onClick={() => setJoinOpen(false)}
          />
          <div className="hub-how-panel hub-join-panel">
            <div className="hub-how-top">
              <h2 id="join-title">Unirme a una sala</h2>
              <button type="button" className="ghost" onClick={() => setJoinOpen(false)}>
                Cerrar
              </button>
            </div>
            <p className="hub-join-note">
              Pon tu nombre y el código. Entrarás al juego correcto automáticamente
              (incluye rompecabezas).
            </p>
            <label className="field">
              <span>Tu nombre</span>
              <input
                value={playerName}
                onChange={(e) => persistName(e.target.value)}
                maxLength={20}
                placeholder="Ej. Paco"
                autoComplete="nickname"
              />
            </label>
            <label className="field">
              <span>Código de sala</span>
              <input
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                maxLength={5}
                placeholder="ABC12"
                autoCapitalize="characters"
                autoCorrect="off"
              />
            </label>
            {error && <p className="error">{error}</p>}
            <button
              type="button"
              className="primary"
              disabled={busy || !connected || !playerName.trim() || roomCode.trim().length < 4}
              onClick={submitJoin}
            >
              {busy ? 'Entrando…' : 'Entrar'}
            </button>
            {activeRoom && (
              <button
                type="button"
                className="ghost hub-return-btn"
                disabled={busy || !connected || !playerName.trim()}
                onClick={returnToRoom}
              >
                {busy
                  ? 'Regresando…'
                  : `Regresar a la sala (${activeRoom.roomId})`}
              </button>
            )}
          </div>
        </div>
      )}

      {howOpen && (
        <div className="hub-how" role="dialog" aria-modal="true" aria-labelledby="how-title">
          <button
            type="button"
            className="hub-how-backdrop"
            aria-label="Cerrar"
            onClick={() => setHowOpen(false)}
          />
          <div className="hub-how-panel">
            <div className="hub-how-top">
              <h2 id="how-title">Cómo jugar</h2>
              <button type="button" className="ghost" onClick={() => setHowOpen(false)}>
                Cerrar
              </button>
            </div>
            <ol className="hub-how-steps">
              <li>
                <strong>Elige un juego</strong>
                <span>O usa Unirme si ya te pasaron el código.</span>
              </li>
              <li>
                <strong>Crea una sala</strong>
                <span>Pon tu nombre y genera un código corto para compartir.</span>
              </li>
              <li>
                <strong>Invita a tu pareja</strong>
                <span>Que se una con el mismo código. Cuando entren los dos, arranca la partida.</span>
              </li>
            </ol>
          </div>
        </div>
      )}
    </div>
  )
}
