import type { MeterPhotoProof } from '../types/kodi'

export const METER_PHOTO_MAX_WIDTH = 800
export const METER_PHOTO_JPEG_QUALITY = 0.75

function drawToCompressedDataUrl(
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
): string {
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    throw new Error('The photo has no visible pixels.')
  }

  const scale = Math.min(1, METER_PHOTO_MAX_WIDTH / sourceWidth)
  const width = Math.max(1, Math.round(sourceWidth * scale))
  const height = Math.max(1, Math.round(sourceHeight * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height

  const context = canvas.getContext('2d')

  if (!context) {
    throw new Error('Canvas is not available in this browser.')
  }

  context.drawImage(source, 0, 0, width, height)
  return canvas.toDataURL('image/jpeg', METER_PHOTO_JPEG_QUALITY)
}

export function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const image = new Image()

    image.onload = () => {
      try {
        resolve(drawToCompressedDataUrl(image, image.naturalWidth, image.naturalHeight))
      } catch (error) {
        reject(error instanceof Error ? error : new Error('Could not compress that photo.'))
      } finally {
        URL.revokeObjectURL(objectUrl)
      }
    }

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Could not read that image. Try another photo.'))
    }

    image.src = objectUrl
  })
}

export function captureVideoFrame(video: HTMLVideoElement): string {
  return drawToCompressedDataUrl(video, video.videoWidth, video.videoHeight)
}

export function isMobileCaptureDevice(): boolean {
  if (typeof navigator === 'undefined') {
    return false
  }

  return (
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1
  )
}

export function formatCaptureTimestamp(capturedAt: string): string {
  const date = new Date(capturedAt)

  if (Number.isNaN(date.getTime())) {
    return 'Timestamp unavailable'
  }

  return date.toLocaleString('en-KE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function photoSourceLabel(photo: MeterPhotoProof): string {
  return photo.source === 'camera' ? 'Camera' : 'Gallery / Files'
}
