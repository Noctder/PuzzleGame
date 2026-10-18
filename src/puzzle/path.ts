import type { Edge, PieceEdges } from '../types'
import { TAB } from './edges'

/**
 * Builds a classic jigsaw outline. The rectangular core sits at
 * [pad, pad] with size width x height; tabs may extend into the pad.
 */
export function createPiecePath(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  edges: PieceEdges,
  pad: number,
) {
  const w = width
  const h = height
  const tabW = w * TAB
  const tabH = h * TAB

  const x0 = pad
  const y0 = pad
  const x1 = pad + w
  const y1 = pad + h

  ctx.beginPath()
  ctx.moveTo(x0, y0)
  drawSide(ctx, x0, y0, x1, y0, edges.top, 'h', tabH)
  drawSide(ctx, x1, y0, x1, y1, edges.right, 'v', tabW)
  drawSide(ctx, x1, y1, x0, y1, edges.bottom, 'h', -tabH)
  drawSide(ctx, x0, y1, x0, y0, edges.left, 'v', -tabW)
  ctx.closePath()
}

function drawSide(
  ctx: CanvasRenderingContext2D,
  xA: number,
  yA: number,
  xB: number,
  yB: number,
  edge: Edge,
  axis: 'h' | 'v',
  outward: number,
) {
  if (edge === 0) {
    ctx.lineTo(xB, yB)
    return
  }

  const mx = (xA + xB) / 2
  const my = (yA + yB) / 2
  const len = Math.hypot(xB - xA, yB - yA)
  const neck = len * 0.12
  const sign = edge
  const ox = axis === 'h' ? 0 : outward * sign
  const oy = axis === 'h' ? outward * sign : 0

  if (axis === 'h') {
    const dir = Math.sign(xB - xA) || 1
    ctx.lineTo(mx - neck * dir, yA)
    ctx.bezierCurveTo(
      mx - neck * dir,
      yA + oy * 0.2,
      mx - len * 0.18 * dir,
      yA + oy,
      mx,
      yA + oy,
    )
    ctx.bezierCurveTo(
      mx + len * 0.18 * dir,
      yA + oy,
      mx + neck * dir,
      yA + oy * 0.2,
      mx + neck * dir,
      yA,
    )
    ctx.lineTo(xB, yB)
  } else {
    const dir = Math.sign(yB - yA) || 1
    ctx.lineTo(xA, my - neck * dir)
    ctx.bezierCurveTo(
      xA + ox * 0.2,
      my - neck * dir,
      xA + ox,
      my - len * 0.18 * dir,
      xA + ox,
      my,
    )
    ctx.bezierCurveTo(
      xA + ox,
      my + len * 0.18 * dir,
      xA + ox * 0.2,
      my + neck * dir,
      xA,
      my + neck * dir,
    )
    ctx.lineTo(xB, yB)
  }
}

export function piecePad(pieceWidth: number, pieceHeight: number) {
  return Math.ceil(Math.max(pieceWidth, pieceHeight) * TAB)
}
