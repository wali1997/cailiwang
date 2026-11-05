"""D-PLACE Ethnographic Atlas -> 全球彩礼/嫁妆制度数据集

输入（均已下载到本目录）:
  societies.csv   1291 个社会，含经纬度
  data.csv        全部变量取值（长表）
  codes.csv       取值编码含义
  variables.csv   变量定义

输出:
  bridal.geojson      1291 个社会点，带中文分类标签
  ea006_stats.json    全球分布统计
  preview.html        自包含可视化预览（内嵌国界底图，无外部依赖）

数据来源: D-PLACE (d-place.org), Ethnographic Atlas (Murdock 1962-1971; Gray 1999)
许可: CC-BY-4.0，使用时需署名
"""

import csv
import json
import os
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))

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
    "1": "#D85A30",
    "2": "#EF9F27",
    "3": "#97C459",
    "4": "#5DCAA5",
    "5": "#7F77DD",
    "6": "#B4B2A9",
    "7": "#378ADD",
    "NA": "#E5E3DC",
}


def load_societies():
    out = {}
    with open(os.path.join(HERE, "societies.csv"), encoding="utf-8") as f:
        for r in csv.DictReader(f):
            out[r["id"]] = r
    return out


def load_values():
    vals = {"EA006": {}, "EA007": {}, "EA009": {}}
    with open(os.path.join(HERE, "data.csv"), encoding="utf-8") as f:
        for r in csv.DictReader(f):
            v = r["var_id"]
            if v in vals:
                vals[v][r["soc_id"]] = r["code"]
    return vals


def build_points(soc, vals):
    feats = []
    for sid, s in soc.items():
        lat, lon = s.get("Lat"), s.get("Long")
        if not lat or not lon:
            continue
        try:
            lat_f, lon_f = float(lat), float(lon)
        except ValueError:
            continue
        code6 = vals["EA006"].get(sid, "NA")
        code7 = vals["EA007"].get(sid, "NA")
        feats.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [round(lon_f, 4), round(lat_f, 4)]},
            "properties": {
                "id": sid,
                "name": s.get("pref_name_for_society", ""),
                "alt_names": s.get("alt_names_by_society", ""),
                "glottocode": s.get("glottocode", ""),
                "focal_year": s.get("main_focal_year", ""),
                "hraf": s.get("HRAF_link", ""),
                "marriage_transfer": code6,
                "marriage_transfer_cn": ZH_LABELS.get(code6, code6),
                "alternate_transfer": code7,
                "alternate_transfer_cn": ZH_LABELS.get(code7, code7),
                "polygyny": vals["EA009"].get(sid, ""),
            },
        })
    return feats


def build_stats(vals):
    cnt = Counter(vals["EA006"].values())
    valid = sum(n for k, n in cnt.items() if k != "NA")
    rows = []
    for code, n in sorted(cnt.items(), key=lambda x: -x[1]):
        rows.append({
            "code": code,
            "label": ZH_LABELS.get(code, code),
            "count": n,
            "share": round(100 * n / valid, 2) if valid else 0,
            "color": COLORS.get(code, "#999"),
        })
    return {
        "variable": "EA006",
        "variable_title": "Transactions at marriage: prevailing type",
        "societies_total": len(vals["EA006"]),
        "societies_valid": valid,
        "distribution": rows,
        "source": "D-PLACE / Ethnographic Atlas (Murdock 1962-1971; Gray 1999)",
        "license": "CC-BY-4.0",
    }


def main():
    soc = load_societies()
    vals = load_values()
    feats = build_points(soc, vals)
    stats = build_stats(vals)

    gj = {"type": "FeatureCollection", "features": feats}
    with open(os.path.join(HERE, "bridal.geojson"), "w", encoding="utf-8") as f:
        json.dump(gj, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(HERE, "ea006_stats.json"), "w", encoding="utf-8") as f:
        json.dump(stats, f, ensure_ascii=False, indent=2)
    return feats, stats


if __name__ == "__main__":
    feats, stats = main()
    print("points:", len(feats))
    for r in stats["distribution"]:
        print(f"  {r['code']:>2} {r['label']:<10} {r['count']:>4}  {r['share']:>5}%")
