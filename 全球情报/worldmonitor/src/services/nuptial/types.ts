/**
 * Nuptial variant domain types.
 *
 * Two datasets back the variant and they answer different questions:
 *  - D-PLACE EA006 (ethnographic, ~1.3k pre-industrial societies): which
 *    marriage-transfer institution prevailed — bride price, dowry, service…
 *  - UN World Marriage Data 2019 (modern nation states, 1960–2019): when people
 *    actually marry, measured as SMAM (singulate mean age at marriage).
 *
 * Both are static snapshots served from `/data/nuptial/`; nothing here polls.
 * `src/services/nuptial/loader.ts` owns the fetch, this file owns the shapes.
 */

/** Column keys shared by the ranking panel, the map choropleth and the legend. */
export type NuptialMetricKey = 'smamW' | 'smamM' | 'gap' | 'early';

export interface NuptialCountry {
  /** ISO 3166-1 alpha-2 — the join key against `countries.geojson`. */
  iso2: string;
  iso3: string;
  name: string;
  nameEn: string;
  /** Female singulate mean age at marriage (years). */
  smamW: number | null;
  /** Male singulate mean age at marriage (years). */
  smamM: number | null;
  yearW: number | null;
  yearM: number | null;
  /** `Census` | `Survey` | `Estimate` — mixing these across years is invalid. */
  srcW: string | null;
  /** Male minus female SMAM (years). */
  gap: number | null;
  /** Share of women aged 15–19 who have ever married (%). */
  early: number | null;
  yearEarly: number | null;
  child: number | null;
  /** Prevailing historical transfer type (EA006 code) among this country's societies. */
  histType: string | null;
  histLabel: string | null;
  histCount: number | null;
}

export interface NuptialDistributionRow {
  code: string;
  label: string;
  count: number;
  share: number;
  color: string;
}

export interface NuptialCrossGroup {
  code: string;
  label: string;
  color: string;
  countries: number;
  smam_median: number | null;
  n_smam: number;
  gap_median: number | null;
  early_median: number | null;
  examples: string[];
}

export interface NuptialDecadePoint {
  period: number;
  w: number;
  n: number;
}

export interface NuptialPanelDelta {
  iso: string;
  name_zh: string;
  early: number;
  late: number;
  delta: number;
  proc: string;
}

export interface NuptialTrend {
  decades: NuptialDecadePoint[];
  /** Fixed 101-country panel — the only series comparable across decades. */
  panelTrend: NuptialDecadePoint[];
  panelSummary: { n: number; median_early: number; median_late: number; median_delta: number };
  /** Per-country earliest→latest change, sorted by delta desc. */
  panel: NuptialPanelDelta[];
}

export interface NuptialDataset {
  meta: {
    institutions: { source: string; license: string; variable: string; total: number; valid: number };
    marriage: { source: string | null; updated: string | null; indicators: Record<string, string> | null };
  };
  dist: NuptialDistributionRow[];
  cross: NuptialCrossGroup[];
  trend: NuptialTrend;
  countries: NuptialCountry[];
}

/** One ethnographic society as a map point. */
export interface NuptialSocietyPoint {
  id: string;
  name: string;
  year: string | null;
  type: string | null;
  typeCn: string | null;
  altCn: string | null;
  polygyny: string | null;
  lon: number;
  lat: number;
}

export interface NuptialInstitutions {
  license: string;
  source: string;
  points: NuptialSocietyPoint[];
}

/* ------------------------------------------------------------------ *
 * China: the governance layer. Distinct from the two global datasets
 * above — this is national law plus policy, not cross-country data, so
 * it is served from its own payload and never joined to `countries`.
 * ------------------------------------------------------------------ */

export interface NuptialChinaArticle {
  no: number;
  /** One-line holding, shown in the collapsed list. */
  summary: string;
  /** Verbatim statutory text. */
  text: string;
}

export interface NuptialChinaUpstream {
  code: string;
  text: string;
  note: string;
}

/**
 * One of the four Supreme People's Court exemplar cases. `ratio` and
 * `cohabitMonths` are the two axes of the panel's scatter — n=4, so the
 * chart is a reading aid for the rule, not a distribution.
 */
export interface NuptialChinaCase {
  id: string;
  title: string;
  issue: string;
  paid: number;
  returned: number;
  /** Returned / paid, in percent. */
  ratio: number;
  registered: boolean;
  cohabitMonths: number;
  child: boolean;
  rule: string;
}

export interface NuptialChinaDistrict {
  batch: number;
  province: string;
  name: string;
  lat: number;
  lon: number;
}

export interface NuptialChinaTimelineItem {
  date: string;
  kind: 'policy' | 'judicial' | string;
  label: string;
  detail: string;
}

export interface NuptialChinaCrossBorder {
  region: string;
  parties: string;
  measure: string;
  data: string;
}

export interface NuptialChinaSignal {
  label: string;
  value: string;
  note: string;
}

export interface NuptialChina {
  meta: {
    updated: string;
    caveat: string;
    sources: Array<{ label: string; url: string }>;
  };
  statute: {
    code: string;
    title: string;
    adopted: string;
    effective: string;
    articles: NuptialChinaArticle[];
  };
  upstream: NuptialChinaUpstream[];
  cases: NuptialChinaCase[];
  districts: NuptialChinaDistrict[];
  policy: {
    timeline: NuptialChinaTimelineItem[];
    crossBorder: NuptialChinaCrossBorder[];
    signals: NuptialChinaSignal[];
  };
}
