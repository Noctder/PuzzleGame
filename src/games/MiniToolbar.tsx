import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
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
  const [rejoinDismissed, setRejoinDismissed] = useState(false)

  useEffect(() => {
    if (!waitingRejoin) setRejoinDismissed(false)
  }, [waitingRejoin])

  const showRejoinModal = waitingRejoin && !rejoinDismissed

  const rejoinModal =
    showRejoinModal && typeof document !== 'undefined'
      ? createPortal(
          <div className="mini-rejoin-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="mini-rejoin-title">
            <div className="mini-rejoin-modal">
              <p className="mini-rejoin-kicker">Partida en pausa</p>
              <h2 id="mini-rejoin-title">Rival ausente</h2>
              <p>
                La partida sigue en pausa. Puede volver a unirse con el código de sala.
              </p>
              <p className="mini-rejoin-code">
                Sala <strong>{roomId}</strong>
              </p>
              <div className="mini-rejoin-actions">
                <button type="button" className="mini-rejoin-primary" onClick={() => setRejoinDismissed(true)}>
                  Entendido
                </button>
                <button type="button" className="mini-rejoin-secondary" onClick={onMenu}>
                  Volver al menú
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null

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
      {rejoinModal}
    </>
  )
}
