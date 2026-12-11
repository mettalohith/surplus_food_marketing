---
name: "SurplusGuard Design System"
description: "Warm, trustworthy, and high-clarity marketplace design system for SurplusGuard — connecting restaurants with customers for discounted surplus meals and verified NGOs for free food donations."
---

## Overview

SurplusGuard is a dual-sided surplus food marketplace built for everyday Indian consumers, busy restaurant kitchens, charitable NGOs/orphanages, and platform administrators. The visual personality is **fresh, trustworthy, and approachable** — combining the appetizing warmth and scannability of modern food delivery apps with the clean operational clarity of a reliable business tool.

The design avoids visual clutter, heavy gradients, and decorative noise. Instead, it relies on generous whitespace, crisp white surface cards over a soft off-white canvas (`#F8FAF7`), large authentic Indian food photography, clear price/discount contrast, and unmistakable semantic color separation between **Discounted Food** (warm orange `#FFF1E3` / `#FF9F43`) and **Free Food Donations** (fresh light green `#E6F6EA` / `#16834A`).

## Colors

The palette anchors on Forest Green (`#16834A`) for primary actions, trust, and verified donations, supported by Fresh Green (`#36A66A`) for secondary accents and Warm Orange (`#FF9F43`) for discounted deals and urgency cues. Surfaces stay light and airy (`#F8FAF7` background, `#FFFFFF` cards) with Dark Charcoal (`#202820`) for primary typography.

- **Forest Green (`primary`):** Primary CTAs, brand mark, active navigation states, and verified donation indicators.
- **Fresh Green (`secondary`):** Secondary highlights, progress indicators, and positive impact metrics.
- **Warm Orange (`accent`):** Discount badges, "Ending Soon" urgency tags, and promotional highlights.
- **Donation Highlight (`donation-highlight`):** Soft green container (`#E6F6EA`) exclusively for free NGO donation cards and badges.
- **Discount Highlight (`discount-highlight`):** Soft orange container (`#FFF1E3`) exclusively for discounted meal savings badges and price-drop callouts.

```yaml
colors:
  primary: "#16834A"
  on-primary: "#FFFFFF"
  primary-container: "#E6F6EA"
  on-primary-container: "#00391C"
  secondary: "#36A66A"
  on-secondary: "#00210F"
  secondary-container: "#C1FFD3"
  on-secondary-container: "#00210F"
  accent: "#FF9F43"
  on-accent: "#2E1500"
  donation-highlight: "#E6F6EA"
  on-donation-highlight: "#00391C"
  discount-highlight: "#FFF1E3"
  on-discount-highlight: "#4C2700"
  background: "#F8FAF7"
  on-background: "#202820"
  surface: "#FFFFFF"
  on-surface: "#202820"
  surface-container-low: "#F6FEF7"
  surface-container: "#EBF3EB"
  surface-container-high: "#DDE5DD"
  on-surface-variant: "#58605B"
  secondary-text: "#737B75"
  outline: "#A5ADA7"
  outline-variant: "#DDE5DD"
  success: "#16834A"
  on-success: "#FFFFFF"
  success-container: "#E6F6EA"
  on-success-container: "#00391C"
  warning: "#B36300"
  on-warning: "#070707"
  warning-container: "#FFF1E3"
  on-warning-container: "#4C2700"
  error: "#DC2626"
  on-error: "#FFFFFF"
  error-container: "#FFEDEA"
  on-error-container: "#410002"
  info: "#0053DB"
  on-info: "#FFFFFF"
  info-container: "#EEF0FF"
  on-info-container: "#00174B"
```

## Typography

**Poppins** gives headings, section titles, and metric callouts a friendly, geometric, modern marketplace presence. **Inter** handles all body copy, form labels, table rows, and dense dashboard metadata with crisp legibility at small sizes. **JetBrains Mono** is used for order IDs, pickup OTPs, and tabular financial figures.

```yaml
typography:
  display-lg:
    fontFamily: "Poppins"
    fontSize: 48px
    fontWeight: 700
    lineHeight: 56px
    letterSpacing: -0.75px
  display-lg-mobile:
    fontFamily: "Poppins"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 40px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Poppins"
    fontSize: 32px
    fontWeight: 600
    lineHeight: 40px
    letterSpacing: -0.25px
  headline-lg-mobile:
    fontFamily: "Poppins"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Poppins"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: 0px
  headline-sm:
    fontFamily: "Poppins"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: 0px
  title-lg:
    fontFamily: "Poppins"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: 0px
  title-md:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  title-sm:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  body-lg:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Inter"
    fontSize: 11px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.3px
  mono-md:
    fontFamily: "JetBrains Mono"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
```

## Layout & Spacing

SurplusGuard uses a **Fixed-Max-Width Grid (1280px)** for public and customer marketplace pages, and a **Fluid Workspace Grid** with a fixed 256px left sidebar for Restaurant, NGO, and Admin dashboards on desktop (`lg:` and up). On mobile (`390px`), grids collapse to single-column cards, customer pages show a sticky bottom navigation bar, and business dashboards collapse the sidebar into a top bar with a slide-over drawer.

A strict **4px/8px spacing scale** governs all padding, gaps, and section rhythms. Internal component padding uses `gutter-sm` to `gutter-md` (8px–16px), while card grids and page sections use `gutter-lg` to `section` (24px–48px).

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 24px
```

## Elevation & Depth

Hierarchy relies on **tonal surface contrast and crisp 1px `outline-variant` borders** rather than heavy drop shadows. White cards (`surface`) sit cleanly on the soft off-white canvas (`background`), while interactive cards and dropdowns/modals use soft, diffused ambient shadows (`shadow-sm` / `shadow-md`) on hover or focus.

## Shapes

Rounded, approachable geometry reinforces the friendly food-marketplace feel. Cards use `rounded-lg` (16px) on desktop and `rounded-md` (12px) for nested media or inner containers (`inner ≈ outer − padding`). Buttons and inputs use `rounded` (8px) or `rounded-md` (12px), while status badges, filter pills, and avatars use `rounded-full`.

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Interactions feel crisp and responsive. Button hovers, card lift transitions, and tab switches settle quickly without distracting bounce. Only `transform`, `opacity`, and color properties animate.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone:** Warm, practical, and community-minded. Focus on real food, clear savings, and tangible zero-waste impact without preachy slogans.
- **Capitalisation:** Title Case for primary navigation, page headings, and button CTAs (`Explore Nearby Food`, `Request Donation`); Sentence case for descriptions, form helpers, and alerts.
- **Terminology:** Always distinguish **Discounted Food** (paid customer meals) from **Free Food Donations** (verified NGO/orphanage collections). Use **Pickup Deadline** consistently across all roles.
- **Numbers & Locale:** Format currency in Indian Rupees (`₹120`, `₹60`), distances in kilometers (`1.2 km`), phone numbers in Indian format (`+91 98480 12345`), and times in 12-hour Indian convention (`Today, 7:30 PM`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
