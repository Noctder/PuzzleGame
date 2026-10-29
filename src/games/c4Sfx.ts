/** SFX sintéticos de Conecta 4 (sin assets externos). */

let ctx: AudioContext | null = null

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  if (!ctx) ctx = new AC()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

function tone(
  audio: AudioContext,
  freq: number,
  start: number,
  dur: number,
  type: OscillatorType,
  gainPeak: number,
) {
  const osc = audio.createOscillator()
  const g = audio.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, start)
  g.gain.setValueAtTime(0.0001, start)
  g.gain.exponentialRampToValueAtTime(gainPeak, start + 0.02)
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur)
  osc.connect(g)
  g.connect(audio.destination)
  osc.start(start)
  osc.stop(start + dur + 0.02)
}

/** Llama en el primer toque para desbloquear audio en móvil. */
export function unlockC4Audio() {
  getCtx()
}

/** Caída suave de ficha. */
export function playC4Drop() {
  const audio = getCtx()
  if (!audio) return
  const t = audio.currentTime
  tone(audio, 220, t, 0.12, 'triangle', 0.09)
  tone(audio, 140, t + 0.04, 0.1, 'sine', 0.06)
}

/** Conectar 4: más fuerte y alegre. */
export function playC4Win() {
  const audio = getCtx()
  if (!audio) return
  const t = audio.currentTime
  tone(audio, 523.25, t, 0.18, 'triangle', 0.16)
  tone(audio, 659.25, t + 0.08, 0.2, 'triangle', 0.15)
  tone(audio, 783.99, t + 0.16, 0.28, 'sine', 0.14)
  tone(audio, 1046.5, t + 0.28, 0.35, 'sine', 0.1)
}
