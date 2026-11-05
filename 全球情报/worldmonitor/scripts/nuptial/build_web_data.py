#!/usr/bin/env python3
"""把 D-PLACE / UN WMD 的中间产物打包成 World Monitor 前端可直接消费的静态数据。

输出到 <repo>/public/data/nuptial/：
  institutions.geojson  1,291 个民族志社会（点），仅保留地图/ tooltip 需要的字段
  dataset.json          国家现代婚姻指标 + 制度分布 + 趋势 + 交叉统计

只做字段裁剪与 ISO3→ISO2 归一，不改任何数值口径（口径规则见 wmd_build.py）。
"""
from __future__ import annotations

import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
# scripts/nuptial/ -> repo root
OUT_DIR = HERE.parent.parent / "public" / "data" / "nuptial"


def load(name: str):
    with open(HERE / name, encoding="utf-8") as f:
        return json.load(f)


def build_iso2_map() -> dict[str, str]:
    # iso_codes.json: [[iso2, iso3, numeric, name], ...]
    table = load("iso_codes.json")
    return {row[1]: row[0] for row in table if len(row) >= 2}


def build_institutions() -> dict:
    geo = load("bridal.geojson")
    features = []
    for feat in geo["features"]:
        props = feat.get("properties") or {}
        lon, lat = feat["geometry"]["coordinates"][:2]
        features.append(
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [round(lon, 3), round(lat, 3)]},
                "properties": {
                    "id": props.get("id"),
                    "name": props.get("name"),
                    "year": props.get("focal_year"),
                    "type": props.get("marriage_transfer"),
                    "typeCn": props.get("marriage_transfer_cn"),
                    "altCn": props.get("alternate_transfer_cn"),
                    "polygyny": props.get("polygyny"),
                },
            }
        )
    return {
        "type": "FeatureCollection",
        "license": "CC-BY-4.0",
        "source": "D-PLACE / Ethnographic Atlas (EA006)",
        "features": features,
    }


def build_dataset() -> dict:
    iso2_by_iso3 = build_iso2_map()
    wmd = load("wmd_country.json")
    ea = load("ea006_stats.json")
    cross = load("cross_stats.json")
    trend = load("wmd_trend.json")

    countries = []
    for entry in wmd["countries"].values():
        iso3 = entry.get("iso") or ""
        iso2 = iso2_by_iso3.get(iso3, "")
        # 不是主权国家/无法定位的实体（珊瑚礁、无人岛）不进地图与排行
        if not iso2:
            continue
        countries.append(
            {
                "iso2": iso2,
                "iso3": iso3,
                "name": entry.get("name_zh") or entry.get("name_en") or iso3,
                "nameEn": entry.get("name_en") or iso3,
                "smamW": entry.get("smam_w"),
                "smamM": entry.get("smam_m"),
                "yearW": entry.get("year_w"),
                "yearM": entry.get("year_m"),
                "srcW": entry.get("src_w"),
                "gap": entry.get("gap"),
                "early": entry.get("early1519"),
                "yearEarly": entry.get("year_early"),
                "child": entry.get("child1014"),
                "histType": entry.get("hist_type"),
                "histLabel": entry.get("hist_label"),
                "histCount": entry.get("hist_societies"),
            }
        )
    countries.sort(key=lambda c: c["iso2"])

    return {
        "meta": {
            "institutions": {
                "source": ea["source"],
                "license": ea["license"],
                "variable": ea["variable"],
                "total": ea["societies_total"],
                "valid": ea["societies_valid"],
            },
            "marriage": {
                "source": wmd.get("source"),
                "updated": wmd.get("updated"),
                "indicators": wmd.get("indicators"),
            },
        },
        "dist": ea["distribution"],
        "cross": cross["groups"],
        "trend": {
            "decades": trend["decades"],
            "panelTrend": trend["panel_trend"],
            "panelSummary": trend["panel_summary"],
            "panel": trend["panel"],
        },
        "countries": countries,
    }


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    inst = build_institutions()
    inst_path = OUT_DIR / "institutions.geojson"
    inst_path.write_text(json.dumps(inst, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    ds = build_dataset()
    ds_path = OUT_DIR / "dataset.json"
    ds_path.write_text(json.dumps(ds, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    print(f"institutions: {len(inst['features'])} features, {inst_path.stat().st_size/1024:.0f} KB")
    print(
        f"dataset: {len(ds['countries'])} countries, "
        f"{len([c for c in ds['countries'] if c['smamW'] is not None])} with SMAM, "
        f"{ds_path.stat().st_size/1024:.0f} KB"
    )


if __name__ == "__main__":
    main()
