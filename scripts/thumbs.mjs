// Renders each exhibit at 1200×900 (4:3, scaled to 800×600) centered full-frame without UI chrome and saves public/thumbs/<id>.jpg, plus public/og.jpg.
// Usage: node scripts/thumbs.mjs [baseUrl] [--only=id1,id2]
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const base = process.argv[2]?.startsWith('http') ? process.argv[2] : 'http://localhost:5173';
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');

const views = {
  mandelbrot: ['/work/mandelbrot', 2600],
  julia: ['/work/julia', 2200],
  newton: ['/work/newton', 2200],
  'domain-coloring': ['/work/domain-coloring', 1800],
  apollonian: ['/work/apollonian?p=integer', 1800],
  lorenz: ['/work/lorenz', 3200],
  'gray-scott': ['/work/gray-scott', 4200],
  attractors: ['/work/attractors', 2400],
  growth: ['/work/growth', 2200],
  cellular: ['/work/cellular', 2200],
  physarum: ['/work/physarum', 2400],
  chladni: ['/work/chladni?p=four', 3400],
  fourier: ['/work/fourier?shape=heart&n=40', 3800],
  modular: ['/work/modular?k=2&n=300', 2000],
  lissajous: ['/work/lissajous', 2200],
  penrose: ['/work/penrose?rule=1', 1800],
  hyperbolic: ['/work/hyperbolic', 1800],
  gyroid: ['/work/gyroid', 2000],
  boy: ['/work/boy', 2000],
  e8: ['/work/e8', 1800],
  'slices-4d': ['/work/slices-4d', 1800],
  fluid: ['/work/fluid', 1800],
  caustics: ['/work/caustics', 1800],
};

await mkdir('public/thumbs', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 2 / 3 });
await page.addInitScript(() => {
  /* eslint-disable no-undef -- runs in the browser page */
  window.__THUMB__ = true;
  const apply = () => {
    document.documentElement.dataset.thumb = '1';
    const style = document.createElement('style');
    style.textContent =
      '.room__bar,.crosshair,.skip-link,.hlabel,.console,.chladni__strip,.chladni__stud,.sheet,.handles{display:none!important}';
    document.head.appendChild(style);
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', apply);
  } else {
    apply();
  }
  /* eslint-enable no-undef */
});

for (const [id, [path, wait]] of Object.entries(views)) {
  if (only && !only.includes(id)) continue;
  await page.goto(base + path, { waitUntil: 'networkidle' });
  await page.waitForTimeout(wait);
  await page.screenshot({ path: `public/thumbs/${id}.jpg`, type: 'jpeg', quality: 86 });
  console.log('thumb', id);
}

if (!only) {
  const og = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await og.goto(base + '/', { waitUntil: 'networkidle' });
  await og.waitForTimeout(3000);
  await og.screenshot({ path: 'public/og.jpg', type: 'jpeg', quality: 86 });
  console.log('og');
}
await browser.close();
