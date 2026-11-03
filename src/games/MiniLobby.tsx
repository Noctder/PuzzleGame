import { useState } from 'react'
import { BrandShell } from '../components/BrandShell'
import type { AppSocket } from '../socket'
import type { AhMode } from './ahorcadoLogic'
import { clearMiniSession, getStablePlayerId } from './playerId'
import type { MiniKind, MiniRoomSnapshot } from './minitypes'

type Props = {
  socket: AppSocket
  connected: boolean
  kind: MiniKind
  title: string
  blurb: string
  onJoined: (room: MiniRoomSnapshot, playerName: string) => void
  onBack: () => void
  /** Solo Ahorcado: selector Coop / Versus al crear */
  showAhMode?: boolean
  /** Selector de capacidad (Uno: 2–4). Preferir maxPlayerOptions. */
  showUnoPlayers?: boolean
  /** Opciones del selector de jugadores (p. ej. [2, 3] en Epidemia). */
  maxPlayerOptions?: Array<2 | 3 | 4>
}

export function MiniLobby({
  socket,
  connected,
  kind,
  title,
  blurb,
  onJoined,
  onBack,
  showAhMode = false,
  showUnoPlayers = false,
  maxPlayerOptions,
}: Props) {
  const playerOptions: Array<2 | 3 | 4> =
    maxPlayerOptions ?? (showUnoPlayers ? [2, 3, 4] : [])
  const showPlayerPicker = playerOptions.length > 0
  const [playerName, setPlayerName] = useState(() => localStorage.getItem('puzzle-name') ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ahMode, setAhMode] = useState<AhMode>('coop')
  const [roomMaxPlayers, setRoomMaxPlayers] = useState<2 | 3 | 4>(playerOptions[0] ?? 2)

  function persistName(name: string) {
    setPlayerName(name)
    localStorage.setItem('puzzle-name', name)
  }

  function createRoom() {
    setBusy(true)
    setError(null)
    const name = playerName.trim()

    socket.emit(
      'createMiniRoom',
      {
        kind,
        playerName: name,
        playerId: getStablePlayerId(),
        ...(showAhMode ? { ahMode } : {}),
        ...(showPlayerPicker ? { maxPlayers: roomMaxPlayers } : {}),
      },
      (result) => {
        setBusy(false)
        if (!result.ok) {
          setError(result.error)
          return
        }
        clearMiniSession()
        onJoined(result.room, name)
      },
    )
  }

  const eyebrow = showPlayerPicker
    ? `Juego para ${roomMaxPlayers}`
    : 'Juego para dos'

  const createLabel =
    showPlayerPicker && roomMaxPlayers > 2
      ? `Crear y esperar (${roomMaxPlayers})`
      : 'Crear y esperar pareja'

  return (
    <BrandShell
      onBack={onBack}
      status={connected ? 'En línea' : 'Conectando…'}
      statusOn={connected}
      stageClassName="brand-stage-card"
      theme={kind}
    >
      <div className="shell-card mini-lobby-card">
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="subtitle">{blurb}</p>

        <label className="field">
          <span>Tu nombre</span>
          <input
            value={playerName}
            onChange={(e) => persistName(e.target.value)}
            maxLength={20}
            placeholder="Ej. Paco"
          />
        </label>

        {showAhMode && (
          <div className="ah-mode-picker" role="group" aria-label="Modo de juego">
            <span className="ah-mode-label">Modo</span>
            <div className="ah-mode-toggle">
              <button
                type="button"
                className={ahMode === 'coop' ? 'is-on' : ''}
                onClick={() => setAhMode('coop')}
              >
                Cooperativo
              </button>
              <button
                type="button"
                className={ahMode === 'versus' ? 'is-on' : ''}
                onClick={() => setAhMode('versus')}
              >
                Versus
              </button>
            </div>
            <p className="ah-mode-hint">
              {ahMode === 'coop'
                ? 'Misma palabra y misma horca. Ganan o pierden juntos.'
                : 'Cada uno elige una carta para el rival. Compiten cara a cara.'}
            </p>
          </div>
        )}

        {showPlayerPicker && (
          <div className="ah-mode-picker" role="group" aria-label="Jugadores">
            <span className="ah-mode-label">Jugadores</span>
            <div
              className={`ah-mode-toggle ${playerOptions.length >= 3 ? 'is-thirds' : 'is-halves'}`}
            >
              {playerOptions.map((n) => (
                <button
                  key={n}
                  type="button"
                  className={roomMaxPlayers === n ? 'is-on' : ''}
                  onClick={() => setRoomMaxPlayers(n)}
                >
                  {n}
                </button>
              ))}
            </div>
            <p className="ah-mode-hint">
              {roomMaxPlayers === 2
                ? 'Clásico a dos. La partida arranca al unirse tu pareja.'
                : `Mesa de ${roomMaxPlayers}. La partida arranca cuando estén todos.`}
            </p>
          </div>
        )}

        <button
          type="button"
          className="primary"
          disabled={busy || !connected || !playerName.trim()}
          onClick={createRoom}
        >
          {busy ? 'Creando…' : !connected ? 'Conectando…' : createLabel}
        </button>

        <p className="mini-lobby-join-hint">
          ¿Te pasaron un código? Usa <strong>Unirme</strong> en el menú principal.
        </p>

        {error && <p className="error">{error}</p>}
      </div>
    </BrandShell>
  )
}
