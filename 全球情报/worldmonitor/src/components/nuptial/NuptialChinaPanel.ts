import './nuptial.css';
import { Panel } from '../Panel';
import { t } from '@/services/i18n';
import { trustedHtml } from '@/utils/dom-utils';
import { escapeHtml } from '@/utils/sanitize';
import { ensureNuptialChina } from '@/services/nuptial/loader';
import type { NuptialChina, NuptialChinaCase } from '@/services/nuptial/types';
import { statTile } from './format';

type ChinaTab = 'law' | 'cases' | 'policy';

/**
 * i18next returns `undefined` until the full dictionary merges — the shell
 * bundle only carries first-paint strings. A panel that renders before the
 * merge must not throw on a missing key, so every label falls back to English
 * instead of crashing the whole panel.
 */
function tp(key: string, fallback: string): string {
  return t(`nuptial.china.${key}`) || fallback;
}


/**
 * China's governance layer — the only nuptial panel that is not cross-country
 * data. Three views on one question: what the courts actually do with bride
 * price, and what the state is trying to change about it.
 *
 *   规则  法释〔2024〕1号 七条条文（含上位法两条）
 *   判例  最高法四件典型案例，按「共同生活月数 × 返还比例」铺开
 *   治理  2020→2026 政策链、32 个国家级实验区、省际毗邻联动
 *
 * The scatter is deliberately unconnected: four exemplars are a rule-of-law
 * illustration, not a sample, and a fitted line would read as a statistic.
 */
export class NuptialChinaPanel extends Panel {
  private china: NuptialChina | null = null;
  private tab: ChinaTab = 'law';
  private disposed = false;

