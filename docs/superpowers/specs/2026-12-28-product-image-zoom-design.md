# Product image 200% zoom design

**Date:** 2026-12-28

## Intent
Let customers inspect every product image in detail on desktop and mobile. The supplied reference uses a dark, fullscreen gallery with thumbnails, previous/next controls, fullscreen, and a zoom toggle.

## Current state
Naffeez already opens the selected product media in a fullscreen lightbox. It has a zoom toggle, but the zoomed state switches to `object-fit: cover`, which crops the image without defining an exact magnification or allowing deliberate panning. Images may also have an optional high-resolution `zoomSrc`.

## Design
Keep the existing gallery and lightbox. When a customer opens a product image, it remains fitted to the viewer. Clicking/tapping the image or the zoom control toggles an exact 2× (200%) transform. The 2× image can be dragged with a mouse or touch to inspect different areas. A second click/tap or the zoom control returns to fitted 100%. The toolbar clearly communicates the active state and percentage.

The zoomed image uses `zoomSrc` when available and falls back to the full gallery `src`. Previous/next navigation, filmstrip selection, close, slideshow and fullscreen controls remain unchanged. Zoom and pan reset whenever the selected media changes or the viewer closes. Video media is not zoomed.

## Accessibility and responsive behavior
Keep explicit button labels and `aria-pressed` state on the zoom control. Support Enter/Space on the image zoom surface, Escape to close, and arrow keys to navigate. Pointer events provide mouse and touch panning; the fit/zoom control remains available on touch devices. Respect reduced motion and avoid horizontal page scrolling.

## Non-goals
No changes to product media uploads, database schema, variant selection, checkout, recommendations, or the admin settings introduced in PR #106. No additional JavaScript dependency.
