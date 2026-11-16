import { useEffect, useMemo, useState } from 'react'
import { ConnectionSplash } from './components/ConnectionSplash'
import { MainMenu } from './components/MainMenu'
import { PortraitLock } from './components/PortraitLock'
import { useOrientation } from './hooks/useOrientation'
import type { GameId } from './games/catalog'
import type { MiniKind, MiniRoomSnapshot } from './games/minitypes'
import { BattleshipApp } from './games/BattleshipApp'
import { Connect4App } from './games/Connect4App'
import { AhorcadoApp } from './games/AhorcadoApp'
import { AdivinaApp } from './games/AdivinaApp'
import { EmpaquetadosApp } from './games/EmpaquetadosApp'
import { EpidemiaApp } from './games/EpidemiaApp'
import { BowlingApp } from './games/BowlingApp'
import { PuzzleApp } from './games/PuzzleApp'
import { UnoApp } from './games/UnoApp'
import { WyrApp } from './games/WyrApp'
import { createSocket, type AppSocket } from './socket'
import type { RoomSnapshot } from './types'
import './App.css'

const KIND_TO_GAME: Record<MiniKind, GameId> = {
  connect4: 'connect4',
  battleship: 'battleship',
  wyr: 'wyr',
  uno: 'uno',
  epidemia: 'epidemia',
  bowling: 'bowling',
  ahorcado: 'ahorcado',
  adivina: 'adivina',
  empaquetados: 'empaquetados',
}

export default function App() {
  // Si un deploy nuevo eliminó archivos viejos y el navegador intenta cargarlos,
  // se recarga solo una vez para tomar la versión nueva en vez de fallar.
  useEffect(() => {
    const onPreloadError = (event: Event) => {
      event.preventDefault()
      window.location.reload()
    }
    window.addEventListener('vite:preloadError', onPreloadError)
    return () => window.removeEventListener('vite:preloadError', onPreloadError)
  }, [])

  const socket = useMemo<AppSocket>(() => createSocket(), [])
  const [connected, setConnected] = useState(false)
  /** Tras la 1.ª conexión ya no mostramos splash completo (solo banner si cae la red). */
  const [everOnline, setEverOnline] = useState(false)
  const [waitedSec, setWaitedSec] = useState(0)
  const [game, setGame] = useState<GameId | null>(null)
  const [boot, setBoot] = useState<{ room: MiniRoomSnapshot; playerName: string } | null>(null)
  const [puzzleBoot, setPuzzleBoot] = useState<{
    room: RoomSnapshot
    playerName: string
  } | null>(null)

  useEffect(() => {
    const sync = () => setConnected(socket.connected)
    const onConnect = () => {
      setConnected(true)
      setEverOnline(true)
    }
    const onDisconnect = () => setConnected(false)

    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('connect_error', sync)

    if (!socket.connected) socket.connect()
    sync()
    if (socket.connected) setEverOnline(true)

    const poll = window.setInterval(sync, 500)
    return () => {
      window.clearInterval(poll)
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('connect_error', sync)
    }
  }, [socket])

  useEffect(() => {
    if (connected || everOnline) {
      setWaitedSec(0)
      return
    }
    setWaitedSec(0)
    const t = window.setInterval(() => setWaitedSec((s) => s + 1), 1000)
    return () => window.clearInterval(t)
  }, [connected, everOnline])

  function backToMenu() {
    // Salida voluntaria. Si la partida ya empezó, el server puede aparcar
    // (para «Regresar a la sala» en Unirme). Crear siempre abre código nuevo.
    socket.emit('leaveMiniRoom')
    setGame(null)
    setBoot(null)
    setPuzzleBoot(null)
  }

  function selectGame(id: GameId) {
    setBoot(null)
    setPuzzleBoot(null)
    setGame(id)
  }

  function quickJoin(room: MiniRoomSnapshot, playerName: string) {
    const id = KIND_TO_GAME[room.kind]
    if (!id) return
    setPuzzleBoot(null)
    setBoot({ room, playerName })
    setGame(id)
  }

  function quickJoinPuzzle(room: RoomSnapshot, playerName: string) {
    setBoot(null)
    setPuzzleBoot({ room, playerName })
    setGame('puzzle')
  }

  const bootFor = (id: GameId) =>
    boot && KIND_TO_GAME[boot.room.kind] === id ? boot : null

  const showBootSplash = !connected && !everOnline
  const { orientation, compact } = useOrientation()
  const lockLandscape = compact && orientation === 'landscape'

  return (
    <div className="app">
      {showBootSplash && <ConnectionSplash waitedSec={waitedSec} />}
      {lockLandscape && <PortraitLock />}
      {!connected && everOnline && (
        <div className="banner">Reconectando con el servidor…</div>
      )}

      {!game && (
        <MainMenu
          socket={socket}
          connected={connected}
          onSelect={selectGame}
          onQuickJoin={quickJoin}
          onQuickJoinPuzzle={quickJoinPuzzle}
        />
      )}

      {game === 'puzzle' && (
        <PuzzleApp
          socket={socket}
          connected={connected}
          onBack={backToMenu}
          initialRoom={puzzleBoot?.room}
          initialPlayerName={puzzleBoot?.playerName}
        />
      )}
      {game === 'connect4' && (
        <Connect4App
          socket={socket}
          connected={connected}
          onBack={backToMenu}
          initialRoom={bootFor('connect4')?.room}
          initialPlayerName={bootFor('connect4')?.playerName}
        />
      )}
      {game === 'battleship' && (
        <BattleshipApp
          socket={socket}
          connected={connected}
          onBack={backToMenu}
          initialRoom={bootFor('battleship')?.room}
          initialPlayerName={bootFor('battleship')?.playerName}
        />
      )}
      {game === 'wyr' && (
        <WyrApp
          socket={socket}
          connected={connected}
          onBack={backToMenu}
          initialRoom={bootFor('wyr')?.room}
          initialPlayerName={bootFor('wyr')?.playerName}
        />
      )}
      {game === 'uno' && (
        <UnoApp
          socket={socket}
          connected={connected}
          onBack={backToMenu}
          initialRoom={bootFor('uno')?.room}
          initialPlayerName={bootFor('uno')?.playerName}
        />
      )}
      {game === 'epidemia' && (
        <EpidemiaApp
          socket={socket}
          connected={connected}
          onBack={backToMenu}
          initialRoom={bootFor('epidemia')?.room}
          initialPlayerName={bootFor('epidemia')?.playerName}
        />
      )}
      {game === 'bowling' && (
        <BowlingApp
          socket={socket}
          connected={connected}
          onBack={backToMenu}
          initialRoom={bootFor('bowling')?.room}
          initialPlayerName={bootFor('bowling')?.playerName}
        />
      )}
      {game === 'ahorcado' && (
        <AhorcadoApp
          socket={socket}
          connected={connected}
          onBack={backToMenu}
          initialRoom={bootFor('ahorcado')?.room}
          initialPlayerName={bootFor('ahorcado')?.playerName}
        />
      )}
      {game === 'adivina' && (
        <AdivinaApp
          socket={socket}
          connected={connected}
          onBack={backToMenu}
          initialRoom={bootFor('adivina')?.room}
          initialPlayerName={bootFor('adivina')?.playerName}
        />
      )}
      {game === 'empaquetados' && (
        <EmpaquetadosApp
          socket={socket}
          connected={connected}
          onBack={backToMenu}
          initialRoom={bootFor('empaquetados')?.room}
          initialPlayerName={bootFor('empaquetados')?.playerName}
        />
      )}
    </div>
  )
}
