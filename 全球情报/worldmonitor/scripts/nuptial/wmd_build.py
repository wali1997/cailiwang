"""UN World Marriage Data 2019 -> 现代婚姻现状数据集 + 与 D-PLACE 历史制度的交叉分析

输入（本目录）:
  wmd2019.xlsx      UNDESA World Marriage Data 2019（26.5 MB，6 个工作表）
  iso_codes.json    ISO alpha2/alpha3/数字码 映射
  iso_zh.json       ISO alpha2 -> 中文国名
  societies.csv     D-PLACE 1291 个社会（含经纬度）
  data.csv          D-PLACE 变量取值
  <repo>/public/data/countries.geojson  世界国界底图（已随仓库提供）

输出:
  wmd_country.json  各国最新指标（初婚年龄、婚龄差、早婚率）+ 历史制度归属
  wmd_trend.json    1960-2019 全球趋势 + 固定国家面板 + 重点国家序列
  cross_stats.json  按历史制度类型分组的现代指标对比

数据来源: United Nations, Department of Economic and Social Affairs,
          Population Division (2019). World Marriage Data 2019.
"""

import csv
import json
import os
import statistics
from collections import Counter, defaultdict

import openpyxl

HERE = os.path.dirname(os.path.abspath(__file__))
# scripts/nuptial/ -> repo root. GEO is the boundary file the renderer already
# ships, so the pipeline reads it from the repo instead of carrying a copy.
REPO = os.path.dirname(os.path.dirname(HERE))
GEO = os.path.join(REPO, "public", "data", "countries.geojson")

ZH_LABELS = {
    "1": "聘礼（彩礼）",
    "2": "新郎服劳役",
    "3": "象征性聘礼",
    "4": "双方礼物互换",
    "5": "换亲",
    "6": "无实质财物",
    "7": "嫁妆",
    "8": "无补充类型",
    "NA": "无记录",
}
COLORS = {
    "1": "#D85A30", "2": "#EF9F27", "3": "#97C459", "4": "#5DCAA5",
    "5": "#7F77DD", "6": "#B4B2A9", "7": "#378ADD", "NA": "#E5E3DC",
}


# ---------------------------------------------------------------- ISO 映射
def load_iso():
    rows = json.load(open(os.path.join(HERE, "iso_codes.json"), encoding="utf-8"))
    num2a3, a2toa3 = {}, {}
    for a2, a3, num, *_ in rows:
        num2a3[str(int(num)).zfill(3)] = a3
        a2toa3[a2] = a3
    zh_raw = json.load(open(os.path.join(HERE, "iso_zh.json"), encoding="utf-8"))["countries"]
    zh = {a2toa3[a2]: name for a2, name in zh_raw.items() if a2 in a2toa3}
    return num2a3, zh


# ---------------------------------------------------------------- 读取 xlsx
def read_sheet(wb, name):
    ws = wb[name]
    rows = list(ws.iter_rows(min_row=4, values_only=True))
    header = [c.value for c in next(ws.iter_rows(min_row=3, max_row=3))]
    out = []
    for r in rows:
        if not r or not r[0]:
            continue
        out.append(dict(zip(header, r)))
    return out


def num(v):
    return v if isinstance(v, (int, float)) else None


# ---------------------------------------------------------------- 点在多边形内
def prep_geom(features):
    """预解析几何 + 包围盒，加速点在多边形判断"""
    prepped = []
    for f in features:
        g = f.get("geometry")
        if not g or not g.get("coordinates"):
            continue
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        clean = []
        for poly in polys:
            rings = [r for r in poly if len(r) >= 4]
            if not rings:
                continue
            xs = [p[0] for r in rings for p in r]
            ys = [p[1] for r in rings for p in r]
            clean.append((rings, min(xs), min(ys), max(xs), max(ys)))
        if clean:
            prepped.append((f["properties"], clean))
    return prepped


def point_in(prepped, lon, lat):
    for props, polys in prepped:
        for rings, x0, y0, x1, y1 in polys:
            if not (x0 <= lon <= x1 and y0 <= lat <= y1):
                continue
            cross = 0
            for ring in rings:
                j = len(ring) - 1
                for i in range(len(ring)):
                    xi, yi = ring[i][0], ring[i][1]
                    xj, yj = ring[j][0], ring[j][1]
                    if (yi > lat) != (yj > lat):
                        if lon < (xj - xi) * (lat - yi) / (yj - yi) + xi:
                            cross += 1
                    j = i
            if cross % 2 == 1:
                return props
    return None


