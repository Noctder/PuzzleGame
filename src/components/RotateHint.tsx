type Props = {
  onContinue: () => void
}

export function RotateHint({ onContinue }: Props) {
  return (
    <div className="rotate-hint" role="dialog" aria-modal="true" aria-labelledby="rotate-title">
      <div className="rotate-hint-card">
        <div className="rotate-hint-icon" aria-hidden>
          <span className="rotate-phone" />
        </div>
        <h2 id="rotate-title">¿Horizontal o vertical?</h2>
        <p>
          En horizontal las piezas quedan a los lados. En vertical el tablero va arriba y las
          piezas abajo, aprovechando toda la pantalla.
        </p>
        <button type="button" className="ghost rotate-hint-skip" onClick={onContinue}>
          Seguir en vertical
        </button>
      </div>
    </div>
  )
}
