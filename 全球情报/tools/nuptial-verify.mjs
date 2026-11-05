// Headless verification harness for the `nuptial` variant.
//
// Two sandbox quirks are baked in here because both cost hours to rediscover:
//
//   1. Headless Chromium defaults to the SwiftShader WebGL renderer, and
//      World Monitor's hasWebGLSupport() explicitly rejects it — the map
//      silently falls back to the SVG renderer and no choropleth appears.
//      --use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist gives a real
//      ANGLE/D3D11 renderer so deck.gl actually paints.
//   2. The basemap style host is unreachable from here, so MapLibre never
//      fires `load` and the deck.gl overlay never draws. Fulfilling the
//      style request with a blank vector style lets the overlay composite.
//
// Usage:
//   node tools/nuptial-verify.mjs                       # stats + full screenshot
//   node tools/nuptial-verify.mjs --interact            # also drive the metric tabs
//   node tools/nuptial-verify.mjs --out shots/x.png --url http://127.0.0.1:5210/?lang=zh
//
// Requires `npm run dev` (or `npx vite --host 127.0.0.1`) already listening.

// This harness lives outside the checked-out repo, so bare `playwright` will
// not resolve — import it out of the repo's node_modules instead of adding a
// second dependency tree next to it.
const { chromium } = await import(
  new URL('../worldmonitor/node_modules/playwright/index.mjs', import.meta.url).href
);
const { PNG } = await import(
  new URL('../worldmonitor/node_modules/pngjs/lib/png.js', import.meta.url).href
);

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};

const url = opt('url', 'http://127.0.0.1:5210/?lang=zh');
const out = opt('out', 'C:/Users/xiao/Desktop/全球情报/shots/nuptial-full.png');
const interact = flag('interact');

// Pinned by absolute path: the bundled Playwright build is `chromium-1248`
// and the version Playwright resolves by default (`1243`) is not installed.
const CHROME =
  process.env.NUPTIAL_CHROME ??
  'C:/Users/xiao/AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe';

const browser = await chromium.launch({
  executablePath: CHROME,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1680, height: 1050 }, deviceScaleFactor: 1 });

const errors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text().slice(0, 200));
});
page.on('pageerror', (err) => errors.push(`pageerror: ${String(err.stack ?? err).slice(0, 600)}`));
page.on('requestfailed', (req) => errors.push(`reqfail: ${req.url().slice(0, 160)}`));
page.on('response', (res) => {
  if (res.status() >= 400) errors.push(`http${res.status()}: ${res.url().slice(0, 160)}`);
});

// Capture window-level errors including source line numbers, so a broken
// inline prepaint script (see vite.config.ts htmlVariantPlugin) is attributable.
await page.addInitScript(() => {
  window.__wmErrs = [];
  window.addEventListener(
    'error',
    (e) => {
      window.__wmErrs.push({
        msg: String(e.message),
        src: String(e.filename || ''),
        line: e.lineno,
        col: e.colno,
      });
    },
    true,
  );
});

await page.route(/openfreemap|protomaps|pmtiles/, (route) =>
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      version: 8,
      name: 'blank',
      sources: {},
      layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#0b0f14' } }],
    }),
  }),
);

await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForSelector('.panel', { timeout: 45000 }).catch(() => {});
// The nuptial panels fetch static JSON after mount, and deck.gl needs the
// basemap `load` event before the first overlay frame.
await page.waitForTimeout(12000);

const domErrors = await page.evaluate(() => window.__wmErrs ?? []);

const stats = await page.evaluate(() => ({
  panels: document.querySelectorAll('.panel').length,
  titles: [...document.querySelectorAll('.panel-title')].map((el) => el.textContent?.trim()),
  rankRows: document.querySelectorAll('.np-rank-row').length,
  meterRows: document.querySelectorAll('.np-meter-row').length,
  tiles: document.querySelectorAll('.np-tile').length,
  canvas: document.querySelectorAll('canvas').length,
  layerChips: [...document.querySelectorAll('.legend-item[data-layer]')].map((el) =>
    el.getAttribute('data-layer'),
  ),
  variant: document.documentElement.dataset.variant,
  lang: document.documentElement.lang,
  renderer: document.querySelector('.map-container')?.className ?? null,
}));

const report = { stats, domErrors, errors: [...new Set(errors)].slice(0, 8) };

// Capture the resting view first: the interaction pass below zooms the map into
// whichever country it clicks, which is not what a "does the page look right"
// screenshot should show.
await page.screenshot({ path: out });

if (interact) {
  const legendBefore = (await page.textContent('#nuptialAgeLegend').catch(() => null))
    ?.replace(/\s+/g, ' ')
    .trim();
  const countBefore = await page.locator('.np-rank-row').count();

  await page.locator('.np-tab[data-metric="gap"]').click();
  await page.waitForTimeout(1500);

  const legendAfter = (await page.textContent('#nuptialAgeLegend').catch(() => null))
    ?.replace(/\s+/g, ' ')
    .trim();
  const countAfter = await page.locator('.np-rank-row').count();
  const firstRow = (await page.locator('.np-rank-row').first().innerText()).replace(/\s+/g, ' ');

  // fitCountry() draws no marker and exposes no handle, so the only honest
  // assertion is that the map pixels actually moved. Compare a baseline pair
  // (no interaction) against the pair spanning the click.
  const mapBox = await page.evaluate(() => {
    const r = document.querySelector('.map-container').getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
  });
  const grab = () => page.screenshot({ clip: mapBox, animations: 'disabled' });
  const changedPct = (a, b) => {
    const A = PNG.sync.read(a);
    const B = PNG.sync.read(b);
    if (A.width !== B.width || A.height !== B.height) return 'size-mismatch';
    let changed = 0;
    for (let i = 0; i < A.data.length; i += 4) {
      if (
        Math.abs(A.data[i] - B.data[i]) > 12 ||
        Math.abs(A.data[i + 1] - B.data[i + 1]) > 12 ||
        Math.abs(A.data[i + 2] - B.data[i + 2]) > 12
      ) changed++;
    }
    return +((100 * changed) / (A.width * A.height)).toFixed(2);
  };

  const still1 = await grab();
  const still2 = await grab();
  const beforeClick = await grab();
  await page.locator('.np-rank-row[data-iso2="JP"]').click();
  await page.waitForTimeout(1800);
  const afterClick = await grab();

  report.interaction = {
    legendBefore,
    legendAfter,
    countBefore,
    countAfter,
    firstRow,
    // Should be ~0: proves the diff below is signal, not rendering noise.
    controlNoisePct: changedPct(still1, still2),
    rowClickMovePct: changedPct(beforeClick, afterClick),
  };
}

console.log(JSON.stringify(report, null, 2));
await browser.close();
