import './nuptial.css';
import { t } from '@/services/i18n';
import { trustedHtml } from '@/utils/dom-utils';
import { escapeHtml } from '@/utils/sanitize';
import { NuptialPanelBase } from './NuptialPanelBase';
import { fmtCount, fmtShare, meterRow } from './format';
import type { NuptialDataset } from '@/services/nuptial/types';

/**
 * EA006 distribution: which marriage-transfer institution prevailed across the
 * 1,272 societies with a codeable value. This is the panel that answers
 * "is bride price actually the norm?" — 51.7% of recorded societies, not the
 * universal practice the dowry-vs-bride-price debate usually assumes.
 */
export class NuptialInstitutionsPanel extends NuptialPanelBase {
  constructor() {
    super({
      id: 'bridal-types',
      title: t('panels.bridalTypes'),
      showCount: true,
      trackActivity: false,
      infoTooltip: t('nuptial.institutions.tooltip'),
    });
  }

  protected onDataset(ds: NuptialDataset): void {
    const rows = ds.dist.filter((row) => row.code !== 'NA');
    const na = ds.dist.find((row) => row.code === 'NA');
    const max = Math.max(...rows.map((row) => row.count), 1);

    this.setCount(ds.meta.institutions.valid);

    const body = rows.map((row) => meterRow({
      label: row.label,
      value: `${fmtCount(row.count)} · ${fmtShare(row.share)}`,
      ratio: row.count / max,
      color: row.color,
    })).join('');

    const foot = [
      `${escapeHtml(t('nuptial.common.valid'))} ${fmtCount(ds.meta.institutions.valid)} / ${fmtCount(ds.meta.institutions.total)}`,
      na ? `${escapeHtml(t('nuptial.institutions.unrecorded'))} ${fmtCount(na.count)}` : '',
    ].filter(Boolean).join(' · ');

    this.setTrustedContent(trustedHtml(`
      <div class="np-wrap">
        <div class="np-meter">${body}</div>
        <div class="np-note">
          <strong>${escapeHtml(t('nuptial.institutions.finding'))}</strong>
          ${escapeHtml(t('nuptial.institutions.note'))}
        </div>
        <div class="np-note">${foot}<br/>${escapeHtml(ds.meta.institutions.source)} · ${escapeHtml(ds.meta.institutions.license)}</div>
      </div>
    `, 'nuptial institutions panel escapes data labels'));
  }
}
