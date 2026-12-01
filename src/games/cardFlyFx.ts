/** Cola compartida: carta volando + revelado con brillo (Empaquetados / Epidemia). */

export type CardFlyBox = { x: number; y: number; w: number; h: number }

export type CardFlyFx = {
  id: string
  src: string
  from: CardFlyBox
  to: CardFlyBox
  ms: number
}

export type CardRevealFx = {
  id: string
  src: string
  title?: string
  actor?: string
}

export type CardFlyTarget = Element | null | (() => Element | null)

export const CARD_REVEAL_MS = 1800

export function resolveFlyEl(target: CardFlyTarget): Element | null {
  return typeof target === 'function' ? target() : target
}

function rectCenter(el: Element | null): CardFlyBox {
  if (!el) return { x: 0, y: 0, w: 72, h: 100 }
  const r = el.getBoundingClientRect()
  if (r.width < 2 && r.height < 2) return { x: 0, y: 0, w: 72, h: 100 }
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }
}

function cardSize(sizeEl: Element | null, fallbackH = 110): { w: number; h: number } {
  if (!sizeEl) return { w: fallbackH * (5 / 7), h: fallbackH }
  const preferred =
    sizeEl.querySelector?.('img, .epi-user-card-art, .epi-card-art, .emp-card') ?? null
  const r = (preferred ?? sizeEl).getBoundingClientRect()
  if (r.width >= 18 && r.height >= 24) {
    if (r.width / r.height > 1.15) {
      const h = Math.max(r.height, 36)
      return { w: h * (5 / 7), h }
    }
    if (r.height / r.width < 1.15) {
      const w = r.width
      return { w, h: w * (7 / 5) }
    }
    return { w: r.width, h: r.height }
  }
  return { w: fallbackH * (5 / 7), h: fallbackH }
}

export function cardFlyBetween(fromEl: Element | null, toEl: Element | null) {
  const from = rectCenter(fromEl)
  const to = rectCenter(toEl)
  const fromSize = cardSize(fromEl, 120)
  const toSize = cardSize(toEl, 52)
  const fallbackX = typeof window !== 'undefined' ? window.innerWidth / 2 : 200
  const fallbackY = typeof window !== 'undefined' ? window.innerHeight * 0.4 : 200
  const fromSafe =
    from.x < 8 && from.y < 8
      ? { x: fallbackX, y: fallbackY, w: fromSize.w, h: fromSize.h }
      : { x: from.x, y: from.y, w: fromSize.w, h: fromSize.h }
  const toSafe =
    to.x < 8 && to.y < 8
      ? { x: fallbackX, y: fallbackY * 0.95, w: toSize.w, h: toSize.h }
      : { x: to.x, y: to.y, w: toSize.w, h: toSize.h }
  return { from: fromSafe, to: toSafe }
}

export type CardFlyQueueApi = {
  enqueueReveal: (src: string, opts?: { ms?: number; title?: string; actor?: string }) => void
  launchFly: (
    src: string,
    fromEl: CardFlyTarget,
    toEl: CardFlyTarget,
    ms: number,
    onDone?: () => void,
  ) => void
  revealThenFly: (
    src: string,
    fromEl: CardFlyTarget,
    toEl: CardFlyTarget,
    ms: number,
    onDone?: () => void,
    revealOpts?: { title?: string; actor?: string; ms?: number },
  ) => void
  clearAll: () => void
  /** Llamar en el render: aplica el siguiente job si la cola no está ocupada. */
  kick: () => void
}

/** Estado mutable de la cola (usar con useRef + setState de fly/reveal). */
export function createCardFlyQueue(opts: {
  setFly: (fx: CardFlyFx | null) => void
  setReveal: (fx: CardRevealFx | null) => void
  onBeforeReveal?: () => void
}): CardFlyQueueApi & {
  flyBusy: { current: boolean }
  flyQueue: { current: Array<() => void> }
  flyTimers: { current: number[] }
} {
  const flyBusy = { current: false }
  const flyQueue: { current: Array<() => void> } = { current: [] }
  const flyTimers: { current: number[] } = { current: [] }

  function clearTimers() {
    for (const t of flyTimers.current) globalThis.clearTimeout(t)
    flyTimers.current = []
  }

  function runNext() {
    if (flyBusy.current) return
    const next = flyQueue.current.shift()
    if (!next) return
    flyBusy.current = true
    try {
      next()
    } catch (err) {
      console.error('[cardFlyFx] task', err)
      flyBusy.current = false
      runNext()
    }
  }

  function enqueueReveal(src: string, revealOpts?: { ms?: number; title?: string; actor?: string }) {
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const ms = reduceMotion ? 450 : (revealOpts?.ms ?? CARD_REVEAL_MS)
    flyQueue.current.push(() => {
      let finished = false
      const done = () => {
        if (finished) return
        finished = true
        opts.setReveal(null)
        flyBusy.current = false
        runNext()
      }
      try {
        opts.onBeforeReveal?.()
        const id = `card-reveal-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
        opts.setReveal({
          id,
          src,
          ...(revealOpts?.title ? { title: revealOpts.title } : {}),
          ...(revealOpts?.actor ? { actor: revealOpts.actor } : {}),
        })
        flyTimers.current.push(globalThis.setTimeout(done, ms))
        flyTimers.current.push(globalThis.setTimeout(done, ms + 900))
      } catch (err) {
        console.error('[cardFlyFx] reveal', err)
        done()
      }
    })
    runNext()
  }

  function launchFly(
    src: string,
    fromEl: CardFlyTarget,
    toEl: CardFlyTarget,
    ms: number,
    onDone?: () => void,
  ) {
    flyQueue.current.push(() => {
      let finished = false
      const done = () => {
        if (finished) return
        finished = true
        opts.setFly(null)
        try {
          onDone?.()
        } finally {
          flyBusy.current = false
          runNext()
        }
      }
      try {
        const from = resolveFlyEl(fromEl)
        const to = resolveFlyEl(toEl)
        const path = cardFlyBetween(from, to)
        const id = `card-fly-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
        opts.setFly({ id, src, ...path, ms })
        flyTimers.current.push(globalThis.setTimeout(done, ms + 40))
        flyTimers.current.push(globalThis.setTimeout(done, ms + 900))
      } catch (err) {
        console.error('[cardFlyFx] fly', err)
        done()
      }
    })
    runNext()
  }

  function revealThenFly(
    src: string,
    fromEl: CardFlyTarget,
    toEl: CardFlyTarget,
    ms: number,
    onDone?: () => void,
    revealOpts?: { title?: string; actor?: string; ms?: number },
  ) {
    enqueueReveal(src, revealOpts)
    launchFly(src, fromEl, toEl, ms, onDone)
  }

  function clearAll() {
    clearTimers()
    flyQueue.current = []
    flyBusy.current = false
    opts.setFly(null)
    opts.setReveal(null)
  }

  return {
    enqueueReveal,
    launchFly,
    revealThenFly,
    clearAll,
    kick: runNext,
    flyBusy,
    flyQueue,
    flyTimers,
  }
}
