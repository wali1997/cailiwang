import type { NuptialCountry, NuptialMetricKey } from './types';

/**
 * Single source of truth for the nuptial choropleth: the metric list drives
 * the panel switcher, the map paint and the legend gradient, so a metric can
 * never be selectable in one place and missing in another.
 *
 * Domains are fixed (not min/max of the loaded snapshot) so switching metrics
 * or reloading cannot silently re-scale the colours and make two screenshots
 * incomparable. Values outside the domain clamp to the end stops.
 */
export interface NuptialMetricDef {
  key: NuptialMetricKey;
  /** Suffix of `panels.nuptial.metric.<suffix>` in the locale catalogues. */
  i18nSuffix: string;
  unit: string;
  domain: [number, number];
  /** Light → dark; index 0 is the low end of the domain. */
  ramp: readonly string[];
  /** True when the low end means "marrying early" — the risk direction. */
  lowIsRisk: boolean;
}

export const NUPTIAL_METRICS: readonly NuptialMetricDef[] = [
  {
    key: 'smamW',
    i18nSuffix: 'smamW',
    unit: '岁',
    domain: [17, 34],
    ramp: ['#e0f2fe', '#7dd3fc', '#38bdf8', '#0284c7', '#075985'],
    lowIsRisk: true,
  },
  {
    key: 'smamM',
    i18nSuffix: 'smamM',
    unit: '岁',
    domain: [21, 37],
    ramp: ['#e0e7ff', '#a5b4fc', '#818cf8', '#4f46e5', '#312e81'],
    lowIsRisk: true,
  },
  {
    key: 'gap',
    i18nSuffix: 'gap',
    unit: '岁',
    domain: [0, 8],
    ramp: ['#f0fdfa', '#99f6e4', '#2dd4bf', '#0d9488', '#115e59'],
    lowIsRisk: false,
  },
  {
    key: 'early',
    i18nSuffix: 'early',
    unit: '%',
    domain: [0, 60],
    ramp: ['#fff7ed', '#fdba74', '#fb923c', '#ea580c', '#9a3412'],
    lowIsRisk: true,
  },
];

export const NUPTIAL_METRIC_BY_KEY: Record<NuptialMetricKey, NuptialMetricDef> = Object.fromEntries(
  NUPTIAL_METRICS.map((m) => [m.key, m]),
) as Record<NuptialMetricKey, NuptialMetricDef>;

export function metricValue(country: NuptialCountry, key: NuptialMetricKey): number | null {
  const value = country[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Clamp to the metric domain, then pick the interpolated stop. */
export function metricColor(key: NuptialMetricKey, value: number | null | undefined, alpha = 255): [number, number, number, number] {
  if (value == null || !Number.isFinite(value)) return [0, 0, 0, 0];
  const def = NUPTIAL_METRIC_BY_KEY[key];
  const [lo, hi] = def.domain;
  const t = Math.min(1, Math.max(0, (value - lo) / (hi - lo)));
  const idx = Math.min(def.ramp.length - 1, Math.round(t * (def.ramp.length - 1)));
  const hex = def.ramp[idx] ?? def.ramp[0] ?? '#cccccc';
  return [...hexToRgb(hex), alpha];
}

export function metricHex(key: NuptialMetricKey, value: number | null | undefined, alpha = 1): string {
  if (value == null || !Number.isFinite(value)) return `rgba(120,120,120,${alpha * 0.25})`;
  const [r, g, b] = metricColor(key, value, 255);
  return `rgba(${r},${g},${b},${alpha})`;
}

export function formatMetric(key: NuptialMetricKey, value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return key === 'early' ? `${value.toFixed(1)}%` : `${value.toFixed(1)} 岁`;
}

/** Shown when a society carries an EA006 code the palette does not cover. */
const TRANSFER_FALLBACK = '#8A8F98';

/** EA006 institutional palette, mirroring `dataset.dist[].color`. */
export const TRANSFER_COLORS: Record<string, string> = {
  '1': '#D85A30', // 聘礼 / bride price
  '2': '#EF9F27', // 新郎服劳役 / bride service
  '3': '#97C459', // 象征性聘礼 / token bride price
  '4': '#5DCAA5', // 礼物互换 / gift exchange
  '5': '#7F77DD', // 换亲 / exchange
  '6': '#B4B2A9', // 无实质财物 / no substantial transfer
  '7': '#378ADD', // 嫁妆 / dowry
  NA: '#E5E3DC',
};

export function transferRgba(code: string | null | undefined, alpha = 210): [number, number, number, number] {
  const hex = TRANSFER_COLORS[code ?? 'NA'] ?? TRANSFER_FALLBACK;
  return [...hexToRgb(hex), alpha];
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const int = Number.parseInt(full, 16);
  return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
}
