import * as THREE from 'three'
import { BALL_RADIUS, PIN_CG, PIN_HEIGHT } from './bowlPhysics'
import { bowlingAssetUrl } from './loadAmmo'

export type SimProtos = {
  pinProto: THREE.Object3D
  ballProto: THREE.Object3D
  textures: {
    floor: THREE.Texture
    wood: THREE.Texture
    wall: THREE.Texture
    ceiling: THREE.Texture
    panel: THREE.Texture
    pinDiffuse: THREE.Texture | null
  }
}

function texUrl(folderFile: string) {
  return bowlingAssetUrl(folderFile)
}

function loadTexture(
  loader: THREE.TextureLoader,
  path: string,
  repeatX = 1,
  repeatY = 1,
): THREE.Texture {
  const t = loader.load(texUrl(path))
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(repeatX, repeatY)
  t.anisotropy = 8
  return t
}

/** Clona textura para no compartir `repeat` entre materiales. */
function cloneTex(src: THREE.Texture, rx: number, ry: number): THREE.Texture {
  const t = src.clone()
  t.needsUpdate = true
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(rx, ry)
  return t
}

/** Pino procedural fiable (siempre visible); textura Diffuse si carga. */
function makePinProto(pinDiffuse: THREE.Texture | null): THREE.Object3D {
  const g = new THREE.Group()
  const white = new THREE.MeshStandardMaterial({
    map: pinDiffuse,
    color: pinDiffuse ? 0xffffff : 0xf1f5f9,
    roughness: 0.4,
    metalness: 0.04,
  })
  const red = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45, metalness: 0.08 })

  // Origen en CG (PIN_CG desde la base), como el rigid body
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.05, 14), white)
  foot.position.y = -PIN_CG + 0.025
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.055, 18, 14), white)
  belly.scale.set(1, 1.15, 1)
  belly.position.y = -PIN_CG + 0.12
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.048, 0.08, 14), white)
  waist.position.y = -PIN_CG + 0.2
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.034, 0.07, 12), white)
  neck.position.y = -PIN_CG + 0.275
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.033, 14, 12), white)
  head.position.y = -PIN_CG + 0.335
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.007, 8, 24), red)
  band.rotation.x = Math.PI / 2
  band.position.y = -PIN_CG + 0.195

  for (const m of [foot, belly, waist, neck, head, band]) {
    m.castShadow = true
    m.receiveShadow = true
    g.add(m)
  }
  // Escala final ≈ PIN_HEIGHT
  const box = new THREE.Box3().setFromObject(g)
  const h = box.max.y - box.min.y
  if (h > 1e-6) g.scale.setScalar(PIN_HEIGHT / h)
  return g
}

function makeBallProto(): THREE.Object3D {
  const g = new THREE.Group()
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0x1d4ed8,
    roughness: 0.22,
    metalness: 0.18,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
  })
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(BALL_RADIUS, 36, 28), mat)
  sphere.castShadow = true
  const holeMat = new THREE.MeshStandardMaterial({ color: 0x020617, roughness: 0.95 })
  const holeGeo = new THREE.CylinderGeometry(BALL_RADIUS * 0.11, BALL_RADIUS * 0.11, BALL_RADIUS * 0.5, 12)
  const mk = (x: number, z: number) => {
    const h = new THREE.Mesh(holeGeo, holeMat)
    h.position.set(x, BALL_RADIUS * 0.52, z)
    return h
  }
  g.add(sphere, mk(BALL_RADIUS * 0.2, BALL_RADIUS * 0.16), mk(BALL_RADIUS * 0.2, -BALL_RADIUS * 0.16), mk(-BALL_RADIUS * 0.16, 0))
  return g
}

export async function loadSimProtos(): Promise<SimProtos> {
  const loader = new THREE.TextureLoader()
  const textures = {
    floor: loadTexture(loader, 'sim/textures/floor.png', 1, 1),
    wood: loadTexture(loader, 'sim/textures/wood.jpg', 1, 1),
    wall: loadTexture(loader, 'sim/textures/wall10.jpg', 1, 1),
    ceiling: loadTexture(loader, 'sim/textures/ceiling.jpg', 1, 1),
    panel: loadTexture(loader, 'sim/textures/109.jpg', 1, 1),
    pinDiffuse: null as THREE.Texture | null,
  }
  try {
    textures.pinDiffuse = loadTexture(loader, 'sim/pins/Diffuse.png', 1, 1)
  } catch {
    textures.pinDiffuse = null
  }

  return {
    pinProto: makePinProto(textures.pinDiffuse),
    ballProto: makeBallProto(),
    textures,
  }
}

/**
 * Pista visual continua (planos, no cajas) alineada con la física Ammo.
 * TRACK_START_Z≈4.35, pinos cerca de z=0, bola ~z=4.2
 */
