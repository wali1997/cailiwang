// 指标序列的形状：server.ts 从 metrics_series 读出来原样返回，页面与测试按它读接口的答案。
// 一个数带上口径（caliber）和是否为估算值（isEstimate），读图的人才知道它是怎么来的。
export interface MetricPoint {
  /** 指标标识，如 marriage_count。 */
  metricKey: string;
  /** 年份，如 2024。 */
  period: number;
  /** 地区，如 全国。 */
  region: string;
  value: number;
  /** 万对 / 万人 / ‰。 */
  unit: string;
  /** 口径说明，展示在图上。 */
  caliber: string;
  sourceName: string;
  sourceUrl: string | null;
  /** 估算值、快报值与普查值分开：图上用空心点和虚线画。 */
  isEstimate: boolean;
  note: string | null;
}

/** GET /api/site/metrics 的答案：一条序列就是一串点，缺的年份没有点。 */
export interface MetricsResponse {
  points: MetricPoint[];
}
