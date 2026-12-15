# KodiFlow Design System

KodiFlow is the centralized workspace for apartment and hostel operations: rent, utilities,
expenses, tenants, and multi-owner reporting. This document is the single source of truth for the
visual language used by the static navigation shell and screen shells.

The active theme is **Cream-White & Muted Royal Blue (calm, low-glare light mode)**: a warm
`#F6F3EC` canvas, soft cream-white `#FCFBF7` cards and header, muted slate-royal blue `#2C5AA0`
for brand actions, and desaturated teal / amber / red reserved strictly for financial status. The
app is locked to this light theme; there is no dark-mode toggle.

All tokens live in `src/index.css`. Component files consume semantic Tailwind utilities or CSS
variables only. No `.tsx` file may contain a raw hex color, font family, pixel radius, or shadow
string outside the printable statement documents.

---

## 1. Font Loading

Loaded via a Google Fonts `<link>` in `index.html`:

```html
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet" />
```

| Role | Token | Family |
| --- | --- | --- |
| Display / headings | `--font-display` | `'Plus Jakarta Sans', sans-serif` |
| Body / buttons / tabs / labels | `--font-sans` | `'Inter', sans-serif` |
| Currency, counts, meter readings | `--font-mono` | `'JetBrains Mono', monospace` |

`h1` and `h2` use `--font-display` at weight `700` with tight tracking
(`letter-spacing: -0.03em`), `line-height: 1.08`. `h3`, `body`, `button`, `input`, `select`, and
`textarea` use `--font-sans`. Font families are exposed as `font-display`, `font-sans`,
`font-heading`, `font-body`, and `font-mono` utilities. Every KES amount, unit count, and meter
reading uses `--font-mono` with `font-variant-numeric: tabular-nums`.

---

## 2. Typography Scale

### Display Headings — Plus Jakarta Sans

| Style | Class | Size | Weight | Line height | Letter spacing | Usage |
| --- | --- | --- | --- | --- | --- | --- |
| Hero Display | `.text-hero` | `clamp(2.25rem, 5.4vw, 3.6rem)` | `800` | `1.05` | `-0.035em` | Showcase hero headline |
| Page Title (H1) | `.text-title` | `clamp(1.5rem, 4.2vw, 1.875rem)` | `700` | `1.2` | `-0.03em` | Dashboard, workspace and owner titles |
| Section Heading (H2) | `.text-section` | `1.25rem` / `20px` | `700` | `1.3` | `-0.02em` | Section and card headings |

### Body — Inter

| Style | Class | Size | Weight | Line height | Usage |
| --- | --- | --- | --- | --- | --- |
| Body Default | `.text-body` | `0.9375rem` / `15px` | `400` | `1.55` | Paragraphs, descriptions |
| UI Label / Table Cell | `.text-label` | `0.875rem` / `14px` | `500` | `1.4` | Labels, table cells, nav items |
| Micro Caption / Badge | `.text-caption` | `0.75rem` / `12px` | `600` | `1.35` | Captions, badges, metadata |

### Monospace — JetBrains Mono

| Style | Class | Size | Weight | Line height | Numeric | Usage |
| --- | --- | --- | --- | --- | --- | --- |
| KPI Currency Total | `.text-kpi` | `clamp(1.0625rem, 4.6vw, 1.75rem)` | `700` | `1.15` | `tabular-nums` | KPI totals |
| Amounts / Readings / M-Pesa | `.text-amount` | `0.875rem` / `14px` | `500` | `1.4` | `tabular-nums` | KES amounts, m³ / kWh readings, M-Pesa codes |

Headings always render in primary ink (`#182232`), never in brand fill; the muted Royal Blue is
reserved for actions, active tabs, and interactive accents.

---

## 3. Color Palette

The interface follows **Cream-White & Muted Royal Blue**: soft cream-white surfaces on a warm
paper canvas, deep slate ink, a toned-down slate-royal blue as the primary brand and action color,
and a muted steel-blue accent. `@theme inline` maps the tokens into Tailwind utilities such as
`bg-primary`, `text-text-muted`, `bg-accent-soft`, and `border-border`.