  constructor() {
    super({
      id: 'china-policy',
      title: t('panels.chinaPolicy'),
      showCount: true,
      trackActivity: false,
      infoTooltip: t('nuptial.china.tooltip'),
    });
    this.showLoading(t('common.loading'));
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const china = await ensureNuptialChina();
      if (this.disposed) return;
      this.china = china;
      this.render();
    } catch (err) {
      if (this.disposed) return;
      console.warn(`[nuptial] ${this.panelId} china payload load failed`, err);
      this.showError(t('common.failedToLoad'), () => {
        this.showLoading(t('common.loading'));
        void this.load();
      });
    }
  }

  private render(): void {
    const china = this.china;
    if (!china) return;

    // Badge counts the active view, not a fixed field: 7 articles, 4 exemplars,
    // 32 pilot areas are three different answers to "how much is here".
    this.setCount(
      this.tab === 'law'
        ? china.statute.articles.length
        : this.tab === 'cases'
          ? china.cases.length
          : china.districts.length,
    );

    const tabs = ([
      ['law', 'tabLaw', 'Rules'],
      ['cases', 'tabCases', 'Cases'],
      ['policy', 'tabPolicy', 'Policy'],
    ] as const).map(([key, i18nKey, fallback]) => `
      <button class="np-tab${key === this.tab ? ' active' : ''}" data-tab="${key}" type="button">
        ${escapeHtml(tp(i18nKey, fallback))}
      </button>`).join('');

    const body = this.tab === 'law'
      ? this.renderLaw(china)
      : this.tab === 'cases'
        ? this.renderCases(china)
        : this.renderPolicy(china);

    this.setTrustedContent(trustedHtml(
      `<div class="np-wrap"><div class="np-tabs">${tabs}</div>${body}</div>`,
      'nuptial china panel escapes every interpolated field',
    ));

    this.content.querySelectorAll<HTMLButtonElement>('.np-tab').forEach((button) => {
      button.addEventListener('click', () => {
        const next = button.dataset.tab as ChinaTab | undefined;
        if (!next || next === this.tab) return;
        this.tab = next;
        this.render();
      });
    });
  }

  /* ----------------------------- 规则 ----------------------------- */

  private renderLaw(china: NuptialChina): string {
    const { statute, upstream } = china;

    const articles = statute.articles.map((article) => `
      <details class="np-law">
        <summary>
          <span class="np-law-no">${escapeHtml(tp('articleNo', 'Art. {no}').replace('{no}', String(article.no)))}</span>
          <span class="np-law-sum">${escapeHtml(article.summary)}</span>
        </summary>
        <p class="np-law-text">${escapeHtml(article.text)}</p>
      </details>`).join('');

    const upstreamRows = upstream.map((item) => `
      <div class="np-upstream">
        <div class="np-upstream-code">${escapeHtml(item.code)}</div>
        <div class="np-law-text">${escapeHtml(item.text)}</div>
        <div class="np-note">${escapeHtml(item.note)}</div>
      </div>`).join('');

    return `
      <div class="np-statute-head">
        <div class="np-statute-code">${escapeHtml(statute.code)}</div>
        <div class="np-statute-title">${escapeHtml(statute.title)}</div>
        <div class="np-note">
          ${escapeHtml(tp('adopted', 'Adopted'))} ${escapeHtml(statute.adopted)} ·
          ${escapeHtml(tp('effective', 'In force'))} ${escapeHtml(statute.effective)}
        </div>
      </div>
      <div class="np-law-list">${articles}</div>
      <div class="np-note">${escapeHtml(tp('expandHint', 'Tap any article to read the statutory text.'))}</div>
      <div class="np-section-title">${escapeHtml(tp('upstreamTitle', 'Upstream authority'))}</div>
      ${upstreamRows}`;
  }

  /* ----------------------------- 判例 ----------------------------- */

  private renderCases(china: NuptialChina): string {
    const cards = china.cases.map((item) => this.renderCase(item)).join('');

    return `
      ${caseScatter(china.cases)}
      <div class="np-note">${escapeHtml(tp('casesAxis', 'X: months living together. Y: share returned. The four exemplars fall monotonically.'))}</div>
      ${cards}
      <div class="np-note">${escapeHtml(china.meta.caveat)}</div>`;
  }

  private renderCase(item: NuptialChinaCase): string {
    const chips = [
      item.registered ? tp('registered', 'Registered') : tp('unregistered', 'Not registered'),
      `${tp('cohabit', 'Cohabited')} ${item.cohabitMonths} ${tp('months', 'mo')}`,
      item.child ? tp('withChild', 'Child') : tp('noChild', 'No child'),
    ].map((label) => `<span class="np-chip np-chip-plain">${escapeHtml(label)}</span>`).join('');

    return `
      <div class="np-case">
        <div class="np-case-head">
          <span class="np-case-id">${escapeHtml(item.id)}</span>
          <span class="np-case-title">${escapeHtml(item.issue)}</span>
        </div>
        <div class="np-case-chips">${chips}</div>
        <div class="np-case-money">
          <span>${escapeHtml(fmtWan(item.paid))}</span>
          <span class="np-case-arrow">→</span>
          <span>${escapeHtml(fmtWan(item.returned))}</span>
          <strong>${item.ratio.toFixed(1)}%</strong>
        </div>
        <div class="np-note">${escapeHtml(item.rule)}</div>
      </div>`;
  }

  /* ----------------------------- 治理 ----------------------------- */

  private renderPolicy(china: NuptialChina): string {
    const { policy, districts } = china;

    const provinceCounts = new Map<string, number>();
    for (const district of districts) {
      provinceCounts.set(district.province, (provinceCounts.get(district.province) ?? 0) + 1);
    }
    const ranked = [...provinceCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const shown = ranked.slice(0, 8);
    const provinceChips = shown.map(([province, count]) => (
      `<span class="np-chip np-chip-plain">${escapeHtml(province)} <strong>${count}</strong></span>`
    )).join('');
    const rest = ranked.length - shown.length;

    const tiles = policy.signals.map((signal) => statTile(
      signal.label,
      signal.value,
      undefined,
    )).join('');

    const timeline = [...policy.timeline].reverse().map((item) => `
      <div class="np-tl" data-kind="${escapeHtml(item.kind)}">
        <span class="np-tl-date">${escapeHtml(item.date)}</span>
        <span class="np-tl-dot"></span>
        <div class="np-tl-body">
          <div class="np-tl-label">${escapeHtml(item.label)}</div>
          <div class="np-note">${escapeHtml(item.detail)}</div>
        </div>
      </div>`).join('');

    const cross = policy.crossBorder.map((item) => `
      <div class="np-cross">
        <div class="np-cross-head">
          <span class="np-cross-region">${escapeHtml(item.region)}</span>
          <span class="np-note">${escapeHtml(item.parties)}</span>
        </div>
        <div class="np-cross-measure">${escapeHtml(item.measure)}</div>
        <div class="np-cross-data">${escapeHtml(item.data)}</div>
      </div>`).join('');

    const batchOne = districts.filter((d) => d.batch === 1).length;
    const batchTwo = districts.filter((d) => d.batch === 2).length;

    return `
      <div class="np-tiles two">${tiles}</div>
      <div class="np-note">
        ${escapeHtml(tp('batchSplit', 'National pilot areas by batch'))}
        ${batchOne} + ${batchTwo} = ${districts.length} ·
        ${escapeHtml(tp('provinceCount', 'Provinces covered'))} ${ranked.length}
      </div>
      <div class="np-chip-row">${provinceChips}${rest > 0 ? `<span class="np-chip np-chip-plain">+${rest}</span>` : ''}</div>
      <div class="np-section-title">${escapeHtml(tp('timelineTitle', 'Policy chain 2020 → 2026'))}</div>
      <div class="np-timeline">${timeline}</div>
      <div class="np-section-title">${escapeHtml(tp('crossTitle', 'Cross-province pacts'))}</div>
      ${cross}
      <div class="np-note">${escapeHtml(tp('crossNote', 'Figures come from press reports, not official statistics.'))}</div>`;
  }

  public override destroy(): void {
    this.disposed = true;
    super.destroy();
  }
}

