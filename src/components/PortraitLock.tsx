/**
 * Bloqueo en móvil/tablet apaisado: solo se juega en vertical.
 * PC (pantalla ancha) no lo muestra.
 */
export function PortraitLock() {
  return (
    <div className="portrait-lock" role="dialog" aria-modal="true" aria-labelledby="portrait-lock-title">
      <div className="portrait-lock-card">
        <div className="portrait-lock-icon" aria-hidden>
          <span className="rotate-phone" />
        </div>
        <h2 id="portrait-lock-title">Gira el teléfono</h2>
        <p>
          Dos a Distancia se juega en <strong>vertical</strong>. Pon el dispositivo en posición
          vertical para continuar.
        </p>
      </div>
    </div>
  )
}
