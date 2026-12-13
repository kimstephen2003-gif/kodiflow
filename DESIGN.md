# KodiFlow Design System

KodiFlow is the centralized workspace for apartment and hostel operations: rent, utilities,
expenses, tenants, and multi-owner reporting. This document is the single source of truth for the
visual language used by the static navigation shell and screen shells.

All tokens live in `src/index.css`. Component files consume semantic Tailwind utilities or CSS
variables only. No `.tsx` file may contain a raw hex color, font family, pixel radius, or shadow
string.

---

## 1. Font Loading

Loaded via a Google Fonts `<link>` in `index.html`:

```html
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700&family=Playfair+Display:ital,wght@0,600;0,700;1,600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
```

| Role | Token | Family |
| --- | --- | --- |
| Display (H1 / H2 / hero) | `--font-display` | `'Playfair Display', Georgia, serif` |
| Default UI | `--font-sans` | `'Plus Jakarta Sans', sans-serif` |
| Monospace | `--font-mono` | `'JetBrains Mono', monospace` |

`h1` and `h2` use `--font-display` with `letter-spacing: -0.02em`, `line-height: 1.08`, and
`font-weight: 600`. `h3`, `body`, `button`, `input`, `select`, and `textarea` use `--font-sans`.
Font families are exposed as `font-display`, `font-sans`, `font-heading`, `font-body`, and
`font-mono` utilities.

---

## 2. Typography Scale

### Display Headings — Playfair Display

| Style | Class | Size | Weight | Line height | Letter spacing | Usage |
| --- | --- | --- | --- | --- | --- | --- |
| Hero Display | `.text-hero` | `3rem` / `48px` | `600` | `1.08` | `-0.02em` | Showcase hero headline |
| Page Title (H1) | `.text-title` | `1.875rem` / `30px` | `600` | `1.2` | `-0.02em` | Dashboard / page titles |
| Section Heading (H2) | `.text-section` | `1.25rem` / `20px` | `600` | `1.3` | `-0.01em` | Section and card headings |

### Body — Plus Jakarta Sans

| Style | Class | Size | Weight | Line height | Usage |
| --- | --- | --- | --- | --- | --- |
| Body Default | `.text-body` | `0.9375rem` / `15px` | `400` | `1.55` | Paragraphs, descriptions |
| UI Label / Table Cell | `.text-label` | `0.875rem` / `14px` | `500` | `1.4` | Labels, table cells, nav items |
| Micro Caption / Badge | `.text-caption` | `0.75rem` / `12px` | `600` | `1.35` | Captions, badges, metadata |

### Monospace — JetBrains Mono

| Style | Class | Size | Weight | Line height | Numeric | Usage |
| --- | --- | --- | --- | --- | --- | --- |
| KPI Currency Total | `.text-kpi` | `1.75rem` / `28px` | `700` | `1.15` | `tabular-nums` | KPI totals |
| Amounts / Readings / M-Pesa | `.text-amount` | `0.875rem` / `14px` | `500` | `1.4` | `tabular-nums` | KES amounts, m³ / kWh readings, M-Pesa codes |

---

## 3. Color Palette

The interface follows **Warm Editorial Luxury**: a Deep Espresso-Black ink, a Warm Alabaster Cream
canvas, Gallery White surfaces, and Warm Amber-Gold as the single accent, with Botanical Sage,
Warm Amber, and Terracotta Crimson reserved for status. Light mode is forced: `KodiContext`
initializes `theme` strictly to `'light'` and syncs
`document.documentElement.setAttribute('data-theme', theme)`. `@theme inline` maps the tokens into
Tailwind utilities such as `bg-primary`, `text-text-muted`, `bg-accent-soft`, and `border-border`.

