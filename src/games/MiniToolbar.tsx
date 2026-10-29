import type { ReactNode } from 'react'
import type { PlayerInfo } from '../types'

type Props = {
  roomId: string
  localPlayerId: string
  players: PlayerInfo[]
  /** Texto central (turno, ronda, etc.) */
  center: ReactNode
  /** Extra a la izquierda (marcador, etc.) */
  leftExtra?: ReactNode
  /** Extra a la derecha (junto a los jugadores) */
  rightExtra?: ReactNode
  onMenu: () => void
  playerLabel?: (player: PlayerInfo) => string
  className?: string
  /** Partida en pausa: rival desconectado / puede volver */
  waitingRejoin?: boolean
  /** Oculta chips de jugadores (p. ej. Uno: nombres van en el tablero) */
  hidePlayers?: boolean
}

export function MiniToolbar({
  roomId,
  localPlayerId,
  players,
  center,
  leftExtra,
  rightExtra,
  onMenu,
  playerLabel,
  className = '',
  waitingRejoin = false,
  hidePlayers = false,
}: Props) {
  return (
    <>
      <div className={`toolbar ${className}`.trim()}>
        <div className="toolbar-left">
          <button
            type="button"
            className="room-badge room-menu-trigger"
            aria-label="Volver al menú"
            onClick={onMenu}
          >
            <span className="hamburger" aria-hidden>
              <span />
              <span />
              <span />
            </span>
            <span className="room-code-label">Sala {roomId}</span>
          </button>
          {leftExtra}
        </div>

        <div className="toolbar-center">
          <span className="mini-toolbar-status">
            {waitingRejoin ? 'Esperando rival…' : center}
          </span>
        </div>

        <div className="toolbar-right">
          {!hidePlayers &&
            players.map((p) => (
              <span
                key={p.id}
                className={`player-chip ${p.connected === false ? 'is-away' : ''}`}
                style={{ borderColor: p.color }}
              >
                {playerLabel ? playerLabel(p) : p.name}
                {p.id === localPlayerId ? ' (tú)' : ''}
                {p.connected === false ? ' · ausente' : ''}
              </span>
            ))}
          {rightExtra}
        </div>
      </div>
      {waitingRejoin ? (
        <div className="mini-rejoin-banner" role="status">
          Rival ausente. La partida sigue en pausa; puede volver a unirse con el código de sala.
        </div>
      ) : null}
    </>
  )
}
