# SGA Renacer: design system

Generated with the **UI UX Pro Max** skill (`.agents/skills/ui-ux-pro-max`) and adapted to this app.

## Decision summary

| Area | Choice | Why |
|------|--------|-----|
| Pattern | App Shell: sidebar, filter/search bar, data table, detail panel | Internal operations tool. Scan speed, keyboard use and density matter more than marketing. |
| Style | Accessible & Ethical, flat | 4.5:1 contrast, visible focus rings, reduced motion, no decorative shadows or blur. |
| Dials | density 8/10 (dense dashboard), motion 2/10 (subtle) | Tables and forms are the main work surface. |
| Palette | Compassion teal/cyan primary + action orange, cool neutrals | Skill palette for nonprofits/charities. The primary was darkened from `#0891B2` to `#0E7490` so white text meets 4.5:1 (5.36:1). |
| Typography | Fira Sans (UI/body) + Fira Code (numbers, codes, IDs) | "Dashboard Data" pairing: Dashboards, analytics, admin panels. |
| Spacing | 2 / 4 / 8 / 12 / 16 / 24 / 32 px | Dense spacing scale from `--density 8`. |

Rejected candidates: the first query ("internal operations management dashboard nonprofit") returned an education palette with Cormorant Garamond/Crimson Pro serif fonts, which do not suit dense tables. The "admin back-office data dashboard" query returned "Dark Mode (OLED)" with light mode marked not recommended, which breaks the app's light/dark toggle.

## Tokens implemented (`src/style.css`)

Semantic tokens (`--color-*`, `--space-*`, `--radius-*`, `--motion-*`, `--font-*`) come from the skill. The legacy names (`--bg-base`, `--bg-card`, `--text-primary`, `--text-muted`, `--accent-color`, `--card-border`…) are now aliases, so existing views keep working.

| Token | Light | Dark | Contrast check |
|-------|-------|------|----------------|
| `--color-primary` / `--accent-color` | `#0E7490` | `#38BDF8` | on-primary 5.36:1 (white) / 7.83:1 (`#04202E`) |
| `--color-on-primary` / `--on-accent` | `#FFFFFF` | `#04202E` | |
| `--color-background` / `--bg-base` | `#F3F7F9` | `#09090B` | |
| `--color-card` / `--bg-card` | `#FFFFFF` | `#121214` | |
| `--color-foreground` / `--text-primary` | `#13232B` | `#EDEDEF` | 15:1 / 16:1 |
| `--color-muted-foreground` / `--text-muted` | `#475569` | `#A1A1AA` | 7.1:1 / 7.3:1 |
| `--color-border` / `--card-border` | `#D5E1E7` | `#26262A` | |
| `--color-destructive` / `--input-error` | `#B42318` | `#FDA29B` | |
| `--color-success` | `#15803D` | `#4ADE80` | |
| `--color-ring` / `--focus-ring` | `#0E7490` | `#7DD3FC` | |

Dark mode uses neutral near-black surfaces (zinc scale, no teal tint) with a sky-blue accent. Note: in dark mode the accent is light, so text on accent fills must use `var(--on-accent)`, not `text-white` / `#fff`.

## UX guidelines applied

- **Accessibility:** global `:focus-visible` ring; skip link ("Saltar al contenido"); `aria-current="page"` on the active nav link; `aria-expanded` on nav groups; `aria-hidden` on decorative icons; global `prefers-reduced-motion`.
- **Tables** (`.list-table`, `.table-shell`, `.table-soft`, `.flat-table`): tabular figures; `.num` / `.text-right` cells right-aligned; compact 33px header on the `--table-head` background; row hover; `colspan` rows styled as empty or loading states; `.state-empty`, `.state-loading` and `.skeleton` helpers.
- **Forms:** 40px controls, 8px radius, labels always visible, `:user-invalid` / `aria-invalid` red border, `.field-error` / `.field-help` helpers for inline errors with `aria-describedby`. Forms still keep what the user typed (no reset on error).
- **Dialogs:** `v-dialog-focus` directive (`src/utils/dialogFocus.ts`) moves focus into the dialog, keeps Tab inside it, closes on Escape when given a handler, and returns focus to the control that opened it. It is applied to ModalEditar, ModalEntregaSolicitud and HelpButton. Native `<dialog>` elements get the same surface styles.
- **Buttons:** `btn-*` use an 8px radius, a 40px minimum height and 150ms transitions; disabled or `aria-busy` buttons look dimmed; new `.btn-danger` and `.btn-sm`.
- **Sidebar navigation:** shared `.nav-link` / `.nav-group-title` / `.nav-sublist` / `.nav-badge` classes; the active item gets an accent tint plus a 3px indicator bar. All colors come from tokens, with no theme branching in the template.