| Token | Value | Semantic usage |
| --- | --- | --- |
| `--color-primary` | `#1A1816` | **Deep Espresso-Black** — primary CTA buttons, active pill tabs, primary headings, and the editorial footer |
| `--color-primary-hover` | `#2E2A26` | **Warm Charcoal** — primary button hover |
| `--color-primary-contrast` | `#F7F5F0` | **Warm Alabaster** — crisp text and icons on espresso surfaces |
| `--color-background` | `#F7F5F0` | **Warm Alabaster Cream** — calm architectural page canvas |
| `--color-surface` | `#FFFFFF` | **Gallery White** — elevated cards, Product Stage box, HUD overlay, drawers, and modals |
| `--color-surface-subtle` | `#EFECE6` | **Warm Stone Mist** — segmented pill tracks, table headers, and subtle row hovers |
| `--color-accent` | `#C98236` | **Warm Amber-Gold** — uppercase eyebrow tags, brand icon accents, active 3D unit glow, and `.pulse-box` hover halo |
| `--color-accent-hover` | `#B06F29` | **Deep Ochre-Gold** — accent hover |
| `--color-accent-soft` | `#F5ECE0` | **Soft Champagne-Amber** — icon badges and subtle active pills |
| `--color-accent-text` | `#1A1816` | **Deep Espresso** — text on soft amber badges |
| `--color-text` | `#1A1816` | **Deep Espresso Ink** — body copy, table cells, and tabular KES figures |
| `--color-text-muted` | `#635D55` | **Warm Taupe-Slate** — secondary descriptions and metadata |
| `--color-secondary` | `#3D3832` | **Warm Umber** — secondary outline buttons and chart bars |
| `--color-border` | `#E5E0D8` | **Warm Stone Hairline** — crisp `1px` architectural borders |
| `--color-success` | `#2E6F40` | **Botanical Sage** — `Paid` badges and collected rent |
| `--color-warning` | `#C98236` | **Warm Amber** — `Partial` balances |
| `--color-danger` | `#B83A3A` | **Terracotta Crimson** — `Arrears` badges and invalid meter alerts |

Additional material tokens (`--color-model-*`) describe the 3D apartment model: warm stone
`#E5DFD3`, pavement `#CFC8BA`, sage foliage `#58735B`, umber trunks `#3D3832`, concrete slabs
`#ECE7DD`, travertine `#D8D0C2`, charcoal `#262320`, tanks `#22201E`, solar glass `#26323D`, silver
frames `#C7C2B8`, and the amber bay glow `#D98A2B`. No `.tsx` file hardcodes a hex value, font name,
pixel radius, or shadow string.

---

## 4. Spacing

| Token | Value | Tailwind utility example |
| --- | --- | --- |
| `--space-xs` | `0.25rem` / `4px` | `p-xs`, `gap-xs` |
| `--space-sm` | `0.5rem` / `8px` | `p-sm`, `gap-sm` |
| `--space-md` | `1rem` / `16px` | `p-md`, `gap-md` |
| `--space-lg` | `1.5rem` / `24px` | `p-lg`, `gap-lg` |
| `--space-xl` | `2rem` / `32px` | `p-xl`, `gap-xl` |
| `--space-2xl` | `3rem` / `48px` | `p-2xl`, `gap-2xl` |

The `--space-*` variables are mapped to Tailwind's `--spacing-*` namespace so `xs`, `sm`, `md`,
`lg`, `xl`, and `2xl` work consistently across padding, margin, gap, and sizing utilities.

---

## 5. Border Radius

| Token | Value | Tailwind utility | Usage |
| --- | --- | --- | --- |
| `--radius-sm` | `0.5rem` / `8px` | `rounded-sm` | Inputs, badges |
| `--radius-md` | `0.75rem` / `12px` | `rounded-md` | Buttons, nav controls |
| `--radius-lg` | `1rem` / `16px` | `rounded-lg` | Cards |
| `--radius-xl` | `1.5rem` / `24px` | `rounded-xl` | Feature panels |
| `--radius-full` | `9999px` | `rounded-full` | Status badges, role toggles |

---

## 6. Shadows

| Token | Value | Tailwind utility | Usage |
| --- | --- | --- | --- |
| `--shadow-card` | `0 1px 3px rgba(17, 22, 29, 0.05), 0 1px 2px rgba(17, 22, 29, 0.03)` | `shadow-card` | Cards, buttons |
| `--shadow-elevated` | `0 12px 28px -6px rgba(17, 22, 29, 0.10), 0 4px 10px -3px rgba(17, 22, 29, 0.05)` | `shadow-elevated` | Showcase frames, dropdown menus, mobile shell |
| `--shadow-focus` | `0 0 0 3px rgba(201, 130, 54, 0.32)` | `.focus-ring` | Keyboard focus treatment |

