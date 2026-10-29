import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import {
  BALL_ANGLE_MAX,
  BALL_HEIGHT,
  BALL_LINE,
  BALL_POSITION_MAX,
  BALL_RADIUS,
  BALL_VELOCITY_MAX,
  BALL_VELOCITY_MIN,
  BASE_HEIGHT,
  BowlPhysics,
  PIN_COUNT,
} from './bowlPhysics'
import { bowlingAssetUrl, loadAmmo } from './loadAmmo'
import { buildSimLaneVisuals, loadSimProtos } from './simAssets'

function playSfx(file: string, volume = 0.45): HTMLAudioElement | null {
  try {
    const a = new Audio(bowlingAssetUrl(`sim/audio/${file}`))
    a.volume = volume
    void a.play().catch(() => {})
    return a
  } catch {
    return null
  }
}

function stopAudio(a: HTMLAudioElement | null) {
  if (!a) return
  try {
    a.pause()
    a.currentTime = 0
  } catch {
    /* ignore */
  }
}

/** Un poco más de tiempo para que los pinos dejen de tambalear antes de contar. */
const FRAME_ROLL_TIME = 4.4
const GRAB_THRESHOLD_IN = 0.05
const GRAB_THRESHOLD_SQ = GRAB_THRESHOLD_IN * GRAB_THRESHOLD_IN
const GRAB_ROLL_POS_RATIO = Math.tan(BALL_ANGLE_MAX)
/** Multiplica el ángulo del gesto: deslices imperfectos se notan más. */
const AIM_ANGLE_GAIN = 1.7
/** Deriva aleatoria al soltar (~±2.6°). */
const AIM_DRIFT_MAX = 0.045
/** Desde esta |posición| la orilla empuja hacia la canaleta. */
const EDGE_GUTTER_START = 0.2
/** Sesgo máximo hacia afuera cerca del borde (radianes). */
const EDGE_GUTTER_BIAS = 0.14
/** Perspectiva detrás de la bola, pista más larga. */
const CAMERA_FOV = 44
const CAMERA_NEAR = 0.05
const CAMERA_FAR = 45
const CAMERA_POS = { x: 0, y: 1.22, z: 6.55 }
const CAMERA_LOOK_AT = { x: 0, y: 0.22, z: 0.15 }

export type BowlLaneResult = {
  knocked: number
  standingAfter: boolean[]
  pinsBefore: boolean[]
  aim: number
  power: number
  gutter: boolean
  releasePosition: number
  releaseVelocity: number
  releaseAngle: number
}

export type BowlRemoteThrow = {
  playerId: string
  pinsBefore: boolean[]
  releasePosition: number
  releaseVelocity: number
  releaseAngle: number
  /** Presentes solo cuando llega el resultado final (bowlThrow). */
  standingAfter?: boolean[]
  knocked?: number
  gutter?: boolean
}

type Props = {
  enabled: boolean
  pins: boolean[]
  /** Cambia al pasar de turno / rematch para re-sincronizar pinos. */
  syncKey: string
  remoteThrow: BowlRemoteThrow | null
  localPlayerId: string
  onLocalResult: (result: BowlLaneResult) => void
  /** Al soltar la bola (antes de terminar la física), para sync en vivo. */
  onLocalRelease?: (info: {
    pinsBefore: boolean[]
    releasePosition: number
    releaseVelocity: number
    releaseAngle: number
  }) => void
  onBusyChange?: (busy: boolean) => void
}

function pinsToMask(pins: boolean[]): number {
  let mask = 0
  for (let i = 0; i < PIN_COUNT; i++) {
    if (pins[i]) mask |= 1 << i
  }
  return mask
}

function maskToPins(mask: number): boolean[] {
  const out: boolean[] = []
  for (let i = 0; i < PIN_COUNT; i++) out.push((mask & (1 << i)) !== 0)
  return out
}

function syncMeshToBody(mesh: THREE.Object3D, body: any) {
  const transform = body.getCenterOfMassTransform()
  const p = transform.getOrigin()
  const q = transform.getRotation()
  mesh.position.set(p.x(), p.y(), p.z())
  mesh.quaternion.set(q.x(), q.y(), q.z(), q.w())
}