## Raw skill output

~~~~text
## Design System: SGA Renacer

### Design Dials
- **Motion:** 2/10 — Subtle
- **Density:** 8/10 — Dense / Dashboard

### Pattern
- **Name:** App Shell (Sidebar + Filterable Data Table + Detail Panel)
- **Conversion Focus:** Internal application workflow — optimize for scan speed, keyboard navigation, and data density rather than marketing conversion.
- **CTA Placement:** Toolbar action buttons (no marketing hero or trial CTA)
- **Color Strategy:** High-contrast neutral surfaces, crisp 1px borders, semantic status badges
- **Sections:** Sidebar / Top Navigation > Filter & Search Bar > KPI / Status Strip > Primary Data Table > Detail Panel

### Style
- **Name:** Accessible & Ethical
- **Mode Support:** Light supported | Dark supported
- **Keywords:** Accessible, inclusive interface, high contrast, large text (16px+), keyboard navigation, screen reader friendly, accessibility standards aware, focus state, semantic
- **Best For:** Government, healthcare, education, inclusive products, large audience, legal compliance, public
- **Performance:** cost:low|drivers:none | **Accessibility:** risk:low|requires:contrast-text-4.5,keyboard,visible-focus,reduced-motion

### Colors
| Role | Hex | CSS Variable |
|------|-----|--------------|
| Primary | `#0891B2` | `--color-primary` |
| On Primary | `#000000` | `--color-on-primary` |
| Secondary | `#22D3EE` | `--color-secondary` |
| On Secondary | `#0F172A` | `--color-on-secondary` |
| Accent/CTA | `#EA580C` | `--color-accent` |
| On Accent/CTA | `#000000` | `--color-on-accent` |
| Background | `#ECFEFF` | `--color-background` |
| Foreground | `#164E63` | `--color-foreground` |
| Card | `#FFFFFF` | `--color-card` |
| Card Foreground | `#164E63` | `--color-card-foreground` |
| Muted | `#E8F1F6` | `--color-muted` |
| Muted Foreground | `#475569` | `--color-muted-foreground` |
| Border | `#A5F3FC` | `--color-border` |
| Destructive | `#DC2626` | `--color-destructive` |
| On Destructive | `#FFFFFF` | `--color-on-destructive` |
| Ring | `#0891B2` | `--color-ring` |

