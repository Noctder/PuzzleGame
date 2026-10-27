import { useState } from 'react'
import type { ReactNode } from 'react'
import type { MiniKind } from '../games/minitypes'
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

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(roomId)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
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
        <button type="button" className="code code-btn" onClick={copyCode} title="Copiar código">
          {roomId}
        </button>
        <p className="muted">{copied ? 'Código copiado. Pásaselo a tu pareja.' : hint}</p>
        <div className="waiting-actions">
          <button type="button" className="ghost" onClick={copyCode}>
            {copied ? 'Copiado' : 'Copiar código'}
          </button>
          {actions}
        </div>
      </div>
    </BrandShell>
  )
}
