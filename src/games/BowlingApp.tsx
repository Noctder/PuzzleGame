import { useEffect, useRef, useState } from 'react'
import { WaitingRoom } from '../components/WaitingRoom'
import type { AppSocket } from '../socket'
import { BOWL_FRAMES, frameMarks, getBowlScoreSnapshot } from './bowlingLogic'
import {
  BowlingLane,
  type BowlLaneResult,
  type BowlRemoteThrow,
} from './bowling3d/BowlingLane'
import { MiniLobby } from './MiniLobby'
import { MiniToolbar } from './MiniToolbar'
import { getStablePlayerId } from './playerId'
import type { MiniRoomSnapshot } from './minitypes'
import { useMiniResume } from './useMiniResume'
import './bowling.css'

type Props = {
  socket: AppSocket
  connected: boolean
  onBack: () => void
  initialRoom?: MiniRoomSnapshot
  initialPlayerName?: string
}

export function BowlingApp({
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
  const [rulesOpen, setRulesOpen] = useState(false)
  const [scoreOpen, setScoreOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [flash, setFlash] = useState<string | null>(null)
  const lastThrowSig = useRef('')
  const localPending = useRef(false)

  useEffect(() => {
    const onUpdate = (next: MiniRoomSnapshot) => {
      setRoom(next)
      const lt = next.bowl?.lastThrow
      const action = next.bowl?.lastAction ?? ''
      const sig = lt
        ? `${lt.playerId}|${lt.releasePosition}|${lt.releaseVelocity}|${lt.releaseAngle}|${lt.knocked}`
        : ''
      if (lt && sig !== lastThrowSig.current) {
        lastThrowSig.current = sig
        if (localPending.current && lt.playerId === getStablePlayerId()) {
          localPending.current = false
          setFlash(action)
          window.setTimeout(() => setFlash(null), 1200)
        } else if (lt.playerId !== getStablePlayerId()) {
          setFlash(action)
          window.setTimeout(() => setFlash(null), 2800)
        }
      }
    }
    socket.on('miniRoomUpdated', onUpdate)
    return () => {
      socket.off('miniRoomUpdated', onUpdate)
    }
  }, [socket])

  useMiniResume(socket, room, setRoom, 'bowling', playerName)

  if (!room) {
    return (
      <MiniLobby
        socket={socket}
        connected={connected}
        kind="bowling"
        title="Boliche"
        blurb="Pista 3D con física. Arrastra la bola y deslízala hacia los pinos."
        onJoined={(r, name) => {
          setPlayerName(name)
          setRoom(r)
        }}
        onBack={onBack}
      />
    )
  }

  const waiting = room.players.length < 2 && !room.started
  if (waiting) {
    return (
      <WaitingRoom
        roomId={room.roomId}
        onBack={onBack}
        hint="Comparte el código. Cuando entren los dos, empiezan a tirar por turnos."
        theme="bowling"
      />
    )
  }

  const myId = getStablePlayerId()
  const bowl = room.bowl
  const me = room.players.find((p) => p.id === myId) ?? null
  const opponent = room.players.find((p) => p.id !== myId) ?? null

  if (!bowl || !me) {
    return (
      <div className="mini-game bowl-theme">
        <MiniToolbar
          roomId={room.roomId}
          localPlayerId={myId}
          players={room.players}
          center="Cargando pista…"
          onMenu={onBack}
          waitingRejoin={room.waitingRejoin}
        />
      </div>
    )
  }

  const myTurn =
    bowl.phase === 'playing' &&
    bowl.turnPlayerId === myId &&
    !room.waitingRejoin &&
    !busy

  const mySnap =
    bowl.scoreByPlayer?.[myId] ??
    getBowlScoreSnapshot(bowl.sheets[myId] ?? [], {
      frameIndex: bowl.frameIndex,
      ballIndex: bowl.ballIndex,
      phase: bowl.phase,
    })
  const oppSnap = opponent
    ? (bowl.scoreByPlayer?.[opponent.id] ??
      getBowlScoreSnapshot(bowl.sheets[opponent.id] ?? [], {
        frameIndex: bowl.frameIndex,
        ballIndex: 0,
        phase: bowl.phase,
      }))
    : null
  const myScore = mySnap.scoreTotal
  const oppScore = oppSnap?.scoreTotal ?? 0
  const winnerName = bowl.winnerId
    ? room.players.find((p) => p.id === bowl.winnerId)?.name ?? 'alguien'
    : null

  const status =
    bowl.phase === 'finished' || mySnap.esFinDePartida
      ? winnerName
        ? `Ganó ${winnerName}`
        : 'Empate'
      : busy
        ? flash || 'Bola en juego…'
        : myTurn
          ? `Tu tiro ${mySnap.tiroActual} — cuadro ${mySnap.cuadroActual}`
          : `Turno de ${opponent?.name ?? 'rival'}`

  const syncKey = `${bowl.frameIndex}-${bowl.ballIndex}-${bowl.turnPlayerId}-${bowl.pins.join('')}`

  const lt = bowl.lastThrow
  const remoteThrow: BowlRemoteThrow | null =
    lt &&
    lt.pinsBefore &&
    lt.pinsBefore.length === 10 &&
    typeof lt.releaseVelocity === 'number' &&
    lt.releaseVelocity > 0
      ? {
          playerId: lt.playerId,
          pinsBefore: lt.pinsBefore,
          standingAfter: lt.standingAfter,
          releasePosition: lt.releasePosition ?? 0,
          releaseVelocity: lt.releaseVelocity,
          releaseAngle: lt.releaseAngle ?? 0,
          knocked: lt.knocked,
          gutter: lt.gutter,
        }
      : null

  function onLocalResult(result: BowlLaneResult) {
    localPending.current = true
    socket.emit('bowlThrow', {
      aim: result.aim,
      power: result.power,
      knocked: result.knocked,
      standingAfter: result.standingAfter,
      gutter: result.gutter,
      releasePosition: result.releasePosition,
      releaseVelocity: result.releaseVelocity,
      releaseAngle: result.releaseAngle,
    })
  }

  return (
    <div className="mini-game bowl-theme">
      <MiniToolbar
        roomId={room.roomId}
        localPlayerId={myId}
        players={room.players}
        center={status}
        rightExtra={
          <button type="button" className="ghost mini-rules-btn" onClick={() => setRulesOpen(true)}>
            Reglas
          </button>
        }
        onMenu={onBack}
        waitingRejoin={room.waitingRejoin}
      />

      <div className="bowl-wrap">
        <div className={`bowl-stage bowl-stage-3d ${myTurn ? 'is-active' : ''} ${busy ? 'is-rolling' : ''}`}>
          <BowlingLane
            enabled={myTurn}
            pins={bowl.pins}
            syncKey={syncKey}
            remoteThrow={remoteThrow}
            localPlayerId={myId}
            onLocalResult={onLocalResult}
            onBusyChange={setBusy}
          />

          <div className="bowl-hud bowl-hud-overlay" aria-live="polite">
            {opponent && (
              <PlayerHud
                name={opponent.name}
                sheet={bowl.sheets[opponent.id] ?? []}
                color={opponent.color}
                active={bowl.turnPlayerId === opponent.id && bowl.phase === 'playing'}
                frameIndex={bowl.frameIndex}
              />
            )}
            <button
              type="button"
              className="bowl-fullscore-btn"
              onClick={() => setScoreOpen(true)}
            >
              Ver puntuación completa
            </button>
            <PlayerHud
              name={`${me.name} (tú)`}
              sheet={bowl.sheets[myId] ?? []}
              color={me.color}
              active={bowl.turnPlayerId === myId && bowl.phase === 'playing'}
              frameIndex={bowl.frameIndex}
            />
          </div>

          <div className="bowl-lane-banner" aria-live="polite">
            {flash ? (
              <p className={`bowl-lane-banner-text ${flash.includes('canaleta') ? 'is-gutter' : 'is-flash'}`}>
                {flash}
              </p>
            ) : !busy && !myTurn && bowl.phase === 'playing' ? (
              <p className="bowl-lane-banner-text is-wait">Esperando al rival…</p>
            ) : busy ? (
              <p className="bowl-lane-banner-text is-busy">La bola rueda por la pista…</p>
            ) : myTurn ? (
              <p className="bowl-lane-banner-text is-turn">
                Toca la bola, muévela y desliza hacia los pinos
              </p>
            ) : null}
          </div>
        </div>
      </div>

      {scoreOpen && (
        <div
          className="bowl-score-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Puntuaciones"
          onClick={() => setScoreOpen(false)}
        >
          <div className="bowl-score-sheet" onClick={(e) => e.stopPropagation()}>
            <header className="bowl-score-sheet-top">
              <h2>PUNTUACIONES</h2>
              <p>
                CUADRO {mySnap.cuadroActual}/{bowl.frameCount}
              </p>
            </header>
            <FullScoreCard
              name={me.name}
              sheet={bowl.sheets[myId] ?? []}
              color={me.color}
              frameIndex={bowl.frameIndex}
              phase={bowl.phase === 'finished' ? 'finished' : 'playing'}
            />
            {opponent && (
              <FullScoreCard
                name={opponent.name}
                sheet={bowl.sheets[opponent.id] ?? []}
                color={opponent.color}
                frameIndex={bowl.frameIndex}
                phase={bowl.phase === 'finished' ? 'finished' : 'playing'}
              />
            )}
            <button
              type="button"
              className="bowl-score-accept"
              onClick={() => setScoreOpen(false)}
            >
              ACEPTAR
            </button>
          </div>
        </div>
      )}

      {rulesOpen && (
        <div
          className="bowl-rules-modal"
          role="dialog"
          aria-modal="true"
          onClick={() => setRulesOpen(false)}
        >
          <div className="bowl-rules-card" onClick={(e) => e.stopPropagation()}>
            <h2>Cómo jugar Boliche</h2>
            <ol>
              <li>
                Toca la <strong>bola 3D</strong>, arrástrala a izquierda/derecha para apuntar.
              </li>
              <li>
                Desliza hacia los pinos: más rápido = más fuerza. Si vas muy a un lado, cae a la{' '}
                <strong>canaleta</strong>.
              </li>
              <li>
                Hay <strong>10 cuadros</strong>. En cada uno, hasta 2 tiros (3 en el último si haces
                strike o spare).
              </li>
              <li>
                <strong>Strike (X)</strong> / <strong>Spare (/)</strong> suman bonus. Gana quien
                marque más puntos.
              </li>
            </ol>
            <button type="button" className="primary" onClick={() => setRulesOpen(false)}>
              Entendido
            </button>
          </div>
        </div>
      )}

      {bowl.phase === 'finished' && !busy && (
        <div className="bowl-victory" role="dialog" aria-modal="true">
          <div className="bowl-victory-card">
            <h2>
              {bowl.winnerId === myId
                ? '¡Ganaste!'
                : winnerName
                  ? `Ganó ${winnerName}`
                  : 'Empate'}
            </h2>
            <p>
              {myScore} — {oppScore}
            </p>
            <button type="button" className="primary" onClick={() => socket.emit('bowlRematch')}>
              Revancha
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function FrameBox({
  index,
  marks,
  cum,
  tenth,
  large = false,
}: {
  index: number
  marks: [string, string, string?]
  cum: number | null | undefined
  tenth: boolean
  large?: boolean
}) {
  return (
    <div
      className={`bowl-mini-frame${tenth ? ' is-tenth' : ''}${large ? ' is-large' : ''}`}
    >
      <em>{index + 1}</em>
      <div className="bowl-mini-cells">
        <b>{marks[0] || ''}</b>
        <b>{marks[1] || ''}</b>
        {tenth ? <b>{marks[2] || ''}</b> : null}
      </div>
      <span className="bowl-mini-cum">{cum != null ? cum : ''}</span>
    </div>
  )
}

function PlayerHud({
  name,
  sheet,
  color,
  active,
  frameIndex,
}: {
  name: string
  sheet: { throws: number[] }[]
  color: string
  active: boolean
  frameIndex: number
}) {
  // 3 cuadros: el más viejo no se oculta hasta llegar al cuadro actual+2
  // (ej. el 1 se queda hasta que toca jugar el 4)
  const showFrom = Math.max(0, Math.min(frameIndex - 2, BOWL_FRAMES - 3))
  const frames = [showFrom, showFrom + 1, showFrom + 2].filter((i) => i < BOWL_FRAMES)
  const snap = getBowlScoreSnapshot(sheet, {
    frameIndex,
    ballIndex: 0,
    phase: 'playing',
  })

  return (
    <div className={`bowl-player-hud ${active ? 'is-active' : ''}`}>
      <div className="bowl-player-head">
        <span className="bowl-avatar" style={{ borderColor: color }}>
          {name.slice(0, 1).toUpperCase()}
        </span>
        <strong className="bowl-player-name">{name}</strong>
      </div>
      <div className="bowl-mini-frames">
        {frames.map((i) => {
          const tenth = i === BOWL_FRAMES - 1
          return (
            <FrameBox
              key={i}
              index={i}
              tenth={tenth}
              marks={frameMarks(sheet[i] ?? { throws: [] }, tenth)}
              cum={snap.scorePorCuadro[i]}
            />
          )
        })}
      </div>
    </div>
  )
}

function FullScoreCard({
  name,
  sheet,
  color,
  frameIndex,
  phase,
}: {
  name: string
  sheet: { throws: number[] }[]
  color: string
  frameIndex: number
  phase: 'playing' | 'finished'
}) {
  const snap = getBowlScoreSnapshot(sheet, {
    frameIndex,
    ballIndex: 0,
    phase,
  })

  return (
    <section className="bowl-full-card">
      <div className="bowl-full-card-head">
        <span className="bowl-avatar" style={{ borderColor: color }}>
          {name.slice(0, 1).toUpperCase()}
        </span>
        <strong>{name}</strong>
        <span className="bowl-full-total">{snap.scoreTotal}</span>
      </div>
      <div className="bowl-full-frames">
        {Array.from({ length: BOWL_FRAMES }, (_, i) => {
          const tenth = i === BOWL_FRAMES - 1
          return (
            <FrameBox
              key={i}
              index={i}
              tenth={tenth}
              large
              marks={frameMarks(sheet[i] ?? { throws: [] }, tenth)}
              cum={snap.scorePorCuadro[i]}
            />
          )
        })}
      </div>
    </section>
  )
}
