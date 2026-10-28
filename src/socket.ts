import { Capacitor } from '@capacitor/core'
import { io, type Socket } from 'socket.io-client'
import type { ClientToServerEvents, ServerToClientEvents } from './types'

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>

/** Backend de producción (APK). Override con VITE_SOCKET_URL si cambia el host. */
const PROD_SOCKET_URL = 'https://puzzlegame-av5g.onrender.com'

/**
 * - Dev (navegador): host de la página + :3001 (LAN / celular en la misma red).
 * - Prod web (Render): mismo origen → `undefined` (Express + Socket.IO juntos).
 * - APK (Capacitor): siempre el servidor en la nube.
 */
function resolveSocketUrl(): string | undefined {
  if (import.meta.env.VITE_SOCKET_URL) {
    return import.meta.env.VITE_SOCKET_URL
  }
  if (Capacitor.isNativePlatform()) {
    return PROD_SOCKET_URL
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
    reconnectionAttempts: 40,
    reconnectionDelay: 800,
    reconnectionDelayMax: 5000,
    timeout: 20000,
    // Móvil: al cambiar a WhatsApp el socket cae; dar más margen de ping
    transports: ['websocket', 'polling'],
  })
}
