import fs from 'node:fs'
import path from 'node:path'

const dir = path.resolve('public/ah')
fs.mkdirSync(dir, { recursive: true })

const cards = [
  ['perro', '🐶', '#f59e0b', '#1c1917'],
  ['gato', '🐱', '#a78bfa', '#1e1b4b'],
  ['leon', '🦁', '#fbbf24', '#422006'],
  ['tigre', '🐯', '#fb923c', '#431407'],
  ['elefante', '🐘', '#94a3b8', '#0f172a'],
  ['jirafa', '🦒', '#fcd34d', '#451a03'],
  ['delfin', '🐬', '#38bdf8', '#0c4a6e'],
  ['tiburon', '🦈', '#64748b', '#020617'],
  ['pinguino', '🐧', '#e2e8f0', '#0f172a'],
  ['buho', '🦉', '#78716c', '#1c1917'],
  ['manzana', '🍎', '#f87171', '#450a0a'],
  ['platano', '🍌', '#fde047', '#422006'],
  ['fresa', '🍓', '#fb7185', '#4c0519'],
  ['sandia', '🍉', '#4ade80', '#052e16'],
  ['pizza', '🍕', '#fdba74', '#7c2d12'],
  ['hamburguesa', '🍔', '#fbbf24', '#451a03'],
  ['helado', '🍦', '#fda4af', '#4c0519'],
  ['cafe', '☕', '#a8a29e', '#1c1917'],
  ['sol', '☀️', '#fde047', '#713f12'],
  ['luna', '🌙', '#818cf8', '#1e1b4b'],
  ['estrella', '⭐', '#facc15', '#422006'],
  ['nube', '☁️', '#cbd5e1', '#1e293b'],
  ['arbol', '🌳', '#4ade80', '#14532d'],
  ['flor', '🌸', '#f9a8d4', '#500724'],
  ['casa', '🏠', '#93c5fd', '#1e3a8a'],
  ['coche', '🚗', '#60a5fa', '#1e3a8a'],
  ['avion', '✈️', '#7dd3fc', '#0c4a6e'],
  ['barco', '⛵', '#67e8f9', '#164e63'],
  ['bici', '🚲', '#86efac', '#14532d'],
  ['tren', '🚂', '#fca5a5', '#7f1d1d'],
  ['futbol', '⚽', '#d4d4d8', '#18181b'],
  ['guitarra', '🎸', '#c084fc', '#3b0764'],
  ['libro', '📚', '#fdba74', '#7c2d12'],
  ['reloj', '⌚', '#a5b4fc', '#312e81'],
  ['corazon', '❤️', '#fb7185', '#881337'],
  ['fuego', '🔥', '#fb923c', '#7c2d12'],
]

for (const [id, emoji, bg, fg] of cards) {
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" role="img">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${bg}"/>
      <stop offset="100%" stop-color="${fg}" stop-opacity="0.35"/>
    </linearGradient>
  </defs>
  <rect width="200" height="200" rx="28" fill="url(#g)"/>
  <circle cx="100" cy="92" r="58" fill="rgba(255,255,255,0.18)"/>
  <text x="100" y="112" text-anchor="middle" font-size="72" font-family="Segoe UI Emoji, Apple Color Emoji, Noto Color Emoji, sans-serif">${emoji}</text>
</svg>
`
  fs.writeFileSync(path.join(dir, `${id}.svg`), svg)
}

console.log(`wrote ${cards.length} svgs to ${dir}`)
