// 婚嫁指标页面（/metrics）：结婚与离婚、离婚的三个口径、出生人口。图都是手写 SVG（仓库没有图表依赖），
// 年份只按实际数据摆放，缺的年份断开不连线；估算值用空心点和虚线画。每张图下面写明单位、口径、来源与更新时间。
import { useLoaderData } from "react-router";
import { apiGet, cachedPage, pageHeaders } from "@aihot/web/lib/api.server";
import { pageReuse } from "@aihot/web/lib/page-reuse";
import { pageMeta } from "@aihot/web/lib/seo";
import { Kicker } from "@aihot/web/components/ui/Kicker";
import { PhoneBar } from "@aihot/web/components/shell/PhoneBar";
import type { Screen } from "@aihot/web/components/shell/screens";
import type { MetricPoint, MetricsResponse } from "../types.ts";
import { BOX, axisMax, barGroups, segments, xScale, yScale, yearsOf } from "./chart.ts";

export const handle: Screen = { tab: "metrics", name: "婚嫁指标" };
export { pageHeaders as headers };
export const { clientLoader, shouldRevalidate } = pageReuse<typeof loader>();

export async function loader({ request }: { request: Request }) {
  return cachedPage(300, await apiGet<MetricsResponse>("/api/site/metrics", { signal: request.signal }));
}

export function meta() {
  return pageMeta({
    title: "婚嫁指标",
    description: "结婚登记、离婚与出生人口的年度指标：每个数都带单位、口径与来源，缺的年份直接断开。",
    path: "/metrics",
  });
}

/** 图上的颜色取自站点的语义色。 */
const COLOR = {
  marriage: "var(--accent)",
  divorce: "var(--hot)",
  registry: "var(--accent)",
  court: "var(--amber)",
  total: "var(--ink-3)",
  birth: "var(--ok)",
} as const;

/** 刻度上的数：最多两位小数，整数不带 .0。 */
const num = (value: number) => String(Number(value.toFixed(2)));

interface LineSeries {
  label: string;
  color: string;
  points: MetricPoint[];
}

/** 一个指标的整条序列，按年份升序。 */
function pick(points: readonly MetricPoint[], key: string): MetricPoint[] {
  return points.filter((p) => p.metricKey === key).sort((a, b) => a.period - b.period);
}

/** 图下的来源，按出现顺序去重。 */
function sourcesOf(points: readonly MetricPoint[]): Array<{ name: string; url: string | null }> {
  const out: Array<{ name: string; url: string | null }> = [];
  for (const p of points) if (!out.some((s) => s.name === p.sourceName)) out.push({ name: p.sourceName, url: p.sourceUrl });
  return out;
}

/** 最新的一年：数据只到这一年，它就是这张图的更新时间。 */
function latestOf(points: readonly MetricPoint[]): number {
  return points.reduce((max, p) => Math.max(max, p.period), 0);
}

/** 网格线、纵轴刻度和横轴标签；`xTicks` 是横轴上要写字的年份和它的位置。 */
function Axes({ ticks, xTicks, y }: { ticks: number[]; xTicks: Array<{ at: number; label: string }>; y: (value: number) => number }) {
  return (
    <>
      {ticks.map((tick) => (
        <g key={tick}>
          <line
            x1={BOX.left}
            x2={BOX.width - BOX.right}
            y1={y(tick)}
            y2={y(tick)}
            stroke={tick === 0 ? "var(--line-strong)" : "var(--line-soft)"}
            strokeWidth={1}
          />
          <text x={BOX.left - 8} y={y(tick) + 4} textAnchor="end" fontSize={11} fill="var(--ink-4)" className="num">
            {num(tick)}
          </text>
        </g>
      ))}
      {xTicks.map((t) => (
        <text key={t.label} x={t.at} y={BOX.height - BOX.bottom + 18} textAnchor="middle" fontSize={11} fill="var(--ink-4)" className="num">
          {t.label}
        </text>
      ))}
    </>
  );
}

