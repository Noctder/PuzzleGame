import { useState } from 'react'
import { GAMES, type GameId } from '../games/catalog'

type Props = {
  connected: boolean
  onSelect: (id: GameId) => void
}

export function MainMenu({ connected, onSelect }: Props) {
  const [howOpen, setHowOpen] = useState(false)

  return (
    <div className="hub">
      <div className="hub-atmosphere" aria-hidden>
        <span className="hub-orb hub-orb-a" />
        <span className="hub-orb hub-orb-b" />
        <span className="hub-orb hub-orb-c" />
        <span className="hub-grain" />
      </div>

      <header className="hub-chrome">
        <div className="hub-brand">
          <span className="hub-mark" aria-hidden />
          <div>
            <p className="hub-brand-name">Dos a Distancia</p>
            <p className="hub-brand-tag">Juegos para ustedes dos</p>
          </div>
        </div>

        <div className="hub-chrome-actions">
          <span className={`hub-conn ${connected ? 'is-on' : ''}`}>
            {connected ? 'En línea' : 'Conectando…'}
          </span>
          <button type="button" className="hub-how-btn" onClick={() => setHowOpen(true)}>
            Cómo jugar
          </button>
        </div>
      </header>

      <main className="hub-stage">
        <div className="hub-hero">
          <p className="eyebrow">Para dos · a distancia</p>
          <h1>Juegos en pareja</h1>
          <p className="hub-lead">
            Elige un juego, crea una sala y comparte el código. Un rato juntos, aunque estén lejos.
          </p>
        </div>

        <div className="game-grid">
          {GAMES.map((game) => (
            <button
              key={game.id}
              type="button"
              className={`game-card ${game.accent}`}
              disabled={!connected || !game.ready}
              onClick={() => onSelect(game.id)}
            >
              <span className="game-tag">{game.tag}</span>
              <strong className="game-title">{game.title}</strong>
              <span className="game-blurb">{game.blurb}</span>
              <span className="game-cta">{connected ? 'Jugar' : 'Conectando…'}</span>
            </button>
          ))}
        </div>
      </main>

      <p className="hub-foot">Crea sala · Comparte el código · Jueguen juntos</p>

      {howOpen && (
        <div className="hub-how" role="dialog" aria-modal="true" aria-labelledby="how-title">
          <button
            type="button"
            className="hub-how-backdrop"
            aria-label="Cerrar"
            onClick={() => setHowOpen(false)}
          />
          <div className="hub-how-panel">
            <div className="hub-how-top">
              <h2 id="how-title">Cómo jugar</h2>
              <button type="button" className="ghost" onClick={() => setHowOpen(false)}>
                Cerrar
              </button>
            </div>
            <ol className="hub-how-steps">
              <li>
                <strong>Elige un juego</strong>
                <span>Rompecabezas, tres en raya, piedra-papel-tijera o ¿qué prefieres?</span>
              </li>
              <li>
                <strong>Crea una sala</strong>
                <span>Pon tu nombre y genera un código corto para compartir.</span>
              </li>
              <li>
                <strong>Invita a tu pareja</strong>
                <span>Que se una con el mismo código. Cuando entren los dos, arranca la partida.</span>
              </li>
            </ol>
          </div>
        </div>
      )}
    </div>
  )
}
