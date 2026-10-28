import type { PieceEdges } from '../types'
import { createPiecePath, piecePad } from './path'

export type PieceBitmap = {
  id: number
  canvas: HTMLCanvasElement
  pad: number
}

export async function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`No se pudo cargar la imagen: ${url}`))
    img.src = url
  })
}

export function generatePieceBitmaps(
  image: HTMLImageElement,
  cols: number,
  rows: number,
  pieceWidth: number,
  pieceHeight: number,
  edgeGrid: PieceEdges[][],
): PieceBitmap[] {
  const pad = piecePad(pieceWidth, pieceHeight)
  // Recorte centrado a cuadrado para que precargas y fotos queden bien
  const iw = image.naturalWidth
  const ih = image.naturalHeight
  const side = Math.min(iw, ih)
  const originX = (iw - side) / 2
  const originY = (ih - side) / 2
  const srcW = side / cols
  const srcH = side / rows
  const bitmaps: PieceBitmap[] = []

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const id = row * cols + col
      const edges = edgeGrid[row][col]
      const canvas = document.createElement('canvas')
      canvas.width = pieceWidth + pad * 2
      canvas.height = pieceHeight + pad * 2
      const ctx = canvas.getContext('2d')!
      ctx.imageSmoothingEnabled = true

      createPiecePath(ctx, pieceWidth, pieceHeight, edges, pad)
      ctx.save()
      ctx.clip()

      // Slight overscan so tabs get image content
      const overX = (pad / pieceWidth) * srcW
      const overY = (pad / pieceHeight) * srcH
      ctx.drawImage(
        image,
        originX + col * srcW - overX,
        originY + row * srcH - overY,
        srcW + overX * 2,
        srcH + overY * 2,
        0,
        0,
        canvas.width,
        canvas.height,
      )
      ctx.restore()

      // Contorno fino (en Insano un stroke grueso come borde y marca costuras)
      const stroke = Math.max(0.7, Math.min(1.35, Math.min(pieceWidth, pieceHeight) * 0.028))
      createPiecePath(ctx, pieceWidth, pieceHeight, edges, pad)
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'
      ctx.lineWidth = stroke
      ctx.stroke()

      createPiecePath(ctx, pieceWidth, pieceHeight, edges, pad)
      ctx.strokeStyle = 'rgba(255,255,255,0.18)'
      ctx.lineWidth = Math.max(0.5, stroke * 0.65)
      ctx.stroke()

      bitmaps.push({ id, canvas, pad })
    }
  }

  return bitmaps
}
