const KEY = 'dad-player-id'

/** Identidad estable entre recargas / reconexiones (no usar socket.id). */
export function getStablePlayerId(): string {
  try {
    let id = localStorage.getItem(KEY)
    if (!id) {
      id =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `p-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
      localStorage.setItem(KEY, id)
    }
    return id
  } catch {
    return `p-${Date.now()}`
  }
}

const SESSION_KEY = 'dad-mini-session'

export type MiniSession = {
  roomId: string
  kind: string
  playerName: string
}

export function saveMiniSession(session: MiniSession) {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
  } catch {
    /* ignore */
  }
}

export function loadMiniSession(): MiniSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    return JSON.parse(raw) as MiniSession
  } catch {
    return null
  }
}

export function clearMiniSession() {
  try {
    sessionStorage.removeItem(SESSION_KEY)
  } catch {
    /* ignore */
  }
}
