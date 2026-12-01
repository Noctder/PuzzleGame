import { useState } from 'react'
import type { ReactNode } from 'react'
import type { MiniKind } from '../games/minitypes'
import { copyText } from '../lib/copyText'
import { BrandShell } from './BrandShell'

type Props = {
  roomId: string
  title?: string
  hint: string
  actions?: ReactNode
  onBack?: () => void
  theme?: MiniKind | 'puzzle'
}

export function WaitingRoom({
  roomId,
  title = 'Esperando a tu pareja…',
  hint,
  actions,
  onBack,
  theme,
}: Props) {
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)

  async function copyCode() {
    const ok = await copyText(roomId)
    if (ok) {
      setCopyFailed(false)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
      return
    }
    setCopied(false)
    setCopyFailed(true)
    window.setTimeout(() => setCopyFailed(false), 2500)
  }

  return (
    <BrandShell
      onBack={onBack}
      foot="Comparte el código · Esperen juntos · Empieza la partida"
      stageClassName="brand-stage-center"
      theme={theme}
    >
      <div className="waiting waiting-in-shell">
        <p className="waiting-eyebrow">Sala lista</p>
        <h2>{title}</h2>
        <button
          type="button"
          className={`code code-btn ${copied ? 'is-copied' : ''}`}
          onClick={copyCode}
          title="Toca para copiar el código"
          aria-label={`Código de sala ${roomId}. Toca para copiar`}
        >
          {roomId}
        </button>
        <p className="muted">
          {copied
            ? 'Código copiado. Pásaselo a tu pareja.'
            : copyFailed
              ? 'No se pudo copiar. Mantén pulsado el código y elige Copiar.'
              : hint}
        </p>
        <div className="waiting-actions">
          <button type="button" className="ghost waiting-copy-btn" onClick={copyCode}>
            {copied ? '✓ Copiado' : 'Copiar código'}
          </button>
          {actions}
        </div>
      </div>
    </BrandShell>
  )
}
