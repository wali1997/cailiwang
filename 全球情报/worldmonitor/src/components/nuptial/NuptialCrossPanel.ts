import './nuptial.css';
import { t } from '@/services/i18n';
import { trustedHtml } from '@/utils/dom-utils';
import { escapeHtml } from '@/utils/sanitize';
import { NuptialPanelBase } from './NuptialPanelBase';
import { fmtAge, fmtShare } from './format';
import type { NuptialDataset } from '@/services/nuptial/types';

/**
 * Historical institution × present-day marriage behaviour, grouped by the
 * institution that prevailed among a country's ethnographic societies.
 *
 * Read this as descriptive, never causal: the groups overlap almost perfectly
 * with world regions and development stages (bride-price countries are mostly
 * sub-Saharan Africa + South Asia + Middle East; dowry/no-transfer countries
 * are mostly Europe + East Asia). The panel says so in its own footnote,
 * because the numbers alone invite exactly the wrong inference.
 */
export class NuptialCrossPanel extends NuptialPanelBase {
  constructor() {
    super({
      id: 'bridal-cross',
      title: t('panels.bridalCross'),
      showCount: false,
      trackActivity: false,
      infoTooltip: t('nuptial.cross.tooltip'),
    });
  }

  protected onDataset(ds: NuptialDataset): void {
    const groups = [...ds.cross].sort((a, b) => (a.smam_median ?? 0) - (b.smam_median ?? 0));
    const maxAge = 30;

    const cards = groups.map((group) => {
      const age = group.smam_median;
      const width = age == null ? 0 : Math.max(0, Math.min(1, age / maxAge)) * 100;
      return `
        <div class="np-meter-row">
          <span class="np-meter-label">
            <span class="np-dot" style="background:${escapeHtml(group.color)}"></span>
            <span class="np-meter-name">${escapeHtml(group.label)}</span>
          </span>
          <span class="np-meter-value">${escapeHtml(fmtAge(age))} ${escapeHtml(t('nuptial.marriage.unitYears'))}</span>
          <span class="np-track"><span class="np-fill" style="width:${width.toFixed(1)}%;background:${escapeHtml(group.color)}"></span></span>
          <span class="np-meter-value" style="grid-column:1/-1">
            ${group.countries} ${escapeHtml(t('nuptial.common.countriesUnit'))} ·
            ${escapeHtml(t('nuptial.cross.early'))} ${escapeHtml(fmtShare(group.early_median))} ·
            ${escapeHtml(t('nuptial.cross.sample'))} ${group.n_smam}
          </span>
        </div>`;
    }).join('');

    this.setTrustedContent(trustedHtml(`
      <div class="np-wrap">
        <div class="np-meter">${cards}</div>
        <div class="np-note">
          <strong>${escapeHtml(t('nuptial.cross.caveatTitle'))}</strong>
          ${escapeHtml(t('nuptial.cross.caveat'))}
        </div>
        <div class="np-note">${escapeHtml(t('nuptial.cross.method'))}</div>
      </div>
    `, 'nuptial cross panel escapes group labels'));
  }
}