/** 折线图：相邻年份连线（估算值那段画虚线），没有数据的年份断开。 */
function LineChart({ label, series }: { label: string; series: LineSeries[] }) {
  const all = series.flatMap((s) => s.points);
  const years = yearsOf(all);
  const axis = axisMax(Math.max(...all.map((p) => p.value)));
  const x = xScale(years);
  const y = yScale(axis.max);
  return (
    <svg viewBox={`0 0 ${BOX.width} ${BOX.height}`} className="mt-4 w-full" role="img" aria-label={label}>
      <Axes ticks={axis.ticks} xTicks={years.map((year) => ({ at: x(year), label: String(year) }))} y={y} />
      {series.map((s) => (
        <g key={s.label}>
          {segments(s.points).map((seg) => (
            <line
              key={`${seg.from.period}-${seg.to.period}`}
              x1={x(seg.from.period)}
              y1={y(seg.from.value)}
              x2={x(seg.to.period)}
              y2={y(seg.to.value)}
              stroke={s.color}
              strokeWidth={2}
              strokeLinecap="round"
              strokeDasharray={seg.estimate ? "5 4" : undefined}
            />
          ))}
          {s.points.map((p) => (
            <circle
              key={p.period}
              cx={x(p.period)}
              cy={y(p.value)}
              r={4}
              fill={p.isEstimate ? "var(--surface)" : s.color}
              stroke={s.color}
              strokeWidth={2}
            >
              <title>{`${p.period} 年 ${s.label} ${num(p.value)} ${p.unit}${p.isEstimate ? "（估算值）" : ""}`}</title>
            </circle>
          ))}
        </g>
      ))}
    </svg>
  );
}

/** 柱状图：每年一组，同年几个口径并排。估算值的柱子画成空心、虚线框。 */
function GroupedBars({ label, series }: { label: string; series: LineSeries[] }) {
  // 只画几个口径都有的年份，同年才比得出来。
  const first = series[0]?.points ?? [];
  const years = yearsOf(first).filter((year) => series.every((s) => s.points.some((p) => p.period === year)));
  const all = series.flatMap((s) => s.points);
  const axis = axisMax(Math.max(...all.map((p) => p.value)));
  const y = yScale(axis.max);
  const zero = y(0);
  const groups = barGroups(years, series.length);
  return (
    <svg viewBox={`0 0 ${BOX.width} ${BOX.height}`} className="mt-4 w-full" role="img" aria-label={label}>
      <Axes ticks={axis.ticks} xTicks={groups.map((g) => ({ at: g.center, label: String(g.period) }))} y={y} />
      {groups.map((group) => (
        <g key={group.period}>
          {series.map((s, i) => {
            const point = s.points.find((p) => p.period === group.period);
            const slot = group.slots[i];
            if (!point || !slot) return null;
            const top = y(point.value);
            return (
              <g key={s.label}>
                <rect
                  x={slot.x}
                  y={top}
                  width={slot.width}
                  height={zero - top}
                  fill={point.isEstimate ? "var(--surface)" : s.color}
                  stroke={point.isEstimate ? s.color : "none"}
                  strokeWidth={1.5}
                  strokeDasharray={point.isEstimate ? "4 3" : undefined}
                >
                  <title>{`${point.period} 年 ${s.label} ${num(point.value)} ${point.unit}${point.isEstimate ? "（估算值）" : ""}`}</title>
                </rect>
                <text x={slot.x + slot.width / 2} y={top - 5} textAnchor="middle" fontSize={10} fill="var(--ink-4)" className="num">
                  {num(point.value)}
                </text>
              </g>
            );
          })}
        </g>
      ))}
    </svg>
  );
}

/** 图例：线的颜色；有估算值时说明空心点和虚线。 */
function Legend({ items, estimate }: { items: Array<{ label: string; color: string }>; estimate: boolean }) {
  return (
    <ul className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px] text-ink-3">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5">
          <svg width="18" height="8" aria-hidden="true">
            <line x1="1" y1="4" x2="17" y2="4" stroke={item.color} strokeWidth="2" strokeLinecap="round" />
          </svg>
          {item.label}
        </li>
      ))}
      {estimate && (
        <li className="flex items-center gap-1.5">
          <svg width="10" height="10" aria-hidden="true">
            <circle cx="5" cy="5" r="3.5" fill="var(--surface)" stroke="var(--ink-4)" strokeWidth="2" />
          </svg>
          空心点、虚线为估算值（快报数）
        </li>
      )}
    </ul>
  );
}

/** 图下的单位、口径、来源与更新时间。 */
function Caption({
  unit,
  calibers,
  sources,
  latest,
}: {
  unit: string;
  calibers: string[];
  sources: Array<{ name: string; url: string | null }>;
  latest: number;
}) {
  return (
    <div className="mt-4 space-y-1 border-t border-line-soft pt-3 text-[12px] leading-relaxed text-ink-4">
      <p>单位：{unit}</p>
      {calibers.map((caliber) => (
        <p key={caliber}>口径：{caliber}</p>
      ))}
      <p>
        数据来源：
        {sources.map((source, i) => (
          <span key={source.name}>
            {i > 0 && "、"}
            {source.url ? (
              <a href={source.url} target="_blank" rel="noopener noreferrer" className="text-ink-3 underline decoration-line-strong underline-offset-2 hover:text-accent">
                {source.name}
              </a>
            ) : (
              source.name
            )}
          </span>
        ))}
      </p>
      <p>更新时间：{latest} 年度数据（现有数据里最新的一年）</p>
    </div>
  );
}

