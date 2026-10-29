import { useEffect, useRef, useState } from 'react'
import type { AppSocket } from '../socket'
import { getStablePlayerId } from './playerId'
import './miniReact.css'

export const MINI_REACT_EMOJIS = [
  '😈',
  '😡',
  '😎',
  '😴',
  '😍',
  '😉',
  '😭',
  '😂',
  '👏',
  '🔥',
] as const

export type MiniReaction = { emoji: string; name: string; key: number }

/** Escucha reacciones del rival (quien envía no las ve). */
export function useMiniReaction(socket: AppSocket): MiniReaction | null {
  const [reaction, setReaction] = useState<MiniReaction | null>(null)
  const timer = useRef(0)

  useEffect(() => {
    const onReaction = (payload: { playerId: string; name: string; emoji: string }) => {
      if (payload.playerId === getStablePlayerId()) return
      window.clearTimeout(timer.current)
      setReaction({ emoji: payload.emoji, name: payload.name, key: Date.now() })
      timer.current = window.setTimeout(() => setReaction(null), 2200)
    }
    socket.on('miniReaction', onReaction)
    return () => {
      socket.off('miniReaction', onReaction)
      window.clearTimeout(timer.current)
    }
  }, [socket])

  return reaction
}

export function MiniReactFloat({ reaction }: { reaction: MiniReaction | null }) {
  if (!reaction) return null
  return (
    <div key={reaction.key} className="mini-react-float" title={reaction.name}>
      <span className="mini-react-float-emoji">{reaction.emoji}</span>
    </div>
  )
}

export function MiniReactDock({ socket }: { socket: AppSocket }) {
  const [open, setOpen] = useState(false)

  return (
    <div className={`mini-react-dock${open ? ' is-open' : ''}`}>
      {open && (
        <div className="mini-react-picker" role="listbox" aria-label="Reacciones">
          {MINI_REACT_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              className="mini-react-option"
              onClick={() => {
                socket.emit('miniReact', { emoji })
                setOpen(false)
              }}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        className="mini-react-fab"
        aria-expanded={open}
        aria-label="Enviar reacción"
        onClick={() => setOpen((v) => !v)}
      >
        😊
      </button>
    </div>
  )
}
