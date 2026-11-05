// 婚嫁指标层：接口的答案（字段、数值类型、缺的年份不补）、导入脚本可以重复执行，以及图的几何
// （缺的年份断开连线、估算值那段画虚线、柱子落在画布内）。
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { after, test } from "node:test";
import { closeDb, sql } from "@aihot/backend/db";
import { installModules } from "@aihot/backend/modules";
import { tag } from "../../../tests/setup.ts";
import { buildApp } from "../../../apps/api/src/app.ts";
import { metrics as declaration } from "../module.ts";
import { metrics as server } from "../server.ts";
import { BOX, axisMax, barGroups, segments, xScale, yScale, yearsOf } from "../web/chart.ts";
import type { MetricsResponse } from "../types.ts";

interface Seed {
  metrics: Record<string, { unit: string; caliber: string; sourceName: string }>;
  points: Array<{ metric: string; period: number; value: number; isEstimate?: boolean }>;
}

const seed = JSON.parse(readFileSync(new URL("../seed.json", import.meta.url), "utf8")) as Seed;
const seededKeys = [...new Set(seed.points.map((p) => p.metric))];
const T = tag();

installModules([server]);
const app = await buildApp();
after(async () => {
  await app.close();
  installModules([]);
  await closeDb();
});

test("接口给出整条序列，字段照契约，缺的年份不补", async () => {
  await sql`INSERT INTO metrics_series (metric_key, period, region, value, unit, caliber, source_name, source_url, is_estimate, note) VALUES
    (${`probe-${T}`}, 2024, '全国', 610.56, '万对', '民政部公报', '民政部', 'https://www.mca.gov.cn', false, NULL),
    (${`probe-${T}`}, 2025, '全国', 676.5, '万对', '民政部公报', '民政部', 'https://www.mca.gov.cn', true, '快报'),
    (${`other-${T}`}, 2024, '全国', 4.3, '‰', '民政部公报', '民政部', NULL, false, NULL)`;

  const res = await app.inject({ method: "GET", url: `/api/site/metrics?metric_key=probe-${T}` });
  assert.equal(res.statusCode, 200);
  const { points } = res.json() as MetricsResponse;
  // 2024 和 2025 相邻，但 2024 之前没有点：接口不替任何人补年份。
  assert.deepEqual(points.map((p) => p.period), [2024, 2025]);
  const [first, second] = points;
  assert.deepEqual(first, {
    metricKey: `probe-${T}`, period: 2024, region: "全国", value: 610.56, unit: "万对",
    caliber: "民政部公报", sourceName: "民政部", sourceUrl: "https://www.mca.gov.cn", isEstimate: false, note: null,
  });
  // numeric 读出来是数，不是字符串。
  assert.equal(typeof second!.value, "number");
  assert.equal(second!.isEstimate, true);

  // 不带参数时给出全部序列。
  const all = (await app.inject({ method: "GET", url: "/api/site/metrics" })).json() as MetricsResponse;
  assert.ok(all.points.some((p) => p.metricKey === `probe-${T}`));
  assert.ok(all.points.some((p) => p.metricKey === `other-${T}`));

  // 没有这个指标就是一个空列表，不是 404。
  const none = (await app.inject({ method: "GET", url: `/api/site/metrics?metric_key=absent-${T}` })).json() as MetricsResponse;
  assert.deepEqual(none.points, []);
});

test("模块声明把页面和这条接口交给站点", () => {
  assert.deepEqual(declaration.pages, [{ path: "metrics", file: "web/metrics.tsx" }]);
  assert.ok(declaration.apiPaths?.some((re) => re.test("/api/site/metrics")));
  assert.ok(!declaration.apiPaths?.some((re) => re.test("/api/site/timeline")));
});

