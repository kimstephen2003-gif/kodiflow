export type ReceiptExportFormat = 'pdf' | 'png'

function sanitizeFilePart(value: string): string {
  return value
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function receiptFileName(
  unitCode: string,
  referenceOrId: string,
  format: ReceiptExportFormat,
): string {
  const unit = sanitizeFilePart(unitCode) || 'unit'
  const reference = sanitizeFilePart(referenceOrId) || 'receipt'
  return `KodiFlow-Receipt-${unit}-${reference}.${format}`
}

// The receipt exporters are only needed on demand, so the heavy PDF and
// canvas libraries load lazily instead of inflating the first paint.
async function captureReceipt(element: HTMLElement): Promise<HTMLCanvasElement> {
  const { default: html2canvas } = await import('html2canvas')

  if (document.fonts?.ready) {
    await document.fonts.ready
  }

  return html2canvas(element, {
    scale: 2,
    backgroundColor: '#FFFFFF',
    useCORS: true,
    logging: false,
  })
}

export async function downloadReceiptPdf(
  element: HTMLElement,
  fileName: string,
): Promise<void> {
  const [{ jsPDF }, canvas] = await Promise.all([
    import('jspdf'),
    captureReceipt(element),
  ])
  const imageData = canvas.toDataURL('image/png')
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageHeight = pdf.internal.pageSize.getHeight()
  const margin = 8
  const usableWidth = pageWidth - margin * 2
  const usableHeight = pageHeight - margin * 2
  const imageHeight = (canvas.height * usableWidth) / canvas.width

  let rendered = 0
  let page = 0

  while (rendered < imageHeight) {
    if (page > 0) {
      pdf.addPage()
    }

    pdf.addImage(imageData, 'PNG', margin, margin - rendered, usableWidth, imageHeight)
    rendered += usableHeight
    page += 1
  }

  pdf.save(fileName)
}

export async function downloadReceiptPng(
  element: HTMLElement,
  fileName: string,
): Promise<void> {
  const canvas = await captureReceipt(element)
  const anchor = document.createElement('a')
  anchor.href = canvas.toDataURL('image/png')
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
}

export async function downloadReceipt(
  element: HTMLElement,
  fileName: string,
  format: ReceiptExportFormat,
): Promise<void> {
  if (format === 'pdf') {
    await downloadReceiptPdf(element, fileName)
    return
  }

  await downloadReceiptPng(element, fileName)
}
