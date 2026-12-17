// PLAYWRIGHT_MODULE=/path/to/playwright node tests/forma-v2/capture-venues.mjs
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fixtures = resolve('tests/fixtures/synthetic');
const output = resolve('output/playwright/p31');
const data = JSON.parse(await readFile(resolve(fixtures, 'treasury.json')));
const names = ['Avalanche', 'Hyperliquid', 'Polymarket', 'Avantis', 'YO', 'Other chains'];
const shares = [58.3, 21.4, 9.8, 6.9, 1.6, 2];
data.nav = 12480;
const venue = (valueUsd, label) => ({ valueUsd, label, updatedAt: data.updatedAt });
data.venues.avalanche.valueUsd = 7275.84;
data.venues.hyperliquid.valueUsd = 2670.72;
data.venues.polymarket.valueUsd = 1223.04;
Object.assign(data.venues, {
  avantis: venue(861.12), yo: venue(199.68),
  base: venue(200, 'Base'), ethereum: venue(49.60, 'Ethereum'),
});

await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // No listener or network fallback. Only fixture JSON and the page's static assets.
  const origin = 'https://synthetic.invalid';
  await page.route('**/*', route => {
    const { origin: host, pathname } = new URL(route.request().url());
    if (host !== origin) return route.abort();
    if (pathname === '/data/treasury.json') return route.fulfill({ json: data });
    if (/^\/data\/[\w-]+\.json$/.test(pathname)) return route.fulfill({ path: fixtures + pathname.slice(5) });
    if (pathname === '/') return route.fulfill({ path: resolve('site/index.html') });
    if (/^\/(assets|vendor)\//.test(pathname)) return route.fulfill({ path: resolve('site' + pathname) });
    return route.abort();
  });
  const group = page.locator('.jk-group:has(> #venues-content)');
  async function load() {
    await page.goto(origin);
    await page.waitForFunction(() => document.documentElement.dataset.ready === 'true');
    await group.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => getComputedStyle(document.querySelector('#venues-content').parentElement).opacity === '1');
  }
  await load();
  const open = page.locator('#holdings-open li');
  const openHTML = await open.innerHTML();
  assert.equal(await open.locator(':scope > span').count(), 2);
  assert.equal(await open.locator('.venue-bar, .r small').count(), 0);

  async function check(expected, width, font = 16) {
    const result = await group.evaluate((el, { width, font }) => {
      document.documentElement.style.fontSize = font + 'px';
      el.style.width = width ? width + 'px' : '';
      const rect = node => node.getBoundingClientRect();
      const probe = document.createElement('span');
      el.append(probe);
      const token = name => {
        probe.style.color = 'var(' + name + ')';
        return getComputedStyle(probe).color;
      };
      const rows = [...el.querySelectorAll('li')].map(row => {
        const [label, track, value] = row.children;
        if (row.children.length !== 3 || track.getAttribute('aria-hidden') !== 'true') throw Error('US-1: missing decorative track');
        const fill = track.firstElementChild;
        const range = document.createRange();
        range.selectNodeContents(value.firstChild);
        const bar = rect(track);
        const style = getComputedStyle(track);
        const percent = value.lastElementChild;
        return {
          name: label.firstChild.data, detail: label.lastElementChild.textContent,
          percent: percent.textContent, below: rect(percent).top >= rect(range).bottom,
          column: rect(value).width, text: rect(range).width,
          left: bar.left, right: bar.right, height: bar.height, fill: fill ? rect(fill).width : 0,
          gap: bar.top - Math.max(rect(label).bottom, rect(value).bottom),
          centered: Math.abs(bar.top + bar.bottom - rect(row).top - rect(row).bottom) <= 1,
          clipped: [label, value].some(n => n.scrollWidth > n.clientWidth),
          columns: getComputedStyle(row).gridTemplateColumns.split(' ').length,
          static: [track, fill, value.lastElementChild].filter(Boolean).every(n =>
            getComputedStyle(n).transitionDuration === '0s' && getComputedStyle(n).animationName === 'none'),
          styled: style.backgroundColor === token('--jk-hair') &&
            style.borderRadius === '2px' && style.outlineStyle === 'none' &&
            getComputedStyle(percent).color === token('--jk-t3') &&
            (!fill || getComputedStyle(fill).backgroundColor === token('--jk-t2')),
        };
      });
      probe.remove();
      return { rows, width: rect(el).width, left: rect(el).left, right: rect(el).right,
        overflow: document.documentElement.scrollWidth - innerWidth, container: getComputedStyle(el).containerType };
    }, { width, font });
    const { rows } = result;
    assert.equal(result.container, 'inline-size');
    assert.equal(result.overflow, 0, 'US-3: horizontal overflow');
    assert.deepEqual(rows.map(r => r.name), names);
    if (expected === shares) {
      const total = rows.reduce((sum, r) => sum + parseFloat(r.percent), 0);
      assert.ok(Math.abs(total - 100) <= 0.1);
    }
    const wide = result.width >= 540;
    for (const [i, r] of rows.entries()) {
      const share = expected[i];
      assert.equal(r.percent, share === null ? '—' : share.toFixed(1) + '%');
      assert.equal(r.detail.includes('outside the trading mandate'), [2, 3, 4].includes(i));
      assert.ok(r.styled && r.static && r.below && !r.clipped && r.text <= r.column, JSON.stringify(r));
      assert.equal(r.columns, wide ? 3 : 2);
      assert.equal(r.height, 4);
      assert.equal(r.left, wide ? rows[0].left : result.left);
      assert.equal(r.right, wide ? rows[0].right : result.right);
      if (wide) {
        assert.ok(r.centered && r.right - r.left >= 160 && r.right - r.left <= 220);
        assert.equal(r.column, 7 * font);
      } else assert.equal(r.gap, 8);
      const target = share > 0 ? Math.max(2, (r.right - r.left) * share / 100) : 0;
      assert.ok(Math.abs(r.fill - target) < 0.02);
    }
    assert.equal(await open.innerHTML(), openHTML);
    assert.equal(await open.evaluate(row => getComputedStyle(row).gridTemplateColumns.split(' ').length), 2);
    console.log(page.viewportSize().width, result.width, font, rows[0].left, rows[0].right,
      rows[0].column, Math.max(...rows.map(r => r.text)), result.overflow);
  }

  console.log('viewport group root left right column widest overflow');
  for (const width of [320, 466, 669, 1440]) {
    await page.setViewportSize({ width, height: 1100 });
    for (const theme of ['dark', 'light']) {
      await page.evaluate(t => document.documentElement.dataset.theme = t, theme);
      await check(shares);
      await group.screenshot({ path: resolve(output, width + '-' + theme + '.png') });
    }
  }
  const accessible = await group.ariaSnapshot();
  assert.match(accessible, /Avalanche[\s\S]*C-Chain[\s\S]*\$7,275\.84[\s\S]*58\.3%/);
  data.nav = 200000;
  data.venues.avalanche.valueUsd = 123456.78;
  data.venues.hyperliquid.valueUsd = null;
  data.venues.polymarket.valueUsd = 0;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await load();
  const stress = [61.72839, null, 0, 0.43056, 0.09984, 0.1248];
  await page.setViewportSize({ width: 320, height: 1100 });
  await check(stress);
  await page.setViewportSize({ width: 1440, height: 1100 });
  for (const font of [16, 32]) {
    for (const width of [539, 540, 550, 600, 639, 640, 641, 669]) await check(stress, width, font);
  }
  await group.screenshot({ path: resolve(output, 'large-unavailable.png') });
  assert.deepEqual(errors, []);
  console.log('Pattern 31 US-1–4 passed', browser.version());
} finally {
  await browser.close();
}
