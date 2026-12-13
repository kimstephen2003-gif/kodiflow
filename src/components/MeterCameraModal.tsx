import { useCallback, useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { Camera, Image, VideoOff, X } from 'lucide-react'
import { captureVideoFrame } from '../lib/meterPhoto'
import { Button } from './Button'

interface MeterCameraModalProps {
  title: string
  onCapture: (dataUrl: string) => void
  onFallback: () => void
  onClose: () => void
}

export function MeterCameraModal({
  title,
  onCapture,
  onFallback,
  onClose,
}: MeterCameraModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState(() =>
    typeof navigator !== 'undefined' && !navigator.mediaDevices?.getUserMedia
      ? 'Camera is not available in this browser.'
      : '',
  )

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
  }, [])

  useEffect(() => {
    let cancelled = false
    let localStream: MediaStream | null = null

    if (!navigator.mediaDevices?.getUserMedia) {
      return
    }

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }

        localStream = stream
        streamRef.current = stream

        if (videoRef.current) {
          videoRef.current.srcObject = stream
        }

        setReady(true)
      })
      .catch(() => {
        if (!cancelled) {
          setError('No webcam was detected or camera permission was denied.')
        }
      })

    return () => {
      cancelled = true
      localStream?.getTracks().forEach((track) => track.stop())

      if (streamRef.current === localStream) {
        streamRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        stopStream()
        onClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose, stopStream])

  function handleClose() {
    stopStream()
    onClose()
  }

  function handleSnap() {
    const video = videoRef.current

    if (!video) {
      return
    }

    try {
      const dataUrl = captureVideoFrame(video)
      stopStream()
      onCapture(dataUrl)
    } catch (captureError) {
      setError(
        captureError instanceof Error
          ? captureError.message
          : 'Could not capture that frame. Try again.',
      )
    }
  }

  function handleFallback() {
    stopStream()
    onFallback()
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-md">
      <motion.button
        type="button"
        aria-label="Close camera capture"
        onClick={handleClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        className="absolute inset-0 bg-background/80"
      />

      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="meter-camera-title"
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
        className="pulse-box relative w-full max-w-copy overflow-y-auto rounded-lg border border-border bg-surface p-lg shadow-elevated"
      >
        <header className="flex items-start justify-between gap-sm border-b border-border pb-md">
          <div className="min-w-0">
            <p className="truncate text-caption uppercase tracking-wide text-primary">
              {title}
            </p>
            <h2 id="meter-camera-title" className="mt-xs text-section text-primary">
              Capture meter photo
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close camera capture"
            className="focus-ring inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-text-muted hover:border-secondary/40 hover:bg-background hover:text-text"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </header>

        <div className="relative mt-md overflow-hidden rounded-md border border-border bg-primary">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="aspect-video w-full object-cover"
          />
          {!ready && !error ? (
            <p className="absolute inset-0 flex items-center justify-center text-caption text-primary-contrast">
              Starting camera…
            </p>
          ) : null}
          {error ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-sm bg-primary/90 p-md text-center">
              <VideoOff className="size-6 text-primary-contrast" aria-hidden="true" />
              <p className="text-caption text-primary-contrast">{error}</p>
            </div>
          ) : null}
        </div>

        {error ? (
          <p className="mt-sm rounded-sm border border-danger/30 bg-danger/10 px-sm py-xs text-caption text-danger">
            {error}
          </p>
        ) : (
          <p className="mt-sm text-caption text-text-muted">
            Frame the meter digits inside the preview, then snap the photo. The image is
            compressed to 800px wide before it is attached.
          </p>
        )}

        <div className="mt-md flex flex-col-reverse gap-sm border-t border-border pt-md sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={handleClose}>
            Cancel
          </Button>
          {error ? (
            <Button onClick={handleFallback}>
              <Image className="size-4" aria-hidden="true" />
              Choose Photo Instead
            </Button>
          ) : (
            <Button
              onClick={handleSnap}
              disabled={!ready}
              className="disabled:cursor-not-allowed disabled:opacity-[var(--opacity-disabled)]"
            >
              <Camera className="size-4" aria-hidden="true" />
              Snap Photo
            </Button>
          )}
        </div>
      </motion.div>
    </div>
  )
}
