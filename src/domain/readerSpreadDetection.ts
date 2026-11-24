export type PageDimensions = {
  naturalWidth: number;
  naturalHeight: number;
};

export const LANDSCAPE_SPREAD_RATIO = 1.2;

export function isLandscapeSpread(
  measurement: PageDimensions | undefined,
  threshold = LANDSCAPE_SPREAD_RATIO,
): boolean {
  if (!measurement) return false;
  if (measurement.naturalWidth <= 0 || measurement.naturalHeight <= 0) return false;
  return measurement.naturalWidth / measurement.naturalHeight >= threshold;
}

/**
 * Computes which page indices should be displayed simultaneously in Double Page mode.
 * Landscape double-page spreads are always shown solo so artwork is never squished.
 */
export function getVisibleDoublePages(
  currentPage: number,
  totalPages: number,
  measurements: Record<number, PageDimensions | undefined>,
): number[] {
  if (totalPages <= 0) return [];
  const safeCurrent = Math.max(0, Math.min(currentPage, totalPages - 1));
  if (isLandscapeSpread(measurements[safeCurrent])) {
    return [safeCurrent];
  }
  const next = safeCurrent + 1;
  if (next >= totalPages || isLandscapeSpread(measurements[next])) {
    return [safeCurrent];
  }
  return [safeCurrent, next];
}

/**
 * Computes the next or previous page index in Double Page mode while respecting spreads.
 */
export function computeDoublePageTarget(
  currentPage: number,
  totalPages: number,
  direction: 'previous' | 'next',
  measurements: Record<number, PageDimensions | undefined>,
): number {
  if (totalPages <= 0) return 0;
  const safeCurrent = Math.max(0, Math.min(currentPage, totalPages - 1));

  if (direction === 'next') {
    const visible = getVisibleDoublePages(safeCurrent, totalPages, measurements);
    const step = visible.length;
    return Math.min(totalPages - 1, safeCurrent + step);
  }

  if (safeCurrent === 0) return 0;
  const prevOne = safeCurrent - 1;
  if (isLandscapeSpread(measurements[prevOne])) return prevOne;
  const prevTwo = safeCurrent - 2;
  if (prevTwo >= 0 && !isLandscapeSpread(measurements[prevTwo])) {
    return prevTwo;
  }
  return prevOne;
}

/**
 * Combines brightness and warmth (sepia/night tint) into a CSS filter string.
 */
export function buildImageFilterCss(input: { brightness: number; warmth: number }): string {
  const brightness = Number.isFinite(input.brightness) ? Math.min(1.25, Math.max(0.5, input.brightness)) : 1;
  const warmth = Number.isFinite(input.warmth) ? Math.min(1, Math.max(0, input.warmth)) : 0;
  const parts = [`brightness(${brightness.toFixed(2)})`];
  if (warmth > 0.01) {
    parts.push(`sepia(${(warmth * 0.45).toFixed(2)})`);
    parts.push(`saturate(${(1 - warmth * 0.15).toFixed(2)})`);
  }
  return parts.join(' ');
}
