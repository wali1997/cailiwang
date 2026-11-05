// 婚嫁指标层的后端：一个只读接口 GET /api/site/metrics，给出全部序列，可按 ?metric_key= 过滤。
// 网页只通过 HTTP 读它（页面在 web/metrics.tsx）。
import { sql } from "@aihot/backend/db";
import { defineServerModule } from "@aihot/backend/modules";
import type { MetricPoint, MetricsResponse } from "./types.ts";

/** 全部序列，或一个指标的序列；按指标和年份排好，这一年没有数据的指标就没有那一年的点。 */
async function loadPoints(metricKey: string | null): Promise<MetricPoint[]> {
  return await sql<MetricPoint[]>`
    SELECT metric_key AS "metricKey", period, region, value, unit, caliber,
           source_name AS "sourceName", source_url AS "sourceUrl", is_estimate AS "isEstimate", note
      FROM metrics_series
     WHERE (${metricKey}::text IS NULL OR metric_key = ${metricKey})
     ORDER BY metric_key, period`;
}

export const metrics = defineServerModule({
  name: "metrics",
  http(app) {
    app.get<{ Querystring: { metric_key?: string } }>("/api/site/metrics", async (req, reply) => {
      const metricKey = req.query.metric_key?.trim() || null;
      const points = await loadPoints(metricKey);
      // 指标一年只变一两次：共享缓存留五分钟，够页面重新取数，也不至于压着库。
      reply.header("Cache-Control", "public, max-age=300, s-maxage=300");
      return reply.send({ points } satisfies MetricsResponse);
    });
  },
});
