# Product image 200% zoom implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make each product image inspectable at exactly 200% from the existing fullscreen product gallery, with panning and an accessible reset to fit.

**Architecture:** Extend the current `ProductGallery` lightbox rather than creating a second viewer. A small pure helper computes clamped zoom origins for click-to-zoom and pointer drag; the component handles media selection and interaction state; CSS supplies exact 2× scaling.

**Tech Stack:** Next.js App Router, React, TypeScript, existing `.mjs` plus `.d.mts` helper convention, Node test runner, existing CSS.

**Spec:** `docs/superpowers/specs/2026-12-28-product-image-zoom-design.md`

## Global Constraints
- Maximum zoom is exactly 2× / 200%.
- The current fullscreen viewer, slideshow, filmstrip, previous/next, close and fullscreen actions remain available.
- Video media does not enter image zoom.
- Use `zoomSrc` when present and fall back to the existing gallery image source.
- Do not add dependencies or database migrations for this feature.
- Reset zoom/pan on image selection changes and viewer close.
- Keep desktop and touch interaction accessible.

## Review Focus
- Extremely wide/tall images and letterboxed image areas: zoom origin stays within the viewer and image does not create page overflow.
- Pointer drags outside the image bounds: pointer capture keeps panning stable and pan origin clamps at 0–100%.
- Touch taps vs drags: a drag must pan, not accidentally toggle zoom.
- Previous/next, filmstrip and slideshow changes: zoom state resets for the new media.
- Video media: zoom control is absent and video playback remains unchanged.

---

### Task 1: Zoom and pan math

**Files:**
- Create: `src/lib/catalog/product-gallery-zoom.mjs`
- Create: `src/lib/catalog/product-gallery-zoom.d.mts`
- Test: `tests/product-gallery-zoom.test.mjs`

**Interfaces:**
- Produces `getProductGalleryZoomOrigin(clientX, clientY, rect)` returning a clamped percentage origin `{ x, y }`.
- Produces `panProductGalleryZoomOrigin(origin, deltaX, deltaY, width, height, scale = 2)` returning a clamped percentage origin.

- [ ] Write tests for pointer-to-origin mapping, negative/outside coordinates, proportional pan, and pan clamping.
- [ ] Run `node --conditions=react-server --experimental-strip-types --test tests/product-gallery-zoom.test.mjs` and verify the expected missing-helper failure.
- [ ] Implement the helpers and matching declarations.
- [ ] Re-run the focused tests and verify they pass.

### Task 2: Integrate exact 2× zoom into ProductGallery

**Files:**
- Modify: `src/components/product-gallery.tsx`
- Modify: `src/app/globals.css`
- Test: `tests/product-gallery-zoom.test.mjs`

**Interfaces:**
- Uses the helpers from Task 1.
- Keeps zoom state, origin, and pointer-drag state within the existing gallery viewer.
- Uses the existing image `zoomSrc` when the zoomed image is displayed.

- [ ] Add tests that the viewer exposes an image click/keyboard zoom target, the toolbar exposes 200%/100% state, uses a 2× transform, and preserves video exclusion and existing navigation controls.
- [ ] Implement click/tap-to-zoom, 2× transform, pointer pan, toolbar reset, keyboard activation, and reset-on-media-change/close.
- [ ] Retain `object-fit: contain`; do not substitute a crop-only `object-fit: cover` zoom.
- [ ] Add responsive and reduced-motion styles for the zoom state and drag cursor.
- [ ] Run focused zoom tests.

### Task 3: Full regression and integration review

**Files:**
- Verify: complete repository.

- [ ] Run `npm run typecheck`.
- [ ] Run `npm run lint`.
- [ ] Run `npm test`.
- [ ] Run `npm run build`.
- [ ] Verify PR #106 still targets the Staging integration branch and has all CI checks green.
- [ ] After the Staging PR is merged and deployed, verify the product gallery in the Staging browser on desktop and mobile before promoting it to Production.
