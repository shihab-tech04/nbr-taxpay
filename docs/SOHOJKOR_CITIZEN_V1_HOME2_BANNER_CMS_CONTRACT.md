# Sohojkor Citizen V1 — Authoritative Home 2 Banner Rendering Contract for Office Management CMS

**Status:** Authoritative Frontend Specification (REV03 FINAL + ZIP56 Compact Height Correction)  
**Target Consumer:** Office Management CMS Preview & Banner Editor (Prompt 02)  
**Scope:** Citizen V1 presentation contract only — Office Management code, Supabase SQL schema, Edge Functions, uploaded CMS artwork dimensions (`2172×724`, `768×520`), and Original CMS database (`eyqhoavnitkrajvyqvxn`) are unchanged.

Office Management CMS previews MUST reproduce this rendering contract at equivalent container dimensions so CMS operators see an exact visual representation of Citizen V1 Home 2 (`/?action=home-2`) across desktop, tablet, and mobile viewports in both English (`en`) and Bengali (`bn`).

---

## 1. Component Hierarchy & Data Ownership

```text
DesktopView / MobileView (src/components/screens/home2/views/*.tsx)
 └─ Tile (src/components/screens/home2/shared.tsx)
     └─ Slider2 (src/components/screens/home2/Slider2.tsx)
         └─ PublicHeroCarousel (src/components/screens/PublicHeroCarousel.tsx)
             ├─ div.home2-slider2 [data-testid="slider2"]
             │   [data-has-controls="true|false"]
             │   [data-controls-visible="true|false"]
             │   ├─ section.home2-slider2__frame [role="region"][aria-roledescription="carousel"][tabIndex=0]
             │   │   ├─ div.home2-slider2__artwork [aria-hidden="true"]
             │   │   │   └─ div.home2-slider2__layer [data-active="true|false"][data-has-mobile-image="true|false"] (×N)
             │   │   │       ├─ picture.public-hero-carousel__image-layer
             │   │   │       │   ├─ source[media="(max-width: 639px)"] (rendered only when mobile_image_path is set)
             │   │   │       │   └─ img.public-information-hero__image.public-hero-carousel__service-image
             │   │   │       └─ ::after (single controlled blending gradient)
             │   │   └─ div.home2-slider2__copy [data-testid="home2-hero-copy"]
             │   │       └─ div.home2-slider2__content [data-testid="home2-primary-slide"]
             │   │           ├─ h1#public-home-title
             │   │           │   ├─ span.home2-slider2__desktop-copy
             │   │           │   └─ span.home2-slider2__mobile-copy
             │   │           ├─ p
             │   │           │   ├─ span.home2-slider2__desktop-copy
             │   │           │   └─ span.home2-slider2__mobile-copy
             │   │           └─ div.home2-slider2__actions
             │   │               ├─ button.home2-slider2__pay [data-testid="home2-pay"]
             │   │               └─ button.home2-slider2__other [data-testid="home2-other"]
             │   ├─ div.home2-slider2__controls [role="group"] (rendered ONLY when published slides > 1)
             │   │   ├─ button.home2-slider2__arrow.home2-slider2__arrow--prev
             │   │   │   └─ span.home2-slider2__control-surface (30×30px glass circle inside 44×44px target)
             │   │   ├─ button.home2-slider2__arrow.home2-slider2__arrow--next
             │   │   │   └─ span.home2-slider2__control-surface (30×30px glass circle inside 44×44px target)
             │   │   └─ button.home2-slider2__pause [data-testid="home2-slider-pause"][aria-pressed]
             │   │       └─ span.home2-slider2__control-surface (28×28px glass circle inside 44×44px target)
             │   └─ span.sr-only [role="status"][aria-live="polite"]
```

- **Stylesheet:** `src/components/screens/home2/slider2.css` (scoped under `.home2-import-root`).
- **CMS Authority:** `src/services/publicCmsClient.ts` (`https://eyqhoavnitkrajvyqvxn.supabase.co`), reading `taxpay_site_banners` filtered by `published = true` ordered by `sort_order ASC`.
- **Permanent Indicators Removed:** `.home2-slider2__dots` and `.home2-slider2__dot` are permanently removed from DOM and CSS.

---

