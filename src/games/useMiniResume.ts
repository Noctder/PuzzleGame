import { useEffect, useRef } from 'react'
import type { AppSocket } from '../socket'
import { clearMiniSession, getStablePlayerId, saveMiniSession } from './playerId'
import type { MiniKind, MiniRoomSnapshot } from './minitypes'

/**
 * Tras un corte de red (típ. minimizar WhatsApp en móvil), reengancha
 * la misma identidad a la sala sin crear un código nuevo.
 */
export function useMiniResume(
  socket: AppSocket,
  room: MiniRoomSnapshot | null,
  setRoom: (room: MiniRoomSnapshot | null) => void,
  kind: MiniKind,
  playerName: string,
) {
  const roomRef = useRef(room)

  useEffect(() => {
    roomRef.current = room
  }, [room])

  useEffect(() => {
    if (room) {
      saveMiniSession({
        roomId: room.roomId,
        kind,
        playerName: playerName || localStorage.getItem('puzzle-name') || '',
      })
    }
  }, [room, room?.roomId, kind, playerName])

  useEffect(() => {
    const tryResume = () => {
      const current = roomRef.current
      const name = (playerName || localStorage.getItem('puzzle-name') || '').trim()
      if (!current || !name) return

      socket.emit(
        'resumeMiniRoom',
        {
          roomId: current.roomId,
          playerId: getStablePlayerId(),
          playerName: name,
          kind,
        },
        (result) => {
          if (result.ok) {
            setRoom(result.room)
            return
          }
          // Sala ya no existe tras gracia agotada
          clearMiniSession()
          setRoom(null)
        },
      )
    }

    socket.on('connect', tryResume)
    return () => {
      socket.off('connect', tryResume)
    }
  }, [socket, setRoom, playerName, kind])
}