| Token | Value | Semantic usage |
| --- | --- | --- |
| `--color-primary` | `#2C5AA0` | **Muted Royal Blue** — primary action buttons, active pill tabs, brand icon chips, active navigation |
| `--color-primary-hover` | `#234882` | **Deep Slate-Royal** — primary button hover |
| `--color-primary-contrast` | `#FCFBF7` | **Cream White** — text and icons on Royal Blue surfaces |
| `--color-background` | `#F6F3EC` | **Warm Cream Canvas** — app background |
| `--color-surface` | `#FCFBF7` | **Soft Cream-White** — sticky header, bottom navbar, cards, drawers, modals, inputs |
| `--color-surface-subtle` | `#EFECE4` | **Warm Hover Surface** — segmented tracks, table headers, row hover |
| `--color-accent` | `#5B7699` | **Muted Steel Blue** — eyebrows, brand accents, focus-adjacent highlights, hover borders |
| `--color-accent-hover` | `#46617F` | **Deep Steel Blue** — accent hover |
| `--color-accent-soft` | `#E8ECF1` | **Soft Blue-Grey Wash** — icon badges and subtle active pills |
| `--color-accent-text` | `#3E5A78` | **Steel Ink** — text on soft accent badges |
| `--color-text` | `#182232` | **Slate Ink** — primary text, headings, table cells |
| `--color-text-muted` | `#566376` | **Muted Slate** — secondary text, metadata |
| `--color-secondary` | `#3D4A5C` | **Deep Slate** — secondary outline buttons, chart bars |
| `--color-border` | `#E2DDD2` | **Warm Hairline** — `1px` borders on cards, header, bottom nav, inputs |
| `--color-success` | `#277A72` | **Collected Teal** — Paid badges, collected rent, overpayments |
| `--color-success-soft` | `#E6F2F0` | **Pastel Teal** — collected / paid badge background |
| `--color-warning` | `#B56E18` | **Arrears Amber** — prior arrears, partial balances |
| `--color-warning-soft` | `#F8EFE2` | **Pastel Amber** — prior arrears badge background |
| `--color-danger` | `#B83B3B` | **Unpaid Red** — current unpaid balances, overdue and invalid meter alerts |
| `--color-danger-soft` | `#F9E8E8` | **Pastel Red** — current unpaid badge background |
| `--color-info` | `#4A6E8A` | **Info Slate Blue** — informational badges and repair-in-progress states |

The sticky header and bottom navigation bar are fully opaque cream-white with a
`1px solid #E2DDD2` border: `--header-surface: #FCFBF7` and `--header-border: #E2DDD2`. There is
zero translucent scroll bleed and no pure-white glare. The app is locked to this light theme:
there is no dark mode and no theme toggle.

Additional material tokens (`--color-model-*`) describe the 3D apartment model in warm
architectural tones: stone `#E4DFD5`, pavement `#D6CFC2`, sage foliage `#6B8A76`, warm trunks
`#4A4136`, concrete slabs `#EFEBE2`, travertine `#DED6C8`, charcoal `#2B2F36`, tanks `#1E242C`,
solar glass `#34465C`, silver frames `#9A938A`, and the muted blue bay glow `#2C5AA0`.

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
| `--shadow-card` | `0 1px 3px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.04)` | `shadow-card` | Cards, buttons |
| `--shadow-elevated` | `0 12px 28px -6px rgba(15, 23, 42, 0.12), 0 4px 10px -3px rgba(15, 23, 42, 0.06)` | `shadow-elevated` | Showcase frames, dropdown menus, mobile shell |
| `--shadow-focus` | `0 0 0 3px rgba(44, 90, 160, 0.28)` | `.focus-ring` | Keyboard focus treatment |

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

### Mobile layout contract (360px–430px)

- Every button, building switcher, dropdown, tab, and nav item has a minimum `44px` touch target
  (`min-h-11`, `min-h-14` for bottom-nav items).
- Landlord KPIs render as a 2-column grid (`grid-cols-2`); the final odd card spans both columns.
  KPI amount type is fluid (`.text-kpi` clamps) so KES totals never overflow their card.
- The unit rent roll renders as stacked cards below `md` (no horizontal overflow); the full table
  is desktop-only. Building switchers and filter chips stay horizontally scrollable with tall
  touch targets.
- A fixed bottom navigation bar (Dashboard / Units / Billing / Reports / Settings) appears below
  `md`, on a solid cream-white surface with a top hairline and `pb-safe` (safe-area inset). It is
  hidden inside the caretaker field view, which owns its own 3-tab bottom navigation. Every item
  is at least `44px` tall with the icon stacked above its label.
- The Landlord Dashboard upper navigation is a 5-column underline bar (Overview / Billing /
  Arrears / Utilities / KRA Tax) with thin icons stacked above compact labels and a
  `2px solid #2C5AA0` underline on the active tab.
- Tenant statement tables drop their minimum width and tighten cell padding below `sm`.

---

## 8. Component State Contract