export function buildSimLaneVisuals(textures: SimProtos['textures']): THREE.Group {
  const group = new THREE.Group()
  const y = 0.152
  const laneW = 1.06
  const gutterW = 0.2
  const z0 = -1.7
  const z1 = 4.05
  const len = z1 - z0
  const midZ = (z0 + z1) / 2

  // ——— Superficie de pista (un solo plano) ———
  const floorMap = cloneTex(textures.floor, 1, 6)
  const laneMat = new THREE.MeshStandardMaterial({
    map: floorMap,
    roughness: 0.38,
    metalness: 0.02,
  })
  const lane = new THREE.Mesh(new THREE.PlaneGeometry(laneW, len, 1, 24), laneMat)
  lane.rotation.x = -Math.PI / 2
  lane.position.set(0, y, midZ)
  lane.receiveShadow = true
  group.add(lane)

  // ——— Canaletas ———
  const gutterMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.25 })
  for (const side of [-1, 1] as const) {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(gutterW, len), gutterMat)
    g.rotation.x = -Math.PI / 2
    g.position.set(side * (laneW / 2 + gutterW / 2), y - 0.025, midZ)
    g.receiveShadow = true
    group.add(g)
  }

  // ——— Bordes oscuros (sin fun.jpg → evita “ruido” de colores) ———
  const railMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.3 })
  for (const side of [-1, 1] as const) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, len), railMat)
    rail.position.set(side * (laneW / 2 + gutterW + 0.03), y + 0.02, midZ)
    group.add(rail)
  }

  // ——— Approach ———
  const approachMap = cloneTex(textures.floor, 1, 1.5)
  const approach = new THREE.Mesh(
    new THREE.PlaneGeometry(laneW + gutterW * 2 + 0.3, 1.4),
    new THREE.MeshStandardMaterial({ map: approachMap, roughness: 0.5 }),
  )
  approach.rotation.x = -Math.PI / 2
  approach.position.set(0, y - 0.01, 4.65)
  group.add(approach)

  // ——— Línea de falta (cerca de BALL_LINE ≈ 3.7) ———
  const foul = new THREE.Mesh(
    new THREE.PlaneGeometry(laneW, 0.028),
    new THREE.MeshBasicMaterial({ color: 0xf8fafc }),
  )
  foul.rotation.x = -Math.PI / 2
  foul.position.set(0, y + 0.002, 3.72)
  group.add(foul)

  // ——— Flechas de profundidad ———
  const arrowMat = new THREE.MeshBasicMaterial({ color: 0x475569, transparent: true, opacity: 0.5 })
  for (let i = 0; i < 5; i++) {
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.1, 3), arrowMat)
    arrow.rotation.x = -Math.PI / 2
    arrow.position.set(0, y + 0.003, 3.15 - i * 0.4)
    group.add(arrow)
  }

  // ——— Pin deck / foso ———
  const pit = new THREE.Mesh(
    new THREE.BoxGeometry(laneW + 0.5, 0.7, 0.85),
    new THREE.MeshStandardMaterial({ color: 0x020617, roughness: 0.9 }),
  )
  pit.position.set(0, 0.2, -1.45)
  group.add(pit)

  // ——— Panel de fondo ———
  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 1.15),
    new THREE.MeshBasicMaterial({ map: textures.panel }),
  )
  panel.position.set(0, 0.9, -1.95)
  group.add(panel)

  // ——— Paredes ———
  const wallMapL = cloneTex(textures.wall, 3, 1)
  const wallMapR = cloneTex(textures.wall, 3, 1)
  for (const side of [-1, 1] as const) {
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(len + 2.5, 2.3),
      new THREE.MeshStandardMaterial({ map: side < 0 ? wallMapL : wallMapR, roughness: 0.85 }),
    )
    wall.position.set(side * 1.45, 1.0, midZ)
    wall.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2
    group.add(wall)
  }

  // ——— Separadores madera ———
  const woodMap = cloneTex(textures.wood, 1, 2)
  const woodMat = new THREE.MeshStandardMaterial({ map: woodMap, roughness: 0.55 })
  for (const side of [-1, 1] as const) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.3, 0.22), woodMat)
    col.position.set(side * 1.25, 0.65, -1.35)
    group.add(col)
  }

  // ——— Techo suave ———
  const ceilMap = cloneTex(textures.ceiling, 4, 4)
  const ceil = new THREE.Mesh(
    new THREE.PlaneGeometry(4, len + 3),
    new THREE.MeshStandardMaterial({ map: ceilMap, color: 0xcbd5e1, roughness: 1 }),
  )
  ceil.rotation.x = Math.PI / 2
  ceil.position.set(0, 2.35, midZ)
  group.add(ceil)

  return group
}
