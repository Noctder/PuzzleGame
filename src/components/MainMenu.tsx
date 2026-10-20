import { useState } from 'react'
import { GAMES, type GameId } from '../games/catalog'
import type { MiniKind, MiniRoomSnapshot } from '../games/minitypes'
import { getStablePlayerId } from '../games/playerId'
import type { AppSocket } from '../socket'

type Props = {
  socket: AppSocket
  connected: boolean
  onSelect: (id: GameId) => void
  onQuickJoin: (room: MiniRoomSnapshot, playerName: string) => void
}

const KIND_TO_GAME: Record<MiniKind, GameId> = {
  connect4: 'connect4',
  battleship: 'battleship',
  wyr: 'wyr',
  uno: 'uno',
  epidemia: 'epidemia',
}

export function MainMenu({ socket, connected, onSelect, onQuickJoin }: Props) {
  const [howOpen, setHowOpen] = useState(false)
  const [joinOpen, setJoinOpen] = useState(false)
  const [playerName, setPlayerName] = useState(() => localStorage.getItem('puzzle-name') ?? '')
  const [roomCode, setRoomCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function persistName(name: string) {
    setPlayerName(name)
    localStorage.setItem('puzzle-name', name)
  }

  function submitJoin() {
    const code = roomCode.trim().toUpperCase()
    const name = playerName.trim()
    if (!name || code.length < 4) return
    setBusy(true)
    setError(null)
    socket.emit(
      'quickJoinMiniRoom',
      { roomId: code, playerName: name, playerId: getStablePlayerId() },
      (result) => {
        setBusy(false)
        if (!result.ok) {
          setError(result.error)
          return
        }
        if (!(result.room.kind in KIND_TO_GAME)) {
          setError('Esa sala no se puede abrir desde aquí.')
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
          <span className="hub-mark" aria-hidden />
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
              className={`game-card ${game.accent}`}
              disabled={!connected || !game.ready}
              onClick={() => onSelect(game.id)}
            >
              <span className="game-tag">{game.tag}</span>
              <strong className="game-title">{game.title}</strong>
              <span className="game-blurb">{game.blurb}</span>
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
              Pon tu nombre y el código. Entrarás al juego correcto automáticamente.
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
