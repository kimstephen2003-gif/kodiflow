import type { UnitPhoto } from '../types/kodi'

export const UNIT_PHOTO_BUCKET = 'unit-photos'
export const UNIT_PHOTO_MAX_WIDTH = 1280
export const UNIT_PHOTO_QUALITY = 0.8
export const UNIT_PHOTO_MAX_PER_UNIT = 10

export const UNIT_PHOTO_ROOM_LABELS = [
  'Living Room',
  'Bedroom',
  'Kitchen',
  'Bathroom',
  'Toilet',
  'Balcony',
  'Dining',
  'Study',
  'Store',
  'Other',
]

export interface CompressedUnitPhoto {
  blob: Blob
  dataUrl: string
  extension: 'webp' | 'jpg'
  mimeType: string
}

export interface CompressUnitPhotoOptions {
  maxEdge?: number
  quality?: number
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob)
        } else {
          reject(new Error('Could not compress that photo. Try another image.'))
        }
      },
      mimeType,
      quality,
    )
  })
}

// Client-side resize to at most 1280px wide, preferring WebP. Meter photos
// pass maxEdge so the longest edge is capped for portrait shots too.
export function compressUnitPhoto(
  file: File,
  options: CompressUnitPhotoOptions = {},
): Promise<CompressedUnitPhoto> {
  const quality = options.quality ?? UNIT_PHOTO_QUALITY
  const maxEdge = options.maxEdge
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const image = new Image()

    image.onload = () => {
      void (async () => {
        try {
          const sourceWidth = image.naturalWidth
          const sourceHeight = image.naturalHeight

          if (sourceWidth <= 0 || sourceHeight <= 0) {
            throw new Error('The photo has no visible pixels.')
          }

          const longestEdge = maxEdge
            ? Math.max(sourceWidth, sourceHeight)
            : sourceWidth
          const limit = maxEdge ?? UNIT_PHOTO_MAX_WIDTH
          const scale = Math.min(1, limit / longestEdge)
          const width = Math.max(1, Math.round(sourceWidth * scale))
          const height = Math.max(1, Math.round(sourceHeight * scale))
          const canvas = document.createElement('canvas')
          canvas.width = width
          canvas.height = height
          const context = canvas.getContext('2d')

          if (!context) {
            throw new Error('Canvas is not available in this browser.')
          }

          context.drawImage(image, 0, 0, width, height)
          const supportsWebp = canvas
            .toDataURL('image/webp', quality)
            .startsWith('data:image/webp')
          const mimeType = supportsWebp ? 'image/webp' : 'image/jpeg'
          const dataUrl = canvas.toDataURL(mimeType, quality)
          const blob = await canvasToBlob(canvas, mimeType, quality)

          resolve({
            blob,
            dataUrl,
            extension: supportsWebp ? 'webp' : 'jpg',
            mimeType,
          })
        } catch (error) {
          reject(
            error instanceof Error
              ? error
              : new Error('Could not compress that photo.'),
          )
        } finally {
          URL.revokeObjectURL(objectUrl)
        }
      })()
    }

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Could not read that image. Try another photo.'))
    }

    image.src = objectUrl
  })
}

export interface UnitPhotoRow {
  id: string
  unit_id: string
  user_id?: string | null
  storage_path?: string | null
  public_url: string
  room_label: string | null
  caption: string | null
  sort_order: number | null
  is_cover: boolean | null
  created_at: string | null
}

export function unitPhotoFromRow(row: UnitPhotoRow): UnitPhoto {
  return {
    id: row.id,
    unitId: row.unit_id,
    userId: row.user_id ?? null,
    storagePath: row.storage_path ?? '',
    publicUrl: row.public_url,
    roomLabel: row.room_label ?? 'Living Room',
    caption: row.caption ?? '',
    sortOrder: row.sort_order ?? 0,
    isCover: row.is_cover ?? false,
    createdAt: row.created_at ?? new Date().toISOString(),
  }
}

export function sortUnitPhotos(photos: UnitPhoto[]): UnitPhoto[] {
  return [...photos].sort(
    (a, b) =>
      Number(b.isCover) - Number(a.isCover) ||
      a.sortOrder - b.sortOrder ||
      a.createdAt.localeCompare(b.createdAt),
  )
}

export function groupUnitPhotos(photos: UnitPhoto[]): Record<string, UnitPhoto[]> {
  const groups: Record<string, UnitPhoto[]> = {}

  for (const photo of photos) {
    groups[photo.unitId] = [...(groups[photo.unitId] ?? []), photo]
  }

  for (const unitId of Object.keys(groups)) {
    groups[unitId] = sortUnitPhotos(groups[unitId])
  }

  return groups
}