/* ------------------------------------------------------------------ *
 * Chart helpers
 * ------------------------------------------------------------------ */

/** 173200 → “17.3 万”; 56400 → “5.64 万”; 0 → “0”. */
function fmtWan(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0';
  const wan = value / 10_000;
  return `${wan >= 10 ? wan.toFixed(1) : wan.toFixed(2)} 万`;
}

/**
 * Returned share against months of cohabitation. Four cases only, so the
 * axes are fixed (0–48 months, 0–100%) rather than data-fitted: two cases
 * would otherwise stretch to fill the frame and hide how extreme C2 is.
 */
function caseScatter(cases: readonly NuptialChinaCase[]): string {
  const width = 300;
  const height = 138;
  const pad = { top: 12, right: 12, bottom: 22, left: 28 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const xMax = 48;
  const yMax = 100;

  const sx = (months: number): number => pad.left + Math.min(1, Math.max(0, months / xMax)) * innerW;
  const sy = (ratio: number): number => pad.top + (1 - Math.min(1, Math.max(0, ratio / yMax))) * innerH;

  const yTicks = [0, 25, 50, 75, 100];
  const xTicks = [0, 12, 24, 36, 48];

  const grid = yTicks.map((value) => {
    const y = sy(value);
    return `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${(width - pad.right).toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(148,163,184,0.22)" stroke-width="0.7"/>
      <text x="${pad.left - 4}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="8" fill="rgba(148,163,184,0.9)">${value}</text>`;
  }).join('');

  const xLabels = xTicks.map((value) => (
    `<text x="${sx(value).toFixed(1)}" y="${height - 6}" text-anchor="middle" font-size="8" fill="rgba(148,163,184,0.9)">${value}</text>`
  )).join('');

  const points = cases.map((item) => {
    const x = sx(item.cohabitMonths);
    const y = sy(item.ratio);
    // Nudge the label away from the point so the marker stays readable at
    // small sizes; the offset flips near the right edge.
    const anchor = x > width - pad.right - 22 ? 'end' : 'start';
    const dx = anchor === 'end' ? -6 : 6;
    return `
      <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.4" fill="#f59e0b" stroke="rgba(15,23,42,0.85)" stroke-width="0.8"/>
      <text x="${(x + dx).toFixed(1)}" y="${(y - 5).toFixed(1)}" text-anchor="${anchor}" font-size="8" font-weight="600" fill="#f8d59a">${escapeHtml(item.id)}</text>`;
  }).join('');

  return `<svg class="np-chart" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="cohabitation months vs returned share">
    ${grid}
    <line x1="${pad.left}" y1="${(pad.top + innerH).toFixed(1)}" x2="${(width - pad.right).toFixed(1)}" y2="${(pad.top + innerH).toFixed(1)}" stroke="rgba(148,163,184,0.45)" stroke-width="0.8"/>
    ${xLabels}
    ${points}
  </svg>`;
}