`.focus-ring:focus-visible` applies `--shadow-focus`, removes the browser outline, and moves the
border to `--color-accent`.

---

## 7. Layout & State Tokens

| Token | Value | Purpose |
| --- | --- | --- |
| `--container-page` | `80rem` / `1280px` | Centered landing / workspace shell (`max-w-page`) |
| `--container-mobile` | `27.5rem` / `440px` | Caretaker mobile shell (`max-w-mobile`) |
| `--container-copy` | `36rem` / `576px` | Paragraph measure (`max-w-copy`) |
| `--container-stat-strip` | `32rem` / `512px` | Hero stat strip (`max-w-stat-strip`) |
| `--nav-height` | `4.25rem` / `68px` | Sticky top navigation height at rest (hairline included) |
| `--nav-height-condensed` | `3.5rem` / `56px` | Sticky navigation height after scrolling past `24px` |
| `--shell-min-height` | `calc(100vh - 8rem)` | Minimum height for the caretaker shell |
| `--opacity-disabled` | `0.45` | Disabled control opacity |

---

## 8. Component State Contract

Every interactive element must define the following states:

- **Hover** — shift the background tint and/or increase border contrast. Boxes and cards also use
  `.pulse-box` for the Warm Amber-Gold hover pulse described in Section 9.
- **Focus** — use the `.focus-ring` class. `focus-visible` renders the accent focus ring from
  `--shadow-focus`.
- **Disabled** — apply `disabled` to the native control, use `--opacity-disabled` (`45%`), and show
  `cursor-not-allowed`. The Role Preview Toggle is disabled whenever **Product Showcase** is active.
- **Error** — use `--color-danger` for the border, the inline message, and the error badge. Meter
  inputs also set `aria-invalid` and point `aria-describedby` at the inline validation message.
  Error inputs use `.focus-ring-danger`, which keeps the danger border while still rendering the
  `--shadow-focus` ring.

### Screen-level behavior

| Surface | Width | Contents |
| --- | --- | --- |
| Navbar | Full width, `68px` → `56px` on scroll | Warm Alabaster glass bar: espresso brand and active pills, view switcher, owner dropdown, role preview, espresso Book a Viewing CTA, theme toggle |
| Footer | Full width | Deep Espresso-Black bar: amber brand badge, Ruiru location, 2026 copyright, oversized KodiFlow display wordmark |
| Product Showcase | Centered `1280px` | Warm Alabaster hero, Gallery White stage, stone-mist 4-column feature band, asymmetric Bento grid |
| Landlord Dashboard | Centered `1280px` | Owner header, 4 KPI cards, 8/4 analytics, full-width ledger |
| Caretaker Field View | Centered `440px` | Water / Electricity switcher, meter cards, validation, 3-tab bottom nav |

### App state wiring

`src/App.tsx` owns four pieces of state:

1. `view` — `showcase` or `workspace`.
2. `ownerId` — `kamau` or `wanjiku`; drives all workspace copy, KPIs, and ledger data.
3. `role` — `landlord` or `caretaker`; resolves to `LandlordDashboard` or `CaretakerView` while in
   the Live Workspace.
4. `theme` — initialized strictly to `light`; the toggle is retained but the Warm Editorial Luxury
   palette is mode-independent. `KodiContext` never reads `prefers-color-scheme`; it only syncs the
   current `theme` onto `data-theme` via `document.documentElement.setAttribute('data-theme', theme)`.

Changing any of these updates the shell immediately, with `motion/react` driving the page
crossfade.

---

## 9. Motion Language

KodiFlow uses **Kinetic Minimalism**: short, purposeful movement that clarifies state changes and
never distracts from financial data. `MotionConfig reducedMotion="user"` in `src/App.tsx` respects
the operating system preference for every animation below.

### Attention seekers

Reusable primitives live in `src/components/AttentionSeekers.tsx`.

