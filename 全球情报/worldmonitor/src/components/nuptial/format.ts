import { escapeHtml } from '@/utils/sanitize';

/** Small formatting layer shared by the nuptial panels — keeps every panel
 *  printing ages, shares and counts the same way. */

export function fmtAge(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value.toFixed(1)}`;
}

export function fmtShare(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value.toFixed(1)}%`;
}

export function fmtCount(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return value.toLocaleString('en-US');
}

export function fmtSigned(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value >= 0 ? '+' : ''}${value.toFixed(digits)}`;
}

/** Horizontal meter row: label + value + proportional bar. */
export function meterRow(params: {
  label: string;
  value: string;
  ratio: number;
  color: string;
  dot?: boolean;
}): string {
  const width = Math.max(0, Math.min(1, params.ratio)) * 100;
  const dot = params.dot === false
    ? ''
    : `<span class="np-dot" style="background:${escapeHtml(params.color)}"></span>`;
  return `
    <div class="np-meter-row">
      <span class="np-meter-label">${dot}<span class="np-meter-name">${escapeHtml(params.label)}</span></span>
      <span class="np-meter-value">${escapeHtml(params.value)}</span>
      <span class="np-track"><span class="np-fill" style="width:${width.toFixed(1)}%;background:${escapeHtml(params.color)}"></span></span>
    </div>`;
}

export function statTile(label: string, value: string, unit?: string): string {
  return `
    <div class="np-tile">
      <div class="np-tile-label">${escapeHtml(label)}</div>
      <div class="np-tile-value">${escapeHtml(value)}${unit ? `<span class="np-tile-unit">${escapeHtml(unit)}</span>` : ''}</div>
    </div>`;
}

/**
 * Minimal polyline chart on a fixed viewBox. Deliberately not D3: the panel
 * only needs a 6-point decade series, and a hand-rolled path keeps the panel
 * chunk small and dependency-free.
 */
export function lineChart(params: {
  points: Array<{ x: number; y: number }>;
  xLabels: string[];
  yDomain: [number, number];
  stroke: string;
  fill: string;
  height?: number;
  yTicks?: number;
}): string {
  const width = 300;
  const height = params.height ?? 110;
  const pad = { top: 8, right: 6, bottom: 16, left: 22 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const [yLo, yHi] = params.yDomain;
  const n = params.points.length;
  if (n === 0) return '';

  const sx = (i: number): number => pad.left + (n === 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const sy = (v: number): number => {
    const t = (v - yLo) / (yHi - yLo || 1);
    return pad.top + (1 - Math.min(1, Math.max(0, t))) * innerH;
  };

  const path = params.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
  const area = `${path} L${sx(n - 1).toFixed(1)},${(pad.top + innerH).toFixed(1)} L${sx(0).toFixed(1)},${(pad.top + innerH).toFixed(1)} Z`;

  const ticks = params.yTicks ?? 3;
  const gridLines: string[] = [];
  const yLabels: string[] = [];
  for (let i = 0; i < ticks; i++) {
    const value = yLo + ((yHi - yLo) * i) / (ticks - 1);
    const y = sy(value);
    gridLines.push(`<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${(width - pad.right).toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(148,163,184,0.25)" stroke-width="0.7" />`);
    yLabels.push(`<text x="${pad.left - 4}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="8" fill="rgba(148,163,184,0.9)">${value.toFixed(0)}</text>`);
  }

  const xLabels = params.xLabels.map((label, i) => (
    `<text x="${sx(i).toFixed(1)}" y="${height - 3}" text-anchor="middle" font-size="8" fill="rgba(148,163,184,0.9)">${escapeHtml(label)}</text>`
  ));

  const dots = params.points.map((p, i) => (
    `<circle cx="${sx(i).toFixed(1)}" cy="${sy(p.y).toFixed(1)}" r="2" fill="${params.stroke}" />`
  ));

  return `<svg class="np-chart" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img">
    ${gridLines.join('')}
    <path d="${area}" fill="${params.fill}" stroke="none" />
    <path d="${path}" fill="none" stroke="${params.stroke}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" />
    ${dots.join('')}
    ${yLabels.join('')}
    ${xLabels.join('')}
  </svg>`;
}

/** Gradient strip matching the choropleth ramp, with min/max labels. */
export function gradientLegend(colors: readonly string[], lo: string, hi: string): string {
  return `
    <div class="np-legend">
      <span>${escapeHtml(lo)}</span>
      <span class="np-gradient" style="background:linear-gradient(to right,${colors.join(',')})"></span>
      <span>${escapeHtml(hi)}</span>
    </div>`;
}
