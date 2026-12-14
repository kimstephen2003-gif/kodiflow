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
  retryAfterMs: number
}

const rateLimitBuckets = new Map<string, number[]>()

/**
 * Sliding-window limiter keyed by action (e.g. "caretaker-pin:<building>").
 * Returns whether the attempt may proceed and, when blocked, how long to wait.
 */
export function checkRateLimit(
  key: string,
  maxAttempts = 5,
  windowMs = 60_000,
): RateLimitResult {
  const now = Date.now()
  const attempts = (rateLimitBuckets.get(key) ?? []).filter(
    (attemptedAt) => now - attemptedAt < windowMs,
  )

  if (attempts.length >= maxAttempts) {
    const retryAfterMs = Math.max(0, windowMs - (now - attempts[0]))
    rateLimitBuckets.set(key, attempts)
    return { allowed: false, remaining: 0, retryAfterMs }
  }

  attempts.push(now)
  rateLimitBuckets.set(key, attempts)

  if (rateLimitBuckets.size > 100) {
    for (const [bucketKey, timestamps] of rateLimitBuckets) {
      if (timestamps.every((attemptedAt) => now - attemptedAt >= windowMs)) {
        rateLimitBuckets.delete(bucketKey)
      }
    }
  }

  return { allowed: true, remaining: maxAttempts - attempts.length, retryAfterMs: 0 }
}

/** Drops the history for one key (e.g. after a successful sign-in). */
export function clearRateLimit(key: string): void {
  rateLimitBuckets.delete(key)
}

export function rateLimitMessage(result: RateLimitResult): string {
  const seconds = Math.max(1, Math.ceil(result.retryAfterMs / 1000))
  return `Too many attempts. Try again in ${seconds}s.`
}