export function BowlingLane({
  enabled,
  pins,
  syncKey,
  remoteThrow,
  localPlayerId,
  onLocalResult,
  onLocalRelease,
  onBusyChange,
}: Props) {
  const mountRef = useRef<HTMLDivElement>(null)
  const enabledRef = useRef(enabled)
  const pinsRef = useRef(pins)
  const onResultRef = useRef(onLocalResult)
  const onReleaseRef = useRef(onLocalRelease)
  const onBusyRef = useRef(onBusyChange)
  const remoteSigRef = useRef('')
  const localThrowingRef = useRef(false)
  const skipPinSyncRef = useRef(false)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  enabledRef.current = enabled
  pinsRef.current = pins
  onResultRef.current = onLocalResult
  onReleaseRef.current = onLocalRelease
  onBusyRef.current = onBusyChange

  const apiRef = useRef<{
    resetPins: (next: boolean[], clearPos?: boolean) => void
    replay: (t: BowlRemoteThrow) => void
    setInteractive: (v: boolean) => void
    settleRemote: () => void
  } | null>(null)

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return

    let disposed = false
    let raf = 0
    let renderer: THREE.WebGLRenderer | null = null
    // BowlPhysics es JS legacy (@ts-nocheck); tipamos como any en runtime
    let physics: any = null
    let ballMesh: THREE.Object3D | null = null
    let pinMeshes: THREE.Object3D[] = []
    let clock: THREE.Clock | null = null
    let resizeObserver: ResizeObserver | null = null

    const touchPoint = new THREE.Vector2()
    const pickPoint = new THREE.Vector3()
    const dragPoint = new THREE.Vector3()
    const releaseVector = new THREE.Vector3()
    const raycaster = new THREE.Raycaster()
    const pickSphere = new THREE.Sphere(new THREE.Vector3(), BALL_RADIUS)

    let pickingBall = false
    let positioningBall = false
    let rollingBall = false
    let interactive = false
    let pickOffset = 0
    let pickX = 0
    let pickY = 0
    let pickTime = 0
    let lastRelease: {
      position: number
      velocity: number
      angle: number
      pinsBefore: boolean[]
    } | null = null
    let reported = false
    let ppi = 96

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x111827)
    // Fog suave: pinos siguen legibles con la pista más larga
    scene.fog = new THREE.Fog(0x111827, 14, 34)

    const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, CAMERA_NEAR, CAMERA_FAR)
    camera.position.set(CAMERA_POS.x, CAMERA_POS.y, CAMERA_POS.z)
    camera.lookAt(CAMERA_LOOK_AT.x, CAMERA_LOOK_AT.y, CAMERA_LOOK_AT.z)

    scene.add(new THREE.AmbientLight(0xffffff, 0.55))
    const light = new THREE.DirectionalLight(0xfff7ed, 0.85)
    light.position.set(-0.8, 2.2, 4.0)
    scene.add(light)
    const fill = new THREE.DirectionalLight(0x93c5fd, 0.35)
    fill.position.set(1.2, 1.5, 1.0)
    scene.add(fill)
    const pinLight = new THREE.SpotLight(0xffffff, 1.7, 16, Math.PI / 4.5, 0.35)
    pinLight.position.set(0, 2.7, 2.8)
    pinLight.target.position.set(0, 0.2, 0)
    scene.add(pinLight)
    scene.add(pinLight.target)

    const resize = () => {
      if (!renderer || !mount) return
      const w = Math.max(1, mount.clientWidth)
      const h = Math.max(1, mount.clientHeight)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h, false)
    }

    const intersectTouchPlane = (ray: THREE.Ray) => {
      if (Math.abs(ray.direction.y) > 1e-5) {
        const t = (BASE_HEIGHT - ray.origin.y) / ray.direction.y
        if (t >= 0) {
          dragPoint.copy(ray.direction).multiplyScalar(t).add(ray.origin)
          return true
        }
      }
      return false
    }

    const updateTouchRay = (clientX: number, clientY: number) => {
      if (!renderer) return
      const rect = renderer.domElement.getBoundingClientRect()
      touchPoint.x = ((clientX - rect.left) / rect.width) * 2 - 1
      touchPoint.y = -((clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(touchPoint, camera)
    }

    const setBusy = (busy: boolean) => {
      onBusyRef.current?.(busy)
    }

    let rollAudio: HTMLAudioElement | null = null
    let impactPlayed = false

    const stopRollAndHit = () => {
      if (impactPlayed) return
      impactPlayed = true
      stopAudio(rollAudio)
      rollAudio = null
      playSfx('hit.mp3', 0.55)
    }

    const finishThrow = () => {
      if (!physics || reported || !lastRelease) return
      reported = true
      localThrowingRef.current = false
      physics.simulationActive = false
      stopAudio(rollAudio)
      rollAudio = null
      const beforeMask = pinsToMask(lastRelease.pinsBefore)
      const bodiesBefore = physics.pinBodies?.filter(Boolean).length ?? 0
      // Si no había cuerpos físicos, no inventar un strike: conservar pinos del server
      const standingMask =
        bodiesBefore === 0 ? beforeMask : physics.detectStandingPins()
      const beatenMask = beforeMask & ~standingMask
      const knocked = physics.countPins(beatenMask)
      const standingAfter = maskToPins(standingMask)
      const aim = lastRelease.position / BALL_POSITION_MAX
      const power =
        (lastRelease.velocity - BALL_VELOCITY_MIN) / (BALL_VELOCITY_MAX - BALL_VELOCITY_MIN)
      const gutter = knocked === 0 && Math.abs(lastRelease.position) > BALL_POSITION_MAX * 0.82
      // Dejar en pista los que siguen en pie (2.º tiro del cuadro)
      physics.resetPhysics(false, standingMask)
      // Si nunca hubo impacto detectado pero sí tumbó pinos, suena el golpe al cerrar.
      if (knocked > 0 && !impactPlayed) playSfx('hit.mp3', 0.55)
      impactPlayed = false
      skipPinSyncRef.current = false
      setBusy(false)
      onResultRef.current({
        knocked,
        standingAfter,
        pinsBefore: lastRelease.pinsBefore,
        aim: Math.max(-1, Math.min(1, aim)),
        power: Math.max(0.25, Math.min(1, power || 0.5)),
        gutter,
        releasePosition: lastRelease.position,
        releaseVelocity: lastRelease.velocity,
        releaseAngle: lastRelease.angle,
      })
    }

    const onDown = (clientX: number, clientY: number, time: number) => {
      if (!interactive || !physics || physics.simulationActive) return
      updateTouchRay(clientX, clientY)
      pickingBall = false
      positioningBall = false
      rollingBall = false
      if (!intersectTouchPlane(raycaster.ray)) return
      pickSphere.center.set(physics.releasePosition, BALL_HEIGHT, BALL_LINE)
      if (raycaster.ray.intersectsSphere(pickSphere)) {
        pickOffset = dragPoint.x - physics.releasePosition
        pickPoint.copy(dragPoint)
        pickingBall = true
        pickX = clientX
        pickY = clientY
        pickTime = time
      }
    }

    const onMove = (clientX: number, clientY: number) => {
      if (!interactive || !physics || physics.simulationActive) return
      updateTouchRay(clientX, clientY)
      if (!intersectTouchPlane(raycaster.ray)) return
      if (pickingBall) {
        const distX = clientX - pickX
        const distY = clientY - pickY
        if (distX * distX + distY * distY > ppi * ppi * GRAB_THRESHOLD_SQ) {
          if ((pickPoint.z - dragPoint.z) * GRAB_ROLL_POS_RATIO > Math.abs(pickPoint.x - dragPoint.x)) {
            rollingBall = true
          } else {
            positioningBall = true
          }
          pickingBall = false
        }
      }
      if (positioningBall) {
        physics.positionBall(dragPoint.x - pickOffset)
      }
    }

    const onUp = (clientX: number, clientY: number, time: number) => {
      if (!interactive || !physics || physics.simulationActive) return
      updateTouchRay(clientX, clientY)
      intersectTouchPlane(raycaster.ray)
      if (rollingBall) {
        releaseVector.copy(dragPoint).sub(pickPoint)
        const velocity =
          time > pickTime
            ? releaseVector.length() / (1e-3 * (time - pickTime))
            : BALL_VELOCITY_MAX
        const rawAngle = Math.atan2(-releaseVector.x, -releaseVector.z)
        // Menos perdón: el gesto lateral pesa más + drift + orilla castiga
        let throwAngle = rawAngle * AIM_ANGLE_GAIN
        const edge = Math.abs(physics.releasePosition)
        if (edge > EDGE_GUTTER_START) {
          const span = Math.max(1e-3, BALL_POSITION_MAX - EDGE_GUTTER_START)
          const t = Math.min(1, (edge - EDGE_GUTTER_START) / span)
          const outward = Math.sign(physics.releasePosition || 1)
          throwAngle += outward * EDGE_GUTTER_BIAS * t * t
        }
        throwAngle += (Math.random() * 2 - 1) * AIM_DRIFT_MAX
        const clampedV = Math.max(BALL_VELOCITY_MIN, Math.min(BALL_VELOCITY_MAX, velocity))
        const clampedA = Math.max(-BALL_ANGLE_MAX, Math.min(BALL_ANGLE_MAX, throwAngle))
        const pinsBefore = [...pinsRef.current]
        // Garantizar pinos físicos antes de lanzar (si un sync previo los borró)
        const standingBodies = physics.pinBodies?.filter(Boolean).length ?? 0
        if (standingBodies === 0 && pinsBefore.some(Boolean)) {
          physics.resetPhysics(false, pinsToMask(pinsBefore))
          physics.positionBall(physics.releasePosition, false)
        }
        lastRelease = {
          position: physics.releasePosition,
          velocity: clampedV,
          angle: clampedA,
          pinsBefore,
        }
        reported = false
        localThrowingRef.current = true
        skipPinSyncRef.current = true
        setBusy(true)
        impactPlayed = false
        stopAudio(rollAudio)
        rollAudio = playSfx('roll.mp3', 0.4)
        onReleaseRef.current?.({
          pinsBefore,
          releasePosition: lastRelease.position,
          releaseVelocity: clampedV,
          releaseAngle: clampedA,
        })
        physics.releaseBall(clampedV, clampedA)
      }
      pickingBall = false
      positioningBall = false
      rollingBall = false
    }

    const onPointerDown = (e: PointerEvent) => {
      e.preventDefault()
      ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
      onDown(e.clientX, e.clientY, e.timeStamp)
    }
    const onPointerMove = (e: PointerEvent) => {
      e.preventDefault()
      onMove(e.clientX, e.clientY)
    }
    const onPointerUp = (e: PointerEvent) => {
      e.preventDefault()
      onUp(e.clientX, e.clientY, e.timeStamp)
    }

    ;(async () => {
      try {
        setStatus('loading')
        setErrorMsg(null)
        await loadAmmo()
        if (disposed) return

        const protos = await loadSimProtos()
        if (disposed) return

        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
        renderer.outputColorSpace = THREE.SRGBColorSpace
        renderer.setClearColor(0x111827, 1)
        mount.appendChild(renderer.domElement)
        renderer.domElement.style.width = '100%'
        renderer.domElement.style.height = '100%'
        renderer.domElement.style.display = 'block'
        renderer.domElement.style.touchAction = 'none'
        ppi = 96 * (window.devicePixelRatio || 1)

        const maxAniso = renderer.capabilities.getMaxAnisotropy()
        for (const t of Object.values(protos.textures)) {
          if (t) t.anisotropy = maxAniso
        }

        const group = new THREE.Group()
        scene.add(group)
        group.add(buildSimLaneVisuals(protos.textures))
        ballMesh = protos.ballProto.clone(true)
        group.add(ballMesh)
        pinMeshes = []
        for (let i = 0; i < PIN_COUNT; i++) {
          const pin = protos.pinProto.clone(true)
          pin.visible = true
          group.add(pin)
          pinMeshes.push(pin)
        }

        physics = new BowlPhysics()
        // Si el estado llega vacío por un sync previo, mostrar los 10
        const startPins =
          pinsRef.current?.length === PIN_COUNT && pinsRef.current.some(Boolean)
            ? pinsRef.current
            : Array.from({ length: PIN_COUNT }, () => true)
        physics.resetPhysics(true, pinsToMask(startPins))

        clock = new THREE.Clock()
        resize()
        resizeObserver = new ResizeObserver(() => resize())
        resizeObserver.observe(mount)

        const canvas = renderer.domElement
        canvas.addEventListener('pointerdown', onPointerDown)
        canvas.addEventListener('pointermove', onPointerMove)
        canvas.addEventListener('pointerup', onPointerUp)
        canvas.addEventListener('pointercancel', onPointerUp)
        window.addEventListener('resize', resize)

        apiRef.current = {
          resetPins: (next, clearPos = true) => {
            if (!physics) return
            const list =
              Array.isArray(next) && next.length === PIN_COUNT ? next : pinsRef.current
            physics.resetPhysics(clearPos, pinsToMask(list))
            for (let i = 0; i < pinMeshes.length; i++) {
              const body = physics.pinBodies?.[i]
              const mesh = pinMeshes[i]
              if (!mesh) continue
              if (body) {
                mesh.visible = true
                syncMeshToBody(mesh, body)
              } else {
                mesh.visible = false
              }
            }
            reported = false
            lastRelease = null
            localThrowingRef.current = false
            skipPinSyncRef.current = false
            setBusy(false)
          },
          replay: (t) => {
            if (!physics || localThrowingRef.current) return
            skipPinSyncRef.current = true
            physics.resetPhysics(true, pinsToMask(t.pinsBefore))
            physics.positionBall(t.releasePosition, false)
            lastRelease = {
              position: t.releasePosition,
              velocity: t.releaseVelocity,
              angle: t.releaseAngle,
              pinsBefore: t.pinsBefore,
            }
            reported = true
            impactPlayed = false
            setBusy(true)
            stopAudio(rollAudio)
            rollAudio = playSfx('roll.mp3', 0.4)
            physics.releaseBall(t.releaseVelocity, t.releaseAngle)
          },
          /** Tras animación remota: pinos del estado actual del server (no standingAfter). */
          settleRemote: () => {
            if (!physics) return
            physics.simulationActive = false
            stopAudio(rollAudio)
            rollAudio = null
            impactPlayed = false
            physics.resetPhysics(false, pinsToMask(pinsRef.current))
            skipPinSyncRef.current = false
            setBusy(false)
          },
          setInteractive: (v) => {
            interactive = v
          },
        }
        apiRef.current.setInteractive(enabledRef.current)
        // Por si el efecto de sync corrió antes de que api existiera
        apiRef.current.resetPins(pinsRef.current, true)

        const tick = () => {
          if (disposed || !renderer || !physics || !clock || !ballMesh) return
          raf = requestAnimationFrame(tick)
          const dt = clock.getDelta()
          physics.updatePhysics(dt)

          if (
            physics.simulationActive &&
            !impactPlayed &&
            (physics.hasBallPinContact() || physics.pinsAreDisturbed())
          ) {
            stopRollAndHit()
          }

          if (physics.simulationActive && physics.simulationTime > FRAME_ROLL_TIME) {
            if (!reported && lastRelease && localThrowingRef.current) {
              finishThrow()
            } else if (reported && !localThrowingRef.current) {
              // Fin del replay del rival → pinos según server (nuevo cuadro / restantes)
              apiRef.current?.settleRemote()
            }
          }

          if (physics.ballBody) {
            ballMesh.visible = true
            syncMeshToBody(ballMesh, physics.ballBody)
          }
          for (let i = 0; i < pinMeshes.length; i++) {
            const body = physics.pinBodies?.[i]
            const mesh = pinMeshes[i]!
            if (body) {
              mesh.visible = true
              syncMeshToBody(mesh, body)
            } else {
              mesh.visible = false
            }
          }

          renderer.render(scene, camera)
        }
        tick()
        if (!disposed) setStatus('ready')
      } catch (err) {
        console.error('[BowlingLane]', err)
        if (!disposed) {
          setStatus('error')
          setErrorMsg(err instanceof Error ? err.message : String(err))
        }
      }
    })()

    return () => {
      disposed = true
      stopAudio(rollAudio)
      rollAudio = null
      cancelAnimationFrame(raf)
      apiRef.current = null
      resizeObserver?.disconnect()
      window.removeEventListener('resize', resize)
      if (renderer) {
        renderer.domElement.removeEventListener('pointerdown', onPointerDown)
        renderer.domElement.removeEventListener('pointermove', onPointerMove)
        renderer.domElement.removeEventListener('pointerup', onPointerUp)
        renderer.domElement.removeEventListener('pointercancel', onPointerUp)
        renderer.dispose()
        if (renderer.domElement.parentElement === mount) {
          mount.removeChild(renderer.domElement)
        }
      }
    }
  }, [])

  useEffect(() => {
    apiRef.current?.setInteractive(enabled)
    // Al pasar a tu turno, forzar pinos del server (evita pista vacía tras strike rival)
    if (enabled && !localThrowingRef.current && !skipPinSyncRef.current) {
      apiRef.current?.resetPins(pinsRef.current, true)
    }
  }, [enabled])

  useEffect(() => {
    if (localThrowingRef.current || skipPinSyncRef.current) return
    if (status !== 'ready') return
    apiRef.current?.resetPins(pins, true)
  }, [syncKey, status])

  useEffect(() => {
    if (!remoteThrow) return
    if (remoteThrow.playerId === localPlayerId) return
    if (status !== 'ready') return
    // Solo parámetros de lanzamiento: el resultado (knocked) no debe reiniciar el replay.
    const sig = `${remoteThrow.playerId}|${remoteThrow.releasePosition}|${remoteThrow.releaseVelocity}|${remoteThrow.releaseAngle}`
    if (sig === remoteSigRef.current) return
    remoteSigRef.current = sig
    apiRef.current?.replay(remoteThrow)
  }, [remoteThrow, localPlayerId, status])

  return (
    <div className="bowl-lane-3d" ref={mountRef}>
      {status === 'loading' && (
        <div className="bowl-lane-status" aria-live="polite">
          Cargando pista 3D…
          <small>Físicas WASM + modelos</small>
        </div>
      )}
      {status === 'error' && (
        <div className="bowl-lane-status is-error" role="alert">
          No se pudo cargar la pista.
          {errorMsg ? <small>{errorMsg}</small> : null}
        </div>
      )}
    </div>
  )
}