function Panel({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <section className="card px-5 py-4 lg:px-7 lg:py-5">
      <h2 className="text-[17px] font-semibold text-ink">{title}</h2>
      <p className="mt-1 text-[13px] leading-relaxed text-ink-3">{note}</p>
      {children}
    </section>
  );
}

export default function MetricsPage() {
  const { points } = useLoaderData<typeof loader>();
  const marriage = pick(points, "marriage_count");
  const divorceTotal = pick(points, "divorce_total");
  const birth = pick(points, "birth_count");
  const divorceParts: LineSeries[] = [
    { label: "民政登记", color: COLOR.registry, points: pick(points, "divorce_registry") },
    { label: "法院判决调解", color: COLOR.court, points: pick(points, "divorce_court") },
    { label: "合计", color: COLOR.total, points: divorceTotal },
  ];
  const marriageSeries: LineSeries[] = [
    { label: "结婚登记对数", color: COLOR.marriage, points: marriage },
    { label: "离婚合计", color: COLOR.divorce, points: divorceTotal },
  ];
  const birthSeries: LineSeries[] = [{ label: "出生人口", color: COLOR.birth, points: birth }];

  return (
    <div className="pb-12">
      <PhoneBar title="婚嫁指标" large sub="结婚、离婚与出生人口的年度数据" />
      <header className="hidden pb-5 pt-1 lg:block">
        <Kicker>婚嫁指标</Kicker>
        <h1 data-page-title="" className="mt-1.5 text-[24px] font-bold leading-[1.3] tracking-[-0.01em] text-ink lg:text-[26px]">
          结婚、离婚与出生
        </h1>
        <p className="mt-1.5 max-w-[52em] text-[13.5px] leading-relaxed text-ink-3">
          每张图下面写着单位、口径和数据来源。数据只到有公报的年份，缺的年份在折线图里直接断开，不做插值。
        </p>
      </header>

      {points.length === 0 ? (
        <p className="card px-5 py-6 text-[13.5px] text-ink-3 lg:px-7">还没有数据。</p>
      ) : (
        <div className="space-y-4">
          <Panel title="结婚与离婚" note="结婚登记对数与依法办理离婚手续的合计对数，单位万对。">
            <LineChart label="结婚登记对数与离婚合计的年度折线" series={marriageSeries} />
            <Legend items={marriageSeries.map((s) => ({ label: s.label, color: s.color }))} estimate={[...marriage, ...divorceTotal].some((p) => p.isEstimate)} />
            <Caption
              unit="万对"
              calibers={[...new Set([...marriage, ...divorceTotal].map((p) => p.caliber))]}
              sources={sourcesOf([...marriage, ...divorceTotal])}
              latest={latestOf([...marriage, ...divorceTotal])}
            />
          </Panel>

          <Panel title="离婚的三个口径" note="同一年的民政部门登记离婚、法院判决调解离婚与两者合计，并排对比。">
            <GroupedBars label="离婚三个口径的年度柱状对比" series={divorceParts} />
            <Legend items={divorceParts.map((s) => ({ label: s.label, color: s.color }))} estimate={divorceParts.some((s) => s.points.some((p) => p.isEstimate))} />
            <Caption
              unit="万对"
              calibers={[...new Set(divorceParts.flatMap((s) => s.points.map((p) => p.caliber)))]}
              sources={sourcesOf(divorceParts.flatMap((s) => s.points))}
              latest={latestOf(divorceParts.flatMap((s) => s.points))}
            />
          </Panel>

          <Panel title="出生人口" note="全年出生人口，单位万人。">
            <LineChart label="出生人口的年度折线" series={birthSeries} />
            <Legend items={birthSeries.map((s) => ({ label: s.label, color: s.color }))} estimate={birth.some((p) => p.isEstimate)} />
            <Caption unit="万人" calibers={[...new Set(birth.map((p) => p.caliber))]} sources={sourcesOf(birth)} latest={latestOf(birth)} />
          </Panel>
        </div>
      )}
    </div>
  );
}