## 2. CSS Custom Properties (Variables)

| Variable | Applied On | Purpose |
|---|---|---|
| `--slider2-bg` | `.home2-slider2__frame`, `.home2-slider2__layer` | Active slide background, left/top text-safe area, and gradient start color |
| `--slider2-heading` | `.home2-slider2__copy h1`, `.home2-slider2__control-surface` | Heading text and icon glyph color |
| `--slider2-body` | `.home2-slider2__copy p` | Supporting description text color |
| `--slider2-outline` | `.home2-slider2__frame` border, `.home2-slider2__other` text & border, `:focus-visible` outline | Banner 1px border, secondary CTA outline/label, and focus ring |
| `--slider2-copy-width` | `.home2-slider2__frame` | Content column width (`52%` standard desktop, `60%` narrow desktop `960–1100px`, `55%` tablet `768–959px`, `59%` narrow tablet `640–767px`, `100%` mobile `<640px`) |
| `--slider2-copy-start` | `.home2-slider2__frame` | Left padding (`32px` single-slide desktop, `46px` multi-slide desktop, `44px` multi-slide narrow desktop & tablet) to guarantee zero overlap with the hover/focus left arrow |
| `--slider2-copy-end` | `.home2-slider2__frame` | Right content padding (`12px` desktop, `16px` tablet `768–959px`, `10px` narrow tablet `640–767px`) |
| `--slider2-body-max` | `.home2-slider2__frame` | Maximum body paragraph measure (`360px` desktop, `100%` tablet/mobile) |
| `--slider2-text-edge` | `.home2-slider2__frame` | Computed horizontal gradient solid-zone edge: `calc(var(--slider2-copy-width) - var(--slider2-copy-end) + 4px)` |

---

## 3. Responsive Breakpoint & Container Geometry Contract

| Property | Standard Desktop (`>= 1101px`) | Narrow Desktop (`960px–1100px`) | Tablet (`640px–959px`) | Mobile (`<= 639px`) |
|---|---|---|---|---|
| **Outer Page Container** | `max-w-[1240px]`, `px-6` / `xl:px-8`, grid `1fr` + right col `clamp(340px, 31vw, 388px)`, `gap: 16px` | Same desktop grid | `max-w-[920px]`, `sm:px-6` (24px each side) | `max-w-[920px]`, `px-4` (16px each side) |
| **Orientation** | Horizontal (`50:50` target; `52:48` copy/artwork) | Horizontal (`60:40` adaptive) | Horizontal (`55:45`; `59:41` at `640–767px`) | Vertical (`~35:40:25` copy/artwork/actions) |
| **Banner Border & Radius** | `1px solid var(--slider2-outline)`, `border-radius: 20px` | `1px`, `20px` | `1px`, `20px` | `1px`, `20px` |
| **Min Height / Height** | `min-height: 320px; height: 100%` (aligned to compact adjacent Find Record + New to Paying Online column, targeting `320–340px`) | `min-height: 320px; height: 100%` | `min-height: 278px; height: auto` (`280px` rendered with 2px border) | `min-height: clamp(276px, calc(204px + 22.5vw), 308px); height: auto` (content-driven `.home2-slider2__copy` with `min-height: 0`) |
| **Copy Source Fields** | `heading_en/bn`, `description_en/bn` | `heading_en/bn`, `description_en/bn` | `heading_en/bn`, `description_en/bn` | `mobile_heading_en/bn`, `mobile_description_en/bn` |
| **Artwork Source Selection** | Desktop (`desktop_image_path`, `2172×724`, `3:1`) | Desktop (`desktop_image_path`, `2172×724`, `3:1`) | Desktop (`desktop_image_path`, `2172×724`, `3:1`) | Mobile (`mobile_image_path`, `768×520`, `1.477:1`) via `<source media="(max-width: 639px)">` |
| **Heading Font Size** | `32px` | `28px` | `28px` | `clamp(22px, 5.8vw, 24px)` (`22px` at `320–375px`, `22.6px` at `390px`, `24px` at `414–639px`) |
| **Heading Weight & Line Height** | `700`, `1.2` (`letter-spacing: -0.02em` EN / `0` BN) | `700`, `1.2` | `700`, `1.2` | `700`, `1.2` |
| **Description Font Size & LH** | `14px`, `1.5` | `14px`, `1.5` | `14px`, `1.5` | `14px`, `1.5` |
| **Font Families** | EN: `'Poppins', 'Noto Sans Bengali', ui-sans-serif, system-ui, sans-serif`<br>BN: `'Noto Sans Bengali', 'Poppins', sans-serif` | Same | Same | Same |
| **Content Padding** | `24px 12px 24px 46px` (multi-slide) / `24px 12px 24px 32px` (single-slide) | `24px 12px 24px 44px` (multi) / `24px 12px 24px 24px` (single) | `22px 16px 22px 44px` (multi) / `22px 16px 22px 28px` (single) | `16px 16px 12px` (`14px 14px 10px` at `<=359px`); description `margin-bottom: clamp(68px, 21vw, 94px)` (`62px` at `<=359px`) |
| **Button Geometry** | `min-height: 44px`, `padding: 8px 14px`, `gap: 8px`, `border-radius: 12px`, `14px / 600` | `min-height: 44px`, `padding: 8px 13px`, `gap: 6px` | `min-height: 44px`, `padding: 8px 14px` (`8px 11px` at `640–767px`) | Equal 2-col grid `minmax(0,1fr) minmax(0,1fr)`, `gap: 8px`, `min-height: 44px`, `padding: 8px 8px` (`8px 6px` at `<=359px`), inside translucent dock (`rgba(255,255,255,0.78)`, `blur(8px)`, `radius: 16px`, `padding: 6px`) |

