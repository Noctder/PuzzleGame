/**
 * Proporción del área de juego (ventana menos la barra superior).
 * El rompecabezas compartido es siempre apaisado (≥1.35): en móvil vertical
 * reportamos el piso landscape para no romper la vista del compañero en PC.
 */
export function getPlayViewAspect(): number {
  const w = Math.max(320, window.innerWidth)
  const hRaw = Math.max(200, window.innerHeight)
  const portrait = hRaw >= w
  const narrow = Math.min(w, hRaw) <= 900
  // En landscape móvil: toolbar de una sola fila (~48–56px)
  const toolbar = portrait && narrow ? 96 : narrow ? 52 : 56
  const h = Math.max(180, hRaw - toolbar)
  const aspect = w / h
  return Math.min(3.2, Math.max(1.35, aspect))
}
