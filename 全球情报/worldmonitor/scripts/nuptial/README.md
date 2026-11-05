# nuptial 数据管道

把两份公开数据集加工成前端直接消费的静态文件：

| 输出 | 内容 | 体量 |
|---|---|---|
| `public/data/nuptial/institutions.geojson` | 1,291 个民族志社会点，按 7 类婚姻财物制度着色 | 266 KB |
| `public/data/nuptial/dataset.json` | 226 个国家现代婚姻指标 + 制度分布 + 趋势 + 制度×现代交叉统计 | 66 KB |

这两个文件已随仓库提交。**只有需要改数据口径或更新数据源时，才需要跑这里的脚本。**

## 数据来源与许可

**D-PLACE — Ethnographic Atlas（EA006）**
变量 `EA006`（Marriage: Transfer of Goods at Marriage），1,291 个社会，其中 1,272 个有有效编码。
来源：D-PLACE（https://d-place.org）· Murdock 1962–1971 / Gray 1999
许可 **CC-BY-4.0**，对外使用需署名。

**UN DESA — World Marriage Data 2019**
指标：女性/男性平均初婚年龄（SMAM）、婚龄差、15–19 岁女性已婚比例。
来源：United Nations, Department of Economic and Social Affairs, Population Division (2019).
数据集主页：https://www.un.org/development/desa/pd/data/world-marriage-data

## 需要的输入文件

三个脚本都从**本目录**读取原始文件。下载后直接放在 `scripts/nuptial/` 下即可（已被 `.gitignore` 排除）：

| 文件 | 来自 | 约 |
|---|---|---|
| `societies.csv`、`data.csv`、`codes.csv`、`variables.csv` | D-PLACE，Ethnographic Atlas 数据集导出 | 159 KB / 11 MB / 小 / 小 |
| `wmd2019.xlsx` | UN DESA，World Marriage Data 2019 | 26 MB |

`iso_codes.json`（ISO 三码映射）与 `iso_zh.json`（ISO2 → 中文国名）已随仓库提供，无需下载。
`countries.geojson` 世界国界底图由仓库自带（`public/data/countries.geojson`），脚本从仓库读取。

## 运行

按顺序三步，全部在本目录执行：

```bash
python build_datasets.py    # D-PLACE -> bridal.geojson + ea006_stats.json
python wmd_build.py         # UN WMD + D-PLACE -> wmd_country.json / wmd_trend.json / cross_stats.json
python build_web_data.py    # 打包 -> ../public/data/nuptial/*.json
```

`wmd_build.py` 需要 `openpyxl`（`pip install openpyxl`）。前两步的产物是中间件，不提交。

预期结尾输出：

```
institutions: 1291 features, 266 KB
dataset: 226 countries, 226 with SMAM, 66 KB
```

## 口径约定（改动前务必读）

- **ISO3 → ISO2 归一**只在 `build_web_data.py` 做一次。映射不到的实体（珊瑚礁、无人岛、非主权地区）**直接丢弃，不进地图也不进排行**——否则 choropleth 会出现无国界的孤立色块，排行里会混进"国家"以外的条目。
- **数值不做任何平滑、插补或加权**。某国某年缺测就是缺测，`null` 一路透传到前端，由 `metricColor()` 返回透明而不是 0。
- **指标的时间点各国不同**。`yearW` / `yearM` 逐国记录，面板里显示的是"该国最近一次调查"，不是统一的某一年。做跨国比较时必须带上这句限定。
- **`cross` 的 5 组是相关不是因果**。地区与发展阶段是主要混淆因素，面板脚注已写明，不要在图注里改成因果表述。

## 一个容易踩的坑

`build_web_data.py` 的输出是**确定性的**：同样的输入必须产出字节一致的文件。改完跑一次 `git diff public/data/nuptial/` 应该是空的——如果不是空的，说明改动改变了数值口径，而不是"重建"。
