import { isValidKraPin, KRA_PIN_PATTERN } from './security'

export { KRA_PIN_PATTERN }

export const KENYAN_PHONE_PATTERN = /^(?:\+?254|0)[17]\d{8}$/
export const PERSON_NAME_PATTERN = /^[A-Za-z\s.'-]+$/
export const NATIONAL_ID_PATTERN = /^\d{7,9}$/

/**
 * Keeps a leading "+" and digits only, capped at 12 digits (254 + 9).
 */
export function sanitizePhoneInput(value: string): string {
  const hasPlus = value.trimStart().startsWith('+')
  const digits = value.replace(/\D/g, '').slice(0, 12)
  return `${hasPlus ? '+' : ''}${digits}`
}

/**
 * Phone list input keeps separators while letters are stripped.
 */
export function sanitizePhoneListInput(value: string): string {
  return value.replace(/[^\d+,;\s]/g, '').slice(0, 240)
}

export function isValidKenyanPhone(value: string): boolean {
  return KENYAN_PHONE_PATTERN.test(sanitizePhoneInput(value))
}

/**
 * Canonical match key: 2547XXXXXXXX / 2541XXXXXXXX.
 */
export function normalizeKenyanPhone(value: string | null | undefined): string | null {
  if (!value) {
    return null
  }

  const cleaned = sanitizePhoneInput(value)

  if (!KENYAN_PHONE_PATTERN.test(cleaned)) {
    return null
  }

  const digits = cleaned.replace(/\D/g, '')
  return digits.startsWith('254') ? digits : `254${digits.slice(1)}`
}

export function splitPhoneList(value: string): string[] {
  return value
    .split(/[,;\n]+/)
    .map((entry) => sanitizePhoneInput(entry))
    .filter((entry) => entry.length > 0)
}

/**
 * Keeps digits and at most one decimal point (plus an optional leading "-").
 */
export function sanitizeAmountInput(value: string, allowNegative = false): string {
  const trimmed = value.trim()
  const negative = allowNegative && trimmed.startsWith('-')
  const cleaned = trimmed.replace(/[^\d.]/g, '')
  const dotIndex = cleaned.indexOf('.')
  const whole = (dotIndex >= 0 ? cleaned.slice(0, dotIndex) : cleaned).slice(0, 12)
  const fraction =
    dotIndex >= 0
      ? cleaned
          .slice(dotIndex + 1)
          .replace(/\./g, '')
          .slice(0, 2)
      : ''
  const normalizedWhole = whole.replace(/^0+(?=\d)/, '')

  return `${negative ? '-' : ''}${normalizedWhole}${
    dotIndex >= 0 ? `.${fraction}` : ''
  }`
}

export function parseAmountInput(value: string, allowNegative = false): number | null {
  const trimmed = value.trim()

  if (trimmed === '' || trimmed === '-' || trimmed === '.') {
    return null
  }

  const parsed = Number(trimmed)

  if (!Number.isFinite(parsed)) {
    return null
  }

  if (!allowNegative && parsed < 0) {
    return null
  }

  return parsed
}

export function sanitizeDigitsInput(value: string, maxLength?: number): string {
  const digits = value.replace(/\D/g, '')
  return typeof maxLength === 'number' ? digits.slice(0, maxLength) : digits
}

export function isValidPersonName(value: string): boolean {
  return PERSON_NAME_PATTERN.test(value.trim())
}

export function normalizePersonName(value: string): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function validateIdNumber(value: string): string | null {
  const trimmed = value.trim()

  if (!trimmed) {
    return null
  }

  if (/[^0-9]/.test(trimmed)) {
    return 'Letters and symbols are not allowed. Enter digits only (6 to 10 digits).'
  }

  if (trimmed.length < 6 || trimmed.length > 10) {
    return 'Enter a valid ID number (6 to 10 digits).'
  }

  return null
}

export function validateNationalId(value: string): string | null {
  return validateIdNumber(value)
}

export function validateKraPin(value: string): string | null {
  const trimmed = value.trim().toUpperCase()

  if (!trimmed) {
    return null
  }

  return isValidKraPin(trimmed)
    ? null
    : 'Enter a valid KRA PIN, e.g. A001234567Z.'
}

export function validateDocumentUrl(value: string): string | null {
  const trimmed = value.trim()

  if (!trimmed) {
    return null
  }

  if (trimmed.startsWith('data:')) {
    return /^data:(application\/pdf|image\/[a-z0-9.+-]+);base64,/i.test(trimmed)
      ? null
      : 'Upload a PDF or image document.'
  }

  if (/^https:\/\//i.test(trimmed)) {
    return null
  }

  return 'Upload a PDF or image document.'
}
