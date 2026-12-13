const kesFormatter = new Intl.NumberFormat('en-KE', {
  maximumFractionDigits: 0,
})

const dateFormatter = new Intl.DateTimeFormat('en-KE', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
})

export function formatKes(amount: number): string {
  return `KES ${kesFormatter.format(Math.round(amount))}`
}

export function formatNumber(value: number): string {
  return kesFormatter.format(value)
}

export function formatDate(value: string | null): string {
  if (!value) {
    return '—'
  }

  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : dateFormatter.format(date)
}

export function getInitials(value: string): string {
  const words = value
    .trim()
    .split(/\s+/)
    .filter((word) => word.length > 0)

  if (words.length === 0) {
    return 'KF'
  }

  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase()
  }

  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase()
}
