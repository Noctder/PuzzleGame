import { useEffect, useId, useRef, useState } from 'react'
import { PRELOADED_IMAGES } from '../data/images'

export type SelectedPuzzleImage =
  | { kind: 'preloaded'; id: string; url: string; title: string }
  | { kind: 'custom'; file: File; previewUrl: string }

type Props = {
  value: SelectedPuzzleImage
  onChange: (next: SelectedPuzzleImage) => void
  compact?: boolean
}

export function ImagePicker({ value, onChange, compact = false }: Props) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [localError, setLocalError] = useState<string | null>(null)
  const previewRef = useRef<string | null>(value.kind === 'custom' ? value.previewUrl : null)

  useEffect(() => {
    previewRef.current = value.kind === 'custom' ? value.previewUrl : null
  }, [value])

  useEffect(() => {
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    }
  }, [])

  function selectPreloaded(id: string) {
    const img = PRELOADED_IMAGES.find((i) => i.id === id) ?? PRELOADED_IMAGES[0]
    if (value.kind === 'custom') URL.revokeObjectURL(value.previewUrl)
    setLocalError(null)
    onChange({ kind: 'preloaded', id: img.id, url: img.url, title: img.title })
  }

  function onFile(file: File | undefined) {
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setLocalError('Usa una imagen JPG, PNG o WebP.')
      return
    }
    if (file.size > 15 * 1024 * 1024) {
      setLocalError('La imagen es demasiado grande (máx. 15 MB).')
      return
    }
    if (value.kind === 'custom') URL.revokeObjectURL(value.previewUrl)
    setLocalError(null)
    onChange({
      kind: 'custom',
      file,
      previewUrl: URL.createObjectURL(file),
    })
  }

  const isCustom = value.kind === 'custom'

  return (
    <div className={`image-picker ${compact ? 'compact' : ''}`}>
      <div className="image-grid with-upload">
        {PRELOADED_IMAGES.map((img) => (
          <button
            key={img.id}
            type="button"
            className={`image-option ${
              value.kind === 'preloaded' && value.id === img.id ? 'selected' : ''
            }`}
            onClick={() => selectPreloaded(img.id)}
          >
            <span className="image-option-media">
              <img src={img.thumb} alt="" />
            </span>
            <span className="image-option-label">{img.title}</span>
          </button>
        ))}

        <div className="upload-cell">
          <button
            type="button"
            className={`image-option upload-option ${isCustom ? 'selected' : ''}`}
            onClick={() => inputRef.current?.click()}
          >
            <span className="image-option-media">
              {isCustom ? (
                <img src={value.previewUrl} alt="" />
              ) : (
                <span className="upload-placeholder">
                  <strong>+</strong>
                  <small>JPG · PNG · WebP</small>
                </span>
              )}
            </span>
            <span className="image-option-label">{isCustom ? 'Tu foto' : 'Subir foto'}</span>
          </button>

          <div className={`change-photo-slot ${isCustom ? 'is-visible' : ''}`}>
            <button
              type="button"
              className="ghost change-photo"
              disabled={!isCustom}
              tabIndex={isCustom ? 0 : -1}
              aria-hidden={!isCustom}
              onClick={(e) => {
                e.stopPropagation()
                inputRef.current?.click()
              }}
            >
              Cambiar foto…
            </button>
          </div>
        </div>
      </div>

      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(e) => {
          onFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />

      {localError && <p className="error">{localError}</p>}
    </div>
  )
}

export function defaultPreloadedSelection(): SelectedPuzzleImage {
  const img = PRELOADED_IMAGES[0]
  return { kind: 'preloaded', id: img.id, url: img.url, title: img.title }
}

export async function resolveSelectedImage(
  selection: SelectedPuzzleImage,
): Promise<{ imageId: string; imageUrl: string; imageAspect: number }> {
  if (selection.kind === 'preloaded') {
    const { measureImageUrl } = await import('../utils/prepareImage')
    const size = await measureImageUrl(selection.url)
    return {
      imageId: selection.id,
      imageUrl: selection.url,
      imageAspect: size.width / size.height,
    }
  }
  const { prepareAndUpload } = await import('../utils/prepareImage')
  const uploaded = await prepareAndUpload(selection.file)
  return {
    imageId: uploaded.id,
    imageUrl: uploaded.url,
    imageAspect: uploaded.width / uploaded.height,
  }
}