test("导入脚本把 seed.json 写进库，重复执行不产生重复行", async () => {
  const script = fileURLToPath(new URL("../scripts/import.ts", import.meta.url));
  const run = () => execFileSync(process.execPath, [script], { env: process.env, stdio: "ignore" });
  const count = async () => Number((await sql<{ n: number }[]>`SELECT count(*) AS n FROM metrics_series WHERE metric_key = ANY(${seededKeys})`)[0]!.n);

  run();
  const first = await count();
  assert.equal(first, seed.points.length);
  run();
  assert.equal(await count(), seed.points.length);

  // 每行都带口径和来源：口径是这套表的灵魂。
  const [total] = await sql<{ caliber: string; source_name: string; is_estimate: boolean }[]>`
    SELECT caliber, source_name, is_estimate FROM metrics_series
     WHERE metric_key = 'divorce_total' AND period = 2021 AND region = '全国'`;
  assert.match(total!.caliber, /合计 = 民政部门登记离婚 \+ 法院判决、调解离婚/);
  assert.equal(total!.source_name, "民政部");
  assert.equal(total!.is_estimate, false);
  // 2025 年是公报值，不是快报：每个点都是核实值，note 留空。
  const [official] = await sql<{ value: number; is_estimate: boolean; note: string | null; caliber: string }[]>`
    SELECT value, is_estimate, note, caliber FROM metrics_series
     WHERE metric_key = 'marriage_count' AND period = 2025 AND region = '全国'`;
  assert.equal(official!.value, 676.5);
  assert.equal(official!.is_estimate, false);
  assert.equal(official!.note, null);
  // 结婚的口径写结婚率，不套离婚的公式。
  assert.match(official!.caliber, /结婚率 = 当年结婚登记对数/);
  assert.doesNotMatch(official!.caliber, /离婚率/);
  const [estimated] = await sql<{ n: number }[]>`SELECT count(*) AS n FROM metrics_series WHERE is_estimate`;
  assert.equal(Number(estimated!.n), 0);
});

test("缺的年份断开，不把隔年的两点连成线", () => {
  const marriage = [
    { period: 2013, value: 1346.93, isEstimate: false },
    { period: 2019, value: 927.3, isEstimate: false },
    { period: 2021, value: 764.3, isEstimate: false },
    { period: 2022, value: 683.5, isEstimate: false },
    { period: 2023, value: 768.2, isEstimate: false },
  ];
  assert.deepEqual(yearsOf(marriage), [2013, 2019, 2021, 2022, 2023]);
  assert.deepEqual(segments(marriage).map((s) => [s.from.period, s.to.period]), [[2021, 2022], [2022, 2023]]);
  // 中间有一年缺：断开。
  assert.deepEqual(segments([{ period: 2021, value: 1, isEstimate: false }, { period: 2023, value: 2, isEstimate: false }]), []);
  // 一端是估算值，这一段就是虚线。
  const [estimated] = segments([{ period: 2024, value: 610.56, isEstimate: false }, { period: 2025, value: 676.5, isEstimate: true }]);
  assert.equal(estimated!.estimate, true);
});

test("坐标把年份和数据摆进画布", () => {
  const axis = axisMax(1346.93);
  assert.deepEqual(axis.ticks, [0, 400, 800, 1200, 1600]);
  assert.equal(axis.max, 1600);

  const x = xScale([2013, 2025]);
  assert.equal(x(2013), BOX.left);
  assert.equal(x(2025), BOX.width - BOX.right);
  assert.ok(x(2019) > x(2013) && x(2019) < x(2025));

  const y = yScale(axis.max);
  assert.equal(y(0), BOX.height - BOX.bottom);
  assert.equal(y(axis.max), BOX.top);

  // 柱状图：三年三根并排，都落在画布内，组心从左到右。
  const groups = barGroups([2021, 2024, 2025], 3);
  assert.deepEqual(groups.map((g) => g.period), [2021, 2024, 2025]);
  assert.ok(groups[0]!.center < groups[1]!.center && groups[1]!.center < groups[2]!.center);
  for (const group of groups) {
    assert.equal(group.slots.length, 3);
    for (const slot of group.slots) {
      assert.ok(slot.x >= BOX.left, `柱子越过左边界：${slot.x}`);
      assert.ok(slot.x + slot.width <= BOX.width - BOX.right);
    }
  }
});
