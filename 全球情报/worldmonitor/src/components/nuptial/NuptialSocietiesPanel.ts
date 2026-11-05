import './nuptial.css';
import { Panel } from '../Panel';
import { t } from '@/services/i18n';
import { trustedHtml } from '@/utils/dom-utils';
import { escapeHtml } from '@/utils/sanitize';
import { ensureNuptialInstitutions } from '@/services/nuptial/loader';
import { TRANSFER_COLORS } from '@/services/nuptial/metrics';
import type { NuptialSocietyPoint } from '@/services/nuptial/types';

const MAX_ROWS = 60;

/**
 * Searchable index of the 1,291 ethnographic societies behind the map layer.
 *
 * The map is good at "where", useless at "which one" — this panel turns the
 * same point set into a list you can type into, and clicking a row asks the
 * shell to fly the map there.
 */
export class NuptialSocietiesPanel extends Panel {
  private points: NuptialSocietyPoint[] = [];
  private query = '';
  private disposed = false;

  /** Wired by the panel layout to the map's centre + flash. */
  public onFocusSociety: ((lat: number, lon: number) => void) | null = null;

  constructor() {
    super({
      id: 'society-finder',
      title: t('panels.societyFinder'),
      showCount: true,
      trackActivity: false,
      infoTooltip: t('nuptial.societies.tooltip'),
    });
    this.showLoading(t('common.loading'));
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const institutions = await ensureNuptialInstitutions();
      if (this.disposed) return;
      this.points = institutions.points;
      this.render();
    } catch (err) {
      if (this.disposed) return;
      console.warn('[nuptial] society index load failed', err);
      this.showError(t('common.failedToLoad'), () => {
        this.showLoading(t('common.loading'));
        void this.load();
      });
    }
  }

  private matches(point: NuptialSocietyPoint): boolean {
    if (!this.query) return true;
    const needle = this.query.toLowerCase();
    return point.name.toLowerCase().includes(needle)
      || (point.typeCn ?? '').includes(this.query)
      || (point.year ?? '').includes(this.query);
  }

  private render(): void {
    const filtered = this.points.filter((point) => this.matches(point));
    const shown = filtered.slice(0, MAX_ROWS);
    this.setCount(filtered.length);

    const rows = shown.map((point) => {
      const color = TRANSFER_COLORS[point.type ?? 'NA'] ?? TRANSFER_COLORS.NA;
      return `
        <button class="np-rank-row" type="button" data-lat="${point.lat}" data-lon="${point.lon}" title="${escapeHtml(point.name)}">
          <span class="np-dot" style="background:${color}"></span>
          <span class="np-rank-name">${escapeHtml(point.name)}</span>
          <span class="np-chip" style="background:${color}22;color:${color}">${escapeHtml(point.typeCn ?? '—')}</span>
        </button>`;
    }).join('');

    const truncated = filtered.length > shown.length
      ? `<div class="np-note">${escapeHtml(t('nuptial.societies.showing'))} ${shown.length} / ${filtered.length}</div>`
      : '';

    this.setTrustedContent(trustedHtml(`
      <div class="np-wrap">
        <input class="np-search" type="search" placeholder="${escapeHtml(t('nuptial.societies.placeholder'))}" value="${escapeHtml(this.query)}" aria-label="${escapeHtml(t('nuptial.societies.placeholder'))}" />
        <div class="np-rank">${rows || `<div class="np-empty">${escapeHtml(t('nuptial.societies.noMatch'))}</div>`}</div>
        ${truncated}
        <div class="np-note">${escapeHtml(t('nuptial.societies.hint'))}</div>
      </div>
    `, 'nuptial societies panel escapes society names'));

    const input = this.content.querySelector<HTMLInputElement>('.np-search');
    if (input) {
      // Re-rendering swaps the input node, which would abort an in-flight IME
      // composition — so hold the redraw until the candidate is committed.
      input.addEventListener('input', (event) => {
        if ((event as InputEvent).isComposing) return;
        this.query = input.value.trim();
        this.render();
      });
      input.addEventListener('compositionend', () => {
        this.query = input.value.trim();
        this.render();
      });
      // Re-render replaces the node, so restore caret to the end of the query.
      if (this.query) {
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
      }
    }

    this.content.querySelectorAll<HTMLButtonElement>('.np-rank-row').forEach((button) => {
      button.addEventListener('click', () => {
        const lat = Number(button.dataset.lat);
        const lon = Number(button.dataset.lon);
        if (Number.isFinite(lat) && Number.isFinite(lon)) this.onFocusSociety?.(lat, lon);
      });
    });
  }

  public override destroy(): void {
    this.disposed = true;
    super.destroy();
  }
}
