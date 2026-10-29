import { useEffect, useRef, useState } from 'react'
import { WaitingRoom } from '../components/WaitingRoom'
import type { AppSocket } from '../socket'
import {
  BN,
  hasFireByMaskSprites,
  shipFireByMaskSprite,
  shipFireSprite,
  shipSprite,
  shipSunkSprite,
} from './bnAssets'
import {
  getBnSfxLevels,
  playBnSfx,
  playBnShotResult,
  setBnSfxLevel,
  unlockBnSfx,
  type BnSfxKind,
} from './bnSfx'
import { MiniLobby } from './MiniLobby'
import { MiniReactDock, MiniReactFloat, useMiniReaction } from './MiniReact'
import { MiniToolbar } from './MiniToolbar'
import { getStablePlayerId } from './playerId'
import type { BnShipDef, MiniRoomSnapshot } from './minitypes'
import { useMiniResume } from './useMiniResume'

type Props = {
  socket: AppSocket
  connected: boolean
  onBack: () => void
  initialRoom?: MiniRoomSnapshot
  initialPlayerName?: string
}

export function BattleshipApp({
  socket,
  connected,
  onBack,
  initialRoom,
  initialPlayerName,
}: Props) {
  const [room, setRoom] = useState<MiniRoomSnapshot | null>(initialRoom ?? null)
  const [playerName, setPlayerName] = useState(
    () => initialPlayerName || localStorage.getItem('puzzle-name') || '',
  )
  const [selectedShipId, setSelectedShipId] = useState<string | null>(null)
  const [horizontal, setHorizontal] = useState(true)
  const [rulesOpen, setRulesOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [sfxLevels, setSfxLevels] = useState(() => getBnSfxLevels())
  const reaction = useMiniReaction(socket)
  const lastSfxKey = useRef<string | null>(null)
  /** Evita reproducir el lastShot viejo al entrar / reenganchar a la sala. */
  const sfxReady = useRef(false)
  /** Imagen Agua/Tocado/Hundido en el slot compartido (luego vuelve el turno). */
  const [shotBannerSrc, setShotBannerSrc] = useState<string | null>(null)
  const shotBannerKey = useRef<string | null>(null)
  const shotBannerReady = useRef(false)

  function changeSfxLevel(kind: BnSfxKind, next: number) {
    setBnSfxLevel(kind, next)
    setSfxLevels(getBnSfxLevels())
  }

  function previewSfx(kind: BnSfxKind) {
    unlockBnSfx()
    playBnSfx(kind)
  }

  function volIcon(level: number) {
    if (level <= 3) return '🔈'
    if (level <= 7) return '🔉'
    return '🔊'
  }

  useEffect(() => {
    const onUpdate = (next: MiniRoomSnapshot) => setRoom(next)
    socket.on('miniRoomUpdated', onUpdate)
    return () => {
      socket.off('miniRoomUpdated', onUpdate)
    }
  }, [socket])

  useMiniResume(socket, room, setRoom, 'battleship', playerName)

  useEffect(() => {
    const unlock = () => unlockBnSfx()
    window.addEventListener('pointerdown', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])

  useEffect(() => {
    const ships = room?.bn?.myShips
    if (!ships || room?.bn?.phase !== 'placing') return
    const next = ships.find((s) => !s.cells)
    setSelectedShipId((cur) => {
      if (cur && ships.some((s) => s.id === cur)) return cur
      return next?.id ?? null
    })
  }, [room?.bn?.myShips, room?.bn?.phase])

  useEffect(() => {
    if (!room?.bn) return

    if (room.bn.phase === 'placing') {
      lastSfxKey.current = null
      sfxReady.current = true
      shotBannerKey.current = null
      shotBannerReady.current = true
      setShotBannerSrc(null)
      return
    }

    const shot = room.bn.lastShot
    const key = shot ? `${shot.by}:${shot.row},${shot.col}:${shot.result}` : null

    // Primera sincronización tras montar / unirse: guardar jugada actual sin sonar
    if (!sfxReady.current) {
      lastSfxKey.current = key
      sfxReady.current = true
      return
    }

    if (!key || key === lastSfxKey.current) return
    lastSfxKey.current = key
    playBnShotResult(shot!.result)
  }, [room?.roomId, room?.bn, room?.bn?.lastShot, room?.bn?.phase])

  useEffect(() => {
    if (!room?.bn) return
    const phase = room.bn.phase
    const shot = room.bn.lastShot
    const key =
      shot && phase !== 'placing' && phase !== 'finished'
        ? `${shot.by}:${shot.row},${shot.col}:${shot.result}`
        : null

    if (!shotBannerReady.current) {
      shotBannerKey.current = key
      shotBannerReady.current = true
      return
    }

    if (!key || key === shotBannerKey.current) return
    shotBannerKey.current = key
    const src =
      shot!.result === 'miss'
        ? BN.labelAgua
        : shot!.result === 'sunk'
          ? BN.labelHundido
          : BN.labelTocado
    setShotBannerSrc(src)
    const t = window.setTimeout(() => setShotBannerSrc(null), 2000)
    return () => window.clearTimeout(t)
  }, [room?.bn?.lastShot, room?.bn?.phase, room?.roomId])



  if (!room) {
    return (
      <MiniLobby
        socket={socket}
        connected={connected}
        kind="battleship"
        title="Batalla naval"
        blurb="Coloca tu flota, dispara a ciegas y hunde los barcos de tu pareja."
        onJoined={(r, name) => {
          setPlayerName(name)
          setRoom(r)
        }}
        onBack={onBack}
      />
    )
  }

  const waiting = room.players.length < 2 && !room.started
  const bn = room.bn
  const myId = getStablePlayerId()
  const size = bn?.size ?? 8

  if (waiting) {
    return (
      <WaitingRoom
        roomId={room.roomId}
        onBack={onBack}
        hint="Comparte el código para que tu pareja se una. Puedes cambiar de app; la sala se mantiene unos minutos."
        theme="battleship"
      />
    )
  }

  const winnerName = bn?.winnerId
    ? room.players.find((p) => p.id === bn.winnerId)?.name ?? 'alguien'
    : null

  const myTurn = Boolean(bn && bn.phase === 'battle' && bn.turnPlayerId === myId)

  // El estado de turno / disparo va en el slot del banner (header en una sola fila).
  const status = ''

  const turnBanner =
    bn?.phase === 'battle'
      ? myTurn
        ? 'Tu turno · dispara'
        : 'Turno de tu pareja'
      : null

  function onOwnCell(row: number, col: number) {
    if (!bn || bn.phase !== 'placing' || bn.meReady || !selectedShipId) return
    socket.emit('bnPlace', { shipId: selectedShipId, row, col, horizontal })
  }

  /** Doble clic: gira un barco ya colocado, o solo cambia la orientación. */
  function onOwnCellRotate(row: number, col: number) {
    if (!bn || bn.phase !== 'placing' || bn.meReady) return
    const ship = bn.myShips.find((s) =>
      s.cells?.some((c) => c.row === row && c.col === col),
    )
    if (ship?.cells?.length) {
      const list = orderedShipCells(ship)
      const isHoriz = list.every((c) => c.row === list[0]?.row)
      const nextH = !isHoriz
      const start = list[0]!
      setSelectedShipId(ship.id)
      setHorizontal(nextH)
      socket.emit('bnPlace', {
        shipId: ship.id,
        row: start.row,
        col: start.col,
        horizontal: nextH,
      })
      return
    }
    setHorizontal((h) => !h)
  }

  function onEnemyCell(row: number, col: number) {
    if (!bn || bn.phase !== 'battle' || !myTurn) return
    const i = row * size + col
    if (bn.enemyGrid[i] === 'hit' || bn.enemyGrid[i] === 'miss') return
    socket.emit('bnFire', { row, col })
  }

  const iWon = Boolean(bn?.winnerId && bn.winnerId === myId)

  return (
    <div className="mini-game bn-theme">
      <MiniToolbar
        roomId={room.roomId}
        localPlayerId={myId}
        players={room.players}
        waitingRejoin={Boolean(room.waitingRejoin)}
        onMenu={onBack}
        center={status}
        playerLabel={(p) => `${p.name} (${bn?.scores[p.id] ?? 0})`}
        rightExtra={
          <span className="bn-toolbar-actions">
            <button
              type="button"
              className="bn-icon-btn"
              onClick={() => setRulesOpen(true)}
              title="Reglas"
              aria-label="Reglas del juego"
            >
              <span className="bn-icon-glyph" aria-hidden>
                ?
              </span>
            </button>
            <button
              type="button"
              className="bn-icon-btn"
              onClick={() => setSettingsOpen(true)}
              title="Ajustes"
              aria-label="Ajustes de sonido"
            >
              <span className="bn-icon-glyph is-gear" aria-hidden>
                ⚙
              </span>
            </button>
          </span>
        }
      />

      {settingsOpen && (
        <div
          className="epi-rules bn-rules"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bn-settings-title"
        >
          <button
            type="button"
            className="epi-rules-backdrop"
            aria-label="Cerrar"
            onClick={() => setSettingsOpen(false)}
          />
          <div className="epi-rules-panel bn-rules-panel bn-settings-panel">
            <div className="epi-rules-top">
              <h2 id="bn-settings-title">Ajustes de sonido</h2>
              <button
                type="button"
                className="epi-rules-close"
                aria-label="Cerrar"
                onClick={() => setSettingsOpen(false)}
              >
                ×
              </button>
            </div>
            <div className="epi-rules-scroll bn-settings-body">
              <p className="bn-vol-note" style={{ marginBottom: 0 }}>
                Cada efecto tiene su propio volumen (1 mínimo · 10 máximo). Pulsa el icono para
                escucharlo.
              </p>
              <ul className="bn-vol-list">
                {(
                  [
                    { kind: 'miss' as const, label: 'Agua (fallo)' },
                    { kind: 'hit' as const, label: 'Impacto en barco' },
                    { kind: 'sunk' as const, label: 'Barco hundido' },
                  ] as const
                ).map((row) => {
                  const level = sfxLevels[row.kind]
                  return (
                    <li key={row.kind} className="bn-vol-row bn-vol-row-stack">
                      <div className="bn-vol-row-top">
                        <span className="bn-vol-row-label">
                          {row.label} <strong>{level}</strong>
                        </span>
                        <button
                          type="button"
                          className="bn-vol-preview"
                          title={`Probar ${row.label} al volumen ${level}`}
                          aria-label={`Probar ${row.label}`}
                          onClick={() => previewSfx(row.kind)}
                        >
                          <span className="bn-vol-preview-icon" aria-hidden>
                            {volIcon(level)}
                          </span>
                          Probar
                        </button>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={10}
                        step={1}
                        value={level}
                        onChange={(e) => changeSfxLevel(row.kind, Number(e.target.value))}
                        aria-label={`Volumen ${row.label}`}
                        aria-valuemin={1}
                        aria-valuemax={10}
                        aria-valuenow={level}
                      />
                    </li>
                  )
                })}
              </ul>
            </div>
          </div>
        </div>
      )}

      {rulesOpen && (
        <div
          className="epi-rules bn-rules"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bn-rules-title"
        >
          <button
            type="button"
            className="epi-rules-backdrop"
            aria-label="Cerrar"
            onClick={() => setRulesOpen(false)}
          />
          <div className="epi-rules-panel bn-rules-panel">
            <div className="epi-rules-top">
              <h2 id="bn-rules-title">Cómo jugar Batalla naval</h2>
              <button
                type="button"
                className="epi-rules-close"
                aria-label="Cerrar"
                onClick={() => setRulesOpen(false)}
              >
                ×
              </button>
            </div>
            <div className="epi-rules-scroll">
              <ol>
                <li>
                  Cada quien coloca su flota en un mapa de <strong>8×8</strong>: un barco de 4,
                  dos de 3 y uno de 2.
                </li>
                <li>
                  Elige un barco y toca el mapa para colocarlo. Con <strong>doble clic</strong> lo
                  giras (horizontal / vertical). También puedes usar <strong>Al azar</strong> o{' '}
                  <strong>Quitar</strong>.
                </li>
                <li>
                  Cuando ambos pulsan <strong>Listo</strong> empieza el combate. Quién dispara
                  primero se elige <strong>al azar</strong>.
                </li>
                <li>
                  En tu turno tocas <strong>una casilla</strong> del mapa rival. No puedes repetir
                  una casilla ya disparada.
                </li>
                <li>
                  <strong>Agua</strong> = fallaste. <strong>Tocado</strong> = le diste a un barco.{' '}
                  <strong>Hundido</strong> = ese barco ya no queda en pie.
                </li>
                <li>
                  Gana quien hunda <strong>toda</strong> la flota rival. Pueden jugar otra ronda
                  y el marcador se guarda.
                </li>
              </ol>
            </div>
          </div>
        </div>
      )}

      <div
        className={`bn-wrap ${bn?.phase === 'placing' ? 'is-placing' : 'is-battle'} ${
          bn?.phase === 'finished' ? 'is-finished' : ''
        }`}
      >
        {bn?.phase === 'placing' && (
          <>
            <div className="bn-react-stage is-placing" aria-hidden={!reaction}>
              <MiniReactFloat reaction={reaction} />
            </div>
            <h2 className="mini-play-title">
              {bn.meReady ? 'Flota lista. Esperando a tu pareja…' : 'Coloca tu flota'}
            </h2>
            {!bn.meReady && (
              <>
                <p className="bn-hint">
                  Elige un barco, toca el mapa para colocarlo. <strong>Doble clic</strong> en un
                  barco (o en el mapa) para girarlo. Luego <strong>Listo</strong>.
                </p>
                <div className="bn-place-controls">
                  <div className="bn-ship-list">
                    {bn.myShips.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        className={`bn-ship-chip ${selectedShipId === s.id ? 'active' : ''} ${
                          s.cells ? 'is-placed' : ''
                        } ${selectedShipId === s.id ? (horizontal ? 'is-h' : 'is-v') : ''}`}
                        onClick={() => setSelectedShipId(s.id)}
                        title="Seleccionar barco"
                      >
                        <img
                          src={shipSprite(s.id, s.length)}
                          alt=""
                          className="bn-ship-chip-ico"
                          draggable={false}
                        />
                        <span className="bn-ship-chip-len">{s.length}</span>
                        {s.cells ? <span className="bn-ship-chip-ok" aria-hidden>✓</span> : null}
                      </button>
                    ))}
                  </div>
                  <div className="bn-place-actions">
                    <span className="bn-orient-badge" aria-live="polite">
                      {horizontal ? 'Horizontal' : 'Vertical'}
                    </span>
                    <button
                      type="button"
                      className="ghost bn-auto-place"
                      onClick={() => socket.emit('bnAutoPlace')}
                      title="Coloca todos los barcos al azar (válidos en el tablero)"
                    >
                      Al azar
                    </button>
                    {selectedShipId && bn.myShips.find((s) => s.id === selectedShipId)?.cells && (
                      <button
                        type="button"
                        className="ghost"
                        onClick={() => socket.emit('bnUnplace', { shipId: selectedShipId })}
                      >
                        Quitar
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
            <BnGrid
              size={size}
              cells={bn.myGrid}
              ships={bn.myShips}
              label="Tu flota"
              interactive={!bn.meReady}
              onCell={onOwnCell}
              onDoubleCell={onOwnCellRotate}
              showShips
            />
            {!bn.meReady && bn.myShips.every((s) => s.cells) && (
              <button type="button" className="primary" onClick={() => socket.emit('bnReady')}>
                Listo
              </button>
            )}
          </>
        )}

        {(bn?.phase === 'battle' || bn?.phase === 'finished') && (
          <>
            <div className="bn-shot-banner-slot" aria-live="polite">
              {shotBannerSrc ? (
                <img className="bn-shot-banner" src={shotBannerSrc} alt="" draggable={false} />
              ) : turnBanner ? (
                <p className={`bn-turn-banner ${myTurn ? 'is-mine' : 'is-wait'}`}>{turnBanner}</p>
              ) : (
                <p className="bn-turn-banner is-placeholder" aria-hidden>
                  &nbsp;
                </p>
              )}
            </div>
            <div className="bn-battle">
              <BnGrid
                size={size}
                cells={bn.enemyGrid}
                ships={bn.enemySunkShips ?? []}
                label="Enemigo"
                interactive={myTurn && bn.phase === 'battle'}
                onCell={onEnemyCell}
                highlight
                showShips={(bn.enemySunkShips ?? []).length > 0}
              />
              <div className="bn-react-stage is-battle" aria-hidden={!reaction}>
                <MiniReactFloat reaction={reaction} />
              </div>
              <BnGrid
                size={size}
                cells={bn.myGrid}
                ships={bn.myShips}
                label="Tu flota"
                interactive={false}
                onCell={() => {}}
                showShips
              />
            </div>
          </>
        )}
      </div>

      {bn && <MiniReactDock socket={socket} />}

      {bn?.phase === 'finished' && (
        <div className="bn-victory" role="dialog" aria-modal="true" aria-labelledby="bn-victory-title">
          <div className="bn-victory-card">
            <p className="mini-result-eyebrow">Fin de la partida</p>
            <h2 id="bn-victory-title" className="mini-result-title">
              {iWon ? '¡Ganaste!' : `Gana ${winnerName}`}
            </h2>
            <p className="mini-result-note">
              {iWon ? 'Hundiste toda la flota rival.' : 'Tu pareja hundió tu flota.'}
            </p>
            <div className="bn-victory-actions">
              <button type="button" className="primary" onClick={() => socket.emit('bnRematch')}>
                Otra partida
              </button>
              <button type="button" className="ghost" onClick={onBack}>
                Salir de la sala
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/** Celdas del barco en orden popa→proa (izq→der / arr→abajo). */
function orderedShipCells(ship: BnShipDef) {
  const list = [...(ship.cells ?? [])]
  const isHoriz = list.every((c) => c.row === list[0]?.row)
  return list.sort((a, b) => (isHoriz ? a.col - b.col : a.row - b.row))
}

function BnGrid({
  size,
  cells,
  ships,
  label,
  interactive,
  onCell,
  onDoubleCell,
  highlight,
  showShips,
}: {
  size: number
  cells: string[]
  ships?: BnShipDef[]
  label: string
  interactive: boolean
  onCell: (row: number, col: number) => void
  /** Doble clic en casilla (p. ej. girar barco al colocar) */
  onDoubleCell?: (row: number, col: number) => void
  highlight?: boolean
  showShips?: boolean
}) {
  const placed = (ships ?? []).filter((s) => s.cells && s.cells.length > 0)
  const clickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  /** Celdas cubiertas por un sprite de barco visible (no mostrar explosión encima) */
  const coveredHits = new Set<string>()
  if (showShips) {
    for (const ship of placed) {
      for (const c of ship.cells ?? []) {
        coveredHits.add(`${c.row},${c.col}`)
      }
    }
  }

  return (
    <div className={`bn-board-block ${highlight ? 'is-target' : ''}`}>
      <p className="bn-board-label">{label}</p>
      <div className="bn-grid-frame">
        <div
          className="bn-grid"
          style={{ gridTemplateColumns: `repeat(${size}, 1fr)` }}
          role="grid"
          aria-label={label}
        >
          {Array.from({ length: size * size }, (_, i) => {
            const row = Math.floor(i / size)
            const col = i % size
            const cell = cells[i] ?? ''
            const kind = !cell || cell === 'ship' ? 'empty' : cell
            return (
              <button
                key={i}
                type="button"
                className={`bn-cell cell-${kind}`}
                disabled={!interactive || cell === 'hit' || cell === 'miss'}
                aria-label={
                  cell === 'hit'
                    ? 'Tocado'
                    : cell === 'miss'
                      ? 'Agua'
                      : `Fila ${row + 1}, columna ${col + 1}`
                }
                onClick={() => {
                  if (!onDoubleCell) {
                    onCell(row, col)
                    return
                  }
                  // Retrasar el clic simple para no colocar al hacer doble clic
                  if (clickTimerRef.current) clearTimeout(clickTimerRef.current)
                  clickTimerRef.current = setTimeout(() => {
                    clickTimerRef.current = null
                    onCell(row, col)
                  }, 280)
                }}
                onDoubleClick={(e) => {
                  e.preventDefault()
                  if (clickTimerRef.current) {
                    clearTimeout(clickTimerRef.current)
                    clickTimerRef.current = null
                  }
                  onDoubleCell?.(row, col)
                }}
              />
            )
          })}
        </div>

        {/* Capa alineada al área de celdas (dentro del borde del grid) */}
        <div className="bn-overlay">
          {showShips &&
            placed.map((ship) => {
              const list = orderedShipCells(ship)
              const minR = Math.min(...list.map((c) => c.row))
              const maxR = Math.max(...list.map((c) => c.row))
              const minC = Math.min(...list.map((c) => c.col))
              const maxC = Math.max(...list.map((c) => c.col))
              const isHoriz = maxR === minR
              const hitMask = list.reduce(
                (m, c, seg) => (cells[c.row * size + c.col] === 'hit' ? m | (1 << seg) : m),
                0,
              )
              const hitCount = list.filter((c) => cells[c.row * size + c.col] === 'hit').length
              const sunk = hitCount >= ship.length
              const useMaskFire =
                !sunk && hitMask > 0 && hasFireByMaskSprites(ship.id, ship.length)
              const maskFireSrc = useMaskFire
                ? shipFireByMaskSprite(ship.id, ship.length, hitMask)
                : null
              return (
                <div
                  key={ship.id}
                  className={`bn-ship-slot ${isHoriz ? 'is-h' : 'is-v'} ${sunk ? 'is-sunk' : ''}`}
                  style={{
                    left: `${(minC / size) * 100}%`,
                    top: `${(minR / size) * 100}%`,
                    width: `${((maxC - minC + 1) / size) * 100}%`,
                    height: `${((maxR - minR + 1) / size) * 100}%`,
                    ['--cells' as string]: ship.length,
                  }}
                >
                  <img
                    src={
                      sunk
                        ? shipSunkSprite(ship.id, ship.length)
                        : maskFireSrc ?? shipSprite(ship.id, ship.length)
                    }
                    alt=""
                    draggable={false}
                  />
                </div>
              )
            })}

          {/* Overlay por casilla solo si el barco NO tiene sprites fireByMask */}
          {showShips &&
            placed.flatMap((ship) => {
              if (hasFireByMaskSprites(ship.id, ship.length)) return []
              const list = orderedShipCells(ship)
              const hitCount = list.filter((c) => cells[c.row * size + c.col] === 'hit').length
              if (hitCount >= ship.length) return []
              return list.flatMap((c, seg) => {
                if (cells[c.row * size + c.col] !== 'hit') return []
                return [
                  <img
                    key={`fire-${ship.id}-${seg}`}
                    className="bn-fire-seg"
                    src={shipFireSprite(ship.id, ship.length, seg)}
                    alt=""
                    draggable={false}
                    style={{
                      left: `${(c.col / size) * 100}%`,
                      top: `${(c.row / size) * 100}%`,
                      width: `${(1 / size) * 100}%`,
                      height: `${(1 / size) * 100}%`,
                    }}
                  />,
                ]
              })
            })}

          {cells.map((cell, i) => {
            if (cell !== 'hit' && cell !== 'miss') return null
            const row = Math.floor(i / size)
            const col = i % size
            // No tapar el sprite hundido/incendiado con la explosión de casilla
            if (cell === 'hit' && coveredHits.has(`${row},${col}`)) return null
            return (
              <img
                key={`m-${i}`}
                className={`bn-mark-abs ${cell === 'hit' ? 'is-hit' : 'is-miss'}`}
                src={cell === 'hit' ? BN.explosion : BN.splash}
                alt=""
                draggable={false}
                style={{
                  left: `${(col / size) * 100}%`,
                  top: `${(row / size) * 100}%`,
                  width: `${(1 / size) * 100}%`,
                  height: `${(1 / size) * 100}%`,
                }}
              />
            )
          })}
        </div>
      </div>
    </div>
  )
}
