/**
 * Nuptial variant panels — render contract.
 *
 * These five panels are the variant's entire content surface: if one silently
 * renders nothing, the dashboard still boots and looks fine, so the failure
 * mode is "empty panel" rather than an error. Each case therefore asserts on
 * the rendered row count against the fixture, not just on "no throw".
 *
 * The fixture is the shipped payload (`public/data/nuptial/*.json`), so a
 * regenerated dataset that loses a country fails here instead of showing a
 * shorter list in production.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NuptialInstitutionsPanel } from '@/components/nuptial/NuptialInstitutionsPanel';
import { NuptialMarriagePanel } from '@/components/nuptial/NuptialMarriagePanel';
import { NuptialTrendPanel } from '@/components/nuptial/NuptialTrendPanel';
import { NuptialCrossPanel } from '@/components/nuptial/NuptialCrossPanel';
import { NuptialSocietiesPanel } from '@/components/nuptial/NuptialSocietiesPanel';
import { NuptialChinaPanel } from '@/components/nuptial/NuptialChinaPanel';
import { resetNuptialCache } from '@/services/nuptial/loader';
import { NUPTIAL_METRICS, formatMetric, metricColor, metricValue } from '@/services/nuptial/metrics';
import type { NuptialChina, NuptialDataset } from '@/services/nuptial/types';

// Relative to the repo root: vitest runs with cwd = repo root. A `new URL(...,
// import.meta.url)` path is not usable here because the sandboxed fs shim only
// accepts file-scheme URLs, not the Vite-injected module URL.
const dataset = JSON.parse(
  readFileSync('public/data/nuptial/dataset.json', 'utf-8'),
) as NuptialDataset;

const institutions = JSON.parse(
  readFileSync('public/data/nuptial/institutions.geojson', 'utf-8'),
) as { features: unknown[] };

const china = JSON.parse(
  readFileSync('public/data/nuptial/china.json', 'utf-8'),
) as NuptialChina;

const countWith = (key: 'smamW' | 'smamM' | 'gap' | 'early'): number =>
  dataset.countries.filter((country) => metricValue(country, key) != null).length;

let panels: Array<{ destroy(): void }> = [];

beforeEach(() => {
  resetNuptialCache();
  vi.stubGlobal('fetch', vi.fn(async (url: string | URL) => {
    const href = String(url);
    const body = href.includes('institutions.geojson')
      ? institutions
      : href.includes('china.json')
        ? china
        : dataset;
    return { ok: true, status: 200, json: async () => body } as unknown as Response;
  }));
});

afterEach(() => {
  for (const panel of panels) panel.destroy();
  panels = [];
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

function mount<T extends { destroy(): void; getElement(): HTMLElement }>(panel: T): T {
  document.body.appendChild(panel.getElement());
  panels.push(panel);
  return panel;
}

describe('metric layer', () => {
  it('clamps outside the domain instead of extrapolating', () => {
    const [low] = metricColor('smamW', -100);
    const [lo, lo2, lo3] = metricColor('smamW', 17);
    const [hi, hi2, hi3] = metricColor('smamW', 34);
    const [over] = metricColor('smamW', 999);
    expect([low, lo, lo2, lo3]).toEqual([lo, lo, lo2, lo3]);
    expect(over).toBe(hi);
    expect(hi2).toBeGreaterThan(-1);
    expect(hi3).toBeGreaterThan(-1);
  });

  it('renders missing values as absence, not as zero', () => {
    expect(metricColor('early', null)).toEqual([0, 0, 0, 0]);
    expect(formatMetric('early', null)).toBe('—');
    expect(formatMetric('early', 15.44)).toBe('15.4%');
    expect(formatMetric('smamW', 25.44)).toBe('25.4 岁');
  });

  it('keeps every metric addressable by the panel switcher', () => {
    expect(NUPTIAL_METRICS.map((m) => m.key)).toEqual(['smamW', 'smamM', 'gap', 'early']);
    for (const metric of NUPTIAL_METRICS) {
      expect(metric.ramp.length).toBeGreaterThanOrEqual(5);
      expect(metric.domain[0]).toBeLessThan(metric.domain[1]);
    }
  });
});

describe('NuptialInstitutionsPanel', () => {
  it('renders one row per coded institution, excluding the NA bucket', async () => {
    const panel = mount(new NuptialInstitutionsPanel());
    await vi.waitFor(() => expect(panel.getElement().querySelectorAll('.np-meter-row').length).toBe(7));
    expect(panel.getElement().textContent).toContain(String(dataset.meta.institutions.valid));
  });
});

describe('NuptialMarriagePanel', () => {
  it('lists every country with a value for the active metric', async () => {
    const panel = mount(new NuptialMarriagePanel());
    await vi.waitFor(() => {
      expect(panel.getElement().querySelectorAll('.np-rank-row').length).toBe(countWith('smamW'));
    });
  });

  it('drives the map metric from the tab strip', async () => {
    const panel = mount(new NuptialMarriagePanel());
    const seen: string[] = [];
    panel.onMetricChange = (metric) => seen.push(metric);

    await vi.waitFor(() => {
      expect(panel.getElement().querySelectorAll('.np-tab').length).toBe(NUPTIAL_METRICS.length);
    });
    // Initial paint publishes the default so the map and panel agree on mount.
    expect(seen).toEqual(['smamW']);

    const gapTab = panel.getElement().querySelector<HTMLButtonElement>('.np-tab[data-metric="gap"]');
    gapTab?.click();

    await vi.waitFor(() => {
      expect(panel.getElement().querySelectorAll('.np-rank-row').length).toBe(countWith('gap'));
    });
    expect(seen).toEqual(['smamW', 'gap']);
    expect(panel.getMetric()).toBe('gap');
  });

  it('asks the shell to focus the clicked country', async () => {
    const panel = mount(new NuptialMarriagePanel());
    const focused: string[] = [];
    panel.onFocusCountry = (iso2) => focused.push(iso2);

    await vi.waitFor(() => {
      expect(panel.getElement().querySelectorAll('.np-rank-row').length).toBeGreaterThan(0);
    });
    panel.getElement().querySelector<HTMLButtonElement>('.np-rank-row')?.click();
    expect(focused).toHaveLength(1);
    expect(focused[0]).toMatch(/^[A-Z]{2}$/);
  });
});

describe('NuptialTrendPanel', () => {
  it('prints the fixed-panel summary, not the raw all-country average', async () => {
    const panel = mount(new NuptialTrendPanel());
    await vi.waitFor(() => {
      expect(panel.getElement().querySelectorAll('.np-tile').length).toBe(3);
    });
    const text = panel.getElement().textContent ?? '';
    expect(text).toContain(dataset.trend.panelSummary.median_early.toFixed(1));
    expect(text).toContain(dataset.trend.panelSummary.median_late.toFixed(1));
    expect(text).toContain(`+${dataset.trend.panelSummary.median_delta.toFixed(1)}`);
    expect(panel.getElement().querySelector('svg.np-chart')).not.toBeNull();
  });
});

describe('NuptialCrossPanel', () => {
  it('renders every institution group with its sample size', async () => {
    const panel = mount(new NuptialCrossPanel());
    await vi.waitFor(() => {
      expect(panel.getElement().querySelectorAll('.np-meter-row').length).toBe(dataset.cross.length);
    });
    expect(panel.getElement().textContent).toContain(String(dataset.cross[0]?.n_smam));
  });
});

describe('NuptialSocietiesPanel', () => {
  it('caps the initial list and narrows it on search', async () => {
    const panel = mount(new NuptialSocietiesPanel());
    await vi.waitFor(() => {
      expect(panel.getElement().querySelectorAll('.np-rank-row').length).toBe(60);
    });

    const input = panel.getElement().querySelector<HTMLInputElement>('.np-search');
    expect(input).not.toBeNull();
    if (!input) return;
    input.value = 'Kung';
    input.dispatchEvent(new Event('input'));

    await vi.waitFor(() => {
      const rows = panel.getElement().querySelectorAll('.np-rank-row');
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.length).toBeLessThan(60);
    });
  });

  it('reports the clicked society coordinates to the shell', async () => {
    const panel = mount(new NuptialSocietiesPanel());
    const focused: Array<[number, number]> = [];
    panel.onFocusSociety = (lat, lon) => focused.push([lat, lon]);

    await vi.waitFor(() => {
      expect(panel.getElement().querySelectorAll('.np-rank-row').length).toBe(60);
    });
    panel.getElement().querySelector<HTMLButtonElement>('.np-rank-row')?.click();

    expect(focused).toHaveLength(1);
    const [lat, lon] = focused[0] ?? [0, 0];
    expect(Number.isFinite(lat)).toBe(true);
    expect(Number.isFinite(lon)).toBe(true);
    expect(Math.abs(lat)).toBeLessThanOrEqual(90);
    expect(Math.abs(lon)).toBeLessThanOrEqual(180);
  });
});

describe('dataset contract', () => {
  it('carries ISO2 joins for every country row so the map can paint them', () => {
    const bad = dataset.countries.filter((country) => !/^[A-Z]{2}$/.test(country.iso2));
    expect(bad).toEqual([]);
  });

  it('never ships a single-row institution distribution', () => {
    const coded = dataset.dist.filter((row) => row.code !== 'NA');
    const total = coded.reduce((sum, row) => sum + row.count, 0);
    expect(total).toBe(dataset.meta.institutions.valid);
    expect(coded.length).toBe(7);
  });
});

describe('NuptialChinaPanel', () => {
  it('lists every statutory article, collapsed, on first paint', async () => {
    const panel = mount(new NuptialChinaPanel());
    await vi.waitFor(() => {
      expect(panel.getElement().querySelectorAll('.np-law').length).toBe(china.statute.articles.length);
    });
    expect(panel.getElement().textContent).toContain(china.statute.code);
    // Seven articles of dense statutory text would bury the panel; the list is
    // a scannable index until a reader opens one.
    expect(panel.getElement().querySelectorAll('.np-law[open]').length).toBe(0);
  });

  it('plots every exemplar case on the cohabitation / return-share axes', async () => {
    const panel = mount(new NuptialChinaPanel());
    await vi.waitFor(() => expect(panel.getElement().querySelector('.np-law')).not.toBeNull());

    panel.getElement().querySelector<HTMLButtonElement>('.np-tab[data-tab="cases"]')?.click();

    await vi.waitFor(() => {
      expect(panel.getElement().querySelectorAll('.np-case').length).toBe(china.cases.length);
    });
    const svg = panel.getElement().querySelector('svg.np-chart');
    expect(svg?.querySelectorAll('circle').length).toBe(china.cases.length);
    // The badge follows the active view: 4 exemplars, not the 7 statute articles.
    expect(panel.getElement().querySelector('.panel-count')?.textContent?.trim()).toBe(
      String(china.cases.length),
    );
  });

  it('switches to the policy view with every node, pact and signal', async () => {
    const panel = mount(new NuptialChinaPanel());
    await vi.waitFor(() => expect(panel.getElement().querySelector('.np-law')).not.toBeNull());

    panel.getElement().querySelector<HTMLButtonElement>('.np-tab[data-tab="policy"]')?.click();

    await vi.waitFor(() => {
      expect(panel.getElement().querySelectorAll('.np-tl').length).toBe(china.policy.timeline.length);
    });
    expect(panel.getElement().querySelectorAll('.np-cross').length).toBe(china.policy.crossBorder.length);
    expect(panel.getElement().querySelectorAll('.np-tile').length).toBe(china.policy.signals.length);
    expect(panel.getElement().querySelector('.panel-count')?.textContent?.trim()).toBe(
      String(china.districts.length),
    );
  });
});

describe('china payload contract', () => {
  it('keeps the two national batches at the published 15 + 17', () => {
    const first = china.districts.filter((district) => district.batch === 1).length;
    const second = china.districts.filter((district) => district.batch === 2).length;
    expect([first, second]).toEqual([15, 17]);
  });

  it('keeps each stated ratio equal to returned / paid', () => {
    for (const item of china.cases) {
      const expected = (item.returned / item.paid) * 100;
      expect(Math.abs(expected - item.ratio)).toBeLessThan(0.1);
    }
  });

  it('keeps the scatter monotone so the axis note stays true', () => {
    // The panel asserts "the longer the couple cohabited, the less was
    // returned". If a future edit breaks that ordering the caption becomes a
    // lie, so the invariant is pinned here rather than trusted to the prose.
    const ordered = [...china.cases].sort((a, b) => a.cohabitMonths - b.cohabitMonths);
    for (let i = 1; i < ordered.length; i++) {
      expect(ordered[i]!.ratio).toBeLessThan(ordered[i - 1]!.ratio);
    }
  });
});
