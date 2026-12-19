import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const application = read('site/assets/app.js');
// Exercise the real renderers, not the startup routine that loads data.
const renderer = application.slice(application.indexOf("(() => {\n  'use strict';"), application.lastIndexOf('  main();'))
  + 'window.renderers = { renderTreasury, renderRisk, renderSignals };\n})();';
const synthetic = (file) => JSON.parse(read(`tests/fixtures/synthetic/${file}.json`));
const stamp = synthetic('prices').updatedAt;

function harness({ reduced = true } = {}) {
  const nodes = new Map(), frames = new Map(), holdings = [];
  let now = 0, serial = 0;
  function node(tag = 'div') {
    const n = {
      tag, className: '', attributes: {}, children: [], style: {},
      get textContent() { return this.text + this.children.map(child => child.textContent).join(''); },
      set textContent(value) { this.text = String(value); this.children = []; },
      text: '', innerHTML: '',
      insertAdjacentHTML(where, html) { this.innerHTML += html; },
      setAttribute(name, value) { this.attributes[name] = String(value); },
      removeAttribute(name) { delete this.attributes[name]; },
      append(...children) { this.children.push(...children); },
      replaceChildren(...children) { this.text = ''; this.children = children; },
      all(cls) { return this.children.flatMap(child => [...(child.classList.contains(cls) ? [child] : []), ...child.all(cls)]); },
    };
    n.classList = {
      contains(c) { return n.className.split(' ').includes(c); },
      toggle(c, add) {
        const classes = new Set(n.className.split(' ').filter(Boolean));
        if (add) classes.add(c); else classes.delete(c);
        n.className = [...classes].join(' ');
      },
    };
    return n;
  }
  const get = id => { if (!nodes.has(id)) nodes.set(id, node()); return nodes.get(id); };
  const document = { documentElement: node('html'), getElementById: get, createElement: node, createTextNode(value) { const result = node('#text'); result.textContent = value; return result; } };
  const media = { matches: reduced, addEventListener(event, callback) { this.listener = callback; } };
  const window = {
    MonyHoldings: { render(...args) { holdings.push(args); } },
    matchMedia: () => media,
    getComputedStyle: () => ({ getPropertyValue: name => ({ '--jk-dur-2': '200ms', '--jk-ease-out': 'cubic-bezier(0.2, 0, 0, 1)' })[name] }),
  };
  runInNewContext(read('site/assets/refs.js') + '\n' + renderer, {
    window, document, MutationObserver: class { observe() {} }, performance: { now: () => now },
    requestAnimationFrame(fn) { frames.set(++serial, fn); return serial; },
    cancelAnimationFrame(id) { frames.delete(id); },
    fetch() { assert.fail('renderer must not fetch'); },
  });
  return {
    ...window.renderers, get, frames, holdings, advance(time) {
      now = time;
      const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(fn => fn(time));
    },
    reduce() { media.matches = true; media.listener?.(); },
  };
}

