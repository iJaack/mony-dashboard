import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const fixture = (variant, name) => JSON.parse(readFileSync(new URL(`../tests/fixtures/synthetic/variants/${variant}/${name}.json`, import.meta.url), 'utf8'));

test('US-01 US-02 US-06: synthetic sAVAX and drawdown capture fixtures cover both sides of their limits', () => {
  for (const [variant, over] of [['p24-within', false], ['p24-over', true]]) {
    const data = fixture(variant, 'treasury');
    const history = fixture(variant, 'nav-history');
    assert.match(data.note, /Synthetic fixture/);
    const position = data.positions.find(row => row.asset === 'sAVAX');
    assert.ok(position && position.weight > 0);
    assert.equal(position.weight, position.valueUsd / data.nav);
    const { sAVAX, satellites } = data.allocation;
    assert.equal(sAVAX.weight, position.weight);
    assert.equal(sAVAX.overCap, over);
    assert.equal(sAVAX.weight > sAVAX.cap, over);
    if (!over) assert.equal((position.weight * 100).toFixed(1), '11.8');
    assert.ok(satellites.assets.some(asset => asset.asset !== 'sAVAX' && asset.overCap && asset.weight > satellites.capEach));
    const { sevenDay, pauseThreshold, fromPeak, escalateThreshold } = data.drawdown;
    assert.equal(sevenDay <= pauseThreshold, over);
    assert.equal(fromPeak <= escalateThreshold, over);
    assert.equal(history.at(-1).nav, data.nav);
    assert.equal(history.at(-1).managed, data.managedNav);
  }
});

test('US-01 US-02: synthetic Signals cover above buy level, at or below, no model, and a missing price', () => {
  const { rows } = fixture('p24-over', 'valuation');
  const { prices } = fixture('p24-over', 'prices');
  for (const row of rows) assert.match(row.note, /Synthetic fixture/);
  for (const [token, expected] of [['SYNTH', [10, 9, false]], ['SYNTH-B', [8, 9, true]], ['SYNTH-C', [7, null, null]], ['SYNTH-D', [null, 9, false]]]) {
    const row = rows.find(row => row.token === token);
    assert.deepEqual([prices[token]?.priceUsd ?? null, row?.buyLevel, row?.gatePass], expected);
  }
});

test('US-06: synthetic handler resolves canonical and encoded data URLs to fixtures only, without serving a socket', () => {
  const script = `
import runpy
from pathlib import Path
ns = runpy.run_path('tests/fixtures/synthetic/serve.py')
Handler, fixtures, site = (ns[name] for name in ('SyntheticHandler', 'FIXTURES', 'SITE'))
handler = Handler.__new__(Handler)
handler.directory = str(site)
handler.fixture_dir = fixtures / 'variants' / 'p24-over'
for path in ('/data/treasury.json', '/%64ata/treasury.json', '/DATA/treasury.json', '/ignored/../data//treasury.json?cache=off'):
    assert Path(handler.translate_path(path)) == handler.fixture_dir / 'treasury.json', path
assert Path(handler.translate_path('/data/audits.json')) == fixtures / 'audits.json'
for path in ('/data/missing.json', '/%64ata', '/data/nested/unknown.json'):
    assert Path(handler.translate_path(path)).parent == fixtures, path
assert Path(handler.translate_path('/assets/refs.js')) == site / 'assets/refs.js'
handler.fixture_dir = fixtures
assert Path(handler.translate_path('/data/treasury.json')) == fixtures / 'treasury.json'
`;
  const result = spawnSync('python3', ['-B', '-c', script], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.error?.message || result.stderr);
});
