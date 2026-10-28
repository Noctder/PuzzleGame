import { useEffect, useMemo, useRef, useState } from 'react'
import { useOrientation } from '../hooks/useOrientation'
import type { PieceState, RoomSnapshot } from '../types'
import { buildEdgeGrid } from '../puzzle/edges'
import {
  buildTraySlots,
  computePortraitLayout,
  ensureTrayOrder,
  isolateConnectedGroup,
  isOnAssemblyStrict,
  moveGroupToTrayEnd,
  pointInRect,
  sharedToView,
  viewToShared,
  type PortraitLayout,
} from '../puzzle/portraitLayout'
import { captureTrayHomes, returnGroupToTrayHomes } from '../puzzle/trayLayout'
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
  /** Posiciones al iniciar el arrastre (tras teleport móvil, para el delta) */
  origins: Map<number, { x: number; y: number }>
  /** En portrait: offsets en coords de vista */
  viewMode: boolean
  /** Posición de dibujo en vista (sigue el dedo, también sobre la bandeja) */
  viewX?: number
  viewY?: number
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
  const [viewSize, setViewSize] = useState({ w: 360, h: 640 })
  const { orientation, isPortraitMobile } = useOrientation()
  const dragRef = useRef<DragState | null>(null)
  const piecesRef = useRef(pieces)
  const imageRef = useRef<HTMLImageElement | null>(null)
  const timerRef = useRef<HTMLSpanElement>(null)
  const elapsedRef = useRef(0)
  const zOrderRef = useRef<number[]>(room.pieces.map((p) => p.id))
  const suppressRemoteRef = useRef(false)
  const lastTapRef = useRef<{ id: number; time: number } | null>(null)
  const lastDragSyncRef = useRef(0)
  const traySlotsRef = useRef<Map<number, { x: number; y: number }>>(new Map())
  const trayOrderRef = useRef<number[]>([])
  /** Posición fija de bandeja por pieza (inicio de partida); no la altera el móvil */
  const trayHomesRef = useRef<Map<number, { x: number; y: number }>>(new Map())
  /** Grupos que el jugador devolvió a la bandeja */
  const trayForcedRef = useRef<Set<number>>(new Set())
  const lastViewPosRef = useRef<{ x: number; y: number } | null>(null)
  const layoutRef = useRef<PortraitLayout | null>(null)

  piecesRef.current = pieces

  // Casas de bandeja + orden local al (re)iniciar puzzle
  useEffect(() => {
    trayForcedRef.current = new Set()
    const initial = clampPiecesToBoard(normalizePieces(room.pieces), room)
    trayHomesRef.current = captureTrayHomes(initial)
    // Barajar bandeja móvil: si se ordena por id, se ve la imagen casi resuelta
    trayOrderRef.current = ensureTrayOrder(initial, room, [], room.seed)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.seed, room.imageId, room.cols, room.rows])

  /** En bandeja móvil: no fijada y no realmente encima del armado. */
  function isInTrayVisual(piece: PieceState) {
    if (piece.locked) return false
    if (trayForcedRef.current.has(piece.groupId)) return true
    return !isOnAssemblyStrict(piece, room)
  }

  const portraitLayout = useMemo(() => {
    if (!isPortraitMobile) return null
    return computePortraitLayout(viewSize.w, viewSize.h, room)
  }, [isPortraitMobile, viewSize.w, viewSize.h, room])

  layoutRef.current = portraitLayout

  const playerColor = (playerId: string | null | undefined) =>
    room.players.find((p) => p.id === playerId)?.color ?? '#fbbf24'

  // PC: contain del tablero compartido. Móvil vertical: canvas = pantalla (layout local).
  useEffect(() => {
    const stage = stageRef.current
    const canvas = canvasRef.current
    if (!stage || !canvas) return

    const fit = () => {
      const rect = stage.getBoundingClientRect()
      if (rect.width < 2 || rect.height < 2) return
      if (isPortraitMobile) {
        const w = Math.floor(rect.width)
        const h = Math.floor(rect.height)
        setViewSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }))
        canvas.style.width = '100%'
        canvas.style.height = '100%'
        stage.scrollLeft = 0
        return
      }
      const scale = Math.min(rect.width / room.boardWidth, rect.height / room.boardHeight)
      canvas.style.width = `${Math.floor(room.boardWidth * scale)}px`
      canvas.style.height = `${Math.floor(room.boardHeight * scale)}px`
      stage.scrollLeft = 0
    }

    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(stage)
    window.addEventListener('resize', fit)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', fit)
    }
  }, [room.boardWidth, room.boardHeight, ready, isPortraitMobile])

  useEffect(() => {
    if (!remotePieces || suppressRemoteRef.current) return
    setPieces((local) =>
      clampPiecesToBoard(
        mergeRemotePieces(local, normalizePieces(remotePieces), dragRef.current?.groupId ?? null),
        room,
      ),
    )
  }, [remotePieces, room])

  useEffect(() => {
    if (dragRef.current) return
    setPieces(clampPiecesToBoard(normalizePieces(room.pieces), room))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sync on board metrics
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
      const layout = layoutRef.current
      if (isPortraitMobile && layout) {
        drawPortrait(ctx, layout)
      } else {
        drawLandscape(ctx)
      }
      raf = requestAnimationFrame(draw)
    }

    const drawLandscape = (ctx: CanvasRenderingContext2D) => {
      ctx.clearRect(0, 0, room.boardWidth, room.boardHeight)
      ctx.fillStyle = '#3d6ea8'
      ctx.fillRect(0, 0, room.boardWidth, room.boardHeight)
      paintBubbles(ctx, room.boardWidth, room.boardHeight)

      const { originX, originY, targetW, targetH } = getBoardOrigin(
        room.boardWidth,
        room.boardHeight,
        room.cols,
        room.rows,
        room.pieceWidth,
        room.pieceHeight,
      )
      strokeAssembly(ctx, originX, originY, targetW, targetH)

      if (showPreview && imageRef.current) {
        ctx.save()
        ctx.globalAlpha = 0.3
        ctx.drawImage(imageRef.current, originX, originY, targetW, targetH)
        ctx.restore()
      }

      drawPieces(ctx, null, null)
      drawRemoteCursor(ctx, null)
    }

    const drawPortrait = (ctx: CanvasRenderingContext2D, layout: PortraitLayout) => {
      ctx.clearRect(0, 0, layout.viewW, layout.viewH)

      // Fondo general
      ctx.fillStyle = '#1c3352'
      ctx.fillRect(0, 0, layout.viewW, layout.viewH)

      // Zona tablero (arriba)
      ctx.fillStyle = '#3d6ea8'
      ctx.fillRect(0, 0, layout.viewW, layout.trayY - 4)
      paintBubbles(ctx, layout.viewW, layout.trayY - 4)

      strokeAssembly(ctx, layout.ax, layout.ay, layout.aw, layout.ah)

      if (showPreview && imageRef.current) {
        ctx.save()
        ctx.globalAlpha = 0.3
        ctx.drawImage(imageRef.current, layout.ax, layout.ay, layout.aw, layout.ah)
        ctx.restore()
      }

      // Bandeja
      ctx.fillStyle = 'rgba(10, 22, 40, 0.55)'
      ctx.fillRect(0, layout.trayY - 4, layout.viewW, layout.viewH - layout.trayY + 4)
      ctx.strokeStyle = 'rgba(255,255,255,0.1)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(12, layout.trayY - 4)
      ctx.lineTo(layout.viewW - 12, layout.trayY - 4)
      ctx.stroke()
      ctx.fillStyle = 'rgba(200, 220, 235, 0.55)'
      ctx.font = '600 11px system-ui, sans-serif'
      ctx.fillText('Piezas', layout.trayX, layout.trayY - 10)

      trayOrderRef.current = ensureTrayOrder(
        piecesRef.current,
        room,
        trayOrderRef.current,
        room.seed,
      )
      const slots = buildTraySlots(piecesRef.current, room, layout, trayOrderRef.current)
      traySlotsRef.current = slots

      drawPieces(ctx, layout, slots)
      drawRemoteCursor(ctx, layout)
    }

    const paintBubbles = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      ctx.fillStyle = 'rgba(255,255,255,0.035)'
      for (let i = 0; i < 48; i++) {
        ctx.beginPath()
        ctx.arc((i * 97) % w, (i * 53) % h, 36 + (i % 6) * 7, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    const strokeAssembly = (
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      w: number,
      h: number,
    ) => {
      ctx.strokeStyle = 'rgba(255,255,255,0.14)'
      ctx.setLineDash([8, 8])
      ctx.lineWidth = 2
      ctx.strokeRect(x, y, w, h)
      ctx.setLineDash([])
    }

    const drawPieces = (
      ctx: CanvasRenderingContext2D,
      layout: PortraitLayout | null,
      slots: Map<number, { x: number; y: number }> | null,
    ) => {
      const byId = new Map(bitmaps.map((b) => [b.id, b]))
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

        let dx = piece.x
        let dy = piece.y
        let pw = room.pieceWidth
        let ph = room.pieceHeight
        let pad = bmp.pad

        if (layout && slots) {
          const drag = dragRef.current
          const dragging = drag?.groupId === piece.groupId
          const heldByOther = Boolean(piece.heldBy && piece.heldBy !== localPlayerId)
          if (dragging && drag && drag.viewX != null && drag.viewY != null) {
            // Ancla = pieza tocada; el resto del grupo lleva su offset (si no, se apilan)
            const overTray = drag.viewY + layout.pieceH * 0.25 >= layout.trayY - 6
            const dragScale = overTray ? layout.trayScale : layout.scale
            if (overTray) {
              pw = layout.trayPieceW
              ph = layout.trayPieceH
              pad = bmp.pad * layout.trayScale
            } else {
              pw = layout.pieceW
              ph = layout.pieceH
              pad = bmp.pad * layout.scale
            }
            const hitPiece = piecesRef.current.find((p) => p.id === drag.hitId)
            if (hitPiece) {
              dx = drag.viewX + (piece.x - hitPiece.x) * dragScale
              dy = drag.viewY + (piece.y - hitPiece.y) * dragScale
            } else {
              dx = drag.viewX
              dy = drag.viewY
            }
          } else if (heldByOther || isOnAssemblyStrict(piece, room)) {
            // Pareja arrastrando o pieza ya en el armado → coords compartidas
            const v = sharedToView(piece.x, piece.y, layout)
            dx = v.x
            dy = v.y
            pw = layout.pieceW
            ph = layout.pieceH
            pad = bmp.pad * layout.scale
          } else {
            const slot = slots.get(piece.id)
            if (!slot) continue
            dx = slot.x
            dy = slot.y
            pw = layout.trayPieceW
            ph = layout.trayPieceH
            pad = bmp.pad * layout.trayScale
          }
        }

        // Piezas fijadas: sellar costuras (AA / escalado CSS deja ver el azul del tablero)
        if (piece.locked) {
          const seal = layout ? Math.max(0.9, 1.1 / Math.max(layout.scale, 0.35)) : 1.15
          dx -= seal / 2
          dy -= seal / 2
          pw += seal
          ph += seal
        }

        ctx.save()
        ctx.translate(dx + pw / 2, dy + ph / 2)
        ctx.rotate((piece.rotation * Math.PI) / 180)
        ctx.drawImage(bmp.canvas, -pw / 2 - pad, -ph / 2 - pad, pw + pad * 2, ph + pad * 2)
        // Solo iluminar la pieza (grupo) que alguien está agarrando de verdad
        if (piece.heldBy && !piece.locked) {
          const color = playerColor(piece.heldBy)
          ctx.strokeStyle = color
          ctx.lineWidth = layout ? 3 : 4
          ctx.globalAlpha = piece.heldBy === localPlayerId ? 0.95 : 0.85
          ctx.strokeRect(-pw / 2 - 2, -ph / 2 - 2, pw + 4, ph + 4)
          ctx.fillStyle = color
          ctx.globalAlpha = 0.22
          ctx.fillRect(-pw / 2, -ph / 2, pw, ph)
        }
        ctx.restore()
      }
    }

    const drawRemoteCursor = (
      ctx: CanvasRenderingContext2D,
      layout: PortraitLayout | null,
    ) => {
      if (!remoteCursor) return
      let x = remoteCursor.x
      let y = remoteCursor.y
      if (layout) {
        const v = sharedToView(x, y, layout)
        x = v.x
        y = v.y
        if (y > layout.trayY) return
      }
      ctx.save()
      ctx.fillStyle = remoteCursor.color
      ctx.beginPath()
      ctx.arc(x, y, layout ? 7 : 9, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 2
      ctx.stroke()
      ctx.restore()
    }

    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [ready, bitmaps, room, showPreview, remoteCursor, isPortraitMobile, portraitLayout])

  function getViewPoint(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!
    const rect = canvas.getBoundingClientRect()
    const layout = layoutRef.current
    if (isPortraitMobile && layout) {
      return {
        x: ((e.clientX - rect.left) / rect.width) * layout.viewW,
        y: ((e.clientY - rect.top) / rect.height) * layout.viewH,
      }
    }
    return {
      x: ((e.clientX - rect.left) / rect.width) * room.boardWidth,
      y: ((e.clientY - rect.top) / rect.height) * room.boardHeight,
    }
  }

  function getSharedPoint(e: React.PointerEvent<HTMLCanvasElement>) {
    const vp = getViewPoint(e)
    const layout = layoutRef.current
    if (isPortraitMobile && layout) return viewToShared(vp.x, vp.y, layout)
    return vp
  }

  function hitTestShared(x: number, y: number): PieceState | null {
    for (let i = zOrderRef.current.length - 1; i >= 0; i--) {
      const id = zOrderRef.current[i]
      const piece = piecesRef.current.find((p) => p.id === id)
      if (!piece || piece.locked) continue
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

  function hitTestPortrait(vx: number, vy: number): PieceState | null {
    const layout = layoutRef.current
    if (!layout) return null
    const slots = traySlotsRef.current

    // Primero bandeja (huecos reservados; no las que la pareja está moviendo en tablero)
    for (let i = zOrderRef.current.length - 1; i >= 0; i--) {
      const id = zOrderRef.current[i]
      const piece = piecesRef.current.find((p) => p.id === id)
      if (!piece || piece.locked) continue
      if (piece.heldBy && piece.heldBy !== localPlayerId) continue
      if (!isInTrayVisual(piece)) continue
      const slot = slots.get(piece.id)
      if (!slot) continue
      if (pointInRect(vx, vy, slot.x, slot.y, layout.trayPieceW, layout.trayPieceH)) return piece
    }

    // Luego tablero (coords compartidas)
    const shared = viewToShared(vx, vy, layout)
    return hitTestShared(shared.x, shared.y)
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
    const clamped = clampPiecesToBoard(next, room)
    piecesRef.current = clamped
    setPieces(clamped)
    const cleared = clamped.map((p) =>
      p.heldBy === localPlayerId ? { ...p, heldBy: null } : p,
    )
    suppressRemoteRef.current = true
    onPiecesChange(cleared, completed)
    window.setTimeout(() => {
      suppressRemoteRef.current = false
    }, 280)
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (room.completed || !ready) return
    const layout = layoutRef.current
    const viewMode = Boolean(isPortraitMobile && layout)
    const vp = getViewPoint(e)
    const hit = viewMode ? hitTestPortrait(vp.x, vp.y) : hitTestShared(vp.x, vp.y)
    if (!hit) return

    // Separar grupos “fantasma” (piezas lejanas con el mismo groupId)
    const isolated = isolateConnectedGroup(
      piecesRef.current,
      hit.id,
      room.pieceWidth,
      room.pieceHeight,
    )
    piecesRef.current = isolated.pieces
    setPieces(isolated.pieces)
    const active = isolated.pieces.find((p) => p.id === hit.id)
    if (!active) return
    const groupId = active.groupId
    const groupIds = isolated.groupIds

    const now = Date.now()
    const last = lastTapRef.current
    if (last && last.id === hit.id && now - last.time < 320) {
      lastTapRef.current = null
      onClaimPieces(groupIds)
      const rotated = rotateGroup(isolated.pieces, groupId).map((p) =>
        groupIds.includes(p.id) ? { ...p, heldBy: localPlayerId } : p,
      )
      commit(rotated, false)
      onReleasePieces(groupIds)
      return
    }
    lastTapRef.current = { id: hit.id, time: now }

    bringGroupToFront(groupId)
    const group = isolated.pieces.filter((p) => groupIds.includes(p.id))
    if (group.some((p) => p.heldBy && p.heldBy !== localPlayerId)) return

    const claimed = isolated.pieces.map((p) =>
      groupIds.includes(p.id) ? { ...p, heldBy: localPlayerId } : { ...p, heldBy: p.heldBy === localPlayerId ? null : p.heldBy },
    )
    setPieces(claimed)
    piecesRef.current = claimed
    onClaimPieces(groupIds)

    let grabOffsetX = 0
    let grabOffsetY = 0
    // origins = para el delta del drag (tras teleport en móvil)
    let origins = new Map(group.map((p) => [p.id, { x: p.x, y: p.y }]))
    // Asegurar casa de bandeja (posición inicial); no sobrescribir si ya existe
    for (const p of group) {
      if (!trayHomesRef.current.has(p.id)) {
        trayHomesRef.current.set(p.id, { x: p.x, y: p.y })
      }
    }

    if (viewMode && layout) {
      const inTray = isInTrayVisual(active)
      let dispX = active.x
      let dispY = active.y
      if (inTray) {
        const slot = traySlotsRef.current.get(active.id)
        if (slot) {
          dispX = slot.x
          dispY = slot.y
        }
        grabOffsetX = vp.x - dispX
        grabOffsetY = vp.y - dispY
        trayForcedRef.current.delete(groupId)
        // Teleport solo visual/drag; la casa de bandeja no se toca
        const sharedHit = viewToShared(dispX, dispY, layout)
        const dx0 = sharedHit.x - active.x
        const dy0 = sharedHit.y - active.y
        const moved = claimed.map((p) =>
          groupIds.includes(p.id) ? { ...p, x: p.x + dx0, y: p.y + dy0 } : p,
        )
        piecesRef.current = moved
        setPieces(moved)
        origins = new Map(
          moved.filter((p) => groupIds.includes(p.id)).map((p) => [p.id, { x: p.x, y: p.y }]),
        )
      } else {
        const v = sharedToView(active.x, active.y, layout)
        grabOffsetX = vp.x - v.x
        grabOffsetY = vp.y - v.y
      }
    } else {
      grabOffsetX = vp.x - active.x
      grabOffsetY = vp.y - active.y
    }

    dragRef.current = {
      groupId,
      hitId: hit.id,
      grabOffsetX,
      grabOffsetY,
      origins,
      viewMode,
      viewX: viewMode ? vp.x - grabOffsetX : undefined,
      viewY: viewMode ? vp.y - grabOffsetY : undefined,
    }
    lastViewPosRef.current = vp
    canvasRef.current?.setPointerCapture(e.pointerId)
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current
    const layout = layoutRef.current
    const vp = getViewPoint(e)
    lastViewPosRef.current = vp

    if (!drag) {
      const shared = getSharedPoint(e)
      onCursor(shared.x, shared.y)
      return
    }

    const hitOrigin = drag.origins.get(drag.hitId)
    if (!hitOrigin) return

    let dx: number
    let dy: number
    if (drag.viewMode && layout) {
      const newViewX = vp.x - drag.grabOffsetX
      const newViewY = vp.y - drag.grabOffsetY
      drag.viewX = newViewX
      drag.viewY = newViewY
      const shared = viewToShared(newViewX, newViewY, layout)
      dx = shared.x - hitOrigin.x
      dy = shared.y - hitOrigin.y
      onCursor(shared.x, shared.y)
    } else {
      const newHitX = vp.x - drag.grabOffsetX
      const newHitY = vp.y - drag.grabOffsetY
      dx = newHitX - hitOrigin.x
      dy = newHitY - hitOrigin.y
      onCursor(newHitX, newHitY)
    }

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
    piecesRef.current = next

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
    const drag = dragRef.current
    if (!drag) return
    dragRef.current = null

    const groupIds = piecesRef.current
      .filter((p) => p.groupId === drag.groupId)
      .map((p) => p.id)

    let working = piecesRef.current
    const layout = layoutRef.current
    const ptr = lastViewPosRef.current
    const leader = working.find((p) => p.id === drag.hitId)

    // Móvil: soltar en bandeja inferior
    const dropInMobileTray =
      drag.viewMode && layout && ptr && ptr.y >= layout.trayY - 12

    // PC: fuera del armado estricto = devolver a bandeja (no snap al tablero)
    const dropInPcTray =
      !drag.viewMode && leader && !leader.locked && !isOnAssemblyStrict(leader, room)

    if (dropInPcTray || dropInMobileTray) {
      // Casa de bandeja: 1 pieza → su hueco; grupo unido → se mueve junto (no desarmar)
      working = returnGroupToTrayHomes(
        working,
        drag.groupId,
        trayHomesRef.current,
        room,
        drag.hitId,
      )
      trayForcedRef.current.add(drag.groupId)
      if (dropInMobileTray) {
        // Solo orden visual del móvil; la posición compartida ya es la casa (PC no salta)
        trayOrderRef.current = moveGroupToTrayEnd(
          ensureTrayOrder(working, room, trayOrderRef.current, room.seed),
          drag.groupId,
        )
      }
      commit(working, false)
      onReleasePieces(groupIds)
      return
    }

    trayForcedRef.current.delete(drag.groupId)

    const snapped = resolveAfterDrop(
      working,
      drag.groupId,
      room.cols,
      room.rows,
      room.boardWidth,
      room.boardHeight,
      room.pieceWidth,
      room.pieceHeight,
    )
    const completed = isPuzzleComplete(snapped.pieces)
    if (snapped.pieces.some((p) => p.groupId === drag.groupId && p.locked)) {
      trayOrderRef.current = trayOrderRef.current.filter((g) => g !== drag.groupId)
      trayForcedRef.current.delete(drag.groupId)
    }
    commit(snapped.pieces, completed)
    onReleasePieces(groupIds)
  }

  const showRotateHint = isPortraitMobile && !allowPortrait

  useEffect(() => {
    if (orientation === 'landscape') setAllowPortrait(false)
  }, [orientation])

  const canvasW = isPortraitMobile && portraitLayout ? portraitLayout.viewW : room.boardWidth
  const canvasH = isPortraitMobile && portraitLayout ? portraitLayout.viewH : room.boardHeight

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

      <div className={`canvas-stage ${isPortraitMobile ? 'is-portrait-stack' : ''}`} ref={stageRef}>
        <canvas
          ref={canvasRef}
          width={canvasW}
          height={canvasH}
          className="puzzle-canvas"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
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
  return list.map((p) => ({
    ...p,
    locked: p.locked ?? false,
    heldBy: p.heldBy ?? null,
  }))
}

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
