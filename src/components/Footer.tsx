import { Building } from 'lucide-react'

export function Footer() {
  return (
    <footer className="border-t border-primary/10 bg-primary text-primary-contrast">
      <div className="mx-auto max-w-page px-md pb-lg pt-xl lg:px-lg">
        <div className="flex flex-col items-center justify-between gap-sm text-caption sm:flex-row">
          <p className="flex flex-wrap items-center justify-center gap-xs text-primary-contrast/80">
            <span className="flex size-8 items-center justify-center rounded-sm bg-accent text-primary-contrast">
              <Building className="size-4" aria-hidden="true" />
            </span>
            <span className="text-label">Multi-Owner Property & Utility OS</span>
            <span aria-hidden="true" className="text-accent">
              ·
            </span>
            <span>Ruiru, Kiambu</span>
          </p>
          <p className="flex items-center gap-xs text-primary-contrast/80">
            <span>© 2026 KodiFlow</span>
          </p>
        </div>

        <p
          aria-hidden="true"
          className="text-hero mt-lg text-5xl leading-none text-primary-contrast sm:text-7xl"
        >
          Kodi<span className="text-accent">Flow</span>
        </p>
      </div>
    </footer>
  )
}
