import { useEffect, useRef, useState } from 'react'
import { useOrientation } from '../hooks/useOrientation'
import type { PieceState, RoomSnapshot } from '../types'
import { buildEdgeGrid } from '../puzzle/edges'
import { generatePieceBitmaps, loadImage, type PieceBitmap } from '../puzzle/renderPieces'
import {
  getBoardOrigin,
  isPuzzleComplete,
  resolveAfterDrop,
  rotateGroup,
} from '../puzzle/snap'
import { RoomMenu } from './RoomMenu'
import { RotateHint } from './RotateHint'

type Props = {
  room: RoomSnapshot
  localPlayerId: string
  onPiecesChange: (pieces: PieceState[], completed: boolean) => void
  onClaimPieces: (pieceIds: number[]) => void
  onReleasePieces: (pieceIds: number[]) => void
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
  onClaimPieces,
  onReleasePieces,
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
  const panRef = useRef<{ startX: number; scroll0: number } | null>(null)
  const panSettledRef = useRef(false)
  const piecesRef = useRef(pieces)
  const imageRef = useRef<HTMLImageElement | null>(null)
  const timerRef = useRef<HTMLSpanElement>(null)
  const elapsedRef = useRef(0)
  const zOrderRef = useRef<number[]>(room.pieces.map((p) => p.id))
  const suppressRemoteRef = useRef(false)
  const lastTapRef = useRef<{ id: number; time: number } | null>(null)
  const lastDragSyncRef = useRef(0)

  piecesRef.current = pieces

  const playerColor = (playerId: string | null | undefined) =>
    room.players.find((p) => p.id === playerId)?.color ?? '#fbbf24'

  // PC/tablet: contain. Móvil vertical: llenar el alto + pan (las piezas están a los lados).
  // La geometría compartida NO cambia — solo el zoom/pan local.
  useEffect(() => {
    const stage = stageRef.current
    const canvas = canvasRef.current
    if (!stage || !canvas) return

    panSettledRef.current = false
    const fit = () => {
      const rect = stage.getBoundingClientRect()
      if (rect.width < 2 || rect.height < 2) return
      const contain = Math.min(rect.width / room.boardWidth, rect.height / room.boardHeight)
      // Portrait: llenar alto sin tope artificial (antes contain*2.8 dejaba franjas)
      const scale = isPortraitMobile
        ? Math.max(contain, (rect.height * 0.995) / room.boardHeight)
        : contain
      const w = Math.floor(room.boardWidth * scale)
      const h = Math.floor(room.boardHeight * scale)
      canvas.style.width = `${w}px`
      canvas.style.height = `${h}px`
      if (isPortraitMobile && w > rect.width + 4) {
        // Solo la 1ª vez: bandeja izquierda con piezas (no el centro vacío)
        if (!panSettledRef.current) {
          const { originX } = getBoardOrigin(
            room.boardWidth,
            room.boardHeight,
            room.cols,
            room.rows,
            room.pieceWidth,
            room.pieceHeight,
          )
          const originPx = originX * (w / room.boardWidth)
          stage.scrollLeft = Math.max(0, originPx - rect.width * 0.55)
          panSettledRef.current = true
        }
      } else {
        stage.scrollLeft = 0
        panSettledRef.current = false
      }
    }

    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(stage)
    window.addEventListener('resize', fit)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', fit)
    }
  }, [
    room.boardWidth,
    room.boardHeight,
    room.cols,
    room.rows,
    room.pieceWidth,
    room.pieceHeight,
    ready,
    isPortraitMobile,
  ])

  useEffect(() => {
    if (!remotePieces || suppressRemoteRef.current) return
    setPieces((local) =>
      clampPiecesToBoard(
        mergeRemotePieces(local, normalizePieces(remotePieces), dragRef.current?.groupId ?? null),
        room,
      ),
    )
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

  // Actualizar el cronómetro por DOM (sin setState) para no reflowear el tablero cada segundo
  useEffect(() => {
    if (room.completed) {
      setElapsed(elapsedRef.current)
      return
    }
    const startedAt = Date.now() - elapsedRef.current * 1000
    const tick = () => {
      const total = Math.max(0, Math.floor((Date.now() - startedAt) / 1000))
      elapsedRef.current = total
      if (timerRef.current) timerRef.current.textContent = formatTime(total)
    }
    tick()
    const t = window.setInterval(tick, 1000)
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

      const { originX, originY, targetW, targetH } = getBoardOrigin(
        room.boardWidth,
        room.boardHeight,
        room.cols,
        room.rows,
        room.pieceWidth,
        room.pieceHeight,
      )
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
        if (piece.heldBy && !piece.locked) {
          const color = playerColor(piece.heldBy)
          ctx.strokeStyle = color
          ctx.lineWidth = 4
          ctx.globalAlpha = piece.heldBy === localPlayerId ? 0.95 : 0.85
          ctx.strokeRect(
            -room.pieceWidth / 2 - 2,
            -room.pieceHeight / 2 - 2,
            room.pieceWidth + 4,
            room.pieceHeight + 4,
          )
          ctx.fillStyle = color
          ctx.globalAlpha = 0.22
          ctx.fillRect(
            -room.pieceWidth / 2,
            -room.pieceHeight / 2,
            room.pieceWidth,
            room.pieceHeight,
          )
        }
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
      // Bloqueada por la pareja
      if (piece.heldBy && piece.heldBy !== localPlayerId) continue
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
    const cleared = next.map((p) =>
      p.heldBy === localPlayerId ? { ...p, heldBy: null } : p,
    )
    setPieces(cleared)
    suppressRemoteRef.current = true
    onPiecesChange(cleared, completed)
    window.setTimeout(() => {
      suppressRemoteRef.current = false
    }, 280)
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!ready) return
    const pt = getLocalPoint(e)
    const hit = room.completed ? null : hitTest(pt.x, pt.y)

    // Hueco vacío en móvil: pan horizontal (el canvas bloquea el scroll nativo)
    if (!hit) {
      if (isPortraitMobile && stageRef.current) {
        panRef.current = { startX: e.clientX, scroll0: stageRef.current.scrollLeft }
        e.currentTarget.setPointerCapture(e.pointerId)
      }
      return
    }

    const now = Date.now()
    const last = lastTapRef.current
    if (last && last.id === hit.id && now - last.time < 320) {
      lastTapRef.current = null
      const groupIds = piecesRef.current
        .filter((p) => p.groupId === hit.groupId)
        .map((p) => p.id)
      onClaimPieces(groupIds)
      const rotated = rotateGroup(piecesRef.current, hit.groupId).map((p) =>
        p.groupId === hit.groupId ? { ...p, heldBy: localPlayerId } : p,
      )
      commit(rotated, false)
      onReleasePieces(groupIds)
      return
    }
    lastTapRef.current = { id: hit.id, time: now }

    bringGroupToFront(hit.groupId)
    const group = piecesRef.current.filter((p) => p.groupId === hit.groupId)
    if (group.some((p) => p.heldBy && p.heldBy !== localPlayerId)) return

    const claimed = piecesRef.current.map((p) =>
      p.groupId === hit.groupId ? { ...p, heldBy: localPlayerId } : p,
    )
    setPieces(claimed)
    onClaimPieces(group.map((p) => p.id))

    panRef.current = null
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
    const pan = panRef.current
    if (pan && stageRef.current) {
      stageRef.current.scrollLeft = pan.scroll0 - (e.clientX - pan.startX)
      return
    }

    const pt = getLocalPoint(e)
    onCursor(pt.x, pt.y)

    const drag = dragRef.current
    if (!drag) return

    // Al arrastrar cerca del borde, seguir el pan
    if (isPortraitMobile && stageRef.current) {
      const stage = stageRef.current
      const sr = stage.getBoundingClientRect()
      const edge = 44
      if (e.clientX < sr.left + edge) stage.scrollLeft -= 18
      else if (e.clientX > sr.right - edge) stage.scrollLeft += 18
    }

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
        heldBy: localPlayerId,
        x: clamp(origin.x + dx, pad, room.boardWidth - room.pieceWidth - pad),
        y: clamp(origin.y + dy, pad, room.boardHeight - room.pieceHeight - pad),
      }
    })

    setPieces(next)

    // Sync en vivo para que la pareja vea el movimiento (evita saltos al soltar)
    const t = performance.now()
    if (t - lastDragSyncRef.current > 70) {
      lastDragSyncRef.current = t
      suppressRemoteRef.current = true
      onPiecesChange(next, false)
      window.setTimeout(() => {
        if (!dragRef.current) suppressRemoteRef.current = false
      }, 120)
    }
  }

  function endDrag() {
    if (panRef.current) {
      panRef.current = null
      return
    }

    const drag = dragRef.current
    if (!drag) return
    dragRef.current = null

    const groupIds = piecesRef.current
      .filter((p) => p.groupId === drag.groupId)
      .map((p) => p.id)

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
    onReleasePieces(groupIds)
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
          <span className="timer" ref={timerRef}>
            {formatTime(elapsedRef.current)}
          </span>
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

      <div
        className={`canvas-stage ${isPortraitMobile ? 'is-portrait-pan' : ''}`}
        ref={stageRef}
      >
        <canvas
          ref={canvasRef}
          width={room.boardWidth}
          height={room.boardHeight}
          className="puzzle-canvas"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        />
        {isPortraitMobile && (
          <p className="portrait-pan-hint" aria-hidden>
            Arrastra el fondo para ver más piezas
          </p>
        )}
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
  return list.map((p) => ({
    ...p,
    locked: p.locked ?? false,
    heldBy: p.heldBy ?? null,
  }))
}

/** Mezcla remota sin pisar el grupo que estamos arrastrando ni unlocks viejos. */
function mergeRemotePieces(
  local: PieceState[],
  remote: PieceState[],
  draggingGroupId: number | null,
): PieceState[] {
  const remoteById = new Map(remote.map((p) => [p.id, p]))
  return local.map((cur) => {
    const r = remoteById.get(cur.id)
    if (!r) return cur
    if (draggingGroupId != null && cur.groupId === draggingGroupId) {
      return { ...cur, heldBy: cur.heldBy ?? r.heldBy }
    }
    if (cur.locked && !r.locked) return cur
    return r
  })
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
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
}
