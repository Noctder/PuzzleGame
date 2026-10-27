const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MAX_INPUT_BYTES = 15 * 1024 * 1024
const MAX_EDGE = 1280
const JPEG_QUALITY = 0.82
const MAX_OUTPUT_BYTES = 2 * 1024 * 1024

export async function prepareImage(file: File): Promise<Blob> {
  if (!ALLOWED.has(file.type)) {
    throw new Error('Usa una imagen JPG, PNG o WebP.')
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('La imagen es demasiado grande (máx. 15 MB).')
  }

  const { image, revoke } = await loadImageElement(file)
  try {
    let blob = await renderJpeg(image, MAX_EDGE, JPEG_QUALITY)
    if (blob.size > MAX_OUTPUT_BYTES) {
      blob = await renderJpeg(image, 1024, 0.72)
    }
    if (blob.size > MAX_OUTPUT_BYTES) {
      throw new Error('No se pudo comprimir la imagen lo suficiente. Prueba otra foto.')
    }
    return blob
  } finally {
    revoke()
  }
}

async function loadImageElement(file: File): Promise<{ image: HTMLImageElement; revoke: () => void }> {
  const url = URL.createObjectURL(file)
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('No se pudo leer la imagen.'))
    img.src = url
  })
  return {
    image,
    revoke: () => URL.revokeObjectURL(url),
  }
}

/** Recorte centrado a cuadrado + escala (tablero/piezas cuadrados). */
function squareFit(w: number, h: number, maxEdge: number) {
  const side = Math.min(w, h)
  const size = Math.max(1, Math.round(Math.min(side, maxEdge)))
  return {
    sx: Math.floor((w - side) / 2),
    sy: Math.floor((h - side) / 2),
    sw: side,
    sh: side,
    size,
  }
}

async function renderJpeg(
  source: HTMLImageElement,
  maxEdge: number,
  quality: number,
): Promise<Blob> {
  const { sx, sy, sw, sh, size } = squareFit(
    source.naturalWidth,
    source.naturalHeight,
    maxEdge,
  )
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No se pudo procesar la imagen.')
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, size, size)

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('No se pudo comprimir la imagen.'))
        else resolve(blob)
      },
      'image/jpeg',
      quality,
    )
  })
}

export type UploadedImage = {
  id: string
  url: string
  width: number
  height: number
}

export async function uploadPreparedImage(
  blob: Blob,
  size: { width: number; height: number },
): Promise<UploadedImage> {
  const res = await fetch('/api/images', {
    method: 'POST',
    headers: { 'Content-Type': 'image/jpeg' },
    body: blob,
  })
  if (!res.ok) {
    let message = 'No se pudo subir la imagen al servidor.'
    try {
      const data = (await res.json()) as { error?: string }
      if (data.error) message = data.error
    } catch {
      // ignore
    }
    throw new Error(message)
  }
  const data = (await res.json()) as { id: string; url: string }
  if (!data?.id || !data?.url) {
    throw new Error('Respuesta inválida del servidor al subir la imagen.')
  }
  return { ...data, width: size.width, height: size.height }
}

async function measureBlob(blob: Blob): Promise<{ width: number; height: number }> {
  const url = URL.createObjectURL(blob)
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error('No se pudo medir la imagen.'))
      img.src = url
    })
    return { width: image.naturalWidth, height: image.naturalHeight }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function prepareAndUpload(file: File): Promise<UploadedImage> {
  const blob = await prepareImage(file)
  const size = await measureBlob(blob)
  return uploadPreparedImage(blob, size)
}

export async function measureImageUrl(url: string): Promise<{ width: number; height: number }> {
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('No se pudo medir la imagen.'))
    img.src = url
  })
  return { width: image.naturalWidth, height: image.naturalHeight }
}
