/**
 * Builds a crisp circular ring progress SVG string compatible with react-native-android-widget SvgWidget.
 */
export function buildRingGaugeSvg(params: {
  size: number;
  strokeWidth: number;
  progressPct: number; // 0..100
  trackColor: string;
  progressColor: string;
  centerText: string;
  centerSubText?: string;
  textColor: string;
  subTextColor?: string;
}): string {
  const {
    size,
    strokeWidth,
    progressPct,
    trackColor,
    progressColor,
    centerText,
    centerSubText,
    textColor,
    subTextColor = trackColor,
  } = params;

  const clamped = Math.max(0, Math.min(100, progressPct));
  const radius = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);
  const fontSize = Math.round(size * (centerText.length > 4 ? 0.2 : 0.23));
  const subFontSize = Math.round(size * 0.12);
  const textY = centerSubText ? cy - Math.round(size * 0.02) : cy + Math.round(fontSize * 0.35);

  return `
<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
  <circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="${trackColor}" stroke-width="${strokeWidth}" />
  <circle
    cx="${cx}"
    cy="${cy}"
    r="${radius}"
    fill="none"
    stroke="${progressColor}"
    stroke-width="${strokeWidth}"
    stroke-linecap="round"
    stroke-dasharray="${circumference.toFixed(2)}"
    stroke-dashoffset="${dashOffset.toFixed(2)}"
    transform="rotate(-90 ${cx} ${cy})"
  />
  <text x="${cx}" y="${textY}" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="${fontSize}" fill="${textColor}">${escapeXml(centerText)}</text>
  ${
    centerSubText
      ? `<text x="${cx}" y="${cy + Math.round(size * 0.16)}" text-anchor="middle" font-family="sans-serif" font-weight="600" font-size="${subFontSize}" fill="${subTextColor}">${escapeXml(centerSubText)}</text>`
      : ''
  }
</svg>`.trim();
}

/**
 * Builds a sleek rounded horizontal progress bar SVG.
 */
export function buildProgressBarSvg(params: {
  width: number;
  height: number;
  progressPct: number;
  trackColor: string;
  fillColor: string;
}): string {
  const { width, height, progressPct, trackColor, fillColor } = params;
  const clamped = Math.max(0, Math.min(100, progressPct));
  const rx = height / 2;
  const fillW = clamped > 0 ? Math.max(height, (width * clamped) / 100) : 0;

  return `
<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
  <rect x="0" y="0" width="${width}" height="${height}" rx="${rx}" fill="${trackColor}" />
  ${fillW > 0 ? `<rect x="0" y="0" width="${Math.min(width, fillW).toFixed(1)}" height="${height}" rx="${rx}" fill="${fillColor}" />` : ''}
</svg>`.trim();
}

/**
 * Compact vector icons for Quick Add Bar buttons.
 */
export function buildQuickActionIconSvg(
  kind: 'expense' | 'income' | 'transfer' | 'salary_hub',
  color: string,
  size: number = 18
): string {
  switch (kind) {
    case 'expense':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg"><path d="M12 5v14"/><path d="m19 12-7 7-7-7"/></svg>`;
    case 'income':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>`;
    case 'transfer':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg"><path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/></svg>`;
    case 'salary_hub':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg"><path d="M3 17l6-6 4 4 8-8"/><path d="M17 7h4v4"/></svg>`;
  }
}

/**
 * Small crisp circular refresh icon SVG for home screen widget tap-to-refresh.
 */
export function buildRefreshIconSvg(color: string, size: number = 14): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>`;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
