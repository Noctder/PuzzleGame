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
        <h2 id="rotate-title">Gira el teléfono</h2>
        <p>
          El rompecabezas se disfruta mucho mejor en horizontal: más espacio para armar y menos
          piezas amontonadas.
        </p>
        <button type="button" className="ghost rotate-hint-skip" onClick={onContinue}>
          Seguir en vertical
        </button>
      </div>
    </div>
  )
}
