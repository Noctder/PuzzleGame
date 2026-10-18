import { useEffect, useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { DIFFICULTIES, type DifficultyId } from '../data/images'
import { getPlayViewAspect } from '../utils/view'
import {
  defaultPreloadedSelection,
  ImagePicker,
  resolveSelectedImage,
  type SelectedPuzzleImage,
} from './ImagePicker'

type Props = {
  roomId: string
  onRestart: () => void
  onChangePuzzle: (payload: {
    imageId: string
    imageUrl: string
    imageAspect: number
    viewAspect: number
    cols: number
    rows: number
  }) => void
  onLeave: () => void
  changeRequestId?: number
}

export function RoomMenu({
  roomId,
  onRestart,
  onChangePuzzle,
  onLeave,
  changeRequestId = 0,
}: Props) {
  const titleId = useId()
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<'main' | 'change'>('main')
  const [selection, setSelection] = useState<SelectedPuzzleImage>(() => defaultPreloadedSelection())
  const [difficulty, setDifficulty] = useState<DifficultyId>('easy')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!changeRequestId) return
    setView('change')
    setOpen(true)
  }, [changeRequestId])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  function close() {
    setOpen(false)
    setView('main')
    setBusy(false)
    setError(null)
  }

  async function applyChange() {
    setBusy(true)
    setError(null)
    try {
      const diff = DIFFICULTIES.find((d) => d.id === difficulty) ?? DIFFICULTIES[0]
      const resolved = await resolveSelectedImage(selection)
      onChangePuzzle({
        imageId: resolved.imageId,
        imageUrl: resolved.imageUrl,
        imageAspect: resolved.imageAspect,
        viewAspect: getPlayViewAspect(),
        cols: diff.cols,
        rows: diff.rows,
      })
      close()
    } catch (err) {
      setBusy(false)
      setError(err instanceof Error ? err.message : 'No se pudo preparar la imagen.')
    }
  }

  const modal =
    open &&
    createPortal(
      <div className="menu-modal-root" role="presentation">
        <button type="button" className="menu-modal-backdrop" aria-label="Cerrar menú" onClick={close} />
        <div className="menu-modal" role="dialog" aria-modal="true" aria-labelledby={titleId}>
          {view === 'main' ? (
            <>
              <header className="menu-modal-header">
                <div>
                  <p className="menu-modal-kicker">Sala {roomId}</p>
                  <h2 id={titleId}>Opciones</h2>
                </div>
                <button type="button" className="menu-modal-close" onClick={close} aria-label="Cerrar">
                  ×
                </button>
              </header>

              <div className="menu-modal-list">
                <button
                  type="button"
                  className="menu-item"
                  onClick={() => {
                    onRestart()
                    close()
                  }}
                >
                  <span className="menu-item-title">Reiniciar rompecabezas</span>
                  <span className="menu-item-desc">Misma imagen, piezas mezcladas de nuevo</span>
                </button>
                <button type="button" className="menu-item" onClick={() => setView('change')}>
                  <span className="menu-item-title">Nuevo rompecabezas</span>
                  <span className="menu-item-desc">Cambiar imagen y dificultad</span>
                </button>
                <button
                  type="button"
                  className="menu-item danger"
                  onClick={() => {
                    close()
                    onLeave()
                  }}
                >
                  <span className="menu-item-title">Salir de la sala</span>
                  <span className="menu-item-desc">Volver al lobby</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <header className="menu-modal-header">
                <div>
                  <p className="menu-modal-kicker">Sala {roomId}</p>
                  <h2 id={titleId}>Nuevo rompecabezas</h2>
                </div>
                <button type="button" className="menu-modal-close" onClick={close} aria-label="Cerrar">
                  ×
                </button>
              </header>

              <div className="menu-modal-body">
                <p className="menu-section-label">Imagen</p>
                <ImagePicker value={selection} onChange={setSelection} compact />

                <p className="menu-section-label">Dificultad</p>
                <div className="menu-diff-grid">
                  {DIFFICULTIES.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      className={difficulty === d.id ? 'active' : ''}
                      onClick={() => setDifficulty(d.id)}
                    >
                      <strong>{d.label}</strong>
                      <small>
                        {d.cols}×{d.rows} · {d.pieces} piezas
                      </small>
                    </button>
                  ))}
                </div>
                {error && <p className="error">{error}</p>}
              </div>

              <footer className="menu-modal-footer">
                <button type="button" className="ghost" disabled={busy} onClick={() => setView('main')}>
                  Atrás
                </button>
                <button
                  type="button"
                  className="primary"
                  disabled={busy}
                  onClick={() => void applyChange()}
                >
                  {busy
                    ? selection.kind === 'custom'
                      ? 'Subiendo…'
                      : 'Preparando…'
                    : 'Empezar'}
                </button>
              </footer>
            </>
          )}
        </div>
      </div>,
      document.body,
    )

  return (
    <>
      <button
        type="button"
        className="room-badge room-menu-trigger"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Menú de la sala"
        onClick={() => {
          setView('main')
          setOpen(true)
        }}
      >
        <span className="hamburger" aria-hidden>
          <span />
          <span />
          <span />
        </span>
        <span className="room-code-label">Sala {roomId}</span>
      </button>
      {modal}
    </>
  )
}
