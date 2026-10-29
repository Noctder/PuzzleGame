import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { WaitingRoom } from '../components/WaitingRoom'
import type { AppSocket } from '../socket'
import { playC4Drop, playC4Win, unlockC4Audio } from './c4Sfx'
import { MiniLobby } from './MiniLobby'
import { MiniReactDock, MiniReactFloat, useMiniReaction } from './MiniReact'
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
  const [helpOpen, setHelpOpen] = useState(false)
  const [winFlash, setWinFlash] = useState(false)
  const prevBoard = useRef<C4Cell[] | null>(null)
  const dropTimer = useRef<number | null>(null)
  const winSfxAt = useRef(0)
  const reaction = useMiniReaction(socket)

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
    setWinFlash(false)
    const ms = Math.min(120 + rowsFallen * 70, 520)
    dropTimer.current = window.setTimeout(() => {
      setDropAnim(null)
      playC4Drop()
      const winner = room?.c4?.winner
      if (winner && winner !== 'draw') {
        const now = Date.now()
        if (now - winSfxAt.current > 800) {
          winSfxAt.current = now
          window.setTimeout(() => {
            playC4Win()
            setWinFlash(true)
          }, 90)
        }
        setShowResult(true)
      } else if (winner) {
        setShowResult(true)
      }
    }, ms)
    return () => {
      if (dropTimer.current) window.clearTimeout(dropTimer.current)
    }
  }, [room?.c4?.board, room?.c4?.lastMove?.index, room?.c4?.winner])

  useEffect(() => {
    if (!room?.c4?.winner) {
      setShowResult(false)
      setWinFlash(false)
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

  // Solo mensajes de turno encima del tablero (la victoria va en el modal).
  const turnBanner =
    !waiting && !c4?.winner && !animating
      ? myTurn
        ? 'Tu turno'
        : 'Turno de tu pareja'
      : null
  const status = waiting ? 'Esperando pareja…' : ''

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
        rightExtra={
          <span className="c4-toolbar-actions">
            <button
              type="button"
              className="c4-icon-btn"
              onClick={() => setHelpOpen(true)}
              title="Reglas"
              aria-label="Reglas del juego"
            >
              <span className="c4-icon-glyph" aria-hidden>
                ?
              </span>
            </button>
          </span>
        }
      />

      <div className="c4-wrap">
        <div className="c4-react-stage" aria-hidden={!reaction}>
          <MiniReactFloat reaction={reaction} />
        </div>

        <div className="c4-turn-slot" aria-live="polite">
          {turnBanner ? (
            <p className={`c4-turn-banner ${myTurn ? 'is-mine' : 'is-wait'}`}>{turnBanner}</p>
          ) : (
            <p className="c4-turn-banner is-placeholder" aria-hidden>
              &nbsp;
            </p>
          )}
        </div>

        <div className="c4-stage">
          {showResult && c4?.winner && (
            <div
              className={`mini-result c4-victory ${c4.winner === 'draw' ? '' : `is-${c4.winner}`}`}
            >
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
            } ${winFlash ? 'is-win-flash' : ''}`}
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
                  onClick={() => {
                    unlockC4Audio()
                    socket.emit('c4Move', { col })
                  }}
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
                        } ${isWin ? `is-win${winFlash ? ' is-flash' : ''}` : ''}`}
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

          <div className="c4-rematch-slot">
            {showResult && c4?.winner && (
              <button type="button" className="primary" onClick={() => socket.emit('c4Rematch')}>
                Otra ronda
              </button>
            )}
          </div>
        </div>
      </div>

      <MiniReactDock socket={socket} />

      {helpOpen && (
        <div
          className="c4-rules-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Reglas del juego"
          onClick={(e) => {
            if (e.target === e.currentTarget) setHelpOpen(false)
          }}
        >
          <div className="c4-rules-card">
            <p className="c4-rules-eyebrow">Conecta 4</p>
            <h2>Cómo jugar</h2>
            <ol className="c4-help-list">
              <li>
                Por turnos, elige una <strong>columna</strong>: tu ficha cae hasta el hueco más bajo
                libre.
              </li>
              <li>
                Gana quien alinee <strong>cuatro fichas</strong> del mismo color (horizontal,
                vertical o diagonal).
              </li>
              <li>
                Si el tablero se llena sin línea de cuatro, es <strong>empate</strong>.
              </li>
              <li>
                Cada ronda suma un punto al marcador. Puedes pedir <strong>otra ronda</strong> al
                terminar.
              </li>
            </ol>
            <button type="button" className="primary" onClick={() => setHelpOpen(false)}>
              Entendido
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
