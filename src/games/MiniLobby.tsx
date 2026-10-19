import { useState } from 'react'
import { BrandShell } from '../components/BrandShell'
import type { AppSocket } from '../socket'
import { getStablePlayerId } from './playerId'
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
  const [mode, setMode] = useState<'create' | 'join'>('create')
  const [playerName, setPlayerName] = useState(() => localStorage.getItem('puzzle-name') ?? '')
  const [roomCode, setRoomCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function persistName(name: string) {
    setPlayerName(name)
    localStorage.setItem('puzzle-name', name)
  }

  function create() {
    setBusy(true)
    setError(null)
    socket.emit(
      'createMiniRoom',
      { kind, playerName, playerId: getStablePlayerId() },
      (result) => {
        setBusy(false)
        if (!result.ok) {
          setError(result.error)
          return
        }
        onJoined(result.room, playerName.trim())
      },
    )
  }

  function join() {
    setBusy(true)
    setError(null)
    socket.emit(
      'joinMiniRoom',
      { roomId: roomCode, playerName, playerId: getStablePlayerId(), kind },
      (result) => {
        setBusy(false)
        if (!result.ok) {
          setError(result.error)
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

        <div className="tabs">
          <button
            type="button"
            className={mode === 'create' ? 'active' : ''}
            onClick={() => setMode('create')}
          >
            Crear sala
          </button>
          <button
            type="button"
            className={mode === 'join' ? 'active' : ''}
            onClick={() => setMode('join')}
          >
            Unirme
          </button>
        </div>

        {mode === 'create' ? (
          <button
            type="button"
            className="primary"
            disabled={busy || !connected || !playerName.trim()}
            onClick={create}
          >
            {busy ? 'Creando…' : !connected ? 'Conectando…' : 'Crear y esperar pareja'}
          </button>
        ) : (
          <>
            <label className="field">
              <span>Código de sala</span>
              <input
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                maxLength={5}
                placeholder="ABC12"
              />
            </label>
            <button
              type="button"
              className="primary"
              disabled={busy || !connected || !playerName.trim() || roomCode.length < 4}
              onClick={join}
            >
              {busy ? 'Entrando…' : !connected ? 'Conectando…' : 'Entrar a la sala'}
            </button>
          </>
        )}

        {error && <p className="error">{error}</p>}
      </div>
    </BrandShell>
  )
}
