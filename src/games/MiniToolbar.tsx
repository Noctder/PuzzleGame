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
}: Props) {
  return (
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
          Sala {roomId}
        </button>
        {leftExtra}
      </div>

      <div className="toolbar-center">
        <span className="mini-toolbar-status">{center}</span>
      </div>

      <div className="toolbar-right">
        {players.map((p) => (
          <span key={p.id} className="player-chip" style={{ borderColor: p.color }}>
            {playerLabel ? playerLabel(p) : p.name}
            {p.id === localPlayerId ? ' (tú)' : ''}
          </span>
        ))}
        {rightExtra}
      </div>
    </div>
  )
}
