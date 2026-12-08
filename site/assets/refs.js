// Pattern 24 policy and presentation, independent of the dashboard DOM.
(() => {
  'use strict';
  const finite = Number.isFinite;
  const minus = (value) => String(value).replace(/^-/, '−');
  const escape = (value) => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 9 });
  const limitPercent = (value) => minus(percent.format(value));
  const dollars = (value) => minus(value.toLocaleString('en-US', {
    style: 'currency', currency: 'USD', minimumFractionDigits: 2,
    maximumFractionDigits: value !== 0 && Math.abs(value) < 1 ? 4 : 2,
  }));

  function cap(value, limit, overCap, rule) {
    if (!finite(value) || !finite(limit)) return null;
    return { word: 'cap', display: limitPercent(limit), limit, over: overCap === true, status: 'over cap', rule };
  }
  function concentration(data) {
    return cap(data?.weight, data?.cap, data?.overCap, 3);
  }
  function holding({ asset, weight }, allocation) {
    const staked = asset === 'sAVAX' ? cap(weight, allocation?.sAVAX?.cap, allocation?.sAVAX?.overCap, 3) : null;
    const satellites = allocation?.satellites;
    const row = satellites?.assets?.find((item) => item.asset === asset);
    const satellite = row ? cap(weight, satellites.capEach, row.overCap, 4) : null;
    if (!staked || !satellite) return staked ?? satellite;
    const utilization = ({ limit }) => limit === 0 ? (weight === 0 ? 0 : Infinity) : Math.abs(weight / limit);
    return utilization(satellite) > utilization(staked) ? satellite : staked;
  }
  function drawdown(word, value, limit) {
    if (!['pause', 'escalate'].includes(word) || !finite(value) || !finite(limit)) return null;
    return { word, display: limitPercent(limit), over: value <= limit, status: `past the ${word} line` };
  }
  function signal(price, row) {
    if (row?.gatePass === null || !finite(price) || !finite(row?.buyLevel)) return null;
    return { word: 'buy level', display: dollars(row.buyLevel), over: price > row.buyLevel, status: 'above buy level', rule: 5 };
  }

  function spoken(value) {
    const normalized = minus(value).replace(/^−/, 'minus ');
    return normalized.replace(/\$([\d,.]+)/, (_, digits) => {
      const dollars = digits.replace(/\.0+$|(?<=\.\d)0+$/g, '');
      return `${dollars} ${dollars === '1' ? 'dollar' : 'dollars'}`;
    }).replace(/%$/, ' percent');
  }
  function parts(value, ref) {
    const word = ['pause', 'escalate'].includes(ref.word) ? `${ref.word} line` : ref.word;
    return {
      bracket: `(${ref.word} ${ref.display})`,
      reading: `${spoken(value)}, ${word} ${spoken(ref.display)}${ref.over ? `, ${ref.status}` : ''}`,
    };
  }
  function markup(value, ref) {
    if (!ref) return escape(value);
    const { bracket, reading } = parts(value, ref);
    return `<span class="mony-ref"><span class="mony-ref-visual" aria-hidden="true"><span class="mony-ref-value${ref.over ? ' is-over' : ''}">${escape(minus(value))}</span>&#8239;<wbr><span class="mony-ref-paren">${escape(bracket)}</span></span><span class="visually-hidden">${escape(reading)}</span></span>`;
  }
  function linkParts(ref) {
    if (![3, 4, 5].includes(ref?.rule)) return null;
    const address = `03.${ref.rule}`;
    return { href: `#r-03-${ref.rule}`, label: `Go to rule ${address}`, text: `→ ${address}` };
  }
  function link(ref) {
    const target = linkParts(ref);
    return target ? `<a class="mony-xref" href="${target.href}" aria-label="${target.label}">${target.text}</a>` : '';
  }
  window.MonyRef = { concentration, holding, drawdown, signal, limitPercent, parts, markup, linkParts, link };
})();