---

## 4. Actual Measured Rendered Browser Geometry (Playwright Chromium, EN & BN)

### 4.1 Approved ZIP56 Compact Geometry (Current Authoritative Baseline)

Measured directly in headless Chromium on `/?action=home-2` across all 5 published slides in EN and BN:

| Viewport | Lang | Banner W × H | Height Delta vs REV03 | Right-Col Align Diff | Heading / Body | Min Button H / Same Row | Overflow |
|---|---|---:|---:|---:|---:|---:|---:|
| **320px** (Mobile) | EN / BN | **`288 × 276px`** | `-82px` | — | `22px` / `14px` | `56px` / `75px` (Yes) | `0px` |
| **360px** (Mobile) | EN / BN | `328 × 285px` | `-77px` | — | `22px` / `14px` | `>=44px` (Yes) | `0px` |
| **375px** (Mobile) | EN / BN | **`343 × 288px`** | `-89px` | — | `22px` / `14px` | `56px` (Yes) | `0px` |
| **390px** (Mobile) | EN / BN | **`358 × 292px`** | `-100px` | — | `22.6px` / `14px` | `56px` (Yes) | `0px` |
| **414px** (Mobile) | EN / BN | `382 × 297px` | `-119px` | — | `24px` / `14px` | `>=44px` (Yes) | `0px` |
| **430px** (Mobile) | EN / BN | **`398 × 301px`** | `-117px` | — | `24px` / `14px` | `44px` / `56px` (Yes) | `0px` |
| **640px** (Tablet) | EN / BN | `592 × 280px` | `-18px` | — | `28px` / `14px` | `44px` (Yes) | `0px` |
| **768px** (Tablet) | EN / BN | **`720 × 280px`** | `-18px` | — | `28px` / `14px` | `44px` (Yes) | `0px` |
| **820px** (Tablet) | EN / BN | `772 × 280px` | `-18px` | — | `28px` / `14px` | `44px` (Yes) | `0px` |
| **959px** (Tablet) | EN / BN | `872 × 280px` | `-18px` | — | `28px` / `14px` | `44px` (Yes) | `0px` |
| **960px** (Narrow Desktop) | EN / BN | `556 × 357px` (EN) / `336px` (BN) | `-18px` / `-36px` | `0px` | `28px` / `14px` | `44px` | `0px` |
| **1024px** (Narrow Desktop) | EN / BN | `620 × 339px` (EN) / `336px` (BN) | `-36px` / `-36px` | `<=1px` | `28px` / `14px` | `44px` (Yes) | `0px` |
| **1280–1920px** (Desktop) | EN / BN | **`772 × 339px`** (EN) / **`772 × 322px`** (BN) | `-36px` / `-31px` | `<=1px` | **`32px` / `14px`** | `44px` (Yes) | `0px` |

