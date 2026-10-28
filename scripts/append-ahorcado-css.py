# -*- coding: utf-8 -*-
from pathlib import Path

css = r"""

/* —— Ahorcado —— */
.game-card.accent-ahorcado {
  border-left-color: #fbbf24;
}

.brand-shell.theme-ahorcado {
  background:
    radial-gradient(circle at 20% 10%, rgba(251, 191, 36, 0.18), transparent 36%),
    radial-gradient(circle at 88% 20%, rgba(148, 163, 184, 0.14), transparent 32%),
    linear-gradient(160deg, #0f172a 0%, #1e293b 48%, #111827 100%);
}

.mini-game.ah-theme {
  background:
    radial-gradient(circle at 18% 8%, rgba(251, 191, 36, 0.16), transparent 34%),
    radial-gradient(circle at 82% 18%, rgba(148, 163, 184, 0.12), transparent 30%),
    linear-gradient(165deg, #0b1220 0%, #152033 50%, #0f172a 100%);
  min-height: 100%;
  display: flex;
  flex-direction: column;
}

.mini-game.ah-theme .mini-rules-btn {
  padding: 0.28rem 0.65rem;
  font-size: 0.8rem;
  border-color: rgba(251, 191, 36, 0.45);
  color: #fef3c7;
  background: rgba(15, 23, 42, 0.55);
}

.ah-score-chip {
  padding: 0.22rem 0.55rem;
  border-radius: 999px;
  border: 1px solid rgba(251, 191, 36, 0.35);
  background: rgba(15, 23, 42, 0.55);
  color: #fde68a;
  font-size: 0.78rem;
  font-weight: 700;
}

.ah-wrap {
  flex: 1;
  width: min(720px, 100%);
  margin: 0 auto;
  padding: 0.75rem 0.9rem 1.4rem;
  display: grid;
  gap: 0.85rem;
  justify-items: center;
}

.ah-hint {
  margin: 0;
  display: grid;
  gap: 0.2rem;
  justify-items: center;
  text-align: center;
  color: #e2e8f0;
}

.ah-hint-label {
  font-size: 0.72rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #fbbf24;
  font-weight: 700;
}

.ah-hint strong {
  font-family: 'Fraunces', Georgia, serif;
  font-size: clamp(1.15rem, 3.5vw, 1.55rem);
  font-weight: 700;
  color: #f8fafc;
}

.ah-stage {
  width: 100%;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
  gap: 1rem;
  align-items: center;
}

.ah-gallows {
  display: grid;
  justify-items: center;
  gap: 0.35rem;
}

.ah-figure {
  width: min(220px, 42vw);
  height: auto;
  filter: drop-shadow(0 12px 24px rgba(0, 0, 0, 0.45));
}

.ah-lives {
  margin: 0;
  font-size: 0.82rem;
  color: #94a3b8;
}

.ah-word-block {
  display: grid;
  gap: 0.55rem;
  justify-items: center;
}

.ah-mask {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.35rem;
}

.ah-slot {
  width: clamp(1.55rem, 5.5vw, 2.15rem);
  height: clamp(2.1rem, 7vw, 2.7rem);
  display: grid;
  place-items: center;
  border-bottom: 3px solid rgba(248, 250, 252, 0.55);
  font-family: 'Fraunces', Georgia, serif;
  font-size: clamp(1.15rem, 4vw, 1.55rem);
  font-weight: 700;
  color: #f8fafc;
}

.ah-slot.is-open {
  border-bottom-color: #fbbf24;
  color: #fde68a;
}

.ah-slot.is-missed {
  border-bottom-color: #f87171;
  color: #fecaca;
}

.ah-reveal {
  margin: 0;
  color: #cbd5e1;
  font-size: 0.92rem;
}

.ah-keyboard {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(9, minmax(0, 1fr));
  gap: 0.4rem;
}

.ah-key {
  min-height: 2.55rem;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.08);
  color: #f8fafc;
  font-weight: 800;
  font-size: 0.95rem;
  cursor: pointer;
}

.ah-key:hover:not(:disabled) {
  background: rgba(251, 191, 36, 0.22);
  border-color: rgba(251, 191, 36, 0.55);
}

.ah-key:disabled {
  cursor: default;
  opacity: 0.55;
}

.ah-key.is-hit {
  background: rgba(52, 211, 153, 0.28);
  border-color: rgba(52, 211, 153, 0.65);
  color: #a7f3d0;
  opacity: 1;
}

.ah-key.is-miss {
  background: rgba(248, 113, 113, 0.2);
  border-color: rgba(248, 113, 113, 0.5);
  color: #fecaca;
  opacity: 1;
}

.ah-end {
  display: grid;
  gap: 0.75rem;
  justify-items: center;
  text-align: center;
}

.ah-end-win {
  margin: 0;
  color: #a7f3d0;
  font-weight: 700;
  font-size: 1.05rem;
}

.ah-end-lose {
  margin: 0;
  color: #fecaca;
  font-weight: 700;
  font-size: 1.05rem;
}

.mini-game.ah-theme.is-flash-hit {
  animation: ah-flash-hit 0.55s ease;
}

.mini-game.ah-theme.is-flash-miss {
  animation: ah-flash-miss 0.55s ease;
}

@keyframes ah-flash-hit {
  0%,
  100% {
    filter: none;
  }
  40% {
    filter: saturate(1.15) brightness(1.06);
  }
}

@keyframes ah-flash-miss {
  0%,
  100% {
    filter: none;
  }
  35% {
    filter: saturate(0.9) brightness(0.92);
  }
}

.ah-rules-panel {
  border-color: rgba(251, 191, 36, 0.35);
  background: #0f172a;
}

.ah-rules-panel .epi-rules-close {
  border-color: rgba(251, 191, 36, 0.4);
  background: rgba(15, 23, 42, 0.95);
  color: #fef3c7;
}

.ah-rules-panel .epi-rules-close:hover {
  background: rgba(30, 41, 59, 0.98);
  border-color: rgba(251, 191, 36, 0.75);
}

.ah-rules-panel .epi-rules-scroll {
  scrollbar-color: rgba(251, 191, 36, 0.55) rgba(255, 255, 255, 0.06);
}

.ah-rules-panel .epi-rules-scroll::-webkit-scrollbar-thumb {
  background: linear-gradient(180deg, rgba(253, 230, 138, 0.85), rgba(245, 158, 11, 0.55));
  border-radius: 999px;
  border: 2px solid transparent;
  background-clip: padding-box;
}

@media (max-width: 700px) {
  .ah-stage {
    grid-template-columns: 1fr;
  }

  .ah-keyboard {
    grid-template-columns: repeat(7, minmax(0, 1fr));
  }

  .ah-key {
    min-height: 2.8rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .mini-game.ah-theme.is-flash-hit,
  .mini-game.ah-theme.is-flash-miss {
    animation: none !important;
  }
}
"""

p = Path(__file__).resolve().parents[1] / "src" / "App.css"
text = p.read_text(encoding="utf-8")
if "accent-ahorcado" in text:
    print("CSS already present")
else:
    p.write_text(text.rstrip() + "\n" + css, encoding="utf-8")
    print(f"Appended ahorcado CSS ({p.stat().st_size} bytes)")