*Notes: Compassion blue + action orange [Accent adjusted from #F97316]*

### Typography
- **Heading:** Fira Code
- **Body:** Fira Sans
- **Mood:** dashboard, data, analytics, code, technical, precise
- **Best For:** Dashboards, analytics, data visualization, admin panels
- **Google Fonts:** https://fonts.googleapis.com/css2?family=Fira+Code:wght@400;500;600;700&family=Fira+Sans:wght@300;400;500;600;700&display=swap
- **CSS Import:**
```css
@import url('https://fonts.googleapis.com/css2?family=Fira+Code:wght@400;500;600;700&family=Fira+Sans:wght@300;400;500;600;700&display=swap');
```

### Key Effects
Clear focus rings (3-4px), ARIA labels, skip links, responsive design, reduced motion, 44x44px touch targets

### Motion
**Scroll Reveal** (Subtle) — Trigger: scroll (viewport enter) | Duration: 300-400ms | Easing: `power1.out`
```js
gsap.from(el, { opacity: 0, y: 12, duration: 0.35, ease: 'power1.out', scrollTrigger: { trigger: el, start: 'top 90%', toggleActions: 'play none none reverse' } });
```
*Framework notes: Requires the ScrollTrigger plugin registered once via gsap.registerPlugin(ScrollTrigger); Use matchMedia('(prefers-reduced-motion: reduce)') to skip non-essential motion and render the final state immediately*
- ✅ Keep the y offset small (8-16px) so it reads as a fade, not a slide
- ❌ Don't reveal below-the-fold content needed for SEO/crawlers as invisible-by-default without a no-JS fallback

### Avoid (Anti-patterns)
- No impact data
- Hidden financials

### Pre-Delivery Checklist
- [ ] No emojis as icons (use SVG: Heroicons/Lucide)
- [ ] cursor-pointer on all clickable elements
- [ ] Hover states with smooth transitions (150-300ms)
- [ ] Light mode: text contrast 4.5:1 minimum
- [ ] Focus states visible for keyboard nav
- [ ] prefers-reduced-motion respected
- [ ] Responsive: 375px, 768px, 1024px, 1440px

~~~~

### Tokens (`--tokens css`)
~~~~css
/* Design Tokens - Auto-generated */
/* Do not edit directly - modify tokens.json instead */

/* === PRIMITIVES === */
:root {

}

/* === SEMANTIC === */
:root {
  --color-primary: #0891B2;
  --color-on-primary: #000000;
  --color-secondary: #22D3EE;
  --color-on-secondary: #0F172A;
  --color-accent: #EA580C;
  --color-on-accent: #000000;
  --color-background: #ECFEFF;
  --color-foreground: #164E63;
  --color-card: #FFFFFF;
  --color-card-foreground: #164E63;
  --color-muted: #E8F1F6;
  --color-muted-foreground: #475569;
  --color-border: #A5F3FC;
  --color-destructive: #DC2626;
  --color-on-destructive: #FFFFFF;
  --color-ring: #0891B2;
  --font-heading: "Fira Code", monospace;
  --font-body: "Fira Sans", sans-serif;
  --space-xs: 2px;
  --space-sm: 4px;
  --space-md: 8px;
  --space-lg: 12px;
  --space-xl: 16px;
  --space-2xl: 24px;
  --space-3xl: 32px;
}

/* === COMPONENTS === */
:root {

}
~~~~

### Typography search
~~~~text
## UI Pro Max Search Results
**Domain:** typography | **Query:** dashboard data dense professional
**Source:** typography.csv | **Found:** 1 results

### Result 1
- **Font Pairing Name:** Dashboard Data
- **Category:** Mono + Sans
- **Heading Font:** Fira Code
- **Body Font:** Fira Sans
- **Mood/Style Keywords:** dashboard, data, analytics, code, technical, precise
- **Best For:** Dashboards, analytics, data visualization, admin panels
- **Google Fonts URL:** https://fonts.googleapis.com/css2?family=Fira+Code:wght@400;500;600;700&family=Fira+Sans:wght@300;400;500;600;700&display=swap
- **CSS Import:** @import url('https://fonts.googleapis.com/css2?family=Fira+Code:wght@400;500;600;700&family=Fira+Sans:wght@300;400;500;600;700&display=swap');
- **Tailwind Config:** fontFamily: { mono: ['Fira Code', 'monospace'], sans: ['Fira Sans', 'sans-serif'] }
- **Notes:** Fira family cohesion. Code for data, Sans for labels.

~~~~

### UX searches
~~~~text
## UI Pro Max Search Results
**Domain:** ux | **Query:** inline form validation error
**Source:** ux-guidelines.csv | **Found:** 2 results

### Result 1
- **Category:** Forms / Accessibility
- **Issue:** Focusable Error Summary
- **Platform:** Web
- **Description:** An error summary for failed validation complements inline field errors and must be easy to find by keyboard and screen reader users
- **Do:** Place it at the top of the form; move focus to its heading or container after failed submit; link each item to its invalid field; retain inline errors
- **Don't:** Replace inline errors with a visual-only summary or move focus on every blur
- **Code Example Good:** <div role="alert" tabindex="-1" aria-labelledby="error-title"><h2 id="error-title">There is a problem</h2><a href="#email">Enter an email address</a></div>
- **Code Example Bad:** Toast only with no field links or focus target
- **Severity:** High

### Result 2
- **Category:** Forms
- **Issue:** Inline Validation
- **Platform:** All
- **Description:** Validate as user types or on blur
- **Do:** Validate on blur for most fields
- **Don't:** Validate only on submit
- **Code Example Good:** onBlur validation
- **Code Example Bad:** Submit-only validation
- **Severity:** Medium

## UI Pro Max Search Results
**Domain:** ux | **Query:** data table dense numeric
**Source:** ux-guidelines.csv | **Found:** 2 results

### Result 1
- **Category:** Responsive
- **Issue:** Table Handling
- **Platform:** Web
- **Description:** Tables can overflow on mobile
- **Do:** Use horizontal scroll or card layout
- **Don't:** Wide tables breaking layout
- **Code Example Good:** overflow-x-auto wrapper
- **Code Example Bad:** Table overflows viewport
- **Severity:** Medium

### Result 2
- **Category:** Data Entry
- **Issue:** Bulk Actions
- **Platform:** Web
- **Description:** Editing one by one is tedious
- **Do:** Allow multi-select and bulk edit
- **Don't:** Single row actions only
- **Code Example Good:** Checkbox column + Action bar
- **Code Example Bad:** Repeated actions per row
- **Severity:** Low

## UI Pro Max Search Results
**Domain:** ux | **Query:** empty state loading skeleton
**Source:** ux-guidelines.csv | **Found:** 2 results

### Result 1
- **Category:** Feedback
- **Issue:** Empty States
- **Platform:** All
- **Description:** Guide users when no content exists
- **Do:** Show helpful message and action
- **Don't:** Blank empty screens
- **Code Example Good:** No items yet. Create one!
- **Code Example Bad:** Empty white space
- **Severity:** Medium

### Result 2
- **Category:** Feedback
- **Issue:** Loading Indicators
- **Platform:** All
- **Description:** Loading feedback should match the expected wait and avoid flashing for near-instant work
- **Do:** Follow platform and component guidance; preserve layout focus and accessible busy status
- **Don't:** Apply one timing threshold to every operation or leave long waits unexplained
- **Code Example Good:** Stable skeleton or progress with aria-busy
- **Code Example Bad:** Flickering spinner or frozen UI
- **Severity:** High

## UI Pro Max Search Results
**Domain:** ux | **Query:** focus trap modal dialog
**Source:** ux-guidelines.csv | **Found:** 2 results

### Result 1
- **Category:** Accessibility
- **Issue:** Modal Dialog Focus
- **Platform:** Web
- **Description:** A modal dialog must move focus inside on open, trap Tab while open and return focus to its opener on close
- **Do:** Move focus into the dialog when it opens; keep Tab and Shift+Tab inside while it is open; close it with Escape; on close return focus to the control that opened it, or to the next logical element if that control is gone
- **Don't:** Leave focus on the page behind the dialog, let Tab reach background content, or reset focus to the top of the page after closing
- **Code Example Good:** dialog.showModal(); dialog.addEventListener('close', () => opener.focus());
- **Code Example Bad:** <div class="modal" style="display:block"> with no focus move or Escape handling
- **Severity:** High

### Result 2
- **Category:** Interaction
- **Issue:** Focus States
- **Platform:** All
- **Description:** Keyboard focus, including controls inside a modal, needs a visible indicator
- **Do:** Use a visible focus ring on every interactive control, including modal controls
- **Don't:** Remove focus outline without replacement
- **Code Example Good:** focus:ring-2 focus:ring-blue-500
- **Code Example Bad:** outline-none without alternative
- **Severity:** High

## UI Pro Max Search Results
**Domain:** ux | **Query:** sidebar navigation active state
**Source:** ux-guidelines.csv | **Found:** 2 results

### Result 1
- **Category:** Navigation
- **Issue:** Active State
- **Platform:** All
- **Description:** Current page/section should be visually indicated
- **Do:** Highlight active nav item with color/underline
- **Don't:** No visual feedback on current location
- **Code Example Good:** text-primary border-b-2
- **Code Example Bad:** All links same style
- **Severity:** Medium

### Result 2
- **Category:** Navigation
- **Issue:** Deep Linking
- **Platform:** All
- **Description:** URLs should reflect current state for sharing
- **Do:** Update URL on state/view changes
- **Don't:** Static URLs for dynamic content
- **Code Example Good:** Use query params or hash
- **Code Example Bad:** Single URL for all states
- **Severity:** Medium

~~~~
