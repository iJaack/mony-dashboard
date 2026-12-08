import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = new URL('../site/assets/refs.js', import.meta.url);
function refs() {
  const window = {};
  if (existsSync(source)) runInNewContext(readFileSync(source, 'utf8'), { window });
  assert.ok(window.MonyRef, 'the page exposes the reference policy and renderer');
  return window.MonyRef;
}

const allocation = {
  sAVAX: { weight: 0.118, cap: 0.15, overCap: false },
  satellites: { capEach: 0.1, assets: [{ asset: 'SYNTH', weight: 0.314, overCap: true }] },
};

test('US-01: an intact bracket has exactly one narrow no-break space after the numeric value', () => {
  const ref = refs();
  const pair = ref.markup('11.8%', ref.concentration(allocation.sAVAX));
  assert.match(pair, /class="mony-ref"/);
  assert.match(pair, /class="mony-ref-value">11\.8%<\/span>(&#8239;|\u202f)<wbr><span class="mony-ref-paren">\(cap 15%\)<\/span>/);
  assert.equal(ref.markup('Unavailable', null), 'Unavailable');
});

test('US-01: missing cap or weight omits the composition; zero weight is available', () => {
  const ref = refs();
  assert.equal(ref.concentration(null), null);
  for (const weight of [null, undefined, NaN, '0.1']) assert.equal(ref.concentration({ weight, cap: 0.15 }), null);
  for (const cap of [null, undefined, Infinity, '0.15']) assert.equal(ref.concentration({ weight: 0, cap }), null);
  assert.match(ref.markup('0.0%', ref.concentration({ weight: 0, cap: 0.175 })), /\(cap 17\.5%\)/);
});

test('US-01: holding cap is selected from the matching rule, or highest absolute utilization when both apply', () => {
  const ref = refs();
  const make = (asset, weight) => ({ asset, weight });
  assert.equal(ref.holding(make('sAVAX', 0.118), allocation).rule, 3);
  assert.match(ref.markup('31.4%', ref.holding(make('SYNTH', 0.314), allocation)), /\(cap 10%\)/);
  assert.equal(ref.holding(make('SYNTH', 0.314), allocation).rule, 4);
  for (const asset of ['AVAX', 'USDC', 'Synthetic external']) assert.equal(ref.holding(make(asset, 0.48), allocation), null);
  assert.equal(ref.holding(make('SYNTH', null), allocation), null);
  assert.equal(ref.holding(make('SYNTH', 0.314), { satellites: { ...allocation.satellites, capEach: null } }), null);
  const dual = capEach => ({ ...allocation, satellites: { capEach, assets: [{ asset: 'sAVAX', weight: -0.118, overCap: true }] } });
  assert.equal(ref.holding(make('sAVAX', -0.118), dual(0.1)).rule, 4);
  assert.equal(ref.holding(make('sAVAX', -0.118), dual(0.2)).rule, 3);
  assert.equal(ref.holding(make('sAVAX', -0.118), dual(0.15)).rule, 3);
});

test('US-02: cap flags, including the winning holding rule, are authoritative', () => {
  const ref = refs();
  assert.equal(ref.concentration({ weight: 0.2, cap: 0.15, overCap: false }).over, false);
  assert.equal(ref.concentration({ weight: 0.14, cap: 0.15, overCap: true }).over, true);
  assert.equal(ref.concentration({ weight: 0.2, cap: 0.15, overCap: 'true' }).over, false);
  assert.equal(ref.holding({ asset: 'SYNTH', weight: 0.09 }, allocation).over, true);
  const both = { ...allocation, satellites: { capEach: 0.1, assets: [{ asset: 'sAVAX', weight: 0.118, overCap: true }] } };
  assert.equal(ref.holding({ asset: 'sAVAX', weight: 0.118 }, both).over, true);
  assert.match(ref.markup('31.4%', ref.holding({ asset: 'SYNTH', weight: 0.314 }, allocation)), /class="mony-ref-value is-over">31\.4%[^]*class="mony-ref-paren">\(cap 10%\)/);
});

test('US-02: drawdown uses the supplied inclusive thresholds, with U+2212 and missing states', () => {
  const ref = refs();
  for (const [kind, threshold, display] of [['pause', -0.1, '−10%'], ['escalate', -0.25, '−25%']]) {
    for (const [value, over] of [[threshold + 0.001, false], [threshold, true], [threshold - 0.001, true]]) {
      const limit = ref.drawdown(kind, value, threshold);
      assert.equal(limit.over, over);
      assert.ok(ref.markup('−12.4%', limit).includes(`(${kind} ${display})`));
    }
    assert.equal(ref.drawdown(kind, null, threshold), null);
    assert.equal(ref.drawdown(kind, threshold, null), null);
  }
  assert.equal(ref.drawdown('gas', -0.1, -0.1), null);
});

test('US-02: Signals compares price strictly above a numeric buy level, not the failed badge', () => {
  const ref = refs();
  assert.equal(ref.signal(10, { buyLevel: 9, gatePass: true }).over, true);
  assert.equal(ref.signal(9, { buyLevel: 9, gatePass: false }).over, false);
  assert.equal(ref.signal(8, { buyLevel: 9, gatePass: false }).over, false);
  for (const [price, row] of [[null, { buyLevel: 9 }], [10, { buyLevel: null }], [10, { buyLevel: '9' }], [10, { buyLevel: 9, gatePass: null }]]) {
    assert.equal(ref.signal(price, row), null);
  }
  assert.match(ref.markup('$10.00', ref.signal(10, { buyLevel: 9 })), /\(buy level \$9\.00\)/);
});

test('US-05: named pairs expand symbols and convey over-limit state once without exposing markup', () => {
  const ref = refs();
  const cases = [
    ['31.4%', ref.holding({ asset: 'SYNTH', weight: 0.314 }, allocation), '31.4 percent, cap 10 percent, over cap'],
    ['-12.4%', ref.drawdown('pause', -0.124, -0.1), 'minus 12.4 percent, pause line minus 10 percent, past the pause line'],
    ['−26.1%', ref.drawdown('escalate', -0.261, -0.25), 'minus 26.1 percent, escalate line minus 25 percent, past the escalate line'],
    ['$10.00', ref.signal(10, { buyLevel: 9 }), '10 dollars, buy level 9 dollars, above buy level'],
    ['$8.25', ref.signal(8.25, { buyLevel: 9, gatePass: false }), '8.25 dollars, buy level 9 dollars'],
  ];
  for (const [value, limit, spoken] of cases) {
    const html = ref.markup(value, limit);
    assert.ok(html.includes(`<span class="visually-hidden">${spoken}</span>`));
    assert.match(html, /aria-hidden="true"/);
    assert.doesNotMatch(html, />-\d/);
  }
  const escaped = ref.markup('<x>&\'"', ref.concentration(allocation.sAVAX));
  assert.doesNotMatch(escaped, /<x>/);
  assert.ok(escaped.includes('&lt;x&gt;&amp;&#39;&quot;'));
  assert.equal(ref.markup('<x>', null), '&lt;x&gt;');
});

test('US-04 US-05: governed rows link to their native destination with an expanded link name', () => {
  const ref = refs();
  for (const [limit, rule] of [[ref.holding({ asset: 'sAVAX', weight: 0.118 }, allocation), 3], [ref.holding({ asset: 'SYNTH', weight: 0.314 }, allocation), 4], [ref.signal(10, { buyLevel: 9 }), 5]]) {
    assert.equal(ref.link(limit), `<a class="mony-xref" href="#r-03-${rule}" aria-label="Go to rule 03.${rule}">→ 03.${rule}</a>`);
  }
  assert.equal(ref.link(null), '');
  assert.equal(ref.link(ref.drawdown('pause', -0.1, -0.1)), '');
});
