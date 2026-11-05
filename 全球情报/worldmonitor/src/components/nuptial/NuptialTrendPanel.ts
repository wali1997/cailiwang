import './nuptial.css';
import { t } from '@/services/i18n';
import { trustedHtml } from '@/utils/dom-utils';
import { escapeHtml } from '@/utils/sanitize';
import { NuptialPanelBase } from './NuptialPanelBase';
import { fmtAge, fmtSigned, lineChart, meterRow, statTile } from './format';
import type { NuptialDataset } from '@/services/nuptial/types';

/**
 * The only genuinely longitudinal view in the variant: a fixed 101-country
 * panel measured in the 1970s and again in the 2010s.
 *
 * Why a fixed panel: the "all countries with data" average moves when the
 * reporting mix changes (more sub-Saharan countries report after 1990), which
 * would make the line look like a trend when it is a composition shift. Same
 * countries, two dates, one number each.
 */
export class NuptialTrendPanel extends NuptialPanelBase {
  constructor() {
    super({
      id: 'marriage-trend',
      title: t('panels.marriageTrend'),
      showCount: false,
      trackActivity: false,
      infoTooltip: t('nuptial.trend.tooltip'),
    });
  }

  protected onDataset(ds: NuptialDataset): void {
    const { panelTrend, panelSummary, panel } = ds.trend;
    if (panelTrend.length === 0) {
      this.setTrustedContent(trustedHtml(`<div class="np-wrap"><div class="np-empty">${escapeHtml(t('nuptial.trend.empty'))}</div></div>`, 'nuptial empty state'));
      return;
    }

    const values = panelTrend.map((point) => point.w);
    const yLo = Math.floor(Math.min(...values)) - 1;
    const yHi = Math.ceil(Math.max(...values)) + 1;

    const chart = lineChart({
      points: panelTrend.map((point, index) => ({ x: index, y: point.w })),
      xLabels: panelTrend.map((point) => `${point.period}`),
      yDomain: [yLo, yHi],
      stroke: '#f0a04b',
      fill: 'rgba(240,160,75,0.16)',
      height: 118,
    });

    const movers = panel.slice(0, 6);
    const maxDelta = Math.max(...movers.map((row) => Math.abs(row.delta)), 1);
    const moverRows = movers.map((row) => meterRow({
      label: row.name_zh,
      value: `${fmtSigned(row.delta)} ${t('nuptial.marriage.unitYears')}`,
      ratio: Math.abs(row.delta) / maxDelta,
      color: '#f0a04b',
    })).join('');

    this.setTrustedContent(trustedHtml(`
      <div class="np-wrap">
        <div class="np-tiles">
          ${statTile(t('nuptial.trend.from'), fmtAge(panelSummary.median_early), t('nuptial.marriage.unitYears'))}
          ${statTile(t('nuptial.trend.to'), fmtAge(panelSummary.median_late), t('nuptial.marriage.unitYears'))}
          ${statTile(t('nuptial.trend.delta'), fmtSigned(panelSummary.median_delta), t('nuptial.marriage.unitYears'))}
        </div>
        ${chart}
        <div class="np-note">${escapeHtml(t('nuptial.trend.panelNote'))}<strong>${panelSummary.n}</strong>${escapeHtml(t('nuptial.common.countriesUnit'))}</div>
        <div class="np-note">${escapeHtml(t('nuptial.trend.moversTitle'))}</div>
        <div class="np-meter">${moverRows}</div>
        <div class="np-note">${escapeHtml(t('nuptial.trend.caliberNote'))}</div>
      </div>
    `, 'nuptial trend panel escapes country names'));
  }
}
