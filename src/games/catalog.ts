export type GameId =
  | 'puzzle'
  | 'connect4'
  | 'battleship'
  | 'wyr'
  | 'uno'
  | 'epidemia'
  | 'bowling'
  | 'ahorcado'
  | 'adivina'
  | 'empaquetados'

export type GameInfo = {
  id: GameId
  title: string
  blurb: string
  tag: string
  ready: boolean
  /** Clase de acento visual en el hub */
  accent: string
  /** Banner del hub (public/hub/…) */
  banner: string
}

export const GAMES: GameInfo[] = [
  {
    id: 'puzzle',
    title: 'Rompecabezas',
    blurb: 'Armen juntos una foto. Suban una de la galería o elijan una precargada.',
    tag: 'Tranquilo · cooperativo',
    ready: true,
    accent: 'accent-puzzle',
    banner: '/hub/puzzle.jpg',
  },
  {
    id: 'connect4',
    title: 'Conecta 4',
    blurb: 'Sueltan fichas por turnos. Quien alinee cuatro gana la ronda.',
    tag: 'Rápido · versus',
    ready: true,
    accent: 'accent-c4',
    banner: '/hub/connect4.jpg',
  },
  {
    id: 'battleship',
    title: 'Batalla naval',
    blurb: 'Colocan su flota y se disparan a ciegas. Hundir todos los barcos del otro.',
    tag: 'Estratégico · versus',
    ready: true,
    accent: 'accent-bn',
    banner: '/hub/battleship.jpg',
  },
  {
    id: 'wyr',
    title: '¿Qué prefieres?',
    blurb: 'Preguntas divertidas para conocerse (o pelearse un poquito).',
    tag: 'Charla · cooperativo',
    ready: true,
    accent: 'accent-wyr',
    banner: '/hub/wyr.jpg',
  },
  {
    id: 'uno',
    title: '¡Uno!',
    blurb: 'Color, número, +2, salto y comodines. De 2 a 4 jugadores; quien se quede sin cartas gana.',
    tag: 'Clásico · 2–4',
    ready: true,
    accent: 'accent-uno',
    banner: '/hub/uno.jpg',
  },
  {
    id: 'epidemia',
    title: '¡Epidemia!',
    blurb: 'Completa tu cuerpo con órganos sanos mientras infectas a los rivales. De 2 a 3 jugadores.',
    tag: 'Cartas · 2–3',
    ready: true,
    accent: 'accent-epidemia',
    banner: '/hub/epidemia.jpg',
  },
  {
    id: 'bowling',
    title: 'Boliche',
    blurb: 'Desliza la bola, tira strikes y spares. Gana quien sume más en 10 frames.',
    tag: 'Rápido · versus',
    ready: true,
    accent: 'accent-bowling',
    banner: '/hub/bowling.jpg',
  },
  {
    id: 'ahorcado',
    title: 'Ahorcado',
    blurb: 'Coop con la misma palabra, o versus con cartas ilustradas cara a cara.',
    tag: 'Letras · coop / versus',
    ready: true,
    accent: 'accent-ahorcado',
    banner: '/hub/ahorcado.jpg',
  },
  {
    id: 'adivina',
    title: 'Adivina quién',
    blurb: 'Pregunta por rasgos: tu rival responde Sí o No. Adivina su personaje secreto.',
    tag: 'Rápido · versus',
    ready: true,
    accent: 'accent-adivina',
    banner: '/hub/adivina.jpg',
  },
  {
    id: 'empaquetados',
    title: 'Empaquetados',
    blurb: 'Recoge paquetes, frena robos y entrega exprés. Primero en 12 monedas gana. De 2 a 4 jugadores.',
    tag: 'Cartas · 2–4',
    ready: true,
    accent: 'accent-empaquetados',
    banner: '/hub/empaquetados.webp',
  },
]
