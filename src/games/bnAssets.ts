/** Sprites de flota (public/bn/fleet) + FX del sheet */

const F = '/bn/fleet'
/** Cache-bust al regenerar sprites */
const V = '?v=12'

export type FleetShipId = 's2' | 's3a' | 's3b' | 's4'

export type FleetShipSprites = {
  length: number
  intact: string
  fire: string[]
  sunk: string
  /**
   * Sprites de incendio a tamaño completo indexados por bitmask de segmentos tocados.
   * bit0 = segmento 0 (popa), bit1 = medio, bit2 = proa, etc.
   * El estado hundido (todos los bits) usa `sunk`, no esta tabla.
   */
  fireByMask?: Record<number, string>
}

export const FLEET: Record<FleetShipId, FleetShipSprites> = {
  s2: {
    length: 2,
    intact: `${F}/s2_intact.png${V}`,
    fire: [`${F}/s2_fire_0.png${V}`, `${F}/s2_fire_1.png${V}`],
    fireByMask: {
      1: `${F}/s2_fire_full_0.png${V}`,
      2: `${F}/s2_fire_full_1.png${V}`,
    },
    sunk: `${F}/s2_sunk.png${V}`,
  },
  s3a: {
    length: 3,
    intact: `${F}/s3a_intact.png${V}`,
    fire: [`${F}/s3a_fire_0.png${V}`, `${F}/s3a_fire_1.png${V}`, `${F}/s3a_fire_2.png${V}`],
    fireByMask: {
      1: `${F}/s3a_fire_mask_1.png${V}`, // incendio1 (popa)
      2: `${F}/s3a_fire_mask_2.png${V}`, // incendio2 (medio)
      3: `${F}/s3a_fire_mask_3.png${V}`, // 1y2
      4: `${F}/s3a_fire_mask_4.png${V}`, // incendio3 (proa)
      5: `${F}/s3a_fire_mask_5.png${V}`, // 1y3
      6: `${F}/s3a_fire_mask_6.png${V}`, // 2y3
    },
    sunk: `${F}/s3a_sunk.png${V}`,
  },
  s3b: {
    length: 3,
    intact: `${F}/s3b_intact.png${V}`,
    fire: [`${F}/s3b_fire_0.png${V}`, `${F}/s3b_fire_1.png${V}`, `${F}/s3b_fire_2.png${V}`],
    sunk: `${F}/s3b_sunk.png${V}`,
  },
  s4: {
    length: 4,
    intact: `${F}/s4_intact.png${V}`,
    fire: [
      `${F}/s4_fire_0.png${V}`,
      `${F}/s4_fire_1.png${V}`,
      `${F}/s4_fire_2.png${V}`,
      `${F}/s4_fire_3.png${V}`,
    ],
    sunk: `${F}/s4_sunk.png${V}`,
  },
}

const FX = '/bn/fx'
const FXV = '?v=1'

export const BN = {
  /** Impacto en agua (fallo) */
  splash: `${FX}/miss.png${FXV}`,
  /** Explosión en casilla de barco (tocado, aún no hundido) */
  explosion: `${FX}/hit.png${FXV}`,
  labelTocado: '/bn/sheet/label_tocado.png',
  labelAgua: '/bn/sheet/label_agua.png',
  labelHundido: '/bn/sheet/label_hundido.png',
  ships: {
    s2: FLEET.s2.intact,
    s3a: FLEET.s3a.intact,
    s3b: FLEET.s3b.intact,
    s4: FLEET.s4.intact,
  } as Record<string, string>,
}

export function fleetEntry(shipId: string, length: number) {
  if (shipId in FLEET) return FLEET[shipId as FleetShipId]
  if (length <= 2) return FLEET.s2
  if (length === 3) return FLEET.s3a
  return FLEET.s4
}

export function shipSprite(shipId: string, length: number): string {
  return fleetEntry(shipId, length).intact
}

export function shipSunkSprite(shipId: string, length: number): string {
  return fleetEntry(shipId, length).sunk
}

export function shipFireSprite(shipId: string, length: number, segmentIndex: number): string {
  const fire = fleetEntry(shipId, length).fire
  return fire[Math.min(Math.max(segmentIndex, 0), fire.length - 1)] ?? fire[0]
}

/** Sprite de incendio según bitmask de segmentos tocados (si el barco lo tiene). */
export function shipFireByMaskSprite(
  shipId: string,
  length: number,
  hitMask: number,
): string | null {
  const map = fleetEntry(shipId, length).fireByMask
  if (!map) return null
  return map[hitMask] ?? null
}

export function hasFireByMaskSprites(shipId: string, length: number): boolean {
  return Boolean(fleetEntry(shipId, length).fireByMask)
}
