import { useMemo, useState } from 'react'
import { DIFFICULTIES } from '../data/images'
import type { AppSocket } from '../socket'
import type { RoomSnapshot } from '../types'
import { getPlayViewAspect } from '../utils/view'
import { BrandShell } from './BrandShell'
import {
  defaultPreloadedSelection,
  ImagePicker,
  resolveSelectedImage,
  type SelectedPuzzleImage,
} from './ImagePicker'

type Props = {
  socket: AppSocket
  connected: boolean
  onJoined: (room: RoomSnapshot, playerName: string) => void
  onBack?: () => void
}

export function Lobby({ socket, connected, onJoined, onBack }: Props) {
  const [mode, setMode] = useState<'create' | 'join'>('create')
  const [playerName, setPlayerName] = useState(() => localStorage.getItem('puzzle-name') ?? '')
  const [roomCode, setRoomCode] = useState('')
  const [selection, setSelection] = useState<SelectedPuzzleImage>(() => defaultPreloadedSelection())
  const [difficulty, setDifficulty] = useState<(typeof DIFFICULTIES)[number]['id']>('easy')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const selectedDiff = useMemo(
    () => DIFFICULTIES.find((d) => d.id === difficulty) ?? DIFFICULTIES[0],
    [difficulty],
  )

  function persistName(name: string) {
    setPlayerName(name)
    localStorage.setItem('puzzle-name', name)
  }

  function withAckTimeout(timeoutMs: number, onTimeout: () => void) {
    return window.setTimeout(onTimeout, timeoutMs)
  }

  function waitUntilConnected(timeoutMs = 5000): Promise<boolean> {
    if (socket.connected) return Promise.resolve(true)
    socket.connect()
    return new Promise((resolve) => {
      const onConnect = () => {
        cleanup()
        resolve(true)
      }
      const timer = window.setTimeout(() => {
        cleanup()
        resolve(false)
      }, timeoutMs)
      const cleanup = () => {
        window.clearTimeout(timer)
        socket.off('connect', onConnect)
      }
      socket.on('connect', onConnect)
    })
  }

  async function createRoom() {
    setBusy(true)
    setError(null)

    const ok = await waitUntilConnected()
    if (!ok) {
      setBusy(false)
      setError('No hay conexión con el servidor. ¿Está corriendo npm run dev?')
      return
    }

    let imageId: string
    let imageUrl: string
    let imageAspect: number
    try {
      const resolved = await resolveSelectedImage(selection)
      imageId = resolved.imageId
      imageUrl = resolved.imageUrl
      imageAspect = resolved.imageAspect
    } catch (err) {
      setBusy(false)
      setError(err instanceof Error ? err.message : 'No se pudo preparar la imagen.')
      return
    }

    const timer = withAckTimeout(10000, () => {
      setBusy(false)
      setError('La creación tardó demasiado. Revisa que el servidor esté corriendo.')
    })

    socket.emit(
      'createRoom',
      {
        playerName,
        imageId,
        imageUrl,
        imageAspect,
        viewAspect: getPlayViewAspect(),
        cols: selectedDiff.cols,
        rows: selectedDiff.rows,
      },
      (result) => {
        window.clearTimeout(timer)
        setBusy(false)
        if (!result.ok) {
          setError(result.error)
          return
        }
        onJoined(result.room, playerName.trim())
      },
    )
  }

  async function joinRoom() {
    setBusy(true)
    setError(null)

    const ok = await waitUntilConnected()
    if (!ok) {
      setBusy(false)
      setError('No hay conexión con el servidor. ¿Está corriendo npm run dev?')
      return
    }

    const timer = withAckTimeout(6000, () => {
      setBusy(false)
      setError('No hubo respuesta del servidor. Intenta de nuevo.')
    })

    socket.emit('joinRoom', { roomId: roomCode, playerName }, (result) => {
      window.clearTimeout(timer)
      setBusy(false)
      if (!result.ok) {
        setError(result.error)
        return
      }
      onJoined(result.room, playerName.trim())
    })
  }

  return (
    <BrandShell
      onBack={onBack}
      status={connected ? 'En línea' : 'Conectando…'}
      statusOn={connected}
      stageClassName="brand-stage-card brand-stage-lobby"
    >
      <div className="shell-card lobby-card">
        <div className="lobby-header">
          <div>
            <p className="eyebrow">Puzzle para dos</p>
            <h1>Armemos juntos</h1>
          </div>
        </div>

        <div className="lobby-toolbar">
          <label className="field field-inline">
            <span>Tu nombre</span>
            <input
              value={playerName}
              onChange={(e) => persistName(e.target.value)}
              placeholder="Ej. Paco"
              maxLength={20}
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
        </div>

        {mode === 'create' ? (
          <>
            <ImagePicker value={selection} onChange={setSelection} />

            <div className="diff-row wrap">
              {DIFFICULTIES.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className={difficulty === d.id ? 'active' : ''}
                  onClick={() => setDifficulty(d.id)}
                >
                  {d.label}
                  <small>{d.pieces} pzas</small>
                </button>
              ))}
            </div>

            <button
              type="button"
              className="primary"
              disabled={busy || !connected || !playerName.trim()}
              onClick={() => void createRoom()}
            >
              {!connected
                ? 'Conectando…'
                : busy
                  ? selection.kind === 'custom'
                    ? 'Subiendo foto…'
                    : 'Creando…'
                  : 'Crear y esperar pareja'}
            </button>
          </>
        ) : (
          <>
            <label className="field">
              <span>Código de sala</span>
              <input
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                placeholder="ABC12"
                maxLength={5}
              />
            </label>
            <button
              type="button"
              className="primary"
              disabled={busy || !connected || !playerName.trim() || roomCode.length < 4}
              onClick={() => void joinRoom()}
            >
              {!connected ? 'Conectando…' : busy ? 'Entrando…' : 'Entrar a la sala'}
            </button>
          </>
        )}

        {error && <p className="error">{error}</p>}
      </div>
    </BrandShell>
  )
}
