import { useState } from 'react'
import { GameRoom } from '../components/GameRoom'
import { Lobby } from '../components/Lobby'
import type { AppSocket } from '../socket'
import type { RoomSnapshot } from '../types'

type Props = {
  socket: AppSocket
  connected: boolean
  onBack: () => void
  initialRoom?: RoomSnapshot
  initialPlayerName?: string
}

type Session = {
  room: RoomSnapshot
  playerName: string
}

export function PuzzleApp({
  socket,
  connected,
  onBack,
  initialRoom,
  initialPlayerName,
}: Props) {
  const [session, setSession] = useState<Session | null>(() =>
    initialRoom && initialPlayerName
      ? { room: initialRoom, playerName: initialPlayerName }
      : null,
  )

  if (!session) {
    return (
      <Lobby
        socket={socket}
        connected={connected}
        onBack={onBack}
        onJoined={(room, playerName) => setSession({ room, playerName })}
      />
    )
  }

  return (
    <GameRoom
      socket={socket}
      initialRoom={session.room}
      playerName={session.playerName}
      onLeave={() => setSession(null)}
    />
  )
}
