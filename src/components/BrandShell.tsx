import type { ReactNode } from 'react'
import type { MiniKind } from '../games/minitypes'

type Props = {
  children: ReactNode
  onBack?: () => void
  backLabel?: string
  status?: string
  statusOn?: boolean
  foot?: string | null
  stageClassName?: string
  /** Fondo temático del minijuego (lobby / espera). Incluye puzzle (no es MiniKind). */
  theme?: MiniKind | 'puzzle'
}

/**
 * Misma estructura visual que el hub: chrome + stage + pie.
 * En lobbies, “Cómo jugar” se sustituye por volver al menú.
 */
export function BrandShell({
  children,
  onBack,
  backLabel = '← Menú',
  status = 'En línea',
  statusOn = true,
  foot = 'Crea sala · Comparte el código · Jueguen juntos',
  stageClassName = '',
  theme,
}: Props) {
  const themeClass = theme ? `theme-${theme}` : ''
  return (
    <div className={`brand-shell ${themeClass}`.trim()}>
      <div className="hub-atmosphere" aria-hidden>
        {!theme && (
          <>
            <span className="hub-orb hub-orb-a" />
            <span className="hub-orb hub-orb-b" />
            <span className="hub-orb hub-orb-c" />
          </>
        )}
        <span className="hub-grain" />
      </div>

      <header className="hub-chrome">
        <div className="hub-brand">
          <img className="hub-mark" src="/favicon.svg?v=2" alt="" width={32} height={32} />
          <div>
            <p className="hub-brand-name">Dos a Distancia</p>
            <p className="hub-brand-tag">Juegos para ustedes dos</p>
          </div>
        </div>

        <div className="hub-chrome-actions">
          {status ? (
            <span className={`hub-conn ${statusOn ? 'is-on' : ''}`}>{status}</span>
          ) : null}
          {onBack && (
            <button type="button" className="hub-how-btn" onClick={onBack}>
              {backLabel}
            </button>
          )}
        </div>
      </header>

      <main className={`brand-stage ${stageClassName}`.trim()}>{children}</main>

      {foot != null && foot !== '' && <p className="hub-foot">{foot}</p>}
    </div>
  )
}
