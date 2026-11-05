// 折线图和柱状图的坐标换算：页面只负责画，比例、轴刻度与「缺的年份不连线」都算在这里，测试直接验算。

export interface Box {
  width: number;
  height: number;
  /** 左边留给纵轴刻度。 */
  left: number;
  right: number;
  top: number;
  /** 下边留给年份。 */
  bottom: number;
}

/** 一张图的画布：宽高按 720×280 画，页面再拉满容器宽度。 */
export const BOX: Box = { width: 720, height: 280, left: 56, right: 16, top: 20, bottom: 32 };

/** 画图只用到这三样：年份、数、是不是估算值。 */
export interface Point {
  period: number;
  value: number;
  isEstimate: boolean;
}

/** 有数据的年份，升序：没有数据的年份不占横轴，也不出现在刻度上。 */
export function yearsOf(points: readonly Point[]): number[] {
  return [...new Set(points.map((p) => p.period))].sort((a, b) => a - b);
}

/**
 * 纵轴：从 0 起四格，每格是把最大值的四分之一向上取到整十、整百、整千——1346.93 得 400 一格、上限 1600。
 */
export function axisMax(max: number): { max: number; ticks: number[] } {
  const rough = Math.max(max, 0) / 4;
  if (rough === 0) return { max: 4, ticks: [0, 1, 2, 3, 4] };
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = Math.ceil(rough / magnitude) * magnitude;
  return { max: step * 4, ticks: [0, step, step * 2, step * 3, step * 4] };
}

/** 横轴：从最早到最晚的年份铺满图宽；只有一年时摆在正中。 */
export function xScale(years: readonly number[], box: Box = BOX): (period: number) => number {
  const first = years[0] ?? 0;
  const last = years[years.length - 1] ?? first;
  const left = box.left;
  const width = box.width - box.left - box.right;
  if (last === first) return () => left + width / 2;
  return (period) => left + ((period - first) / (last - first)) * width;
}

/** 纵轴：0 在底线上，上限在顶线上。 */
export function yScale(max: number, box: Box = BOX): (value: number) => number {
  const height = box.height - box.top - box.bottom;
  return (value) => box.top + height - (max === 0 ? 0 : (value / max) * height);
}

export interface Segment {
  from: Point;
  to: Point;
  /** 两端只要有一端是估算值，这一段就画成虚线。 */
  estimate: boolean;
}

/** 只连接相邻年份：缺的年份断开，不插值，也不把隔年的两点连成直线。 */
export function segments(points: readonly Point[]): Segment[] {
  const sorted = [...points].sort((a, b) => a.period - b.period);
  const out: Segment[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const from = sorted[i - 1]!;
    const to = sorted[i]!;
    if (to.period - from.period !== 1) continue;
    out.push({ from, to, estimate: from.isEstimate || to.isEstimate });
  }
  return out;
}

export interface BarSlot {
  x: number;
  width: number;
}

export interface BarGroup {
  period: number;
  /** 这一年的组心，年份标在它下面。 */
  center: number;
  slots: BarSlot[];
}

/** 每年一组并排的柱子：年份等距排开，组内每根柱子平分组宽。 */
export function barGroups(years: readonly number[], count: number, box: Box = BOX): BarGroup[] {
  const left = box.left;
  const width = box.width - box.left - box.right;
  const slotWidth = years.length === 0 ? width : width / years.length;
  const barWidth = Math.min(26, (slotWidth * 0.7) / count);
  return years.map((period, i) => {
    const center = left + slotWidth * (i + 0.5);
    const start = center - (barWidth * count) / 2;
    return { period, center, slots: Array.from({ length: count }, (_, j) => ({ x: start + j * barWidth, width: barWidth })) };
  });
}
