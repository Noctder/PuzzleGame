import { useEffect, useRef, useState } from 'react'
import type { AppSocket } from '../socket'
import type { PieceState, RoomSnapshot } from '../types'
import { getPlayViewAspect } from '../utils/view'
import { PuzzleCanvas } from './PuzzleCanvas'
import { WaitingRoom } from './WaitingRoom'

type Props = {
  socket: AppSocket
  initialRoom: RoomSnapshot
  playerName: string
  onLeave: () => void
}

export function GameRoom({ socket, initialRoom, playerName, onLeave }: Props) {
  const [room, setRoom] = useState(initialRoom)
  const [remotePieces, setRemotePieces] = useState<PieceState[] | null>(null)
  const [remoteCursor, setRemoteCursor] = useState<{
    x: number
    y: number
    color: string
  } | null>(null)
  const cursorThrottle = useRef(0)

  useEffect(() => {
    const onRoom = (next: RoomSnapshot) => {
      setRemotePieces(null)
      setRoom(next)
    }
    const onPieces = (payload: { pieces: PieceState[]; completed: boolean; fromId: string }) => {
      if (payload.fromId === socket.id) return
      setRemotePieces(payload.pieces)
      setRoom((r) => ({ ...r, pieces: payload.pieces, completed: payload.completed }))
    }
    const onCursor = (payload: { playerId: string; x: number; y: number; color: string }) => {
      if (payload.playerId === socket.id) return
      setRemoteCursor({ x: payload.x, y: payload.y, color: payload.color })
    }

    socket.on('roomUpdated', onRoom)
    socket.on('piecesUpdated', onPieces)
    socket.on('playerCursor', onCursor)

    return () => {
      socket.off('roomUpdated', onRoom)
      socket.off('piecesUpdated', onPieces)
      socket.off('playerCursor', onCursor)
    }
  }, [socket])

  const waiting = room.players.length < 2 && !room.started
  const boardKey = `${room.seed}-${room.imageId}-${room.cols}x${room.rows}`

  // Al girar / redimensionar / empezar partida, adaptar el tablero al viewport
  useEffect(() => {
    if (waiting) return
    let timer: number | undefined
    let lastSent = 0
    const sync = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        const viewAspect = getPlayViewAspect()
        // Evitar reflows por microcambios (barra del navegador / visualViewport)
        if (Math.abs(viewAspect - lastSent) < 0.06 && lastSent > 0) return
        lastSent = viewAspect
        socket.emit('adaptView', { viewAspect })
      }, 280)
    }
    const onOrient = () => {
      // iOS/Android reportan tamaño viejo al instante; reintentar
      lastSent = 0
      sync()
      window.setTimeout(sync, 120)
      window.setTimeout(sync, 450)
    }
    // Tras subir foto el aspect inicial suele venir chico: forzar al entrar
    sync()
    window.setTimeout(sync, 350)
    window.addEventListener('resize', sync)
    window.addEventListener('orientationchange', onOrient)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('resize', sync)
      window.removeEventListener('orientationchange', onOrient)
    }
  }, [socket, waiting])

  function emitPieces(pieces: PieceState[], completed: boolean) {
    setRoom((r) => ({ ...r, pieces, completed: completed || r.completed }))
    socket.emit('updatePieces', { pieces, completed })
  }

  function emitClaim(pieceIds: number[]) {
    socket.emit('claimPieces', { pieceIds })
  }

  function emitRelease(pieceIds: number[]) {
    socket.emit('releasePieces', { pieceIds })
  }

  function emitCursor(x: number, y: number) {
    const now = performance.now()
    if (now - cursorThrottle.current < 40) return
    cursorThrottle.current = now
    socket.emit('cursorMove', { x, y })
  }

  if (waiting) {
    return (
      <WaitingRoom
        roomId={room.roomId}
        onBack={onLeave}
        theme="puzzle"
        hint={`Hola ${playerName}. Cuando tu pareja entre con el código, el puzzle arranca solo.`}
        actions={
          room.hostId === socket.id ? (
            <button type="button" className="primary" onClick={() => socket.emit('startGame')}>
              Probar solo
            </button>
          ) : null
        }
      />
    )
  }

  return (
    <div className="game-room">
      <PuzzleCanvas
        key={boardKey}
        room={room}
        localPlayerId={socket.id ?? ''}
        onPiecesChange={emitPieces}
        onClaimPieces={emitClaim}
        onReleasePieces={emitRelease}
        onCursor={emitCursor}
        remoteCursor={remoteCursor}
        remotePieces={remotePieces}
        onRestart={() => socket.emit('restartPuzzle')}
        onChangePuzzle={(payload) => socket.emit('changePuzzle', payload)}
        onLeave={onLeave}
      />
    </div>
  )
}
