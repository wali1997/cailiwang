// 把 seed.json 写进 metrics_series：每个点带上它所属指标的单位、口径和来源。
// 可重复执行——同一个指标、年份、地区覆盖旧值，不留下重复行。
// 用法：node --env-file=.env modules/metrics/scripts/import.ts
import { readFile } from "node:fs/promises";
import { closeDb, sql } from "@aihot/backend/db";

interface SeedMetric {
  unit: string;
  caliber: string;
  sourceName: string;
  sourceUrl: string;
}

interface SeedPoint {
  metric: string;
  period: number;
  value: number;
  /** 缺省为 全国。 */
  region?: string;
  /** 缺省为核实值。 */
  isEstimate?: boolean;
  note?: string;
}

interface Seed {
  metrics: Record<string, SeedMetric>;
  points: SeedPoint[];
}

const seed = JSON.parse(await readFile(new URL("../seed.json", import.meta.url), "utf8")) as Seed;

for (const point of seed.points) {
  const metric = seed.metrics[point.metric];
  if (!metric) throw new Error(`seed.json 里没有指标 ${point.metric} 的单位、口径与来源`);
  await sql`
    INSERT INTO metrics_series (metric_key, period, region, value, unit, caliber, source_name, source_url, is_estimate, note)
    VALUES (${point.metric}, ${point.period}, ${point.region ?? "全国"}, ${point.value}, ${metric.unit}, ${metric.caliber},
            ${metric.sourceName}, ${metric.sourceUrl}, ${point.isEstimate ?? false}, ${point.note ?? null})
    ON CONFLICT (metric_key, period, region) DO UPDATE SET
      value = excluded.value, unit = excluded.unit, caliber = excluded.caliber,
      source_name = excluded.source_name, source_url = excluded.source_url,
      is_estimate = excluded.is_estimate, note = excluded.note`;
}

console.log(`导入 ${seed.points.length} 条指标`);
await closeDb();
