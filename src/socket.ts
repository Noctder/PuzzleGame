import { io, type Socket } from 'socket.io-client'
import type { ClientToServerEvents, ServerToClientEvents } from './types'

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>

/**
 * En desarrollo nos conectamos directo al puerto del servidor.
 * Usamos el mismo host de la página para poder probar desde el celular en la LAN.
 */
function resolveSocketUrl(): string | undefined {
  if (import.meta.env.VITE_SOCKET_URL) {
    return import.meta.env.VITE_SOCKET_URL
  }
  if (import.meta.env.DEV && typeof window !== 'undefined') {
    return `http://${window.location.hostname}:3001`
  }
  return undefined
}

export function createSocket(): AppSocket {
  return io(resolveSocketUrl(), {
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: 20,
    reconnectionDelay: 800,
    timeout: 8000,
    transports: ['websocket', 'polling'],
  })
}
