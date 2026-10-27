/** Proporción del área de juego (ventana menos la barra superior). */
export function getPlayViewAspect(): number {
  const vv = window.visualViewport
  const w = Math.max(320, vv?.width ?? window.innerWidth)
  const hRaw = Math.max(200, vv?.height ?? window.innerHeight)
  const portrait = hRaw >= w
  const narrow = Math.min(w, hRaw) <= 900
  // En landscape móvil: toolbar de una sola fila (~48–56px)
  const toolbar = portrait && narrow ? 96 : narrow ? 52 : 56
  const h = Math.max(180, hRaw - toolbar)
  const aspect = w / h
  // Permitir portrait real (~0.45–0.6); antes el mínimo 0.85 generaba lienzos “casi cuadrados”
  // o, con otros clamps, franjas apaisadas con mucho vacío arriba/abajo.
  return Math.min(3.2, Math.max(0.45, aspect))
}
