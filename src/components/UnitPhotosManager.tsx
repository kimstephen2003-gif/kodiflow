import { useRef, useState, type ChangeEvent } from 'react'
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  Loader2,
  Star,
} from 'lucide-react'
import { ConfirmDeleteButton } from './ConfirmDeleteButton'
import { useKodi } from '../context/KodiContext'
import { supabase } from '../lib/supabase'
import {
  UNIT_PHOTO_MAX_PER_UNIT,
  UNIT_PHOTO_ROOM_LABELS,
} from '../lib/unitPhoto'
import type { UnitPhoto, UpdateUnitPhotoInput } from '../types/kodi'

interface UnitPhotosManagerProps {
  unitId: string
}

export function UnitPhotosManager({ unitId }: UnitPhotosManagerProps) {
  const { getUnitPhotos, addUnitPhoto, updateUnitPhoto, deleteUnitPhoto } = useKodi()
  const photos = getUnitPhotos(unitId)
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [roomLabel, setRoomLabel] = useState(UNIT_PHOTO_ROOM_LABELS[0])
  const [caption, setCaption] = useState('')
  const [isCover, setIsCover] = useState(false)
  const [busy, setBusy] = useState(false)
  const [actionId, setActionId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)
  const atLimit = photos.length >= UNIT_PHOTO_MAX_PER_UNIT
  const isDemo = !supabase

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl)
    }

    if (!selected) {
      setFile(null)
      setPreviewUrl('')
      return
    }

    setFile(selected)
    setPreviewUrl(URL.createObjectURL(selected))
    setError('')
    setNotice('')
  }

  async function handleUpload() {
    if (!file) {
      setError('Choose a room photo first.')
      return
    }

    setBusy(true)
    setError('')
    setNotice('')

    try {
      await addUnitPhoto({ unitId, file, roomLabel, caption, isCover })

      if (previewUrl) {
        URL.revokeObjectURL(previewUrl)
      }

      setFile(null)
      setPreviewUrl('')
      setCaption('')
      setIsCover(false)

      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }

      setNotice('Room photo added.')
    } catch (uploadError) {
      setError(
        uploadError instanceof Error ? uploadError.message : 'Could not add the photo.',
      )
    } finally {
      setBusy(false)
    }
  }

  async function handleUpdate(photoId: string, patch: UpdateUnitPhotoInput) {
    setActionId(photoId)
    setError('')
    setNotice('')

    try {
      await updateUnitPhoto(photoId, patch)
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : 'Could not update the photo.',
      )
    } finally {
      setActionId(null)
    }
  }

  async function handleDelete(photoId: string) {
    setActionId(photoId)
    setError('')
    setNotice('')

    try {
      await deleteUnitPhoto(photoId)
      setNotice('Photo deleted.')
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : 'Could not delete the photo.',
      )
    } finally {
      setActionId(null)
    }
  }

  async function handleMove(photo: UnitPhoto, direction: -1 | 1) {
    const index = photos.findIndex((entry) => entry.id === photo.id)
    const other = photos[index + direction]

    if (!other) {
      return
    }

    setActionId(photo.id)
    setError('')

    try {
      if (photo.sortOrder === other.sortOrder) {
        await updateUnitPhoto(photo.id, { sortOrder: index + direction })
        await updateUnitPhoto(other.id, { sortOrder: index })
      } else {
        await updateUnitPhoto(photo.id, { sortOrder: other.sortOrder })
        await updateUnitPhoto(other.id, { sortOrder: photo.sortOrder })
      }
    } catch (moveError) {
      setError(
        moveError instanceof Error ? moveError.message : 'Could not reorder photos.',
      )
    } finally {
      setActionId(null)
    }
  }

  return (
    <div className="space-y-md">
      <div className="flex flex-wrap items-center justify-between gap-xs">
        <p className="text-caption text-text-muted">
          {photos.length}/{UNIT_PHOTO_MAX_PER_UNIT} room photos
        </p>
        {isDemo ? (
          <span className="rounded-full border border-border bg-surface px-sm py-xs text-caption text-text-muted">
            Demo Mode · stored in this browser
          </span>
        ) : null}
      </div>

      {atLimit ? (
        <p className="rounded-sm border border-warning/40 bg-warning-soft px-sm py-xs text-caption text-warning">
          The {UNIT_PHOTO_MAX_PER_UNIT}-photo limit is reached. Delete a photo to add
          another.
        </p>
      ) : (
        <div className="rounded-md border border-border bg-surface p-sm">
          <label
            htmlFor={`unit-photo-file-${unitId}`}
            className="text-caption text-text-muted"
          >
            Add a room photo
          </label>
          <input
            ref={fileInputRef}
            id={`unit-photo-file-${unitId}`}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="mt-xs block w-full text-caption text-text file:mr-sm file:rounded-sm file:border file:border-border file:bg-surface file:px-sm file:py-xs file:text-caption file:text-text hover:file:border-royal/50"
          />

          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Selected room photo preview"
              className="mt-sm aspect-[16/10] w-full max-w-xs rounded-sm border border-border object-cover"
            />
          ) : null}

          <div className="mt-sm grid gap-sm sm:grid-cols-2">
            <div>
              <label
                htmlFor={`unit-photo-room-${unitId}`}
                className="text-caption text-text-muted"
              >
                Room
              </label>
              <select
                id={`unit-photo-room-${unitId}`}
                value={roomLabel}
                onChange={(event) => setRoomLabel(event.target.value)}
                className="mt-xs w-full rounded-sm border border-border bg-surface px-sm py-sm text-label text-text focus-ring hover:border-royal/40"
              >
                {UNIT_PHOTO_ROOM_LABELS.map((label) => (
                  <option key={label} value={label}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor={`unit-photo-caption-${unitId}`}
                className="text-caption text-text-muted"
              >
                Caption (optional)
              </label>
              <input
                id={`unit-photo-caption-${unitId}`}
                value={caption}
                onChange={(event) => setCaption(event.target.value)}
                maxLength={160}
                placeholder="e.g. Spacious living room with balcony"
                className="mt-xs w-full rounded-sm border border-border bg-surface px-sm py-sm text-label text-text placeholder:text-text-muted focus-ring hover:border-royal/40"
              />
            </div>
          </div>

          <div className="mt-sm flex flex-wrap items-center justify-between gap-sm">
            <label className="inline-flex items-center gap-xs text-caption text-text">
              <input
                type="checkbox"
                checked={isCover}
                onChange={(event) => setIsCover(event.target.checked)}
                className="accent-[#1E3A8A]"
              />
              Use as cover photo
            </label>
            <button
              type="button"
              onClick={() => void handleUpload()}
              disabled={busy || !file}
              className="focus-ring inline-flex min-h-11 items-center justify-center gap-sm rounded-md bg-electric px-md py-sm text-caption font-semibold text-white shadow-card hover:bg-electric-deep disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
            >
              {busy ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Camera className="size-3.5" aria-hidden="true" />
              )}
              Upload Photo
            </button>
          </div>
        </div>
      )}

      {photos.length > 0 ? (
        <ul className="grid gap-sm sm:grid-cols-2">
          {photos.map((photo) => {
            const busyPhoto = actionId === photo.id

            return (
              <li
                key={photo.id}
                className="rounded-md border border-border bg-surface p-sm"
              >
                <div className="relative">
                  <img
                    src={photo.publicUrl}
                    alt={`${photo.roomLabel} photo`}
                    loading="lazy"
                    className="aspect-[16/10] w-full rounded-sm border border-border object-cover"
                  />
                  {photo.isCover ? (
                    <span className="absolute left-xs top-xs rounded-full bg-royal px-xs py-0.5 text-[10px] font-semibold text-white">
                      Cover
                    </span>
                  ) : null}
                </div>

                <select
                  value={photo.roomLabel}
                  aria-label={`Room label for ${photo.roomLabel} photo`}
                  disabled={busyPhoto}
                  onChange={(event) =>
                    void handleUpdate(photo.id, { roomLabel: event.target.value })
                  }
                  className="mt-sm w-full rounded-sm border border-border bg-surface px-sm py-xs text-caption text-text focus-ring hover:border-royal/40 disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
                >
                  {UNIT_PHOTO_ROOM_LABELS.map((label) => (
                    <option key={label} value={label}>
                      {label}
                    </option>
                  ))}
                  {UNIT_PHOTO_ROOM_LABELS.includes(photo.roomLabel) ? null : (
                    <option value={photo.roomLabel}>{photo.roomLabel}</option>
                  )}
                </select>

                {photo.caption ? (
                  <p className="mt-xs truncate text-caption font-normal text-text-muted">
                    {photo.caption}
                  </p>
                ) : null}

                <div className="mt-sm flex flex-wrap items-center justify-between gap-xs">
                  <div className="flex items-center gap-xs">
                    <button
                      type="button"
                      onClick={() => void handleMove(photo, -1)}
                      disabled={busyPhoto || photos[0]?.id === photo.id}
                      aria-label={`Move ${photo.roomLabel} photo up`}
                      className="focus-ring inline-flex size-8 items-center justify-center rounded-sm border border-border bg-surface text-text-muted hover:border-royal/50 hover:text-text disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
                    >
                      <ChevronUp className="size-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleMove(photo, 1)}
                      disabled={busyPhoto || photos[photos.length - 1]?.id === photo.id}
                      aria-label={`Move ${photo.roomLabel} photo down`}
                      className="focus-ring inline-flex size-8 items-center justify-center rounded-sm border border-border bg-surface text-text-muted hover:border-royal/50 hover:text-text disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
                    >
                      <ChevronDown className="size-3.5" aria-hidden="true" />
                    </button>
                    {!photo.isCover ? (
                      <button
                        type="button"
                        onClick={() => void handleUpdate(photo.id, { isCover: true })}
                        disabled={busyPhoto}
                        className="focus-ring inline-flex min-h-8 items-center gap-xs rounded-full border border-border bg-surface px-sm py-xs text-caption text-text-muted hover:border-royal/50 hover:text-royal disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
                      >
                        <Star className="size-3" aria-hidden="true" />
                        Cover
                      </button>
                    ) : null}
                  </div>
                  <ConfirmDeleteButton
                    onConfirm={() => void handleDelete(photo.id)}
                    label="Delete"
                    confirmLabel="Confirm?"
                    ariaLabel={`Delete ${photo.roomLabel} photo`}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="rounded-md border border-dashed border-border bg-background p-md text-center text-caption font-normal text-text-muted">
          <ImageIcon className="mx-auto size-6" aria-hidden="true" />
          <span className="mt-xs block">
            No room photos yet. Add up to {UNIT_PHOTO_MAX_PER_UNIT} so tenants see every
            room on the shared listing page.
          </span>
        </p>
      )}

      {notice ? <p className="text-caption text-success">{notice}</p> : null}
      {error ? <p className="text-caption text-danger">{error}</p> : null}
    </div>
  )
}
