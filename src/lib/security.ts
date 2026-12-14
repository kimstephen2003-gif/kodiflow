// Client-side security helpers: input sanitization, strict validators, and a
// lightweight in-memory rate limiter for sensitive actions (sign-in, PIN
// entry, M-Pesa STK pushes).

// C0 control characters except line feed, plus DEL.
function isControlCharacter(code: number): boolean {
  return (
    (code >= 0 && code <= 8) ||
    code === 11 ||
    code === 12 ||
    (code >= 14 && code <= 31) ||
    code === 127
  )
}

/**
 * Strips control characters and HTML tag delimiters, trims, and caps length.
 * Use on every free-text form input before storing or sending it.
 */
export function sanitizeText(input: string, maxLength = 200): string {
  const limit = Math.max(0, Math.trunc(maxLength))
  let cleaned = ''

  for (const character of input) {
    if (!isControlCharacter(character.charCodeAt(0))) {
      cleaned += character
    }
  }

  return cleaned.replace(/[<>]/g, '').trim().slice(0, limit)
}

// Canonical Kenyan MSISDN: 254 followed by 7/1 and eight digits.
export const KENYAN_PHONE_E164_PATTERN = /^254[17]\d{8}$/

export function isValidKenyanPhone(value: string): boolean {
  return KENYAN_PHONE_E164_PATTERN.test(value.trim())
}

export const KRA_PIN_PATTERN = /^[AP]\d{9}[A-Z]$/

export function isValidKraPin(value: string): boolean {
  return KRA_PIN_PATTERN.test(value.trim().toUpperCase())
}

/** True only for finite amounts greater than zero. */
export function isValidPositiveAmount(value: number | string): boolean {
  const parsed =
    typeof value === 'number' ? value : Number(String(value).replace(/,/g, '').trim())
  return Number.isFinite(parsed) && parsed > 0
}

export interface RateLimitResult {
  allowed: boolean
  remaining: number
  retryAfterSeconds: number
}

const RATE_LIMIT_STORAGE_PREFIX = 'kodiflow_rl_'

// In-memory mirror used when localStorage is unavailable or throws (private
// mode, blocked third-party storage, quota errors).
const rateLimitBuckets = new Map<string, number[]>()

function getRateLimitStorage(): Storage | null {
  try {
    if (typeof window === 'undefined') {
      return null
    }

    return window.localStorage
  } catch {
    return null
  }
}

function storageKeyFor(key: string): string {
  return `${RATE_LIMIT_STORAGE_PREFIX}${key}`
}

function isTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function readAttempts(key: string): number[] {
  const storage = getRateLimitStorage()

  if (storage) {
    try {
      const raw = storage.getItem(storageKeyFor(key))

      if (raw) {
        const parsed: unknown = JSON.parse(raw)

        if (Array.isArray(parsed)) {
          return parsed.filter(isTimestamp)
        }
      }
    } catch {
      // Corrupt or blocked storage: fall back to the in-memory bucket.
    }
  }

  return rateLimitBuckets.get(key) ?? []
}

function writeAttempts(key: string, attempts: number[]): void {
  rateLimitBuckets.set(key, attempts)
  const storage = getRateLimitStorage()

  if (!storage) {
    return
  }

  try {
    if (attempts.length === 0) {
      storage.removeItem(storageKeyFor(key))
    } else {
      storage.setItem(storageKeyFor(key), JSON.stringify(attempts))
    }
  } catch {
    // Storage can be full or blocked; the in-memory bucket still enforces the limit.
  }
}

function pruneRateLimits(now: number, windowMs: number): void {
  for (const [bucketKey, timestamps] of rateLimitBuckets) {
    if (timestamps.every((attemptedAt) => now - attemptedAt >= windowMs)) {
      rateLimitBuckets.delete(bucketKey)
    }
  }

  const storage = getRateLimitStorage()

  if (!storage) {
    return
  }

  try {
    for (let index = storage.length - 1; index >= 0; index -= 1) {
      const storageKey = storage.key(index)

      if (!storageKey || !storageKey.startsWith(RATE_LIMIT_STORAGE_PREFIX)) {
        continue
      }

      const raw = storage.getItem(storageKey)
      const parsed: unknown = raw ? JSON.parse(raw) : null
      const timestamps = Array.isArray(parsed) ? parsed.filter(isTimestamp) : []

      if (timestamps.every((attemptedAt) => now - attemptedAt >= windowMs)) {
        storage.removeItem(storageKey)
      }
    }
  } catch {
    // Ignore pruning failures; stale entries are harmless.
  }
}

/**
 * Sliding-window limiter keyed by action (e.g. "caretaker-pin:<building>").
 * Attempt timestamps persist in localStorage so limits survive modal closes
 * and page refreshes, with an in-memory fallback when storage is blocked.
 * Returns whether the attempt may proceed and, when blocked, how long to wait.
 */
export function checkRateLimit(
  key: string,
  maxAttempts = 5,
  windowMs = 60_000,
): RateLimitResult {
  const now = Date.now()
  const attempts = readAttempts(key).filter(
    (attemptedAt) => now - attemptedAt < windowMs,
  )

  if (attempts.length >= maxAttempts) {
    writeAttempts(key, attempts)
    const retryAfterMs = Math.max(0, windowMs - (now - attempts[0]))
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)),
    }
  }

  attempts.push(now)
  writeAttempts(key, attempts)

  if (rateLimitBuckets.size > 100) {
    pruneRateLimits(now, windowMs)
  }

  return {
    allowed: true,
    remaining: Math.max(0, maxAttempts - attempts.length),
    retryAfterSeconds: 0,
  }
}

/**
 * Drops the persisted and in-memory history for one key (e.g. after a
 * successful sign-in).
 */
export function resetRateLimit(key: string): void {
  rateLimitBuckets.delete(key)
  const storage = getRateLimitStorage()

  if (!storage) {
    return
  }

  try {
    storage.removeItem(storageKeyFor(key))
  } catch {
    // Ignore storage failures.
  }
}

/** Alias kept for existing callers; prefer resetRateLimit. */
export function clearRateLimit(key: string): void {
  resetRateLimit(key)
}

export function rateLimitMessage(result: RateLimitResult): string {
  const seconds = Math.max(1, result.retryAfterSeconds)
  return `Too many attempts. Try again in ${seconds}s.`
}