Every interactive element must define the following states:

- **Hover** — shift the background tint and/or increase border contrast. Boxes and cards also use
  `.pulse-box` for the muted steel-blue hover pulse described in Section 9.
- **Focus** — use the `.focus-ring` class. `focus-visible` renders the Royal Blue focus ring from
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
| Navbar | Full width, `68px` → `56px` on scroll | Solid cream-white bar: `[K]` KodiFlow brand chip, view switcher, owner workspace menu, role preview, owner sign-in/out. No theme toggle. Below `md`, primary destinations move to the bottom bar |
| Mobile bottom nav | Full width, fixed | Dashboard / Units / Billing / Reports / Settings with `min-h-14`, solid cream-white surface, top hairline, safe-area padding |
| Footer | Full width | Deep slate bar: steel-blue brand badge, Ruiru location, 2026 copyright, oversized KodiFlow display wordmark |
| Product Showcase | Centered `1280px` | Warm cream canvas hero, cream-white stage, warm feature band, asymmetric Bento grid |
| Landlord Dashboard | Centered `1280px` | Workspace row, action row, 5-tab underline bar, 2-column mobile KPI grid, 8/4 analytics, full-width ledger with mobile unit cards |
| Caretaker Field View | Centered `440px` | Water / Electricity switcher, meter cards, validation, 3-tab bottom navigation with safe-area padding |
| Tenant Portal | Centered `1280px` | Tenant auth tabs, statement, payment flow, repair tracker |

### App state wiring

`src/App.tsx` owns three pieces of state:

1. `view` / `activePage` — `showcase` or `workspace`.
2. `ownerId` / `activeWorkspace` — drives all workspace copy, KPIs, and ledger data.
3. `role` / `activeRole` — `landlord` or `caretaker`; resolves to `LandlordDashboard` or
   `CaretakerView` while in the Live Workspace.

`KodiContext` additionally shares `dashboardSection` between the dashboard's upper tabs and the
mobile bottom navigation, so Dashboard / Units / Billing / Reports / Settings can deep-link into
the matching Landlord Dashboard section. The app is locked to the cream-white light theme.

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
  controls, building tabs, ledger sub-tabs, utility toggles, bottom navigation, and mobile nav.
- **Overlays** — Backdrop fade with a spring slide-in drawer (`x: "100%"` → `0`) and spring
  scale-in modals (`scale: 0.96` → `1`).

### Pointer & scroll primitives

Reusable primitives live in `src/components/MotionPrimitives.tsx` and
`src/components/SmoothScroll.tsx`. Every pointer-tracking effect disables itself when
`useReducedMotion()` is true or the device reports `(pointer: coarse)`.

| Primitive | Behavior | Applied to |
| --- | --- | --- |
| `SmoothScroll` | `lenis` inertia scrolling driven by a `requestAnimationFrame` loop with cleanup; skipped entirely under `prefers-reduced-motion: reduce` | `src/App.tsx` shell |
| `MagneticButton` | Cursor offset within a `140px` radius pulled through `useMotionValue` + `useSpring`, capped at `±8px`, snapping back on `onMouseLeave` | "Explore Live Workspace", "Book a Viewing", "Record Payment", "Save Reading" |
| `TiltSpotlightCard` | 3D tilt (`rotateX` / `rotateY` capped at `±4deg`) plus a cursor spotlight rendered by the `.spotlight-card` utility in muted steel blue | Bento cards on the showcase and the KPI cards on the landlord dashboard |
| `ScrollReveal` | `opacity: 0, y: 18` → `opacity: 1, y: 0` once in view | Showcase feature band, Bento cards, KPI cards |
| `CustomCursor` | `18px` muted steel-blue ring trailing the pointer with springs, scaling `1.5×` over interactive elements | App shell |
| `BackToTopButton` | `AnimatePresence` fade/scale in after `window.scrollY > 320` | App shell |

The navbar is a shrinking sticky bar: `useScroll()` + `useMotionValueEvent` animate its height
from `--nav-height` to `--nav-height-condensed` after `24px` of scroll. The header surface is
solid cream-white (never translucent), so content never bleeds through while scrolling.

### CSS hover pulse

Every card and box carries the `.pulse-box` utility. On hover it lifts `2px`, switches its border
to muted steel blue, and settles back to `--shadow-card`. Applied to the product stage, simulator summary,
Bento cards, KPI cards, chart and KPLC panels, ledger containers, meter and info cards, expense
cards, invoice statement boxes, payment form, WhatsApp preview, 3D HUD card, and expense modal.
