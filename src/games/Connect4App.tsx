import { useEffect, useState } from 'react'
import { WaitingRoom } from '../components/WaitingRoom'
import type { AppSocket } from '../socket'
import { MiniLobby } from './MiniLobby'
import { MiniToolbar } from './MiniToolbar'
import { getStablePlayerId } from './playerId'
import type { MiniRoomSnapshot } from './minitypes'
import { useMiniResume } from './useMiniResume'

const COLS = 7
const ROWS = 6

type Props = {
  socket: AppSocket
  connected: boolean
  onBack: () => void
  initialRoom?: MiniRoomSnapshot
  initialPlayerName?: string
}

export function Connect4App({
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

  useEffect(() => {
    const onUpdate = (next: MiniRoomSnapshot) => setRoom(next)
    socket.on('miniRoomUpdated', onUpdate)
    return () => {
      socket.off('miniRoomUpdated', onUpdate)
    }
  }, [socket])

  useMiniResume(socket, room, setRoom, 'connect4', playerName)

  if (!room) {
    return (
      <MiniLobby
        socket={socket}
        connected={connected}
        kind="connect4"
        title="Conecta 4"
        blurb="Crea una sala, comparte el código y alineen cuatro fichas."
        onJoined={(r, name) => {
          setPlayerName(name)
          setRoom(r)
        }}
        onBack={onBack}
      />
    )
  }

  const waiting = room.players.length < 2 && !room.started
  const c4 = room.c4
  const myId = getStablePlayerId()
  const myMark = c4?.marks[myId]
  const myTurn = Boolean(c4 && myMark && c4.turn === myMark && !c4.winner)
  const winnerName =
    c4?.winner && c4.winner !== 'draw'
      ? room.players.find((p) => c4.marks[p.id] === c4.winner)?.name ?? c4.winner
      : null

  const status = waiting
    ? 'Esperando pareja…'
    : c4?.winner === 'draw'
      ? 'Empate'
      : winnerName
        ? `Gana ${winnerName}`
        : myTurn
          ? 'Tu turno'
          : 'Turno de tu pareja'

  if (waiting) {
    return (
      <WaitingRoom
        roomId={room.roomId}
        onBack={onBack}
        hint="Comparte el código para que tu pareja se una. Puedes cambiar de app; la sala se mantiene unos minutos."
        theme="connect4"
      />
    )
  }

  const markLabel = (m: 'R' | 'Y') => (m === 'R' ? 'Rojo' : 'Amarillo')

  return (
    <div className="mini-game c4-theme">
      <MiniToolbar
        roomId={room.roomId}
        localPlayerId={myId}
        players={room.players}
        onMenu={onBack}
        center={status}
        playerLabel={(p) =>
          `${p.name}${c4?.marks[p.id] ? ` · ${markLabel(c4.marks[p.id])}` : ''}${
            c4 ? ` (${c4.scores[p.id] ?? 0})` : ''
          }`
        }
      />

      <div className="c4-wrap">
        {c4?.winner && (
          <div className="mini-result">
            <p className="mini-result-eyebrow">Fin de la ronda</p>
            <h2 className="mini-result-title">
              {c4.winner === 'draw' ? 'Empate' : `Gana ${winnerName}`}
            </h2>
            <p className="mini-result-note">
              {c4.winner === 'draw' ? 'Tablero lleno. ¿Otra?' : 'Cuatro en línea. Rematch cuando quieran.'}
            </p>
          </div>
        )}

        <div className={`c4-board ${c4?.winner ? 'is-over' : ''}`} role="grid" aria-label="Conecta 4">
          {Array.from({ length: COLS }, (_, col) => {
            // Columna llena si la celda superior (fila 0) está ocupada
            const topTaken = Boolean(c4?.board[col])
            return (
              <button
                key={col}
                type="button"
                className="c4-col"
                disabled={!myTurn || topTaken || Boolean(c4?.winner)}
                aria-label={`Columna ${col + 1}`}
                onClick={() => socket.emit('c4Move', { col })}
              >
                {Array.from({ length: ROWS }, (_, row) => {
                  const cell = c4?.board[row * COLS + col] ?? ''
                  return (
                    <span
                      key={row}
                      className={`c4-slot ${cell ? `disc-${cell}` : ''}`}
                      aria-hidden
                    />
                  )
                })}
              </button>
            )
          })}
        </div>

        {c4?.winner && (
          <button type="button" className="primary" onClick={() => socket.emit('c4Rematch')}>
            Otra ronda
          </button>
        )}
      </div>
    </div>
  )
}