# ---------------------------------------------------------------- 主流程
def main():
    num2a3, zh = load_iso()
    wb = openpyxl.load_workbook(os.path.join(HERE, "wmd2019.xlsx"), read_only=True, data_only=True)

    # ---- SMAM：按国家+性别取最新一次观测
    smam_rows = read_sheet(wb, "SMAM")
    bucket = defaultdict(list)
    for r in smam_rows:
        v = num(r.get("DataValue"))
        iso = r.get("ISO code")
        sex = r.get("Sex")
        if v is None or not isinstance(iso, (int, float)) or sex not in ("Men", "Women"):
            continue
        a3 = num2a3.get(str(int(iso)).zfill(3))
        if not a3:
            continue
        bucket[(a3, sex)].append({
            "v": float(v),
            "ye": int(num(r.get("YearEnd")) or 0),
            "ys": int(num(r.get("YearStart")) or 0),
            "src": r.get("DataProcess") or "",
        })

    # ---- 口径调和：同一国家只用同一种数据源类型，避免普查/调查口径跳变
    #      实例：美国 NSFG 调查 23.7 岁 vs 2010 普查 27.5 岁；圣卢西亚普查 33.7 岁
    #      vs 2012 MICS 21.9 岁；巴巴多斯 2010 普查 31.9 岁 vs 2012 MICS 17.0 岁。
    #      混源会产出虚假的"推迟/提前"，而"直接取最新一条"则会取到错的那一个。
    PROC_RANK = {"Census": 0, "Estimate": 1, "Survey": 2}
    raw_series = defaultdict(lambda: defaultdict(list))   # (a3,sex) -> (proc,bucket) -> [v]
    for r in smam_rows:
        v = num(r.get("DataValue"))
        iso = r.get("ISO code")
        sex = r.get("Sex")
        ye = num(r.get("YearEnd"))
        if v is None or not isinstance(iso, (int, float)) or sex not in ("Men", "Women") or not ye:
            continue
        a3 = num2a3.get(str(int(iso)).zfill(3))
        if not a3:
            continue
        proc = (r.get("DataProcess") or "Unknown").strip()
        raw_series[(a3, sex)][(proc, (int(ye) // 5) * 5)].append(float(v))

    harmonised = {}   # (a3,sex) -> {"proc", "points": {bucket: v}}
    for key, cells in raw_series.items():
        by_proc = defaultdict(dict)
        for (proc, b), vs in cells.items():
            by_proc[proc][b] = round(statistics.mean(vs), 2)
        # 选源准则：优先时间跨度最长的口径（衡量"变化"需要两个相距远的点），
        # 跨度相同再比记录数，最后按 普查 > 估计 > 调查 的可靠性排序。
        def score(p):
            bs = by_proc[p]
            return (max(bs) - min(bs), len(bs), -PROC_RANK.get(p, 9))
        proc = max(by_proc, key=score)
        harmonised[key] = {"proc": proc, "points": by_proc[proc]}

    # ---- 现值：默认取最新观测。只有当下面三条同时成立时才判为口径跳变、退回同口径值：
    #      ① 换了数据来源类型；② 两者年份相差不到 10 年（时间不足以解释差异）；
    #      ③ 数值差超过 4 岁（婚龄变化不可能这么快）。
    #      例：巴巴多斯普查 2010 年 31.9 岁、MICS 2012 年报 17.0（同年份区间差 14.9）→ 退普查值；
    #      爱沙尼亚普查停在 2000 年 25.7 岁、2018 年官方估计 33.6（差 18 年）→ 属真实变化，用新值。
    STALE, JUMP = 10, 4.0
    smam = {}
    adjusted = []
    for (a3, sex), items in bucket.items():
        top = max(items, key=lambda x: (x["ye"], x["ys"]))
        same = [x for x in items if x["ye"] == top["ye"] and x["ys"] == top["ys"]]
        val = round(statistics.mean(x["v"] for x in same), 2)
        proc, year = (top["src"] or "Unknown"), top["ye"]
        h = harmonised.get((a3, sex))
        if h and proc != h["proc"]:
            hb = max(h["points"])
            hv = h["points"][hb]
            if (year - (hb + 2)) < STALE and abs(val - hv) > JUMP:
                adjusted.append(f"{a3}/{sex}: {proc} {val}({year}) -> {h['proc']} {hv}({hb+2})")
                val, proc, year = hv, h["proc"], hb + 2
        smam.setdefault(a3, {})[sex] = {"v": val, "ye": year, "src": proc}

    # ---- 早婚率：15-19 岁与 10-14 岁女性曾婚比例
    #      必须与初婚年龄取自同一数据源，否则会自相矛盾：巴巴多斯 2010 普查说
    #      初婚 31.9 岁、15-19 岁曾婚仅 0.3%，而 2012 MICS 报 41.4%（整条年龄曲线都异常）。
    #      规则：优先取与初婚年龄同源、年份最接近的记录；没有同源记录才用最新一条。
    ever = read_sheet(wb, "EVER_MARRIED")
    recs = defaultdict(list)   # (a3, ag) -> [(year, value, proc)]
    for r in ever:
        v = num(r.get("DataValue"))
        iso = r.get("ISO code")
        ag, sex = r.get("AgeGroup"), r.get("Sex")
        if v is None or sex != "Women" or ag not in ("[15-19]", "[10-14]"):
            continue
        if not isinstance(iso, (int, float)):
            continue
        a3 = num2a3.get(str(int(iso)).zfill(3))
        if not a3:
            continue
        recs[(a3, ag)].append((int(num(r.get("YearEnd")) or 0), float(v),
                               (r.get("DataProcess") or "Unknown").strip()))

    early = defaultdict(dict)
    for (a3, ag), lst in recs.items():
        w = smam.get(a3, {}).get("Women")
        pick = None
        if w and w.get("src"):
            same = [x for x in lst if x[2] == w["src"]]
            if same:
                pick = min(same, key=lambda x: abs(x[0] - (w["ye"] or x[0])))
        if pick is None:
            pick = max(lst, key=lambda x: x[0])
        early[a3][ag] = (pick[0], pick[1])

    # ---- D-PLACE 社会归属到现代国家（点在多边形内）
    geojson = json.load(open(GEO, encoding="utf-8"))
    prepped = prep_geom(geojson["features"])

    soc = {}
    with open(os.path.join(HERE, "societies.csv"), encoding="utf-8") as f:
        for r in csv.DictReader(f):
            soc[r["id"]] = r
    ea006 = {}
    with open(os.path.join(HERE, "data.csv"), encoding="utf-8") as f:
        for r in csv.DictReader(f):
            if r["var_id"] == "EA006":
                ea006[r["soc_id"]] = r["code"]

    hist = defaultdict(Counter)
    unresolved = []
    for sid, s in soc.items():
        try:
            lat, lon = float(s["Lat"]), float(s["Long"])
        except (KeyError, TypeError, ValueError):
            continue
        props = point_in(prepped, lon, lat)
        if not props:
            unresolved.append(s.get("pref_name_for_society", sid))
            continue
        a3 = props.get("ISO3166-1-Alpha-3")
        if a3:
            hist[a3][ea006.get(sid, "NA")] += 1

    wb.close()

    # ---- 组装国家表
    all_a3 = sorted(set(smam) | set(early) | set(hist))
    name_en = {}
    for f in geojson["features"]:
        p = f["properties"]
        if p.get("ISO3166-1-Alpha-3"):
            name_en[p["ISO3166-1-Alpha-3"]] = p.get("name", "")

    countries = {}
    for a3 in all_a3:
        s = smam.get(a3, {})
        w, m = s.get("Women"), s.get("Men")
        row = {
            "iso": a3,
            "name_en": name_en.get(a3, ""),
            "name_zh": zh.get(a3, name_en.get(a3, a3)),
            "smam_w": w["v"] if w else None,
            "smam_m": m["v"] if m else None,
            "year_w": w["ye"] if w else None,
            "year_m": m["ye"] if m else None,
            "src_w": w["src"] if w else None,
        }
        row["gap"] = round(m["v"] - w["v"], 2) if (w and m) else None
        e1 = early[a3].get("[15-19]")
        e2 = early[a3].get("[10-14]")
        row["early1519"] = round(e1[1], 1) if e1 else None
        row["year_early"] = e1[0] if e1 else None
        row["child1014"] = round(e2[1], 1) if e2 else None
        c = hist.get(a3)
        if c:
            top, n = c.most_common(1)[0]
            row["hist_type"] = top
            row["hist_label"] = ZH_LABELS.get(top, top)
            row["hist_societies"] = sum(c.values())
            row["hist_mix"] = {k: v for k, v in c.most_common()}
        countries[a3] = row

    # ---- 时间序列：同一国家只用同一种数据源类型，避免普查/调查口径跳变
    #      历史教训：美国 NSFG 调查 23.7 岁 vs 2010 普查 27.5 岁；圣卢西亚普查
    #      33.7 岁 vs MICS 调查 21.9 岁。混源序列会产出虚假的"推迟"或"提前"。
    # ---- 全球趋势：调和序列表的 5 年档中位数
    harmonised_w = {a3: s for (a3, sex), s in harmonised.items() if sex == "Women"}
    per_bucket = defaultdict(list)
    for a3, s in harmonised_w.items():
        for b, v in s["points"].items():
            per_bucket[b].append(v)
    trend = []
    for b in sorted(per_bucket):
        vs = per_bucket[b]
        trend.append({"period": b, "w": round(statistics.median(vs), 2), "n": len(vs)})

    # ---- 固定国家面板：1970s 与 2010s 都有记录的国家，算推迟幅度
    panel = []
    for a3, s in harmonised_w.items():
        pts = s["points"]
        early_pts = [v for b, v in pts.items() if 1970 <= b <= 1979]
        late_pts = [v for b, v in pts.items() if 2010 <= b <= 2019]
        if early_pts and late_pts:
            e, l = statistics.mean(early_pts), statistics.mean(late_pts)
            panel.append({"iso": a3, "name_zh": countries.get(a3, {}).get("name_zh", a3),
                          "early": round(e, 2), "late": round(l, 2), "delta": round(l - e, 2),
                          "proc": s["proc"]})

    # ---- 固定国家轨迹：只用上面这批可比较国家，构成不变，能真实反映"推迟了多少"
    #      先按"国家 x 十年"取该国均值，再对各国取中位数 —— 中位数背后是"国家数"，
    #      不会因为某国在同一年代做过多次普查而被重复计票。
    #      十年档而非五年档：五年档里"恰好在 1985-89 做过普查"的只有三四十国且偏发达国家，
    #      会把中位数抬高，产生假波动。
    panel_ids = {x["iso"] for x in panel}

    def decade_median(ids):
        cells = defaultdict(lambda: defaultdict(list))   # a3 -> decade -> [v]
        for a3 in ids:
            for b, v in harmonised_w[a3]["points"].items():
                cells[a3][(b // 10) * 10].append(v)
        by_dec = defaultdict(list)
        for a3, ds in cells.items():
            for d, vs in ds.items():
                by_dec[d].append(statistics.mean(vs))
        return [
            {"period": d, "w": round(statistics.median(vs), 2), "n": len(vs)}
            for d, vs in sorted(by_dec.items())
        ]

    panel_trend = decade_median(panel_ids)
    # ---- 全样本十年档（对照：构成随年份变化）
    decades = decade_median(set(harmonised_w))

    # ---- 重点国家完整序列
    focus = ["CHN", "IND", "JPN", "USA", "NGA", "BRA", "EGY", "SWE", "KOR", "IRN", "SAU", "DEU"]
    focus_series = {}
    for a3 in focus:
        if a3 not in harmonised_w:
            continue
        pts = harmonised_w[a3]["points"]
        if len(pts) < 2:
            continue
        focus_series[a3] = {
            "name_zh": countries.get(a3, {}).get("name_zh", a3),
            "proc": harmonised_w[a3]["proc"],
            "points": [{"y": b + 2, "v": v} for b, v in sorted(pts.items())],
        }

    # ---- 交叉分析：历史制度类型 -> 现代指标
    #      只统计"有现代初婚年龄数据"的实体：否则珊瑚礁、无人岛这类没有现代人口的
    #      地理要素会被当成国家计入，污染分组。
    groups = defaultdict(lambda: {"n": 0, "smam": [], "gap": [], "early": [], "countries": []})
    for a3, c in countries.items():
        ht = c.get("hist_type")
        if not ht or c["smam_w"] is None:
            continue
        g = groups[ht]
        g["n"] += 1
        g["countries"].append(c["name_zh"])
        g["smam"].append(c["smam_w"])
        if c["gap"] is not None:
            g["gap"].append(c["gap"])
        if c["early1519"] is not None:
            g["early"].append(c["early1519"])

    cross = []
    for code, g in groups.items():
        if g["n"] < 3:
            continue
        cross.append({
            "code": code,
            "label": ZH_LABELS.get(code, code),
            "color": COLORS.get(code, "#999"),
            "countries": g["n"],
            "smam_median": round(statistics.median(g["smam"]), 2) if g["smam"] else None,
            "n_smam": len(g["smam"]),
            "gap_median": round(statistics.median(g["gap"]), 2) if g["gap"] else None,
            "early_median": round(statistics.median(g["early"]), 1) if g["early"] else None,
            "examples": g["countries"][:6],
        })
    cross.sort(key=lambda x: -(x["smam_median"] or 0))

    # ---- 输出
    out_country = {
        "source": "UN DESA Population Division, World Marriage Data 2019",
        "updated": "2019",
        "license": "UN DESA 公开数据，引用需注明来源",
        "indicators": {
            "smam_w": "女性平均初婚年龄 SMAM（岁）",
            "smam_m": "男性平均初婚年龄 SMAM（岁）",
            "gap": "男女婚龄差（男−女，岁）",
            "early1519": "15-19 岁女性曾婚比例（%）",
            "child1014": "10-14 岁女性曾婚比例（%）",
        },
        "countries": countries,
    }
    out_trend = {
        "buckets": trend,
        "decades": decades,
        "panel_trend": panel_trend,
        "panel": sorted(panel, key=lambda x: -x["delta"]),
        "panel_summary": {
            "n": len(panel),
            "median_early": round(statistics.median(x["early"] for x in panel), 2) if panel else None,
            "median_late": round(statistics.median(x["late"] for x in panel), 2) if panel else None,
            "median_delta": round(statistics.median(x["delta"] for x in panel), 2) if panel else None,
        },
        "focus": focus_series,
    }
    out_cross = {"groups": cross, "unresolved_societies": len(unresolved)}

    for name, obj in (("wmd_country.json", out_country), ("wmd_trend.json", out_trend),
                      ("cross_stats.json", out_cross)):
        with open(os.path.join(HERE, name), "w", encoding="utf-8") as f:
            json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))

    # ---- 报告
    print("国家/地区:", len(countries))
    print("有女性SMAM:", sum(1 for c in countries.values() if c["smam_w"] is not None))
    print("有男性SMAM:", sum(1 for c in countries.values() if c["smam_m"] is not None))
    print("有婚龄差:", sum(1 for c in countries.values() if c["gap"] is not None))
    print("有早婚率:", sum(1 for c in countries.values() if c["early1519"] is not None))
    print("有儿童婚姻率:", sum(1 for c in countries.values() if c["child1014"] is not None))
    print("口径跳变被纠正:", len(adjusted), "条")
    for x in adjusted[:8]:
        print("   ", x)
    print("D-PLACE 社会落位成功:", sum(sum(c.values()) for c in hist.values()), "/", len(soc))
    print("落位失败(海上/无多边形):", len(unresolved))
    print("有关系历史制度的国家:", sum(1 for c in countries.values() if c.get("hist_type")))
    print()
    print("=== 固定面板（1970s vs 2010s，女性SMAM）===")
    ps = out_trend["panel_summary"]
    print(f"  可比较国家 {ps['n']} 个：中位数 {ps['median_early']} -> {ps['median_late']} 岁，"
          f"推迟 {ps['median_delta']} 年")
    print("  推迟最多:", [(x["name_zh"], x["delta"]) for x in out_trend["panel"][:5]])
    print("  唯一提前:", [(x["name_zh"], x["delta"]) for x in sorted(out_trend["panel"], key=lambda z: z["delta"])[:3]])
    print()
    print("=== 历史制度类型 × 现代女性初婚年龄 ===")
    for r in cross:
        print(f"  {r['label']:<10} 国家{r['countries']:>3}个  SMAM中位 {r['smam_median']}  "
              f"婚龄差 {r['gap_median']}  早婚率 {r['early_median']}%")


if __name__ == "__main__":
    main()
