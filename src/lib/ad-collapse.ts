/**
 * Unfilled AdSense units (data-ad-status "unfilled" / "unfill-optimized") leave an empty reserved box. Removing that
 * box moves everything below it, so it is only safe while the box is still below the visible screen: then nothing
 * the reader sees moves and no layout shift is counted. A box on screen or above it keeps its space.
 */
export function isUnfilledStatus(status: string | null | undefined): boolean {
  return typeof status === "string" && status.startsWith("unfill");
}

/** True when the box starts at or below the bottom of the viewport, so collapsing it shifts nothing on screen. */
export function canCollapseWithoutShift(boxTop: number, viewportHeight: number): boolean {
  return Number.isFinite(boxTop) && Number.isFinite(viewportHeight) && boxTop >= viewportHeight;
}
