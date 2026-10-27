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
        <h2 id="rotate-title">Mejor en horizontal</h2>
        <p>
          En horizontal ves el tablero completo. En vertical puedes jugar igual: amplíamos el
          lienzo y deslizas a los lados para alcanzar las piezas.
        </p>
        <button type="button" className="ghost rotate-hint-skip" onClick={onContinue}>
          Seguir en vertical
        </button>
      </div>
    </div>
  )
}
