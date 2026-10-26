import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { WaitingRoom } from '../components/WaitingRoom'
import type { AppSocket } from '../socket'
import { MiniLobby } from './MiniLobby'
import { MiniToolbar } from './MiniToolbar'
import { getStablePlayerId } from './playerId'
import type { C4Cell, MiniRoomSnapshot } from './minitypes'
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
  const [dropAnim, setDropAnim] = useState<{ index: number; rows: number } | null>(null)
  const [showResult, setShowResult] = useState(false)
  const prevBoard = useRef<C4Cell[] | null>(null)
  const dropTimer = useRef<number | null>(null)

  useEffect(() => {
    const onUpdate = (next: MiniRoomSnapshot) => setRoom(next)
    socket.on('miniRoomUpdated', onUpdate)
    return () => {
      socket.off('miniRoomUpdated', onUpdate)
    }
  }, [socket])

  useMiniResume(socket, room, setRoom, 'connect4', playerName)

  useEffect(() => {
    const board = room?.c4?.board
    if (!board) return
    const last = room?.c4?.lastMove
    const prev = prevBoard.current
    prevBoard.current = [...board]

    if (!last || !prev) return
    if (prev[last.index]) return

    const row = Math.floor(last.index / COLS)
    const rowsFallen = row + 1
    if (dropTimer.current) window.clearTimeout(dropTimer.current)
    setDropAnim({ index: last.index, rows: rowsFallen })
    setShowResult(false)
    const ms = Math.min(120 + rowsFallen * 70, 520)
    dropTimer.current = window.setTimeout(() => {
      setDropAnim(null)
      if (room?.c4?.winner) setShowResult(true)
    }, ms)
    return () => {
      if (dropTimer.current) window.clearTimeout(dropTimer.current)
    }
  }, [room?.c4?.board, room?.c4?.lastMove?.index, room?.c4?.winner])

  useEffect(() => {
    if (!room?.c4?.winner) {
      setShowResult(false)
      return
    }
    if (!dropAnim) setShowResult(true)
  }, [room?.c4?.winner, dropAnim])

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
  const animating = Boolean(dropAnim)
  const myTurn = Boolean(c4 && myMark && c4.turn === myMark && !c4.winner && !animating)
  const iWon = Boolean(c4?.winner && c4.winner !== 'draw' && myMark && c4.winner === myMark)
  const winnerName =
    c4?.winner && c4.winner !== 'draw'
      ? room.players.find((p) => c4.marks[p.id] === c4.winner)?.name ?? c4.winner
      : null
  const winSet = new Set(c4?.winningCells ?? [])

  const status = waiting
    ? 'Esperando pareja…'
    : c4?.winner === 'draw'
      ? 'Empate'
      : winnerName
        ? `Gana ${winnerName}`
        : animating
          ? '…'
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
        waitingRejoin={Boolean(room.waitingRejoin)}
        onMenu={onBack}
        center={status}
        playerLabel={(p) =>
          `${p.name}${c4?.marks[p.id] ? ` · ${markLabel(c4.marks[p.id])}` : ''}${
            c4 ? ` (${c4.scores[p.id] ?? 0})` : ''
          }`
        }
      />

      <div className="c4-wrap">
        {showResult && c4?.winner && (
          <div className={`mini-result c4-victory ${c4.winner === 'draw' ? '' : `is-${c4.winner}`}`}>
            <p className="mini-result-eyebrow">Fin de la ronda</p>
            <h2 className="mini-result-title">
              {c4.winner === 'draw' ? 'Empate' : iWon ? '¡Ganaste!' : `Gana ${winnerName}`}
            </h2>
            <p className="mini-result-note">
              {c4.winner === 'draw'
                ? 'Tablero lleno. ¿Otra?'
                : iWon
                  ? 'Cuatro en línea. Bien jugado.'
                  : `${winnerName} alineó cuatro. ¿Revancha?`}
            </p>
          </div>
        )}

        <div
          className={`c4-board ${c4?.winner && showResult ? 'is-over' : ''} ${
            c4?.winner && c4.winner !== 'draw' ? 'has-win-line' : ''
          }`}
          role="grid"
          aria-label="Conecta 4"
        >
          {Array.from({ length: COLS }, (_, col) => {
            const topTaken = Boolean(c4?.board[col])
            return (
              <button
                key={col}
                type="button"
                className="c4-col"
                disabled={!myTurn || topTaken || Boolean(c4?.winner) || animating}
                aria-label={`Columna ${col + 1}`}
                onClick={() => socket.emit('c4Move', { col })}
              >
                {Array.from({ length: ROWS }, (_, row) => {
                  const index = row * COLS + col
                  const cell = c4?.board[index] ?? ''
                  const isDrop = dropAnim?.index === index
                  const isWin = winSet.has(index)
                  return (
                    <span
                      key={row}
                      className={`c4-slot ${cell ? `disc-${cell}` : ''} ${
                        isDrop ? 'is-dropping' : ''
                      } ${isWin ? 'is-win' : ''}`}
                      style={
                        isDrop
                          ? ({ ['--drop-rows' as string]: dropAnim.rows } as CSSProperties)
                          : undefined
                      }
                      aria-hidden
                    />
                  )
                })}
              </button>
            )
          })}
        </div>

        {showResult && c4?.winner && (
          <button type="button" className="primary" onClick={() => socket.emit('c4Rematch')}>
            Otra ronda
          </button>
        )}
      </div>
    </div>
  )
}
