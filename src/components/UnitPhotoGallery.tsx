import { useEffect, useRef, useState, type TouchEvent } from 'react'
import { ChevronLeft, ChevronRight, Image as ImageIcon, Send, X } from 'lucide-react'
import type { UnitPhoto } from '../types/kodi'

interface UnitPhotoGalleryProps {
  photos: UnitPhoto[]
  unitLabel: string
  propertyName?: string
  onApply?: () => void
}

const SWIPE_THRESHOLD = 40

export function UnitPhotoGallery({
  photos,
  unitLabel,
  propertyName,
  onApply,
}: UnitPhotoGalleryProps) {
  const [index, setIndex] = useState(0)
  const [viewerOpen, setViewerOpen] = useState(false)
  const touchStartX = useRef<number | null>(null)
  const safeIndex = photos.length === 0 ? 0 : Math.min(index, photos.length - 1)
  const activePhoto = photos[safeIndex] ?? null

  function move(delta: number) {
    setIndex((current) => {
      const base = Math.min(current, Math.max(0, photos.length - 1))
      return Math.max(0, Math.min(photos.length - 1, base + delta))
    })
  }

  useEffect(() => {
    if (!viewerOpen) {
      return
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setViewerOpen(false)
      } else if (event.key === 'ArrowLeft') {
        setIndex((current) => Math.max(0, Math.min(photos.length - 1, current - 1)))
      } else if (event.key === 'ArrowRight') {
        setIndex((current) => Math.max(0, Math.min(photos.length - 1, current + 1)))
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [viewerOpen, photos.length])

  function handleTouchStart(event: TouchEvent) {
    touchStartX.current = event.touches[0]?.clientX ?? null
  }

  function handleTouchEnd(event: TouchEvent) {
    const start = touchStartX.current
    touchStartX.current = null

    if (start === null) {
      return
    }

    const end = event.changedTouches[0]?.clientX ?? start
    const delta = end - start

    if (Math.abs(delta) >= SWIPE_THRESHOLD) {
      move(delta > 0 ? -1 : 1)
    }
  }

  const altText = activePhoto
    ? `${activePhoto.roomLabel} at Unit ${unitLabel}`
    : `Unit ${unitLabel} room photos`

  return (
    <div>
      <div
        className="relative overflow-hidden rounded-md border border-border bg-background"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {activePhoto ? (
          <>
            <button
              type="button"
              onClick={() => setViewerOpen(true)}
              aria-label={`Open ${altText} in the full-screen viewer`}
              className="focus-ring block w-full"
            >
              <img
                src={activePhoto.publicUrl}
                alt={altText}
                loading="lazy"
                className="aspect-[16/10] w-full object-cover"
              />
            </button>

            <span className="pointer-events-none absolute left-sm top-sm max-w-[60%] truncate rounded-full border border-border bg-surface/95 px-sm py-xs text-caption text-text shadow-card">
              {activePhoto.roomLabel}
            </span>
            <span className="pointer-events-none absolute right-sm top-sm rounded-full bg-royal px-sm py-xs font-mono text-caption tabular-nums text-white">
              {safeIndex + 1} / {photos.length}
            </span>

            {photos.length > 1 ? (
              <>
                <button
                  type="button"
                  onClick={() => move(-1)}
                  disabled={safeIndex === 0}
                  aria-label="Previous room photo"
                  className="focus-ring absolute left-sm top-1/2 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-surface/95 text-text shadow-card hover:border-royal/60 disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => move(1)}
                  disabled={safeIndex === photos.length - 1}
                  aria-label="Next room photo"
                  className="focus-ring absolute right-sm top-1/2 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-surface/95 text-text shadow-card hover:border-royal/60 disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </button>
              </>
            ) : null}

            {activePhoto.caption ? (
              <p className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/55 to-transparent px-sm py-sm text-caption text-white">
                {activePhoto.caption}
              </p>
            ) : null}
          </>
        ) : (
          <div className="flex aspect-[16/10] w-full flex-col items-center justify-center gap-xs bg-background text-text-muted">
            <ImageIcon className="size-7" aria-hidden="true" />
            <p className="text-caption">Room photos not added yet</p>
          </div>
        )}
      </div>

      {photos.length > 1 ? (
        <div
          className="mt-sm flex gap-xs overflow-x-auto pb-xs"
          role="group"
          aria-label="Room photo thumbnails"
        >
          {photos.map((photo, photoIndex) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => setIndex(photoIndex)}
              aria-pressed={photoIndex === safeIndex}
              aria-label={`Show ${photo.roomLabel} photo ${photoIndex + 1}`}
              className={`focus-ring relative h-14 w-20 shrink-0 overflow-hidden rounded-sm border-2 ${
                photoIndex === safeIndex
                  ? 'border-electric'
                  : 'border-transparent hover:border-royal/40'
              }`}
            >
              <img
                src={photo.publicUrl}
                alt=""
                loading="lazy"
                className="size-full object-cover"
              />
              <span className="absolute inset-x-0 bottom-0 truncate bg-black/45 px-xs text-[10px] text-white">
                {photo.roomLabel}
              </span>
            </button>
          ))}
        </div>
      ) : null}

      {photos.length > 0 ? (
        <p className="mt-xs inline-flex items-center gap-xs text-caption font-normal text-text-muted">
          <ImageIcon className="size-3.5" aria-hidden="true" />
          {photos.length} {photos.length === 1 ? 'photo' : 'photos'} · tap a photo to
          enlarge
        </p>
      ) : null}

      {viewerOpen && activePhoto ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={altText}
          className="fixed inset-0 z-[80] flex flex-col bg-background"
        >
          <div className="flex items-center justify-between gap-sm border-b border-border bg-surface px-md py-sm">
            <div className="min-w-0">
              <p className="truncate text-caption uppercase tracking-wide text-royal">
                {propertyName ? `${propertyName} · ` : ''}Unit {unitLabel}
              </p>
              <p className="truncate text-label text-text">
                {activePhoto.roomLabel}
                <span className="ml-xs font-mono text-caption tabular-nums text-text-muted">
                  {safeIndex + 1} / {photos.length}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setViewerOpen(false)}
              aria-label="Close photo viewer"
              className="focus-ring inline-flex size-11 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-text-muted hover:border-royal/50 hover:text-text"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          <div
            className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-background p-md"
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            <img
              src={activePhoto.publicUrl}
              alt={altText}
              className="max-h-full max-w-full rounded-md border border-border object-contain shadow-card"
            />
            {photos.length > 1 ? (
              <>
                <button
                  type="button"
                  onClick={() => move(-1)}
                  disabled={safeIndex === 0}
                  aria-label="Previous room photo"
                  className="focus-ring absolute left-md top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-surface text-text shadow-card hover:border-royal/60 disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
                >
                  <ChevronLeft className="size-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => move(1)}
                  disabled={safeIndex === photos.length - 1}
                  aria-label="Next room photo"
                  className="focus-ring absolute right-md top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-surface text-text shadow-card hover:border-royal/60 disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
                >
                  <ChevronRight className="size-5" aria-hidden="true" />
                </button>
              </>
            ) : null}
          </div>

          {activePhoto.caption ? (
            <p className="border-t border-border bg-surface px-md py-sm text-caption font-normal text-text-muted">
              {activePhoto.caption}
            </p>
          ) : null}

          <div className="border-t border-border bg-surface px-md py-sm">
            {photos.length > 1 ? (
              <div
                className="mb-sm flex gap-xs overflow-x-auto pb-xs"
                role="group"
                aria-label="Room photo thumbnails"
              >
                {photos.map((photo, photoIndex) => (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => setIndex(photoIndex)}
                    aria-pressed={photoIndex === safeIndex}
                    aria-label={`Show ${photo.roomLabel} photo ${photoIndex + 1}`}
                    className={`focus-ring h-12 w-16 shrink-0 overflow-hidden rounded-sm border-2 ${
                      photoIndex === safeIndex
                        ? 'border-electric'
                        : 'border-transparent hover:border-royal/40'
                    }`}
                  >
                    <img
                      src={photo.publicUrl}
                      alt=""
                      loading="lazy"
                      className="size-full object-cover"
                    />
                  </button>
                ))}
              </div>
            ) : null}
            {onApply ? (
              <button
                type="button"
                onClick={() => {
                  setViewerOpen(false)
                  onApply()
                }}
                className="focus-ring inline-flex min-h-11 w-full items-center justify-center gap-sm rounded-md bg-electric px-md py-sm text-label font-semibold text-white shadow-card hover:bg-electric-deep"
              >
                <Send className="size-4" aria-hidden="true" />
                Apply for This Unit
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}