> **CMS Preview Sizing Recommendation (ZIP56/ZIP57):** Render the Office Management CMS preview frames at **`772 × 339px`** (Desktop), **`720 × 280px`** (Tablet), and **`358 × 292px`** (Mobile) — or scale those exact aspect ratios proportionally — so text wrapping, gradient edges, and illustration framing match Citizen V1 1:1.

### 4.2 Historical Pre-ZIP56 REV03 Measured Baseline (Preserved for Audit Continuity)

| Viewport | Lang | REV03 Banner W × H | Copy Col W (%) | Heading / Body | Top Text H | Mid Artwork Gap / Pic H | Actions H / Same Row | Overflow |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| **320px** (Mobile) | EN / BN | `288 × 358px` | `286px` (100%) | `22px` / `14px` | `97px` / `97px` | `180px` / `278px` | `68px` / `87px` (Yes) | `0px` |
| **360px** (Mobile) | EN / BN | `328 × 362px` | `326px` (100%) | `22px` / `14px` | `101px` / `101px` | `178px` / `281px` | `68px` / `68px` (Yes) | `0px` |
| **375px** (Mobile) | EN / BN | `343 × 377px` | `341px` (100%) | `22px` / `14px` | `101px` / `101px` | `193px` / `293px` | `68px` / `68px` (Yes) | `0px` |
| **390px** (Mobile) | EN / BN | `358 × 392px` | `356px` (100%) | `22.6px` / `14px` | `102px` (26%) | `207px` (53%) / `304px` | `56–68px` (15–17%) (Yes) | `0px` |
| **414px** (Mobile) | EN / BN | `382 × 416px` | `380px` (100%) | `24px` / `14px` | `106px` / `106px` | `239px` / `323px` | `56px` / `68px` (Yes) | `0px` |
| **430px** (Mobile) | EN / BN | `398 × 418px` | `396px` (100%) | `24px` / `14px` | `106px` / `106px` | `241px` / `324px` | `56px` / `68px` (Yes) | `0px` |
| **640px** (Tablet) | EN / BN | `592 × 298px` | `348px` (59%) | `28px` / `14px` | Horizontal | `590 × 296px` | `44px` (Yes) | `0px` |
| **768px** (Tablet) | EN / BN | `720 × 298px` | `395px` (55%) | `28px` / `14px` | Horizontal | `718 × 296px` | `44px` (Yes) | `0px` |
| **820px** (Tablet) | EN / BN | `772 × 298px` | `424px` (55%) | `28px` / `14px` | Horizontal | `770 × 296px` | `44px` (Yes) | `0px` |
| **959px** (Tablet) | EN / BN | `872 × 298px` | `479px` (55%) | `28px` / `14px` | Horizontal | `870 × 296px` | `44px` (Yes) | `0px` |
| **960px** (Narrow Desktop) | EN / BN | `556 × 375px` (EN) / `372px` (BN) | `332px` (60%) | `28px` / `14px` | Horizontal | `554 × 373px` | Wraps cleanly at `960px` | `0px` |
| **1024px** (Narrow Desktop) | EN / BN | `620 × 375px` (EN) / `372px` (BN) | `371px` (60%) | `28px` / `14px` | Horizontal | `618 × 373px` | `44px` (Yes) | `0px` |
| **1280–1920px** (Desktop) | EN / BN | `772 × 375px` (EN) / `772 × 353px` (BN) | `400px` (52%) | `32px` / `14px` | Horizontal | `770 × 373px` | `44px` (Yes) | `0px` |

---

## 5. Artwork Specifications, Source Selection & Blending Contract

### 5.1 Uploaded CMS Asset Specifications (Unchanged)
- **Desktop / Tablet (`desktop_image_path`):** `2172 × 724px` (panoramic `3:1`, visual subject positioned on the right ~50%, text-safe area on the left).
- **Mobile (`mobile_image_path`):** `768 × 520px` (`~1.477:1`, centered lower-area composition).
- **Important:** The uploaded panoramic `3:1` aspect ratio and the rendered desktop banner aspect ratio (`~2.33:1` at `772×331px`) are intentionally distinct contracts. Never force the rendered banner container to `3:1` or box the image into a right-side rectangle.

