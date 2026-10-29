import * as THREE from 'three'
import { BALL_LINE, BALL_RADIUS, PIN_CG, PIN_HEIGHT, TRACK_START_Z } from './bowlPhysics'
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

/**
 * Pino con silueta de torno (perfil tipo reglamento) + barniz + franjas.
 * Origen en el CG para alinear con Ammo (base en -PIN_CG).
 */
function makePinProto(_pinDiffuse: THREE.Texture | null): THREE.Object3D {
  const g = new THREE.Group()

  // Perfil (radio, altura 0→1). Proporciones cercanas a un pino USBC.
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.02, 0.008),
    new THREE.Vector2(0.028, 0.035),
    new THREE.Vector2(0.042, 0.09),
    new THREE.Vector2(0.058, 0.16),
    new THREE.Vector2(0.066, 0.23), // vientre
    new THREE.Vector2(0.062, 0.3),
    new THREE.Vector2(0.05, 0.38),
    new THREE.Vector2(0.036, 0.48),
    new THREE.Vector2(0.026, 0.58), // cuello
    new THREE.Vector2(0.022, 0.66),
    new THREE.Vector2(0.024, 0.72),
    new THREE.Vector2(0.032, 0.8), // cabeza
    new THREE.Vector2(0.034, 0.86),
    new THREE.Vector2(0.028, 0.93),
    new THREE.Vector2(0.012, 0.985),
    new THREE.Vector2(0.0, 1.0),
  ]

  const bodyGeo = new THREE.LatheGeometry(profile, 48)
  bodyGeo.scale(1, PIN_HEIGHT, 1)
  bodyGeo.translate(0, -PIN_CG, 0)
  bodyGeo.computeVertexNormals()

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xfffaf5,
    roughness: 0.22,
    metalness: 0.02,
    clearcoat: 0.85,
    clearcoatRoughness: 0.18,
  })
  const body = new THREE.Mesh(bodyGeo, bodyMat)
  body.castShadow = true
  body.receiveShadow = true
  g.add(body)

  // Dos franjas coral en el cuello (estilo boliche clásico)
  const bandMat = new THREE.MeshPhysicalMaterial({
    color: 0xe11d48,
    roughness: 0.35,
    metalness: 0.05,
    clearcoat: 0.4,
    clearcoatRoughness: 0.3,
  })
  const addBand = (yNorm: number, radius: number, tube = 0.0045) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, tube, 10, 40),
      bandMat,
    )
    ring.rotation.x = Math.PI / 2
    ring.position.y = -PIN_CG + yNorm * PIN_HEIGHT
    ring.castShadow = true
    g.add(ring)
  }
  addBand(0.62, 0.0255)
  addBand(0.68, 0.024)

  return g
}

/**
 * Bola azul brillante con 3 ollitos (2 dedos + pulgar), orientados hacia
 * la cámara/jugador para que se lean al apuntar.
 */
function makeBallProto(): THREE.Object3D {
  const g = new THREE.Group()
  const R = BALL_RADIUS
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0x1d4ed8,
    roughness: 0.18,
    metalness: 0.22,
    clearcoat: 1,
    clearcoatRoughness: 0.1,
  })
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 36), mat)
  sphere.castShadow = true
  g.add(sphere)

  const holeMat = new THREE.MeshStandardMaterial({
    color: 0x020617,
    roughness: 0.95,
    metalness: 0,
  })
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.55,
    metalness: 0.1,
  })

  // Direcciones unitarias: triángulo clásico de agarre (cara +Y/+Z hacia el jugador)
  const dirs = [
    new THREE.Vector3(0.28, 0.78, 0.55).normalize(), // dedo
    new THREE.Vector3(-0.28, 0.78, 0.55).normalize(), // dedo
    new THREE.Vector3(0.0, 0.42, 0.9).normalize(), // pulgar
  ]
  const holeR = R * 0.09
  const depth = R * 0.62
  const holeGeo = new THREE.CylinderGeometry(holeR * 0.92, holeR, depth, 18)
  const yUp = new THREE.Vector3(0, 1, 0)
  const zUp = new THREE.Vector3(0, 0, 1)

  for (const dir of dirs) {
    const hole = new THREE.Mesh(holeGeo, holeMat)
    // Centro del cilindro un poco dentro de la esfera
    hole.position.copy(dir).multiplyScalar(R - depth * 0.38)
    hole.quaternion.setFromUnitVectors(yUp, dir)
    hole.castShadow = true
    g.add(hole)

    // Borde del ollito (lectura clara desde lejos)
    const rim = new THREE.Mesh(new THREE.TorusGeometry(holeR * 1.02, holeR * 0.09, 8, 22), rimMat)
    rim.position.copy(dir).multiplyScalar(R * 0.985)
    rim.quaternion.setFromUnitVectors(zUp, dir)
    g.add(rim)
  }

  return g
}

export async function loadSimProtos(): Promise<SimProtos> {
  const loader = new THREE.TextureLoader()
  const textures = {
    floor: loadTexture(loader, 'sim/textures/floor.jpg', 1, 1),
    wood: loadTexture(loader, 'sim/textures/wood.jpg', 1, 1),
    wall: loadTexture(loader, 'sim/textures/wall10.jpg', 1, 1),
    ceiling: loadTexture(loader, 'sim/textures/ceiling.jpg', 1, 1),
    panel: loadTexture(loader, 'sim/textures/109.jpg', 1, 1),
    pinDiffuse: null as THREE.Texture | null,
  }

  return {
    pinProto: makePinProto(null),
    ballProto: makeBallProto(),
    textures,
  }
}

/**
 * Pista visual continua (planos, no cajas) alineada con la física Ammo.
 */
export function buildSimLaneVisuals(textures: SimProtos['textures']): THREE.Group {
  const group = new THREE.Group()
  const y = 0.152
  const laneW = 1.06
  const gutterW = 0.2
  const z0 = -1.7
  const z1 = TRACK_START_Z + 0.15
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
  approach.position.set(0, y - 0.01, TRACK_START_Z + 0.75)
  group.add(approach)

  // ——— Línea de falta (BALL_LINE) ———
  const foul = new THREE.Mesh(
    new THREE.PlaneGeometry(laneW, 0.028),
    new THREE.MeshBasicMaterial({ color: 0xf8fafc }),
  )
  foul.rotation.x = -Math.PI / 2
  foul.position.set(0, y + 0.002, BALL_LINE + 0.02)
  group.add(foul)

  // ——— Flechas de profundidad ———
  const arrowMat = new THREE.MeshBasicMaterial({ color: 0x475569, transparent: true, opacity: 0.5 })
  for (let i = 0; i < 6; i++) {
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.1, 3), arrowMat)
    arrow.rotation.x = -Math.PI / 2
    arrow.position.set(0, y + 0.003, BALL_LINE - 0.55 - i * 0.45)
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
