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

export const DIFFICULTIES = [
  { id: 'easy', label: 'Fácil', cols: 4, rows: 3, pieces: 12 },
  { id: 'medium', label: 'Medio', cols: 6, rows: 4, pieces: 24 },
  { id: 'hard', label: 'Difícil', cols: 8, rows: 5, pieces: 40 },
  { id: 'expert', label: 'Experto', cols: 10, rows: 7, pieces: 70 },
  { id: 'extreme', label: 'Extremo', cols: 12, rows: 8, pieces: 96 },
  { id: 'insane', label: 'Insano', cols: 15, rows: 10, pieces: 150 },
] as const

export type DifficultyId = (typeof DIFFICULTIES)[number]['id']