### 5.2 `<picture>` Source Selection Breakpoint
- `mobileMaxWidth={639}` renders `<source media="(max-width: 639px)" srcSet={slide.mobileImage} />`.
- **Desktop (`>= 960px`) & Tablet (`640px–959px`):** Browser selects `<img src={slide.image}>` (`desktop_image_path`, `2172×724`).
- **Mobile (`<= 639px`):** Browser selects `<source>` (`mobile_image_path`, `768×520`) when present; falls back to `desktop_image_path` when absent.

### 5.3 Image Fit, Positioning & Missing-Mobile-Artwork Fallback
- **Desktop & Tablet (`>= 640px`):**
  - `.home2-slider2__layer > picture`: `position: absolute; inset: 0; width: 100%; height: 100%;`
  - `.home2-slider2__layer img`: `width: 100%; height: 100%; object-fit: cover; object-position: right center; transform: none;`
- **Mobile (`<= 639px`) with dedicated `mobile_image_path` (`data-has-mobile-image="true"`):**
  - `.home2-slider2__layer > picture`: `position: absolute; inset: 22% 0 0 0; width: 100%; height: 78%; mask-image: none; -webkit-mask-image: none;`
  - `.home2-slider2__layer img`: `width: 100%; height: 100%; object-fit: cover; object-position: center bottom; transform: none;`
- **Mobile (`<= 639px`) when `mobile_image_path` is null/absent (`data-has-mobile-image="false"`):**
  - Renders the published `desktop_image_path` without hiding the slide or inventing replacement artwork.
  - `.home2-slider2__layer[data-has-mobile-image="false"] img`: `object-fit: cover; object-position: 84% bottom;` — frames the right-aligned subject of the `3:1` panoramic artwork cleanly across the lower mobile illustration area with zero stretching, distortion, or blank left strip.
- **Broken Storage URL Recovery:** If `<img>` fires `onError`, `<BannerPicture>` falls back to the verified published category snapshot (`publishedBackup`) without breaking the slide or actions.

### 5.4 Single Controlled Blending Gradients (`.home2-slider2__layer::after`)
No `-webkit-mask-image` / `mask-image` double fading is permitted anywhere.

- **Desktop (`>= 960px`):**
  ```css
  linear-gradient(
    to right,
    var(--slider2-bg) 0%,
    var(--slider2-bg) var(--slider2-text-edge),
    color-mix(in srgb, var(--slider2-bg) 86%, transparent) calc(var(--slider2-text-edge) + 6%),
    color-mix(in srgb, var(--slider2-bg) 40%, transparent) calc(var(--slider2-text-edge) + 13%),
    transparent calc(var(--slider2-text-edge) + 21%)
  )
  ```
- **Tablet (`640px–959px`):**
  ```css
  linear-gradient(
    to right,
    var(--slider2-bg) 0%,
    var(--slider2-bg) var(--slider2-text-edge),
    color-mix(in srgb, var(--slider2-bg) 84%, transparent) calc(var(--slider2-text-edge) + 7%),
    color-mix(in srgb, var(--slider2-bg) 38%, transparent) calc(var(--slider2-text-edge) + 15%),
    transparent calc(var(--slider2-text-edge) + 23%)
  )
  ```
- **Mobile (`<= 639px`):**
  ```css
  linear-gradient(
    to bottom,
    var(--slider2-bg) 0%,
    var(--slider2-bg) 28%,
    color-mix(in srgb, var(--slider2-bg) 82%, transparent) 36%,
    color-mix(in srgb, var(--slider2-bg) 34%, transparent) 44%,
    transparent 52%
  )
  ```

---

## 6. Dynamic Palette, Fixed Primary Action & Content Resolution

### 6.1 Four-Token CMS Palette Consumption
When all four CMS columns match `/^#[0-9a-fA-F]{6}$/`:
- `background_color` → `--slider2-bg` (frame background, layer background, gradient stops)
- `heading_color` → `--slider2-heading` (`h1` text, control icons)
- `body_color` → `--slider2-body` (`p` description text)
- `outline_color` → `--slider2-outline` (1px banner border, secondary `Other Tax` text & border, focus rings)

