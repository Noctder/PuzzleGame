import { useEffect, useRef, useState } from 'react'
import { useOrientation } from '../hooks/useOrientation'
import type { PieceState, RoomSnapshot } from '../types'
import { buildEdgeGrid } from '../puzzle/edges'
import { generatePieceBitmaps, loadImage, type PieceBitmap } from '../puzzle/renderPieces'
import { isPuzzleComplete, resolveAfterDrop, rotateGroup } from '../puzzle/snap'
import { RoomMenu } from './RoomMenu'
import { RotateHint } from './RotateHint'

type Props = {
  room: RoomSnapshot
  localPlayerId: string
  onPiecesChange: (pieces: PieceState[], completed: boolean) => void
  onCursor: (x: number, y: number) => void
  remoteCursor: { x: number; y: number; color: string } | null
  remotePieces?: PieceState[] | null
  onRestart: () => void
  onChangePuzzle: (payload: {
    imageId: string
    imageUrl: string
    imageAspect: number
    viewAspect: number
    cols: number
    rows: number
  }) => void
  onLeave: () => void
}

type DragState = {
  groupId: number
  hitId: number
  grabOffsetX: number
  grabOffsetY: number
  origins: Map<number, { x: number; y: number }>
}

export function PuzzleCanvas({
  room,
  localPlayerId,
  onPiecesChange,
  onCursor,
  remoteCursor,
  remotePieces,
  onRestart,
  onChangePuzzle,
  onLeave,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const [pieces, setPieces] = useState<PieceState[]>(
    clampPiecesToBoard(normalizePieces(room.pieces), room),
  )
  const [bitmaps, setBitmaps] = useState<PieceBitmap[]>([])
  const [showPreview, setShowPreview] = useState(false)
  const [ready, setReady] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [changeRequestId, setChangeRequestId] = useState(0)
  const [allowPortrait, setAllowPortrait] = useState(false)
  const { orientation, isPortraitMobile } = useOrientation()
  const dragRef = useRef<DragState | null>(null)
  const piecesRef = useRef(pieces)
  const imageRef = useRef<HTMLImageElement | null>(null)
  const zOrderRef = useRef<number[]>(room.pieces.map((p) => p.id))
  const suppressRemoteRef = useRef(false)
  const lastTapRef = useRef<{ id: number; time: number } | null>(null)

  piecesRef.current = pieces

  // Encajar TODO el tablero en el área visible (sin recortes ni scroll)
  useEffect(() => {
    const stage = stageRef.current
    const canvas = canvasRef.current
    if (!stage || !canvas) return

    const fit = () => {
      const rect = stage.getBoundingClientRect()
      if (rect.width < 2 || rect.height < 2) return
      const scale = Math.min(rect.width / room.boardWidth, rect.height / room.boardHeight)
      canvas.style.width = `${Math.floor(room.boardWidth * scale)}px`
      canvas.style.height = `${Math.floor(room.boardHeight * scale)}px`
    }

    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(stage)
    window.addEventListener('resize', fit)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', fit)
    }
  }, [room.boardWidth, room.boardHeight, ready])

  useEffect(() => {
    if (!remotePieces || suppressRemoteRef.current || dragRef.current) return
    setPieces(clampPiecesToBoard(normalizePieces(remotePieces), room))
  }, [remotePieces, room])

  // Tras adaptView el servidor manda room nueva: sincronizar piezas/tablero
  useEffect(() => {
    if (dragRef.current) return
    setPieces(clampPiecesToBoard(normalizePieces(room.pieces), room))
    // Solo cuando cambia la geometría del tablero (giro / redimensionar)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- room.pieces se lee al cambiar métricas
  }, [room.boardWidth, room.boardHeight, room.pieceWidth, room.pieceHeight])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const img = await loadImage(room.imageUrl)
      if (cancelled) return
      imageRef.current = img
      const edges = buildEdgeGrid(room.cols, room.rows, room.seed)
      const maps = generatePieceBitmaps(
        img,
        room.cols,
        room.rows,
        room.pieceWidth,
        room.pieceHeight,
        edges,
      )
      setBitmaps(maps)
      setReady(true)
    })().catch(console.error)
    return () => {
      cancelled = true
    }
  }, [room.imageUrl, room.cols, room.rows, room.seed, room.pieceWidth, room.pieceHeight])

  useEffect(() => {
    if (room.completed) return
    const t = window.setInterval(() => setElapsed((e) => e + 1), 1000)
    return () => clearInterval(t)
  }, [room.completed])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !ready) return
    const ctx = canvas.getContext('2d')!
    let raf = 0

    const draw = () => {
      ctx.clearRect(0, 0, room.boardWidth, room.boardHeight)

      ctx.fillStyle = '#3d6ea8'
      ctx.fillRect(0, 0, room.boardWidth, room.boardHeight)
      ctx.fillStyle = 'rgba(255,255,255,0.035)'
      for (let i = 0; i < 48; i++) {
        ctx.beginPath()
        ctx.arc(
          (i * 97) % room.boardWidth,
          (i * 53) % room.boardHeight,
          36 + (i % 6) * 7,
          0,
          Math.PI * 2,
        )
        ctx.fill()
      }

      const targetW = room.cols * room.pieceWidth
      const targetH = room.rows * room.pieceHeight
      const originX = (room.boardWidth - targetW) / 2
      const originY = (room.boardHeight - targetH) / 2
      ctx.strokeStyle = 'rgba(255,255,255,0.14)'
      ctx.setLineDash([8, 8])
      ctx.lineWidth = 2
      ctx.strokeRect(originX, originY, targetW, targetH)
      ctx.setLineDash([])

      if (showPreview && imageRef.current) {
        ctx.save()
        ctx.globalAlpha = 0.3
        ctx.drawImage(imageRef.current, originX, originY, targetW, targetH)
        ctx.restore()
      }

      const byId = new Map(bitmaps.map((b) => [b.id, b]))
      // Dibujar fijas primero (abajo), luego libres
      const ordered = [...zOrderRef.current].sort((a, b) => {
        const pa = piecesRef.current.find((p) => p.id === a)
        const pb = piecesRef.current.find((p) => p.id === b)
        const la = pa?.locked ? 0 : 1
        const lb = pb?.locked ? 0 : 1
        if (la !== lb) return la - lb
        return zOrderRef.current.indexOf(a) - zOrderRef.current.indexOf(b)
      })

      for (const id of ordered) {
        const piece = piecesRef.current.find((p) => p.id === id)
        const bmp = byId.get(id)
        if (!piece || !bmp) continue
        ctx.save()
        ctx.translate(piece.x + room.pieceWidth / 2, piece.y + room.pieceHeight / 2)
        ctx.rotate((piece.rotation * Math.PI) / 180)
        if (piece.locked) ctx.globalAlpha = 0.98
        ctx.drawImage(bmp.canvas, -room.pieceWidth / 2 - bmp.pad, -room.pieceHeight / 2 - bmp.pad)
        ctx.restore()
      }

      if (remoteCursor) {
        ctx.save()
        ctx.fillStyle = remoteCursor.color
        ctx.beginPath()
        ctx.arc(remoteCursor.x, remoteCursor.y, 9, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = '#fff'
        ctx.lineWidth = 2
        ctx.stroke()
        ctx.restore()
      }

      raf = requestAnimationFrame(draw)
    }

    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [ready, bitmaps, room, showPreview, remoteCursor])

  function getLocalPoint(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!
    const rect = canvas.getBoundingClientRect()
    return {
      x: ((e.clientX - rect.left) / rect.width) * room.boardWidth,
      y: ((e.clientY - rect.top) / rect.height) * room.boardHeight,
    }
  }

  function hitTest(x: number, y: number): PieceState | null {
    for (let i = zOrderRef.current.length - 1; i >= 0; i--) {
      const id = zOrderRef.current[i]
      const piece = piecesRef.current.find((p) => p.id === id)
      if (!piece || piece.locked) continue
      if (
        x >= piece.x &&
        x <= piece.x + room.pieceWidth &&
        y >= piece.y &&
        y <= piece.y + room.pieceHeight
      ) {
        return piece
      }
    }
    return null
  }

  function bringGroupToFront(groupId: number) {
    const groupIds = new Set(
      piecesRef.current.filter((p) => p.groupId === groupId).map((p) => p.id),
    )
    zOrderRef.current = [
      ...zOrderRef.current.filter((id) => !groupIds.has(id)),
      ...zOrderRef.current.filter((id) => groupIds.has(id)),
    ]
  }

  function commit(next: PieceState[], completed = false) {
    setPieces(next)
    suppressRemoteRef.current = true
    onPiecesChange(next, completed)
    window.setTimeout(() => {
      suppressRemoteRef.current = false
    }, 100)
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (room.completed || !ready) return
    const pt = getLocalPoint(e)
    const hit = hitTest(pt.x, pt.y)
    if (!hit) return

    const now = Date.now()
    const last = lastTapRef.current
    if (last && last.id === hit.id && now - last.time < 320) {
      lastTapRef.current = null
      const rotated = rotateGroup(piecesRef.current, hit.groupId)
      commit(rotated, false)
      return
    }
    lastTapRef.current = { id: hit.id, time: now }

    bringGroupToFront(hit.groupId)
    const group = piecesRef.current.filter((p) => p.groupId === hit.groupId)
    dragRef.current = {
      groupId: hit.groupId,
      hitId: hit.id,
      grabOffsetX: pt.x - hit.x,
      grabOffsetY: pt.y - hit.y,
      origins: new Map(group.map((p) => [p.id, { x: p.x, y: p.y }])),
    }
    canvasRef.current?.setPointerCapture(e.pointerId)
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const pt = getLocalPoint(e)
    onCursor(pt.x, pt.y)

    const drag = dragRef.current
    if (!drag) return

    const hitOrigin = drag.origins.get(drag.hitId)
    if (!hitOrigin) return

    const newHitX = pt.x - drag.grabOffsetX
    const newHitY = pt.y - drag.grabOffsetY
    const dx = newHitX - hitOrigin.x
    const dy = newHitY - hitOrigin.y

    const pad = piecePad(room)
    const next = piecesRef.current.map((p) => {
      if (p.groupId !== drag.groupId || p.locked) return p
      const origin = drag.origins.get(p.id)
      if (!origin) return p
      return {
        ...p,
        x: clamp(origin.x + dx, pad, room.boardWidth - room.pieceWidth - pad),
        y: clamp(origin.y + dy, pad, room.boardHeight - room.pieceHeight - pad),
      }
    })

    setPieces(next)
  }

  function onPointerUp() {
    const drag = dragRef.current
    if (!drag) return
    dragRef.current = null

    const snapped = resolveAfterDrop(
      piecesRef.current,
      drag.groupId,
      room.cols,
      room.rows,
      room.boardWidth,
      room.boardHeight,
      room.pieceWidth,
      room.pieceHeight,
    )
    const completed = isPuzzleComplete(snapped.pieces)
    commit(snapped.pieces, completed)
  }

  const showRotateHint = isPortraitMobile && !allowPortrait

  // Si giran a horizontal, resetear el “seguir en vertical” para la próxima
  useEffect(() => {
    if (orientation === 'landscape') setAllowPortrait(false)
  }, [orientation])

  return (
    <div
      className={`canvas-wrap ${isPortraitMobile ? 'is-portrait-mobile' : ''} ${
        orientation === 'landscape' ? 'is-landscape' : ''
      }`}
    >
      <div className="toolbar">
        <div className="toolbar-left">
          <RoomMenu
            roomId={room.roomId}
            onRestart={onRestart}
            onChangePuzzle={onChangePuzzle}
            onLeave={onLeave}
            changeRequestId={changeRequestId}
          />
          <span className="timer">{formatTime(elapsed)}</span>
          <span className="timer subtle">
            {room.cols}×{room.rows}
          </span>
        </div>
        <div className="toolbar-center">
          <button type="button" onClick={() => setShowPreview((v) => !v)}>
            {showPreview ? 'Ocultar imagen' : 'Ver imagen'}
          </button>
          <span className="hint hint-desktop">
            Doble clic = rotar · piezas unidas se mueven juntas
          </span>
        </div>
        <div className="toolbar-right">
          {room.players.map((p) => (
            <span key={p.id} className="player-chip" style={{ borderColor: p.color }}>
              {p.name}
              {p.id === localPlayerId ? ' (tú)' : ''}
            </span>
          ))}
        </div>
      </div>

      {!ready && <div className="loading">Preparando piezas…</div>}

      <div className="canvas-stage" ref={stageRef}>
        <canvas
          ref={canvasRef}
          width={room.boardWidth}
          height={room.boardHeight}
          className="puzzle-canvas"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />
      </div>

      {showRotateHint && <RotateHint onContinue={() => setAllowPortrait(true)} />}

      {room.completed && (
        <div className="win-banner" role="dialog" aria-label="Puzzle completado">
          <div className="win-confetti" aria-hidden>
            {Array.from({ length: 18 }, (_, i) => (
              <span
                key={i}
                className={`win-confetti-bit bit-${i % 6}`}
                style={{ left: `${6 + (i % 12) * 7.5}%`, animationDelay: `${(i % 8) * 0.05}s` }}
              />
            ))}
          </div>
          <p className="win-banner-eyebrow">¡Lo lograron!</p>
          <p className="win-banner-title">Puzzle completo</p>
          <p className="win-banner-time">En {formatTime(elapsed)}</p>
          <div className="win-actions">
            <button type="button" className="primary" onClick={onRestart}>
              Reiniciar mismo puzzle
            </button>
            <button
              type="button"
              className="ghost"
              onClick={() => setChangeRequestId((n) => n + 1)}
            >
              Nuevo rompecabezas
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function normalizePieces(list: PieceState[]): PieceState[] {
  return list.map((p) => ({ ...p, locked: p.locked ?? false }))
}

function piecePad(room: Pick<RoomSnapshot, 'pieceWidth' | 'pieceHeight'>) {
  return Math.max(12, Math.ceil(Math.max(room.pieceWidth, room.pieceHeight) * 0.12))
}

function clampPiecesToBoard(list: PieceState[], room: RoomSnapshot): PieceState[] {
  const pad = piecePad(room)
  const maxX = room.boardWidth - room.pieceWidth - pad
  const maxY = room.boardHeight - room.pieceHeight - pad
  return list.map((p) =>
    p.locked
      ? p
      : {
          ...p,
          x: clamp(p.x, pad, maxX),
          y: clamp(p.y, pad, maxY),
        },
  )
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v))
}

function formatTime(total: number) {
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}
