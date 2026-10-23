import { useEffect, useState } from 'react'
import { BrandShell } from '../components/BrandShell'
import type { AppSocket } from '../socket'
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
}

export function MiniLobby({
  socket,
  connected,
  kind,
  title,
  blurb,
  onJoined,
  onBack,
}: Props) {
  const [playerName, setPlayerName] = useState(() => localStorage.getItem('puzzle-name') ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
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
    socket.emit(
      'createMiniRoom',
      { kind, playerName, playerId: getStablePlayerId() },
      (result) => {
        setBusy(false)
        if (!result.ok) {
          setError(result.error)
          setCanResume(false)
          return
        }
        onJoined(result.room, playerName.trim())
      },
    )
  }

  return (
    <BrandShell
      onBack={onBack}
      status={connected ? 'En línea' : 'Conectando…'}
      statusOn={connected}
      stageClassName="brand-stage-card"
      theme={kind}
    >
      <div className="shell-card mini-lobby-card">
        <p className="eyebrow">Juego para dos</p>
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
                : 'Crear y esperar pareja'}
        </button>

        <p className="mini-lobby-join-hint">
          ¿Te pasaron un código? Usa <strong>Unirme</strong> en el menú principal.
        </p>

        {error && <p className="error">{error}</p>}
      </div>
    </BrandShell>
  )
}
