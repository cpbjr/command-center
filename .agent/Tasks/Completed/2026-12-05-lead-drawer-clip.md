# Lead drawer clip — round 3 (Radix content wrapper)

**Date:** 2026-12-05 · **Branch:** `bugfix/lead-drawer-clip` (merged to `main` as PR #37 / `f3de6e8`)
**Status:** Complete

## Problem

The lead drawer (`src/components/leads/LeadDetail.tsx`) clipped its content on leads that
have tasks. Rounds 1 and 2 made individual rows shrinkable (website anchor `min-w-0
wrap-anywhere`, Google Maps `min-w-0`, TaskCard company chip `min-w-0`), but the whole body
still hung past the panel edge, with no scrollbar to reach it.

## Root cause

Radix `ScrollAreaViewport` renders its children inside a div with inline styles:

```html
<div style="min-width:100%; display:table">…</div>
```

`display:table` sizes to the content's **max-content** width. One wide row therefore stretched
the entire drawer body regardless of how well each row could shrink.

Measured in Chrome against live data, 520x900, "One Truss Roofing & Solar" (2 tasks):

| node | before |
|---|---|
| drawer panel | 520 |
| scroll viewport | client 520 / scroll **580** |
| Radix content wrapper | `display:table`, `min-width:100%`, width **580.4** |
| elements with right edge > panel right | **50** |

## Fix

Scope a block-level, constrained override to this call site only:

```tsx
<ScrollArea className="flex-1 min-h-0 [&_[data-radix-scroll-area-viewport]>div]:block! [&_[data-radix-scroll-area-viewport]>div]:min-w-0!">
```

`!` (important) is required because `display:table` is an inline style.
`src/components/ui/scroll-area.tsx` is deliberately **not** changed: other screens rely on the
content-sized table for wide tables that should scroll horizontally.

## Verification (live data, Chrome via CDP)

| viewport | lead | panel | viewport client/scroll | past panel edge |
|---|---|---|---|---|
| 520x900 | One Truss Roofing & Solar | 520 | 520 / 520 | 0 |
| 520x900 | Superior Gutter and Roofing | 520 | 520 / 520 | 0 |
| 520x900 | KeyMe Locksmiths | 520 | 520 / 520 | 0 |
| 500x900 | One Truss Roofing & Solar | 500 | 500 / 500 | 0 |
| 530x900 | One Truss Roofing & Solar | 530 | 530 / 530 | 0 |
| 1440x900 | One Truss Roofing & Solar | 512 | 511 / 511 | 0 |

At every width: Docs tab panel 480/471 wide and fully inside, Lead source select, Estimated
monthly value input, Add Contact and Add Task all fully inside. Details tab still scrolls
vertically (scrollHeight 1290 vs clientHeight 719, scrollTop reaches 400).

Shared component untouched, checked live: the task detail sheet (which uses the plain
`ScrollArea`) still computes `display:table; min-width:100%`. The Leads table still scrolls
horizontally at 900px (wrapper overflow-x auto, client 595 / scroll 1064).

`npm run test`: 56 files, 555 tests passing (553 before this round + 2 new static class tests).

## Known, pre-existing, not fixed here

The Details "Status:" row uses a fixed `w-[110px]` select trigger whose value span
("New Prospect") needs ~103px and clips to 60px. Measured identical at 520 and 1440, and
identical before this change, so it is not caused by the drawer fix.