| Primitive | Motion | Applied to |
| --- | --- | --- |
| `pulse` | `scale: [1, 1.04, 1]` plus an expanding ring on dots | Live Workspace status dot, Explore Live Workspace CTA, arrears summary badges |
| `bounce` | Gentle `y` / `x` keyframes; spring `scale: [0.85, 1.08, 1]` on save | CTA arrow, hero scroll cue, Saved confirmation |
| `swing` | Top-hinged `rotate: [0, 14, -12, 8, -5, 0]` | Arrears alert bell, WhatsApp send icon, Photo Proof camera badge |
| `fading` | `opacity: 0, y: 14` → `opacity: 1, y: 0`, staggered | Feature band and Bento cards on `whileInView` (`once`, `amount: 0.2`) |
| breathing | `opacity: [0.55, 1, 0.55]` | Live sync indicators |

### Choreography

- **Page transitions** — `<AnimatePresence mode="wait">` crossfade with an `8px` vertical slide.
- **KPI counters** — `useSpring` + `useTransform` inside a tabular-nums `motion.span`.
- **Pills** — Shared `layoutId` springs (`stiffness: 420`, `damping: 34`) for navbar view/role
  controls, building tabs, ledger sub-tabs, utility toggles, and the caretaker bottom navigation.
- **Overlays** — Backdrop fade with a spring slide-in drawer (`x: "100%"` → `0`) and spring
  scale-in modals (`scale: 0.96` → `1`).

### Pointer & scroll primitives

Reusable primitives live in `src/components/MotionPrimitives.tsx` and
`src/components/SmoothScroll.tsx`. Every pointer-tracking effect disables itself when
`useReducedMotion()` is true or the device reports `(pointer: coarse)`.

| Primitive | Behavior | Applied to |
| --- | --- | --- |
| `SmoothScroll` | `lenis` inertia scrolling driven by a `requestAnimationFrame` loop with cleanup; skipped entirely under `prefers-reduced-motion: reduce` (`html { scroll-behavior: smooth }` remains the fallback) | `src/App.tsx` shell |
| `MagneticButton` | Cursor offset within a `140px` radius pulled through `useMotionValue` + `useSpring` (`stiffness: 280`, `damping: 20`), capped at `±8px`, snapping back on `onMouseLeave` | "Explore Live Workspace", "Book a Viewing", "Record Payment", "Save Reading" |
| `TiltSpotlightCard` | 3D tilt (`rotateX` / `rotateY` capped at `±4deg` via springs) plus a cursor spotlight (`radial-gradient(260px circle at var(--mouse-x) var(--mouse-y), rgba(201, 130, 54, 0.32), transparent 80%)`) rendered by the `.spotlight-card` utility | Bento cards on the showcase and the 4 KPI cards on the landlord dashboard |
| `ScrollReveal` | `opacity: 0, y: 18` → `opacity: 1, y: 0` once in view (`once`, `amount: 0.18`, `duration: 0.35`) | Showcase feature band, Bento cards, KPI cards |
| `CustomCursor` | `18px` Warm Amber-Gold ring trailing the pointer with springs, scaling `1.5×` over interactive elements; `pointer-events-none fixed z-50`, rendered only under `@media (pointer: fine)` | App shell |
| `BackToTopButton` | `AnimatePresence` fade/scale in after `window.scrollY > 320`; espresso fill, alabaster icon, amber hover border; smooth-scrolls to top | App shell |

The navbar itself is a shrinking sticky glass bar: `useScroll()` + `useMotionValueEvent` animate
its height from `--nav-height` to `--nav-height-condensed` after `24px` of scroll, applying
`backdrop-blur-md` (`.navbar-glass`) and a crisp bottom border. The Owner Portfolio dropdown is
wrapped in `AnimatePresence` with `opacity: 0, y: -6, scale: 0.97` → `opacity: 1, y: 0, scale: 1`
over `0.16s`.

### CSS hover pulse

Every card and box carries the `.pulse-box` utility. On hover it lifts `2px`, switches its border
to Warm Amber-Gold, and runs the `kodi-box-pulse` keyframes: an expanding `10px` amber ring
(`rgba(201, 130, 54, 0.32)` fading to transparent) that settles back to `--shadow-card`. Applied to
the product stage, simulator summary, Bento cards, KPI cards, chart and KPLC panels, ledger
containers, meter and info cards, expense cards, the invoice statement boxes, the payment form, the
WhatsApp preview, the 3D HUD card, and the expense modal.
