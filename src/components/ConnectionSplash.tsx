import { Capacitor } from '@capacitor/core'
import { useEffect, useState } from 'react'

const MESSAGES = [
  'Despertando el servidor…',
  'Preparando las salas…',
  'Calentando los juegos…',
  'Casi listo para ustedes dos…',
]

type Props = {
  /** Segundos esperando (para mensajes más honestos si tarda mucho) */
  waitedSec?: number
}

/**
 * Pantalla de arranque mientras Socket.IO conecta (p. ej. cold start de Render).
 * Solo se usa hasta la primera conexión exitosa.
 */
export function ConnectionSplash({ waitedSec = 0 }: Props) {
  const [msgIndex, setMsgIndex] = useState(0)
  const isNative = Capacitor.isNativePlatform()

  useEffect(() => {
    const t = window.setInterval(() => {
      setMsgIndex((i) => (i + 1) % MESSAGES.length)
    }, 2800)
    return () => window.clearInterval(t)
  }, [])

  const longWait = waitedSec >= 25
  const title = longWait ? 'El servidor está despertando' : 'Cargando Dos a Distancia'
  const detail = longWait
    ? 'A veces tarda hasta un minuto la primera vez. No cierres la app.'
    : isNative
      ? 'Un momento mientras preparamos la conexión…'
      : 'Conectando con el servidor…'

  return (
    <div className="conn-splash" role="status" aria-live="polite" aria-busy="true">
      <div className="conn-splash-atmosphere" aria-hidden>
        <span className="conn-splash-orb a" />
        <span className="conn-splash-orb b" />
        <span className="conn-splash-grain" />
      </div>

      <div className="conn-splash-card">
        <img className="conn-splash-mark" src="./favicon.svg?v=2" alt="" width={56} height={56} />
        <p className="conn-splash-brand">Dos a Distancia</p>
        <h1 className="conn-splash-title">{title}</h1>
        <p className="conn-splash-detail">{detail}</p>

        <div className="conn-splash-track" aria-hidden>
          <span className="conn-splash-bar" />
        </div>

        <p className="conn-splash-msg" key={msgIndex}>
          {MESSAGES[msgIndex]}
        </p>

        {waitedSec >= 8 && (
          <p className="conn-splash-timer">{waitedSec}s</p>
        )}
      </div>
    </div>
  )
}
