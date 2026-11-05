import './nuptial.css';
import { t } from '@/services/i18n';
import { trustedHtml } from '@/utils/dom-utils';
import { escapeHtml } from '@/utils/sanitize';
import { NuptialPanelBase } from './NuptialPanelBase';
import { fmtSigned, gradientLegend } from './format';
import {
  NUPTIAL_METRICS,
  NUPTIAL_METRIC_BY_KEY,
  formatMetric,
  metricHex,
  metricValue,
} from '@/services/nuptial/metrics';
import type { NuptialCountry, NuptialDataset, NuptialMetricKey } from '@/services/nuptial/types';

/**
 * National marriage age: switchable metric + full ranking.
 *
 * The metric switch is also the map's choropleth selector (`onMetricChange`),
 * so the panel and the map can never disagree about what is being coloured.
 * Clicking a row asks the shell to fly to that country.
 */
export class NuptialMarriagePanel extends NuptialPanelBase {
  private metric: NuptialMetricKey = 'smamW';

  /** Wired by the panel layout to the map's choropleth. */
  public onMetricChange: ((metric: NuptialMetricKey) => void) | null = null;
  /** Wired by the panel layout to `map.fitCountry`. */
  public onFocusCountry: ((iso2: string) => void) | null = null;

  constructor() {
    super({
      id: 'marriage-age',
      title: t('panels.marriageAge'),
      showCount: true,
      trackActivity: false,
      infoTooltip: t('nuptial.marriage.tooltip'),
    });
  }

  protected onDataset(ds: NuptialDataset): void {
    this.render(ds);
    this.onMetricChange?.(this.metric);
  }

  private render(ds: NuptialDataset): void {
    const def = NUPTIAL_METRIC_BY_KEY[this.metric];
    const rows = ds.countries
      .map((country) => ({ country, value: metricValue(country, this.metric) }))
      .filter((row): row is { country: NuptialCountry; value: number } => row.value != null)
      .sort((a, b) => b.value - a.value);

    this.setCount(rows.length);

    const [lo, hi] = def.domain;
    const tabs = NUPTIAL_METRICS.map((metric) => `
      <button class="np-tab${metric.key === this.metric ? ' active' : ''}" data-metric="${metric.key}" type="button">
        ${escapeHtml(t(`nuptial.metric.${metric.i18nSuffix}`))}
      </button>`).join('');

    const list = rows.map((row, index) => {
      const ratio = (row.value - lo) / (hi - lo);
      const color = metricHex(this.metric, row.value);
      return `
        <button class="np-rank-row" type="button" data-iso2="${escapeHtml(row.country.iso2)}" title="${escapeHtml(row.country.name)}">
          <span class="np-rank-index">${index + 1}</span>
          <span class="np-rank-name">${escapeHtml(row.country.name)}</span>
          <span class="np-rank-value">${escapeHtml(formatMetric(this.metric, row.value))}</span>
          <span class="np-rank-bar"><span class="np-fill" style="width:${(Math.max(0, Math.min(1, ratio)) * 100).toFixed(1)}%;background:${color}"></span></span>
        </button>`;
    }).join('');

    const gap = ds.countries
      .map((country) => country.gap)
      .filter((value): value is number => value != null)
      .sort((a, b) => a - b);
    const medianGap = gap.length ? gap[Math.floor(gap.length / 2)] ?? null : null;

    this.setTrustedContent(trustedHtml(`
      <div class="np-wrap">
        <div class="np-tabs">${tabs}</div>
        ${gradientLegend(def.ramp, `${def.domain[0]}${def.unit}`, `${def.domain[1]}${def.unit}`)}
        <div class="np-rank">${list}</div>
        <div class="np-note">
          ${escapeHtml(t('nuptial.marriage.medianGap'))} <strong>${escapeHtml(fmtSigned(medianGap))}</strong>
          ${escapeHtml(t('nuptial.marriage.unitYears'))}<br/>
          ${escapeHtml(t('nuptial.marriage.caliberNote'))}
        </div>
        <div class="np-note">${escapeHtml(ds.meta.marriage.source ?? '')} (${escapeHtml(ds.meta.marriage.updated ?? '')})</div>
      </div>
    `, 'nuptial marriage panel escapes country names'));

    this.content.querySelectorAll<HTMLButtonElement>('.np-tab').forEach((button) => {
      button.addEventListener('click', () => {
        const next = button.dataset.metric as NuptialMetricKey | undefined;
        if (!next || next === this.metric) return;
        this.metric = next;
        this.render(ds);
        this.onMetricChange?.(next);
      });
    });

    this.content.querySelectorAll<HTMLButtonElement>('.np-rank-row').forEach((button) => {
      button.addEventListener('click', () => {
        const iso2 = button.dataset.iso2;
        if (iso2) this.onFocusCountry?.(iso2);
      });
    });
  }

  /** Used by the map layer toggle to reflect the currently painted metric. */
  public getMetric(): NuptialMetricKey {
    return this.metric;
  }
}
