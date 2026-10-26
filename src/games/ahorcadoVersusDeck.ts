/** Mazo ilustrado solo para versus (coop sigue usando AH_WORD_BANK completo). */
export type AhVersusCard = {
  id: string
  word: string
  hint: string
  image: string
}

/**
 * Catálogo completo previsto. En versus solo se reparte lo que tenga `.jpg`
 * (las que aún no tienen arte no entran a ninguna mano).
 */
export const AH_VERSUS_DECK: AhVersusCard[] = [
  { id: 'perro', word: 'PERRO', hint: 'Animal', image: '/ah/perro.jpg' },
  { id: 'gato', word: 'GATO', hint: 'Animal', image: '/ah/gato.jpg' },
  { id: 'leon', word: 'LEON', hint: 'Animal', image: '/ah/leon.jpg' },
  { id: 'tigre', word: 'TIGRE', hint: 'Animal', image: '/ah/tigre.jpg' },
  { id: 'elefante', word: 'ELEFANTE', hint: 'Animal', image: '/ah/elefante.jpg' },
  { id: 'jirafa', word: 'JIRAFA', hint: 'Animal', image: '/ah/jirafa.jpg' },
  { id: 'delfin', word: 'DELFIN', hint: 'Animal', image: '/ah/delfin.jpg' },
  { id: 'tiburon', word: 'TIBURON', hint: 'Animal', image: '/ah/tiburon.jpg' },
  { id: 'pinguino', word: 'PINGUINO', hint: 'Animal', image: '/ah/pinguino.jpg' },
  { id: 'buho', word: 'BUHO', hint: 'Animal', image: '/ah/buho.jpg' },
  { id: 'manzana', word: 'MANZANA', hint: 'Comida', image: '/ah/manzana.jpg' },
  { id: 'platano', word: 'PLATANO', hint: 'Comida', image: '/ah/platano.jpg' },
  { id: 'fresa', word: 'FRESA', hint: 'Comida', image: '/ah/fresa.jpg' },
  { id: 'sandia', word: 'SANDIA', hint: 'Comida', image: '/ah/sandia.jpg' },
  { id: 'pizza', word: 'PIZZA', hint: 'Comida', image: '/ah/pizza.jpg' },
  { id: 'hamburguesa', word: 'HAMBURGUESA', hint: 'Comida', image: '/ah/hamburguesa.jpg' },
  { id: 'helado', word: 'HELADO', hint: 'Comida', image: '/ah/helado.jpg' },
  { id: 'cafe', word: 'CAFE', hint: 'Comida', image: '/ah/cafe.jpg' },
  { id: 'sol', word: 'SOL', hint: 'Naturaleza', image: '/ah/sol.jpg' },
  { id: 'luna', word: 'LUNA', hint: 'Naturaleza', image: '/ah/luna.jpg' },
  { id: 'estrella', word: 'ESTRELLA', hint: 'Símbolo', image: '/ah/estrella.jpg' },
  { id: 'nube', word: 'NUBE', hint: 'Naturaleza', image: '/ah/nube.jpg' },
  { id: 'arbol', word: 'ARBOL', hint: 'Naturaleza', image: '/ah/arbol.jpg' },
  { id: 'flor', word: 'FLOR', hint: 'Naturaleza', image: '/ah/flor.jpg' },
  { id: 'casa', word: 'CASA', hint: 'Lugar', image: '/ah/casa.jpg' },
  { id: 'coche', word: 'COCHE', hint: 'Objeto', image: '/ah/coche.jpg' },
  { id: 'avion', word: 'AVION', hint: 'Objeto', image: '/ah/avion.jpg' },
  { id: 'barco', word: 'BARCO', hint: 'Objeto', image: '/ah/barco.jpg' },
  { id: 'bici', word: 'BICICLETA', hint: 'Objeto', image: '/ah/bici.jpg' },
  { id: 'tren', word: 'TREN', hint: 'Objeto', image: '/ah/tren.jpg' },
  { id: 'futbol', word: 'FUTBOL', hint: 'Juego', image: '/ah/futbol.jpg' },
  { id: 'guitarra', word: 'GUITARRA', hint: 'Objeto', image: '/ah/guitarra.jpg' },
  { id: 'libro', word: 'LIBRO', hint: 'Objeto', image: '/ah/libro.jpg' },
  { id: 'reloj', word: 'RELOJ', hint: 'Objeto', image: '/ah/reloj.jpg' },
  { id: 'corazon', word: 'CORAZON', hint: 'Símbolo', image: '/ah/corazon.jpg' },
  { id: 'fuego', word: 'FUEGO', hint: 'Elemento', image: '/ah/fuego.jpg' },
]

/** Cache-bust para evitar JPG viejos / respuestas HTML cacheadas. */
const AH_IMG_V = '3'

export function ahCardImageUrl(imagePath: string): string {
  const base = imagePath.split('?')[0] ?? imagePath
  return `${base}?v=${AH_IMG_V}`
}

/**
 * Solo cartas cuyo JPG existe en disco (o, en cliente, las marcadas como listas).
 * Evita repartir rutas que Vite/Express resuelven como index.html → imagen rota.
 */
export function ahVersusDeckReady(existingFiles?: Set<string>): AhVersusCard[] {
  return AH_VERSUS_DECK.filter((c) => {
    const file = (c.image.split('?')[0] ?? '').split('/').pop() ?? ''
    if (!file.toLowerCase().endsWith('.jpg')) return false
    if (existingFiles) return existingFiles.has(file)
    // Fallback cliente: ids con arte ya agregado en public/ah
    return AH_VERSUS_JPG_IDS.has(c.id)
  }).map((c) => ({ ...c, image: ahCardImageUrl(c.image) }))
}

const AH_VERSUS_JPG_IDS = new Set([
  'perro',
  'gato',
  'leon',
  'elefante',
  'jirafa',
  'delfin',
  'buho',
  'fresa',
  'hamburguesa',
  'helado',
  'cafe',
  'luna',
  'estrella',
  'arbol',
  'flor',
  'casa',
  'coche',
  'avion',
  'barco',
  'bici',
  'futbol',
  'guitarra',
  'libro',
  'corazon',
  'fuego',
])

/** Cartas por jugador en la fase de elección versus. */
export const AH_VERSUS_HAND_SIZE = 4

export function ahDealVersusHands(
  playerIds: [string, string],
  existingFiles?: Set<string>,
): Record<string, AhVersusCard[]> {
  const pool = ahVersusDeckReady(existingFiles)
  const need = AH_VERSUS_HAND_SIZE * 2
  if (pool.length < need) {
    throw new Error(
      `Faltan cartas JPG para versus (hay ${pool.length}, se necesitan al menos ${need}).`,
    )
  }
  const shuffled = [...pool].sort(() => Math.random() - 0.5)
  const deal = shuffled.slice(0, need)
  return {
    [playerIds[0]]: deal.slice(0, AH_VERSUS_HAND_SIZE).map((c) => ({ ...c })),
    [playerIds[1]]: deal.slice(AH_VERSUS_HAND_SIZE).map((c) => ({ ...c })),
  }
}
