export type PuzzleImage = {
  id: string
  title: string
  url: string
  thumb: string
}

export const PRELOADED_IMAGES: PuzzleImage[] = [
  {
    id: 'mountain',
    title: 'Montañas',
    url: '/puzzles/mountain.jpg',
    thumb: '/puzzles/mountain.jpg',
  },
  {
    id: 'nature',
    title: 'Bosque',
    url: '/puzzles/nature.jpg',
    thumb: '/puzzles/nature.jpg',
  },
  {
    id: 'cat',
    title: 'Gatito',
    url: '/puzzles/cat.jpg',
    thumb: '/puzzles/cat.jpg',
  },
]

/** Rejillas cuadradas: tablero y piezas cuadrados (fotos recortadas al centro). */
export const DIFFICULTIES = [
  { id: 'easy', label: 'Fácil', cols: 3, rows: 3, pieces: 9 },
  { id: 'medium', label: 'Medio', cols: 4, rows: 4, pieces: 16 },
  { id: 'hard', label: 'Difícil', cols: 5, rows: 5, pieces: 25 },
  { id: 'expert', label: 'Experto', cols: 6, rows: 6, pieces: 36 },
  { id: 'extreme', label: 'Extremo', cols: 8, rows: 8, pieces: 64 },
  { id: 'insane', label: 'Insano', cols: 10, rows: 10, pieces: 100 },
] as const

export type DifficultyId = (typeof DIFFICULTIES)[number]['id']
