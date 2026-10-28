type AmmoModule = any

let ammoPromise: Promise<AmmoModule> | null = null

function bowlingUrl(file: string): string {
  const base = import.meta.env.BASE_URL || './'
  return new URL(`${base}bowling/${file}`, window.location.href).href
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = window.setTimeout(() => reject(new Error(`${label} (timeout ${ms}ms)`)), ms)
    promise.then(
      (v) => {
        window.clearTimeout(t)
        resolve(v)
      },
      (err) => {
        window.clearTimeout(t)
        reject(err)
      },
    )
  })
}

/** Carga Ammo WASM (Bullet) y lo deja en window.Ammo. */
export function loadAmmo(): Promise<AmmoModule> {
  if (ammoPromise) return ammoPromise

  ammoPromise = (async () => {
    const w = window as Window & { Ammo?: any }

    // Ya inicializado (tras Ammo() window.Ammo pasa a ser el módulo)
    if (w.Ammo && typeof w.Ammo !== 'function' && w.Ammo.btDiscreteDynamicsWorld) {
      return w.Ammo
    }

    await new Promise<void>((resolve, reject) => {
      if (typeof w.Ammo === 'function') {
        resolve()
        return
      }
      const existing = document.querySelector<HTMLScriptElement>('script[data-bowling-ammo]')
      if (existing) {
        existing.addEventListener('load', () => resolve())
        existing.addEventListener('error', () => reject(new Error('Fallo al cargar ammo.wasm.js')))
        // Si ya cargó antes de enganchar el listener
        if (typeof w.Ammo === 'function') resolve()
        return
      }
      const script = document.createElement('script')
      script.src = bowlingUrl('ammo.wasm.js')
      script.async = true
      script.dataset.bowlingAmmo = '1'
      script.onload = () => resolve()
      script.onerror = () => reject(new Error(`Fallo al cargar ammo.wasm.js (${script.src})`))
      document.head.appendChild(script)
    })

    if (typeof w.Ammo !== 'function') {
      throw new Error('Ammo WASM no expuesto en window')
    }

    // Esta build retorna Ammo.ready (Promise real) y carga ammo.wasm.wasm
    const lib = await withTimeout(
      Promise.resolve(
        w.Ammo({
          locateFile: (path: string) => bowlingUrl(path),
        }),
      ),
      20000,
      'Inicializando físicas Ammo',
    )

    w.Ammo = lib
    if (!lib?.btDiscreteDynamicsWorld) {
      throw new Error('Ammo WASM sin clases Bullet')
    }
    return lib
  })().catch((err) => {
    ammoPromise = null
    throw err
  })

  return ammoPromise
}

export function bowlingAssetUrl(file: string): string {
  return bowlingUrl(file)
}