**Fixed Primary Button Rule:** `.home2-slider2__pay` MUST remain system blue `#2F55A4` (`hover: #1F3C7A`, white `#FFFFFF` text) on every slide and palette.

**Fallback Palettes (when any of the 4 hex fields is null/invalid):**
- `intro`: `['#EAF2FF', '#172033', '#5F6B7A', '#2C5EAD']`
- `TAX_WITH_RETURN`: `['#EEF4FF', '#214887', '#4D6486', '#315DAA']`
- `ADVANCE_TAX`: `['#FFF6EC', '#80420D', '#765334', '#A65B19']`
- `SOURCE_TAX_DEPOSIT`: `['#F6F1FC', '#4E327B', '#5A4673', '#6D4BA8']`
- `TRAVEL_TAX`: `['#ECF8FC', '#07516B', '#316078', '#0C6D8D']`

### 6.2 Fixed Introductory Content & Bilingual Resolution
- The carousel displays the fixed introductory row (`service_code === null`, falling back to `fallbackSlides[0]`) for heading, description, and payment actions across all service slides. Only artwork and the 4 palette colors crossfade (`750ms ease-in-out`).
- **Retired Default Normalization:** Only retired legacy default titles (`Tax payments, without the confusion`, `Pay tax with confidence`, `Tax payments` / `কর পরিশোধে আর বিভ্রান্তি নয়।`, `কর পরিশোধ সহজ করুন`, `কর পরিশোধ`) normalize to `Pay and Manage Your Taxes Digitally` / `ডিজিটালভাবে কর পরিশোধ ও পরিচালনা করুন`. Deliberately published custom CMS titles and action labels are preserved verbatim.
- **Language Switching:** `language === 'bn'` selects `*_bn` fields and sets `lang="bn"` (activating Noto Sans Bengali with `letter-spacing: 0`); `language === 'en'` selects `*_en` fields (Poppins).

---

## 7. Carousel Interaction & Accessibility Contract

- **Timing & Motion:** `8000ms` autoplay interval, `750ms ease-in-out` stationary opacity/color crossfade (no sideways track sliding). Respects `prefers-reduced-motion: reduce` (disables transitions and pauses autoplay).
- **Zero Permanent Controls:** No pagination dots, no slide counter badges, no permanently visible bottom-right control bar.
- **Desktop & Pointer Tablet (`slides.length > 1`):**
  - Controls (`.home2-slider2__controls`) are hidden by default (`opacity: 0; visibility: hidden; pointer-events: none;`).
  - Revealed (`160ms ease`) on pointer hover (`@media (hover: hover) and (pointer: fine)`), keyboard `:focus-within`, or `[data-controls-visible="true"]`.
  - Left Previous arrow & right Next arrow vertically centered inside the banner edges (`30×30px` frosted glass circles inside `44×44px` hit areas); left copy padding (`46px` / `44px`) guarantees zero overlap with heading, description, or buttons.
  - Top-right Pause/Resume button (`28×28px` glass circle inside `44×44px` hit area, `aria-pressed`) allows explicit autoplay pause/resume without relying on hover.
- **Mobile & Touch Tablet (`slides.length > 1`):**
  - Swipe-left / swipe-right (`SWIPE_THRESHOLD_PX = 45`, `SWIPE_DOMINANCE_RATIO = 1.2`, `touch-action: pan-y`) changes slides while preserving vertical page scroll and preventing accidental button clicks.
  - Intentional stationary touch tap (`|dx| < 10px && |dy| < 10px`) on non-interactive banner space toggles the accessible Previous / Next / Pause controls (auto-hides after `5000ms` of inactivity, outside tap, or blur) without intercepting payment buttons or scrolling.
- **Single Published Banner (`slides.length <= 1`):**
  - `.home2-slider2__controls` is not mounted (`data-has-controls="false"`), autoplay timer is disabled, keyboard arrow switching is a no-op, and both payment actions remain fully functional.
- **Screen Reader & Keyboard Semantics:**
  - `role="region"`, `aria-roledescription="carousel"`, `tabIndex={0}`, `ArrowLeft` / `ArrowRight` support, visible `2px solid var(--slider2-outline)` `:focus-visible` rings, and polite `role="status" aria-live="polite"` slide announcements in EN and BN.
