import { Panel, type PanelOptions } from '../Panel';
import { ensureNuptialDataset } from '@/services/nuptial/loader';
import type { NuptialDataset } from '@/services/nuptial/types';
import { t } from '@/services/i18n';

/**
 * Shared lifecycle for the nuptial panels: every one of them renders from the
 * same memoised `dataset.json`, so loading, failure and teardown live here
 * instead of being copy-pasted five times.
 *
 * The payload is a static snapshot — there is nothing to poll, so a panel
 * fetches once on construction and never refreshes.
 */
export abstract class NuptialPanelBase extends Panel {
  protected ds: NuptialDataset | null = null;
  private disposed = false;

  constructor(options: PanelOptions) {
    super(options);
    this.showLoading(t('common.loading'));
    void this.loadDataset();
  }

  private async loadDataset(): Promise<void> {
    try {
      const dataset = await ensureNuptialDataset();
      if (this.disposed) return;
      this.ds = dataset;
      this.onDataset(dataset);
    } catch (err) {
      if (this.disposed) return;
      console.warn(`[nuptial] ${this.panelId} dataset load failed`, err);
      this.showError(t('common.failedToLoad'), () => {
        this.showLoading(t('common.loading'));
        void this.loadDataset();
      });
    }
  }

  protected abstract onDataset(dataset: NuptialDataset): void;

  public override destroy(): void {
    this.disposed = true;
    super.destroy();
  }
}
