import type { Edge, PieceEdges } from '../types'

function createSeededRandom(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 0x100000000
  }
}

export function buildEdgeGrid(cols: number, rows: number, seed: number): PieceEdges[][] {
  const rand = createSeededRandom(seed + 97)
  const grid: PieceEdges[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({
      top: 0 as Edge,
      right: 0 as Edge,
      bottom: 0 as Edge,
      left: 0 as Edge,
    })),
  )

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const piece = grid[row][col]

      if (row === 0) piece.top = 0
      else piece.top = (-grid[row - 1][col].bottom) as Edge

      if (col === 0) piece.left = 0
      else piece.left = (-grid[row][col - 1].right) as Edge

      if (col === cols - 1) piece.right = 0
      else piece.right = rand() > 0.5 ? 1 : -1

      if (row === rows - 1) piece.bottom = 0
      else piece.bottom = rand() > 0.5 ? 1 : -1
    }
  }

  return grid
}

/** Tab size relative to piece side */
export const TAB = 0.22
