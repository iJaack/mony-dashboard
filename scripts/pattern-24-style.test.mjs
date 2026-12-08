import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const html = read('site/index.html');
const css = read('site/assets/app.css');
const tokens = read('site/vendor/jaack/tokens.css');
const vendorBase = read('site/vendor/jaack/components/base.css');
const style = (selector) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .filter(([, selectors]) => selectors.trim().split(',').some(part => part.trim() === selector))
  .map(([, , body]) => body).join('\n');

test('US-03 US-05: Treasury rules have five ordered, named destinations with unchanged text', () => {
  const table = html.match(/<ul class="jk-rows rows-rules wrap">([^]*?)<\/ul>/)[1];
  const rows = [...table.matchAll(/<li\b([^>]*)>([^]*?)<\/li>/g)];
  assert.equal(rows.length, 5);
  const descriptions = [
    ['T1', 'of total holdings', 'min(€1k, 3%)'], ['T2', 'of total holdings', 'min(€5k, 10%)'],
    ['sAVAX', 'maximum of total holdings', '15%'], ['Satellites', 'each / combined maximum', '10% / 40%'],
    ['Buy', 'valuation gate and isSafe verdict', 'Value + safety'],
  ];
  for (const [i, [, attrs, children]] of rows.entries()) {
    assert.ok(attrs.includes(`id="r-03-${i + 1}"`) && attrs.includes('tabindex="-1"'), attrs);
    assert.ok(children.trim().startsWith(`<span class="mony-rule-address"><span class="visually-hidden">Rule </span>03.${i + 1}</span>`));
    const [name, description, value] = descriptions[i];
    assert.ok(children.includes(`<span class="m">${name}</span>`));
    assert.ok(children.includes(`>${description}</span>`));
    assert.ok(children.includes(`<span class="r">${value}</span>`));
  }
  assert.match(style('.rows-rules li'), /column-gap:\s*var\(--jk-s3\)/);
  assert.match(style('.mony-rule-address'), /color:\s*var\(--jk-ink\)/);
  assert.match(style('.mony-rule-address'), /font-weight:\s*700/);
});

