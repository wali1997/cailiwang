import type {
  NuptialChina,
  NuptialDataset,
  NuptialInstitutions,
  NuptialSocietyPoint,
} from './types';

/**
 * Static-asset loader for the nuptial variant.
 *
 * Both payloads are build-time snapshots baked from `dplace/build_web_data.py`,
 * so there is no refresh cadence, no polling and no server round trip beyond the
 * CDN read. The map and up to five panels all want the same two files, so the
 * promises are memoised here — one network read per session, shared by every
 * consumer, and a rejected promise is dropped so a transient failure can retry.
 */

const DATASET_URL = '/data/nuptial/dataset.json';
const INSTITUTIONS_URL = '/data/nuptial/institutions.geojson';
const CHINA_URL = '/data/nuptial/china.json';
const FETCH_TIMEOUT_MS = 20_000;

let datasetPromise: Promise<NuptialDataset> | null = null;
let institutionsPromise: Promise<NuptialInstitutions> | null = null;
let chinaPromise: Promise<NuptialChina> | null = null;

async function fetchJson<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
    return (await response.json()) as T;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export function ensureNuptialDataset(): Promise<NuptialDataset> {
  if (!datasetPromise) {
    datasetPromise = fetchJson<NuptialDataset>(DATASET_URL).catch((err: unknown) => {
      datasetPromise = null;
      throw err;
    });
  }
  return datasetPromise;
}

export function ensureNuptialInstitutions(): Promise<NuptialInstitutions> {
  if (!institutionsPromise) {
    institutionsPromise = fetchJson<GeoJsonLike>(INSTITUTIONS_URL)
      .then((geojson) => ({
        license: geojson.license ?? 'CC-BY-4.0',
        source: geojson.source ?? 'D-PLACE',
        points: toPoints(geojson),
      }))
      .catch((err: unknown) => {
        institutionsPromise = null;
        throw err;
      });
  }
  return institutionsPromise;
}

/** Test-only seam: drops the memoised payloads. */
export function resetNuptialCache(): void {
  datasetPromise = null;
  institutionsPromise = null;
  chinaPromise = null;
}

/**
 * China governance payload. Only the China panel asks for it, so it stays a
 * separate promise rather than being folded into `NuptialDataset` — a reader
 * who never opens that panel should not pay for the extra read.
 */
export function ensureNuptialChina(): Promise<NuptialChina> {
  if (!chinaPromise) {
    chinaPromise = fetchJson<NuptialChina>(CHINA_URL).catch((err: unknown) => {
      chinaPromise = null;
      throw err;
    });
  }
  return chinaPromise;
}

interface GeoJsonLike {
  license?: string;
  source?: string;
  features?: Array<{
    geometry?: { coordinates?: number[] } | null;
    properties?: Record<string, unknown> | null;
  }>;
}

function toPoints(geojson: GeoJsonLike): NuptialSocietyPoint[] {
  const points: NuptialSocietyPoint[] = [];
  for (const feature of geojson.features ?? []) {
    const coords = feature.geometry?.coordinates;
    const props = feature.properties ?? {};
    const lon = Number(coords?.[0]);
    const lat = Number(coords?.[1]);
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
    points.push({
      id: String(props['id'] ?? `${lat},${lon}`),
      name: String(props['name'] ?? '—'),
      year: props['year'] == null ? null : String(props['year']),
      type: props['type'] == null ? null : String(props['type']),
      typeCn: props['typeCn'] == null ? null : String(props['typeCn']),
      altCn: props['altCn'] == null ? null : String(props['altCn']),
      polygyny: props['polygyny'] == null ? null : String(props['polygyny']),
      lon,
      lat,
    });
  }
  return points;
}