test('US-01 US-02: the Treasury headline pairs with the schema cap and gas and totals stay unbracketed', () => {
  const h = harness();
  const treasury = synthetic('treasury');
  Object.assign(treasury.allocation.sAVAX, { weight: 0.118, cap: 0.15, overCap: false });
  h.renderTreasury(treasury, null, null);
  const hero = h.get('savax-value');
  assert.equal(hero.all('mony-ref-value')[0].textContent, '11.8%');
  assert.equal(hero.all('mony-ref-paren')[0].textContent, '(cap 15%)');
  assert.equal(h.holdings[0][3], treasury.allocation);
  assert.doesNotMatch(h.get('gas-content').textContent, /\(|mony-ref/);
  for (const id of ['nav-title', 'book-value', 'external-value']) assert.equal(h.get(id).all('mony-ref').length, 0);
  Object.assign(treasury.allocation.sAVAX, { weight: 1, cap: 0.175, overCap: true });
  h.renderTreasury(treasury, null, null);
  assert.equal(hero.all('mony-ref-value')[0].textContent, '100.0%');
  assert.ok(hero.all('mony-ref-value')[0].classList.contains('is-over'));
  assert.equal(hero.all('mony-ref-paren')[0].textContent, '(cap 17.5%)');
  assert.equal(hero.all('mony-ref-paren').length, 1);
  assert.match(h.get('savax-cmp').innerHTML, /over the/);
  treasury.allocation.sAVAX.cap = null;
  h.renderTreasury(treasury, null, null);
  assert.equal(hero.all('mony-ref').length, 0);
  assert.equal(hero.textContent, '100.0%');
  treasury.allocation.sAVAX.weight = null;
  h.renderTreasury(treasury, null, null);
  assert.equal(hero.textContent, '—');
});

test('US-01 US-05: sAVAX refresh keeps the numeric count, with one instant bracket and up-to-date reading', () => {
  const h = harness({ reduced: false });
  const treasury = synthetic('treasury');
  const cap = treasury.allocation.sAVAX;
  Object.assign(cap, { weight: 0.1, cap: 0.15, overCap: false });
  h.renderTreasury(treasury, null, null);
  const hero = h.get('savax-value');
  const value = hero.all('mony-ref-value')[0];
  assert.equal(value.textContent, '10.0%');
  assert.equal(h.frames.size, 0);
  Object.assign(cap, { weight: 0.2, cap: 0.18, overCap: true });
  h.renderTreasury(treasury, null, null);
  assert.equal(hero.all('mony-ref-value')[0], value);
  assert.equal(value.textContent, '10.0%');
  assert.equal(hero.all('mony-ref-paren')[0].textContent, '(cap 18%)');
  assert.equal(h.frames.size, 1);
  h.advance(40);
  assert.equal(value.textContent, '15.0%');
  h.reduce();
  assert.equal(value.textContent, '20.0%');
  assert.equal(h.frames.size, 0);
  cap.cap = 0.19;
  h.renderTreasury(treasury, null, null);
  assert.equal(hero.all('mony-ref-paren').length, 1);
  assert.equal(hero.all('mony-ref-paren')[0].textContent, '(cap 19%)');
  assert.equal(hero.all('visually-hidden')[0].textContent, '20.0 percent, cap 19 percent, over cap');
  assert.equal(h.frames.size, 0);
});

test('US-01 US-02: drawdown references use live schema thresholds and preserve the gauge cue', () => {
  const h = harness();
  const treasury = synthetic('treasury');
  Object.assign(treasury.drawdown, { sevenDay: -0.12, pauseThreshold: -0.12, fromPeak: -0.25, escalateThreshold: -0.26 });
  h.renderRisk(null, treasury);
  const risk = h.get('risk-content');
  const gauges = risk.innerHTML.split('<div class="gauge">').slice(1);
  assert.equal(gauges.length, 2);
  assert.match(gauges[0], /mony-ref-value is-over">−12\.0%[^]*\(pause −12%\)/);
  assert.match(gauges[0], /Past the −12% pause line/);
  assert.match(gauges[1], /mony-ref-value">−25\.0%[^]*\(escalate −26%\)/);
  treasury.drawdown.sevenDay = null;
  treasury.drawdown.escalateThreshold = null;
  h.renderRisk(null, treasury);
  assert.doesNotMatch(risk.innerHTML, /mony-ref/);
  assert.match(risk.innerHTML, /Unavailable/);
});

test('US-01 US-02 US-04 US-05: Signals renders only eligible price brackets and rule links before the badge', () => {
  const h = harness();
  const rows = [
    { token: 'SYNTH', buyLevel: 9, gatePass: false }, { token: 'SYNTH-B', buyLevel: 9, gatePass: false },
    { token: 'SYNTH-C', buyLevel: null, gatePass: null }, { token: 'SYNTH-D', buyLevel: 9, gatePass: false },
    { token: 'SYNTH-E', buyLevel: 9, gatePass: false },
  ].map(row => ({ modeledValue: null, marginOfSafety: null, ...row }));
  const prices = { updatedAt: stamp, prices: Object.fromEntries([10, 9, 8, null].map((priceUsd, i) => [rows[i].token, { priceUsd, updatedAt: stamp }])) };
  const content = h.get('signals-content');
  const render = () => h.renderSignals({ rows, updatedAt: stamp }, prices);
  const cards = () => Object.fromEntries([...content.innerHTML.matchAll(/<article class="sig">([^]*?)<\/article>/g)].map(([, card]) => [card.match(/class="name">([^<]+)/)[1], card]));
  render();
  const first = cards();
  assert.match(first.SYNTH, /class="name">SYNTH<\/span><a class="mony-xref" href="#r-03-5" aria-label="Go to rule 03.5">→ 03.5<\/a><span class="outcome bad"/);
  assert.match(first.SYNTH, /<dt>Price<\/dt><dd>[^]*mony-ref-value is-over">\$10\.00[^]*\(buy level \$9\.00\)[^]*<small class="sub">/);
  assert.match(first['SYNTH-B'], /mony-ref-value">\$9\.00/);
  for (const token of ['sAVAX', 'SYNTH-C', 'SYNTH-D', 'SYNTH-E']) assert.doesNotMatch(first[token], /mony-ref|mony-xref/);
  assert.match(first.sAVAX, /Not modeled/);
  assert.match(first['SYNTH-D'], /<dt>Price<\/dt><dd><span class="jk-na">Unavailable<\/span>/);
  render();
  assert.deepEqual(cards(), first);
});

test('US-05 Round 2: Signals introduces the quote timestamp with a spoken comma only after a reference', () => {
  const h = harness();
  const rows = [9, 9, null, 9, 9].map((buyLevel, i) => ({ token: `SYNTH-${i}`, buyLevel, gatePass: false, modeledValue: null, marginOfSafety: null }));
  const prices = Object.fromEntries([10, 8, 8, null].map((priceUsd, i) => [rows[i].token, { priceUsd, updatedAt: stamp }]));
  h.renderSignals({ rows, updatedAt: stamp }, { prices, updatedAt: stamp });
  const cells = Object.fromEntries([...h.get('signals-content').innerHTML.matchAll(/<article class="sig"><header><span class="name">([^<]+)<\/span>[^]*?<dt>Price<\/dt><dd>(.*?)<\/dd>/g)].map(([, token, cell]) => [token, cell]));
  const separator = /<span class="visually-hidden">, <\/span><small class="sub">/;
  for (const token of ['SYNTH-0', 'SYNTH-1']) assert.match(cells[token], separator);
  for (const token of ['sAVAX', 'SYNTH-2', 'SYNTH-3', 'SYNTH-4']) assert.doesNotMatch(cells[token], separator);
  for (const token of ['SYNTH-2', 'SYNTH-3']) assert.match(cells[token], /<small class="sub">/);
  assert.doesNotMatch(cells['SYNTH-4'], /<small/);
});

test('Pattern 31 US-1, US-4: venue shares use full NAV and leave open positions alone', () => {
  const h = harness();
  const data = synthetic('treasury');
  h.renderTreasury(data, null, null);
  const html = () => h.get('venues-content').innerHTML;
  assert.deepEqual([...html().matchAll(/class="r">[^<]+<small class="sub">([^<]+)/g)].map(m => m[1]),
    ['72.3%', '25.2%', '2.5%']);
  const positions = h.get('holdings-open').innerHTML;
  assert.match(positions, /Open positions/);
  assert.doesNotMatch(positions, /venue-bar|%/);
  const { updatedAt } = data;
  data.venues.base = { label: 'Base', valueUsd: 200, updatedAt };
  data.venues.polygon = { label: 'Polygon', valueUsd: 200, updatedAt };
  data.venues.avalanche.valueUsd -= 400;
  h.renderTreasury(data, null, null);
  assert.match(html(), /Other chains.*Base, Polygon.*\$400\.00<small class="sub">1\.0%/);
  assert.equal(h.get('holdings-open').innerHTML, positions);
  data.venues.yo = { valueUsd: 0.009, updatedAt };
  h.renderTreasury(data, null, null);
  assert.doesNotMatch(html(), />YO</);
  data.venues.yo.valueUsd = 0.01;
  data.venues.base.valueUsd = null;
  h.renderTreasury(data, null, null);
  assert.match(html(), />YO<.*Other chains/);
  assert.doesNotMatch(html().split('Other chains')[1], /venue-bar-fill/);
  assert.match(html(), /Other chains.*Unavailable<small class="sub">—/);
});

test('Pattern 31 US-2, US-4: empty tracks distinguish zero, missing and signed shares on refresh', () => {
  const h = harness({ reduced: false });
  const data = synthetic('treasury');
  data.venues.avalanche.valueUsd = 0;
  data.venues.hyperliquid.valueUsd = -397.6;
  delete data.venues.polymarket.valueUsd;
  const render = () => {
    h.renderTreasury(data, null, null);
    return h.get('venues-content').innerHTML;
  };
  const html = render();
  assert.match(html, /\$0\.00<small class="sub">0\.0%/);
  assert.match(html, /−1\.0%/);
  assert.match(html, /Unavailable<small class="sub">—/);
  assert.doesNotMatch(html, /venue-bar-fill|NaN|Infinity/);
  data.venues.avalanche.valueUsd = 0.01;
  assert.match(render(), /venue-bar-fill/);
  data.nav = 0;
  assert.doesNotMatch(render(), /venue-bar-fill|%|NaN|Infinity/);
});