test('US-04 US-05: native destination wash and clearance, tab focus, deferred scripts, and CSP', () => {
  const row = style('.rows-rules li');
  assert.match(row, /scroll-margin-top:\s*var\(--jk-top-clearance\)/);
  assert.match(row, /scroll-margin-bottom:\s*var\(--jk-dock-clearance\)/);
  const target = style('.rows-rules li:target');
  assert.match(target, /linear-gradient\([^;]+transparent[^;]+var\(--jk-accent-wash\)[^;]+transparent/);
  assert.doesNotMatch(target, /\b(border|animation|transition)\s*:/);
  assert.match(vendorBase, /:where\(button,a,\[tabindex\]\):focus-visible\{outline:2px solid var\(--jk-focus\)/);
  const scripts = [...html.matchAll(/<script src="\.\/assets\/([\w-]+)\.js" defer><\/script>/g)].map(([, name]) => name);
  assert.ok(scripts.indexOf('refs') >= 0 && scripts.indexOf('refs') < scripts.indexOf('holdings') && scripts.indexOf('refs') < scripts.indexOf('app'));
  assert.match(html, /script-src 'self'; connect-src 'self'/);
  assert.doesNotMatch(html, /<script(?:\s[^>]*)?>\s*[^\s<]/);
});

test('US-02 US-06: brackets stay whole and ink-2, only over-limit numbers change, and links keep touch geometry', () => {
  const bracket = style('.mony-ref-paren');
  assert.match(bracket, /white-space:\s*nowrap/);
  assert.match(bracket, /color:\s*var\(--jk-ink-2\)/);
  assert.match(bracket, /font-weight:\s*500/);
  assert.match(bracket, /font-variant-numeric:\s*tabular-nums lining-nums/);
  assert.match(style('.mony-ref-value'), /font-variant-numeric:\s*tabular-nums lining-nums/);
  assert.match(style('.mony-ref-value.is-over'), /color:\s*var\(--jk-fail\)/);
  const link = style('.mony-xref');
  assert.match(link, /color:\s*var\(--jk-accent-text\)/);
  assert.match(link, /text-underline-offset:\s*3px/);
  assert.match(link, /min-inline-size:\s*44px/);
  assert.match(link, /min-block-size:\s*44px/);
  for (const block of [bracket, link, style('.mony-ref-value.is-over'), style('.rows-rules li:target')]) {
    assert.doesNotMatch(block, /#[\da-f]{3,8}\b|\brgba?\(/i);
  }
});

test('US-06: the price uses both grid tracks on very narrow cards without splitting the reference', () => {
  assert.match(css, /@container \(max-width: 240px\)\s*\{\s*\.sig dl:has\(\.mony-ref\) > :first-child\s*\{\s*grid-column:\s*1 \/ -1/);
});

test('US-04 US-06: governed desktop Holdings labels stay in the free grid track before the USD reading', () => {
  const desktop = css.match(/@media \(min-width: 1280px\)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/)?.[1];
  assert.ok(desktop, 'the Holdings grid is enabled on desktop');
  const label = desktop.match(/\.jk-figure-label:has\(> \.holdings-identity\)\s*\{([^}]+)\}/)?.[1];
  assert.ok(label, 'only a label with the governed identity should lose its spanning grid area');
  assert.match(label, /grid-column:\s*1\s*\/\s*2/);
  assert.match(label, /min-width:\s*0/);
  assert.match(label, /width:\s*auto/);
  assert.match(desktop, /\.jk-figure-reading\s*\{\s*grid-area:\s*1\s*\/\s*2/);
  assert.match(desktop, /\.jk-figure-history\s*\{\s*grid-area:\s*1\s*\/\s*3/);
  assert.match(style('.holdings-name'), /min-inline-size:\s*0/);
  assert.match(style('.holdings-identity .mony-xref'), /flex:\s*none/);
});

test('US-06 Round 2: Drawdown aligns to the first baseline and wraps the bracket at the right', () => {
  assert.doesNotMatch(style('#risk-content .mony-ref-paren'), /display:\s*block/);
  const pair = style('#risk-content .mony-ref');
  assert.match(pair, /display:\s*inline-flex/);
  assert.match(pair, /flex-wrap:\s*wrap/);
  assert.match(pair, /justify-content:\s*flex-end/);
  assert.match(pair, /align-items:\s*baseline/);
  assert.match(style('#risk-content .mony-ref-visual'), /display:\s*contents/);
  assert.match(css, /@container \(min-width: 260px\)\s*\{\s*#risk-content \.spread\s*\{[^}]*display:\s*inline-grid[^}]*grid-template-columns:\s*auto auto[^}]*width:\s*100%[^}]*justify-content:\s*space-between/);
});

test('US-06 Round 2: Holdings details reserve a separate line and weight width only on split rows', () => {
  const wide = css.match(/@media \(min-width: 600px\)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/)?.[1];
  assert.ok(wide);
  assert.doesNotMatch(wide, /\.holdings-details(?:\.has-ref)? \.holdings-detail\s*\{[^}]*display:\s*block/);
  assert.doesNotMatch(style('.holdings-details .mony-ref-value'), /min-inline-size/);
  assert.doesNotMatch(style('.holdings-details.has-ref .holdings-separator'), /display:\s*none/);
  assert.match(wide, /\.holdings-details\.has-ref\s*\{[^}]*display:\s*flex[^}]*flex-wrap:\s*wrap[^}]*align-items:\s*baseline/);
  assert.match(wide, /\.holdings-details\.has-ref \.holdings-detail\s*\{[^}]*white-space:\s*nowrap/);
  assert.match(wide, /\.holdings-details\.has-ref\.is-split \.holdings-detail\s*\{[^}]*flex-basis:\s*100%/);
  assert.match(wide, /\.holdings-details\.has-ref\.is-split \.holdings-separator\s*\{[^}]*display:\s*none/);
  const splitWeight = wide.match(/\.holdings-details\.has-ref\.is-split \.mony-ref-value\s*\{([^}]*)\}/)?.[1];
  assert.ok(splitWeight);
  assert.match(splitWeight, /min-inline-size:\s*5ch\s*;/);
  assert.match(splitWeight, /text-align:\s*start\s*;/);
  assert.doesNotMatch(splitWeight, /\b6ch\b/);
});

const paletteOf = (text, prefix) => [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .filter(([, selector]) => prefix.test(selector))
  .flatMap(([, , body]) => [...body.matchAll(/--jk-([\w-]+):\s*(#[\da-f]{6})\b/gi)].map(([, name, value]) => [name, value]));
function luminance(hex) {
  const linear = hex.slice(1).match(/../g).map((part) => parseInt(part, 16) / 255)
    .map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

test('US-02 US-05: actual Light and Ombra token pairs meet SPEC §5 contrast on all three surfaces', () => {
  const expected = {
    light: { 'ink-2': [7.76, 8.48, 6.91], ink: [16.15, 17.63, 14.37], 'accent-text': [9.98, 10.89, 8.88], fail: [5.78, 6.32, 5.15] },
    dark: { 'ink-2': [8.91, 8.27, 7.48], ink: [15.13, 14.03, 12.69], 'accent-text': [5.55, 5.15, 4.66], fail: [6.50, 6.03, 5.45] },
  };
  for (const [theme, pairs] of Object.entries(expected)) {
    const vendor = new RegExp(`html\\[data-theme="${theme}"\\]`);
    const local = new RegExp(`html\\[data-theme="${theme}"\\]`);
    const colors = Object.fromEntries([...paletteOf(tokens, vendor), ...paletteOf(css, local)]);
    for (const [fg, ratios] of Object.entries(pairs)) {
      for (const [i, bg] of ['bg', 'surface', 'surface-2'].entries()) {
        assert.ok(colors[fg] && colors[bg], `${theme} ${fg} and ${bg} resolve from the stylesheets`);
        const [hi, lo] = [colors[fg], colors[bg]].map(luminance).sort((a, b) => b - a);
        const ratio = (hi + 0.05) / (lo + 0.05);
        assert.ok(ratio >= (fg === 'ink-2' ? 6.9 : 4.5), `${theme} ${fg} on ${bg}: ${ratio}`);
        assert.ok(Math.abs(ratio - ratios[i]) < 0.012, `${theme} ${fg} on ${bg}: ${ratio} vs ${ratios[i]}`);
      }
    }
  }
});
