import { useEffect, useState } from 'react'
import { BrandShell } from '../components/BrandShell'
import type { AppSocket } from '../socket'
import type { AhMode } from './ahorcadoLogic'
import { getStablePlayerId, loadMiniSession } from './playerId'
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
  /** Solo Uno: selector 2 / 3 / 4 jugadores */
  showUnoPlayers?: boolean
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
}: Props) {
  const [playerName, setPlayerName] = useState(() => localStorage.getItem('puzzle-name') ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ahMode, setAhMode] = useState<AhMode>('coop')
  const [unoMaxPlayers, setUnoMaxPlayers] = useState<2 | 3 | 4>(2)
  const [canResume, setCanResume] = useState(() => {
    const session = loadMiniSession()
    return session?.kind === kind
  })

  useEffect(() => {
    if (!connected) return
    socket.emit(
      'findMyMiniRoom',
      { playerId: getStablePlayerId(), kind },
      (result) => {
        if (result.ok) setCanResume(Boolean(result.room))
      },
    )
  }, [socket, connected, kind])

  function persistName(name: string) {
    setPlayerName(name)
    localStorage.setItem('puzzle-name', name)
  }

  function createOrResume() {
    setBusy(true)
    setError(null)
    const playerId = getStablePlayerId()
    const name = playerName.trim()

    if (canResume) {
      socket.emit(
        'findMyMiniRoom',
        { playerId, kind },
        (found) => {
          if (!found.ok || !found.room) {
            setBusy(false)
            setCanResume(false)
            setError('Ya no hay sala a la que volver. Crea una nueva.')
            return
          }
          socket.emit(
            'resumeMiniRoom',
            {
              roomId: found.room.roomId,
              playerId,
              playerName: name,
              kind,
            },
            (result) => {
              setBusy(false)
              if (!result.ok) {
                setError(result.error)
                setCanResume(false)
                return
              }
              onJoined(result.room, name)
            },
          )
        },
      )
      return
    }

    socket.emit(
      'createMiniRoom',
      {
        kind,
        playerName: name,
        playerId,
        ...(showAhMode ? { ahMode } : {}),
        ...(showUnoPlayers ? { maxPlayers: unoMaxPlayers } : {}),
      },
      (result) => {
        setBusy(false)
        if (!result.ok) {
          setError(result.error)
          setCanResume(false)
          return
        }
        onJoined(result.room, name)
      },
    )
  }

  const eyebrow = showUnoPlayers
    ? `Juego para ${unoMaxPlayers}`
    : 'Juego para dos'

  const createLabel =
    showUnoPlayers && unoMaxPlayers > 2
      ? `Crear y esperar (${unoMaxPlayers})`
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

        {showAhMode && !canResume && (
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

        {showUnoPlayers && !canResume && (
          <div className="ah-mode-picker" role="group" aria-label="Jugadores">
            <span className="ah-mode-label">Jugadores</span>
            <div className="ah-mode-toggle is-thirds">
              <button
                type="button"
                className={unoMaxPlayers === 2 ? 'is-on' : ''}
                onClick={() => setUnoMaxPlayers(2)}
              >
                2
              </button>
              <button
                type="button"
                className={unoMaxPlayers === 3 ? 'is-on' : ''}
                onClick={() => setUnoMaxPlayers(3)}
              >
                3
              </button>
              <button
                type="button"
                className={unoMaxPlayers === 4 ? 'is-on' : ''}
                onClick={() => setUnoMaxPlayers(4)}
              >
                4
              </button>
            </div>
            <p className="ah-mode-hint">
              {unoMaxPlayers === 2
                ? 'Clásico a dos. La partida arranca al unirse tu pareja.'
                : `Mesa de ${unoMaxPlayers}. La partida arranca cuando estén todos.`}
            </p>
          </div>
        )}

        <button
          type="button"
          className="primary"
          disabled={busy || !connected || !playerName.trim()}
          onClick={createOrResume}
        >
          {busy
            ? canResume
              ? 'Entrando…'
              : 'Creando…'
            : !connected
              ? 'Conectando…'
              : canResume
                ? 'Volver a unirse a la sala'
                : createLabel}
        </button>

        <p className="mini-lobby-join-hint">
          ¿Te pasaron un código? Usa <strong>Unirme</strong> en el menú principal.
        </p>

        {error && <p className="error">{error}</p>}
      </div>
    </BrandShell>
  )
}
