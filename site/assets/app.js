// Measure immediately, independently of data loading and switch mount order.
(() => {
  "use strict";
  const root = document.documentElement;
  const bar = document.querySelector("header.jk-top");
  const dock = document.querySelector(".jk-dock");
  const measure = () => {
    if (bar) root.style.setProperty("--jk-top-clearance", (Math.ceil(bar.getBoundingClientRect().bottom) + 14) + "px");
    if (dock && window.getComputedStyle(dock).display !== "none") root.style.setProperty("--jk-dock-clearance", (Math.ceil(window.innerHeight - dock.getBoundingClientRect().top) + 14) + "px");
  };
  measure();
  if (typeof ResizeObserver === "function") {
    const observer = new ResizeObserver(measure);
    if (bar) observer.observe(bar);
    if (dock) observer.observe(dock);
  }
  window.addEventListener("resize", measure);
  window.addEventListener("orientationchange", measure);
})();

// Site-local English labels; keep the vendor's controls, icons and suffix nodes.
(() => {
  "use strict";
  if (!document.documentElement.lang.startsWith("en")) return;
  const watched = new WeakSet();
  function localize() {
    document.querySelectorAll("[data-jk-theme-switch]").forEach(host => {
      if (watched.has(host)) return;
      watched.add(host);
      let observer;
      function relabel() {
        const group = host.querySelector(".jk-thsw");
        if (!group) return false;
        const theme = window.JaackTheme;
        const labels = {
          auto: ["Auto", `Automatic: light from ${theme.FROM} to ${theme.TO}`],
          light: ["Light", "Light theme"],
          dark: ["Dark", "Dark theme"]
        };
        group.setAttribute("aria-label", "Theme");
        group.querySelectorAll("button[data-m]").forEach(button => {
          const [label, title] = labels[button.dataset.m];
          button.querySelector(".l").textContent = label;
          button.title = title;
          // Avoid Chrome inserting a space before the separately clipped comma.
          const suffix = button.querySelector(".lang-en");
          if (suffix) button.setAttribute("aria-label", label + suffix.textContent);
        });
        if (observer) observer.disconnect();
        return true;
      }
      if (!relabel()) {
        observer = new MutationObserver(relabel);
        observer.observe(host, { childList: true, subtree: true });
      }
    });
  }
  localize();
  document.addEventListener("DOMContentLoaded", localize, { once: true });
})();

(() => {
  'use strict';
  const DAY = 86_400_000;
  const NS = 'http://www.w3.org/2000/svg';
  const el = (id) => document.getElementById(id);
  const finite = (value) => typeof value === 'number' && Number.isFinite(value);
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const amount = (value, digits = 4) => finite(value) ? value.toLocaleString('en-GB', { maximumFractionDigits: digits }) : 'Unavailable';
  const money = (value) => finite(value) ? value.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: value !== 0 && Math.abs(value) < 1 ? 4 : 2 }) : 'Unavailable';
  const plain = (value) => finite(value) ? value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : 'Unavailable';
  const percent = (value) => {
    if (!finite(value)) return '—';
    const text = (value * 100).toFixed(1);
    return `${text.startsWith('-') ? `−${text.slice(1)}` : text}%`;
  };
  const reduced = () => document.documentElement.classList.contains('jk-rm') || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Only chapter headlines use this helper; replaced tables, feeds and bars stay instant.
  const figureStates = new WeakMap();
  const movingFigures = new Set();
  function figureNumber(text) {
    const match = text.match(/^((?:≈ )?)([−-]?)(\$?)(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(%|\/\d+)?$/);
    if (!match) return null;
    const [, approximate, sign, currency, whole, fraction = '', suffix = ''] = match;
    const value = Number(whole.replaceAll(',', '') + fraction) * (sign ? -1 : 1);
    if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER) return null;
    const digits = fraction.length ? fraction.length - 1 : 0;
    return {
      value, key: [approximate, currency, digits, suffix].join('|'),
      format(number, unicodeMinus = false) {
        const magnitude = Math.abs(number).toLocaleString('en-US', {
          useGrouping: Boolean(currency || whole.includes(',')),
          minimumFractionDigits: digits, maximumFractionDigits: digits,
        });
        const negative = number < 0 && Number(magnitude.replaceAll(',', '')) !== 0
          ? (unicodeMinus || sign === '−' || suffix === '%' ? '−' : '-') : '';
        return approximate + negative + currency + magnitude + suffix;
      },
    };
  }
  function figureTiming() {
    const style = window.getComputedStyle(document.documentElement);
    const duration = style.getPropertyValue('--jk-dur-2').trim();
    const curve = style.getPropertyValue('--jk-ease-out').match(/^\s*cubic-bezier\(([^)]+)\)/);
    const milliseconds = duration.endsWith('ms') ? parseFloat(duration) : parseFloat(duration) * 1000;
    const points = curve?.[1].split(',').map(Number);
    if (!(milliseconds > 0) || !points || points.length !== 4 || !points.every(Number.isFinite)) return null;
    const [x1, y1, x2, y2] = points;
    const bezier = (t, a, b) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3;
    return { milliseconds, ease(progress) {
      if (progress <= 0 || progress >= 1) return progress;
      let low = 0, high = 1;
      for (let i = 0; i < 20; i++) {
        const mid = (low + high) / 2;
        if (bezier(mid, x1, x2) < progress) low = mid;
        else high = mid;
      }
      return bezier((low + high) / 2, y1, y2);
    } };
  }
  let watchingFigureMotion = false;
  function watchFigureMotion() {
    if (watchingFigureMotion) return;
    watchingFigureMotion = true;
    const settle = () => {
      if (reduced()) for (const state of movingFigures) state.finish();
    };
    window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', settle);
    new MutationObserver(settle).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }
  // Keep the numeric label itself in the existing animation state. The bracket
  // and spoken target are updated once per render, not once per animation frame.
  function setFigureReference(node, state, text, reference) {
    if (!reference) {
      if (state.reference) {
        state.label.className = '';
        node.replaceChildren(state.label);
        state.reference = null;
      }
      return;
    }
    if (!state.reference) {
      const wrapper = document.createElement('span');
      wrapper.className = 'mony-ref';
      const visual = document.createElement('span');
      visual.className = 'mony-ref-visual';
      visual.setAttribute('aria-hidden', 'true');
      state.label.className = 'mony-ref-value';
      const paren = document.createElement('span');
      paren.className = 'mony-ref-paren';
      const spoken = document.createElement('span');
      spoken.className = 'visually-hidden';
      visual.append(state.label, document.createTextNode('\u202f'), document.createElement('wbr'), paren);
      wrapper.append(visual, spoken);
      node.replaceChildren(wrapper);
      state.reference = { paren, spoken };
    }
    const { bracket, reading } = window.MonyRef.parts(text, reference);
    state.label.classList.toggle('is-over', reference.over);
    state.label.style.minWidth = '';
    state.reference.paren.textContent = bracket;
    state.reference.spoken.textContent = reading;
  }
  function setFigure(id, text, reference = null) {
    const node = el(id);
    if (!node) return;
    text = String(text);
    let state = figureStates.get(node);
    const first = !state;
    if (first) {
      const label = document.createElement('span');
      label.style.display = 'inline-block';
      const mark = id === 'day-delta' ? document.createElement('i') : null;
      if (mark) mark.setAttribute('aria-hidden', 'true');
      state = { label, mark, target: null, width: 0, frame: null, real: false };
      figureStates.set(node, state);
      node.replaceChildren(...(mark ? [mark, label] : [label]));
    }
    if (reference || state.reference) setFigureReference(node, state, text, reference);
    const write = (value) => {
      state.label.textContent = value;
      state.label.classList.toggle('jk-na', value === 'Unavailable' || (id === 'savax-value' && value === '—'));
      if (state.mark) {
        const number = figureNumber(value);
        state.mark.className = `jk-mark ${number?.value < 0 ? 'neg' : 'pos'}`;
        state.mark.style.visibility = number ? 'visible' : 'hidden';
      }
    };
    const cancel = () => {
      if (state.frame !== null) cancelAnimationFrame(state.frame);
      state.frame = null;
      movingFigures.delete(state);
    };
    state.finish = () => { cancel(); write(state.target); state.label.style.opacity = '1'; };
    if (!first && state.target === text) {
      if (reduced()) state.finish();
      return;
    }
    const previous = state.label.textContent;
    const opacity = state.frame !== null && state.fading ? Number(state.label.style.opacity) : 0;
    cancel();
    state.width = Math.max(state.width, previous.length, text.length);
    if (!state.reference) state.label.style.minWidth = `${state.width}ch`;
    node.style.minWidth = `${state.width}ch`;
    state.target = text;
    const initial = !state.real;
    if (figureNumber(text) || !['', '—', '-', 'Unavailable'].includes(text)) state.real = true;
    if (first || initial || reduced()) { state.finish(); return; }
    const timing = figureTiming();
    if (!timing) { state.finish(); return; }
    const from = figureNumber(previous), to = figureNumber(text);
    const count = from && to && from.key === to.key;
    state.fading = !count;
    if (count) state.label.style.opacity = '1';
    else { write(text); state.label.style.opacity = String(opacity); }
    const start = performance.now();
    const tick = (now) => {
      if (reduced()) { state.finish(); return; }
      const progress = Math.min(1, Math.max(0, (now - start) / timing.milliseconds));
      if (progress === 1) { state.finish(); return; }
      const eased = timing.ease(progress);
      if (count) write(to.format(from.value + (to.value - from.value) * eased, previous.includes('−')));
      else state.label.style.opacity = String(opacity + (1 - opacity) * eased);
      state.frame = requestAnimationFrame(tick);
    };
    watchFigureMotion();
    movingFigures.add(state);
    state.frame = requestAnimationFrame(tick);
  }
  window.__monyMotion = { setFigure };
  const dateFormatter = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
  const zoneFormatter = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', timeZoneName: 'long' });
  const dayLabel = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric' });
  const axisDay = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', day: 'numeric', month: 'short' });
  const axisDayYear = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', day: 'numeric', month: 'short', year: 'numeric' });
  function stamp(value) {
    if (!value || !Number.isFinite(Date.parse(value))) return 'Unavailable';
    const date = new Date(value);
    const zone = zoneFormatter.formatToParts(date).find((part) => part.type === 'timeZoneName').value.includes('Summer') ? 'CEST' : 'CET';
    return dateFormatter.formatToParts(date).map((part) => part.type === 'timeZoneName' ? zone : part.value).join('');
  }
  const time = (value) => `<time datetime="${escape(value)}">${escape(stamp(value))}</time>`;
  const updated = (id, value) => { const node = el(id); if (node) node.innerHTML = `Last updated: ${value ? time(value) : 'unavailable'} <span class="quiet">/ Europe/Rome</span>`; };
  const empty = (label = 'Unavailable') => `<p class="jk-note">${escape(label)}</p>`;
  const na = () => '<span class="jk-na">Unavailable</span>';
  const OUTCOMES = {
    execute: ['Executed', 'ok'],
    ok: ['Fresh', 'ok'],
    blocked: ['Blocked', 'bad'],
    escalated: ['Escalated', 'bad'],
    error: ['Error', 'bad'],
    stale: ['Stale', 'warn'],
    paused: ['Paused', 'warn'],
    no_op: ['No trade', 'neutral'],
  };
  function outcomeMark(outcome) {
    const [label, kind] = OUTCOMES[outcome] || [outcome || 'Unavailable', 'neutral'];
    return `<span class="outcome ${kind}">${escape(label)}</span>`;
  }
  function receipt(tx) {
    if (!tx || !/^0x[0-9a-f]{64}$/i.test(tx.hash)) return '';
    const text = `${tx.label} ${tx.hash.slice(0, 10)}…${tx.hash.slice(-4)}`;
    return `<a class="jk-a" href="https://snowtrace.io/tx/${tx.hash}" target="_blank" rel="noopener noreferrer">${escape(text)}</a>`;
  }
  function safeRender(ids, fn) {
    try { fn(); } catch (error) {
      console.warn('A data section is unavailable:', error.message);
      for (const id of ids) {
        const node = el(id);
        if (!node) continue;
        if (node.classList.contains('jk-big') || node.classList.contains('jk-mid')) setFigure(id, 'Unavailable');
        else node.innerHTML = empty();
      }
    }
  }
  async function load(name) {
    try {
      const response = await fetch(`./data/${name}.json`, { cache: 'no-cache', signal: AbortSignal.timeout(10_000) });
      if (!response.ok) return null;
      return await response.json();
    } catch { return null; }
  }
  function svgEl(name, attrs) {
    const node = document.createElementNS(NS, name);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    return node;
  }
  function pointAt(history, ms) {
    let best = null;
    for (const row of history) {
      if (Date.parse(row.t) <= ms) best = row;
      else break;
    }
    return best;
  }

  function venueRows(data) {
    const venues = data.venues;
    const avalancheNames = data.positions.filter((row) => row.venue === 'Avalanche').map((row) => row.asset).join(', ') || 'no holdings';
    function line(title, detail, { valueUsd, updatedAt }) {
      const share = finite(valueUsd) && data.nav > 0 ? valueUsd / data.nav : null;
      const fill = share > 0 ? `<span class="venue-bar-fill" style="width:${Math.min(share, 1) * 100}%"></span>` : '';
      return `<li><span>${escape(title)}<small class="sub">${escape(detail)} · ${stamp(updatedAt)}</small></span><span class="venue-bar" aria-hidden="true">${fill}</span><span class="r">${money(valueUsd)}<small class="sub">${percent(share)}</small></span></li>`;
    }
    const pm = venues.polymarket;
    const av = venues.avantis;
    const yo = venues.yo;
    const wallets = ['base', 'polygon', 'ethereum', 'arbitrum', 'optimism', 'bnb'].filter((key) => venues[key]);
    const walletValue = wallets.every((key) => finite(venues[key].valueUsd))
      ? wallets.reduce((sum, key) => sum + venues[key].valueUsd, 0) : null;
    const held = wallets.filter((key) => venues[key].valueUsd >= 0.01).map((key) => venues[key].label);
    return [
      line('Avalanche', `C-Chain · ${avalancheNames}`, venues.avalanche),
      line('Hyperliquid', `Margin equity + spot · ${venues.hyperliquid.assetPositions.length} open positions`, venues.hyperliquid),
      pm && line('Polymarket', `Polygon · ${pm.openPositions} open positions${pm.redeemablePositions ? `, ${pm.redeemablePositions} redeemable` : ''} · ${money(pm.cash)} cash · outside the trading mandate`, pm),
      av && line('Avantis', `Base · avUSDC vault at redeem value${av.openTrades ? ` · ${av.openTrades} open trades` : ' · no open trades'} · outside the trading mandate`, av),
      yo && yo.valueUsd >= 0.01 ? line('YO', 'Base · vault at redeem value · outside the trading mandate', yo) : '',
      wallets.length ? line('Other chains', `Native and stable balances · ${held.join(', ') || 'no holdings'}`, {
        valueUsd: walletValue, updatedAt: venues[wallets[0]].updatedAt,
      }) : '',
    ].join('');
  }

  function renderTreasury(data, history, positionsHistory) {
    if (!data || !finite(data.nav) || !Array.isArray(data.positions)) return;
    const status = data.execution.status === 'paused' ? 'paused' : 'active';
    const tag = el('execution-status');
    tag.textContent = `Public · read-only · Execution ${status}`;
    tag.classList.toggle('is-warn', status === 'paused' || data.execution.escalated);
    setFigure('nav-title', `${data.estimated ? '≈ ' : ''}$${plain(data.nav)}`);
    const last = history?.at(-1);
    const start = history?.[0];
    const spanDays = last && start ? (Date.parse(last.t) - Date.parse(start.t)) / DAY : 0;
    const windowRows = history ? history.filter((row) => Date.parse(row.t) >= Date.parse(last.t) - 30 * DAY) : [];
    const mean = windowRows.length ? windowRows.reduce((sum, row) => sum + row.nav, 0) / windowRows.length : null;
    const yest = last ? pointAt(history, Date.parse(last.t) - DAY) : null;
    const managed = finite(data.managedNav) ? `managed NAV <b>${money(data.managedNav)}</b>` : 'managed NAV unavailable';
    const since = start ? `since ${escape(axisDay.format(new Date(start.t)))} <b>${money(start.nav)}</b>` : 'no earlier snapshot';
    const meanText = finite(mean) ? `mean over ${Math.max(1, Math.round(spanDays))} days <b>${money(mean)}</b>` : 'mean unavailable';
    el('nav-cmp').innerHTML = `${managed} · ${since} · ${meanText}. Weights use total holdings.`;
    if (yest && yest !== last) {
      const delta = last.nav - yest.nav;
      setFigure('day-delta', money(delta).replace('-', '−'));
      const ratio = yest.nav ? delta / yest.nav : null;
      const peak = data.drawdown && finite(data.drawdown.fromPeak) ? `from the managed peak <b>${percent(data.drawdown.fromPeak)}</b>` : 'managed peak unavailable';
      el('day-cmp').innerHTML = `yesterday <b>${money(yest.nav)}</b> · ${finite(ratio) ? `<b>${percent(ratio)}</b>` : '—'} · ${peak}`;
    } else {
      setFigure('day-delta', 'Unavailable');
      el('day-cmp').textContent = history && history.length ? 'No reading from a day earlier yet.' : 'History has not loaded.';
    }
    const concentration = data.allocation.sAVAX ?? {};
    if (concentration.overCap) {
      el('treasury-lede').textContent = 'A considered view of capital. sAVAX is above its 15% cap. Weights use total holdings; drawdown uses managed NAV.';
    }
    updated('treasury-updated', data.updatedAt);
    const venues = data.venues;
    el('venues-content').innerHTML = `<ul class="jk-rows rows-venues wrap" aria-label="Capital by venue">${venueRows(data)}</ul>`;

    const ranked = [...data.positions].sort((a, b) => b.valueUsd - a.valueUsd);
    const top = ranked[0];
    const next = ranked[1];
    if (top) {
      el('book-label').textContent = `Largest line · ${top.asset}`;
      setFigure('book-value', money(top.valueUsd));
      el('book-cmp').innerHTML = `<b>${escape(top.asset)}</b> on ${escape(top.venue)} · ${percent(top.weight)} of holdings${next ? ` · next <b>${escape(next.asset)}</b> ${money(next.valueUsd)}` : ''}`;
    }
    const priority = ['sAVAX', 'USDC', 'WAVAX', 'AVAX', 'USDt', 'BTC.b', 'WETH.e'];
    const positions = [...data.positions].sort((a, b) => (priority.indexOf(a.asset) < 0 ? 99 : priority.indexOf(a.asset)) - (priority.indexOf(b.asset) < 0 ? 99 : priority.indexOf(b.asset)) || b.valueUsd - a.valueUsd);
    const open = venues.hyperliquid.assetPositions;
    window.MonyHoldings.render(positions, positionsHistory, Date.parse(data.generatedAt || data.updatedAt), data.allocation);
    el('holdings-open').innerHTML = open.length ? `<div class="jk-group"><h3 class="jk-lab">Open positions</h3><ul class="jk-rows rows-venues wrap">${open.map((row) => `<li><span>${escape(row.asset)}<small class="sub">${amount(row.balance)} · unrealized P&amp;L ${money(row.unrealizedPnl)} · included in margin equity</small></span><span class="r">${money(row.positionValue)}</span></li>`).join('')}</ul></div>` : '';
    el('holdings-note').textContent = data.note || '';
    updated('holdings-updated', data.updatedAt);

    setFigure('savax-value', percent(concentration.weight), window.MonyRef.concentration(concentration));
    const trim = finite(concentration.trimmedAmount) ? `trimmed <b>${amount(concentration.trimmedAmount)} sAVAX</b>` : 'trim progress unavailable';
    el('savax-cmp').innerHTML = concentration.overCap
      ? `over the <b>15%</b> cap by ${money(concentration.excessUsd)} · about ${amount(concentration.trimAmount)} sAVAX would reach the cap at current marks · ${trim}`
      : `within the <b>15%</b> cap · ${trim}`;
    el('savax-gauge').innerHTML = gauge({
      label: `sAVAX weight ${percent(concentration.weight)}, cap 15 percent`,
      width: finite(concentration.weight) ? Math.min(100, Math.max(0, concentration.weight * 100)) : 0,
      tick: 15,
      past: concentration.overCap,
      scale: ['0%', '15% cap', '100%'],
    });
    const external = data.allocation.external;
    if (external && finite(external.weight)) {
      setFigure('external-value', percent(external.weight));
      el('external-cmp').innerHTML = external.venues.length
        ? external.venues.map((row) => `${escape(row.venue)} <b>${percent(row.weight)}</b>`).join(' · ')
        : 'No venue is outside the mandate.';
    } else {
      setFigure('external-value', 'Unavailable');
    }
    const satellites = data.allocation.satellites;
    const notes = [];
    if (data.allocation.tiers) notes.push(`Tier sizes on total holdings ${money(data.allocation.basis?.valueUsd)}: T1 ${money(data.allocation.tiers.t1Usd)} · T2 ${money(data.allocation.tiers.t2Usd)}.${data.allocation.tiers.note ? ` ${escape(data.allocation.tiers.note)}` : ''}`);
    if (satellites) notes.push(`Satellites: ${percent(satellites.weight)} / 40% combined cap${satellites.overCap ? ' · over cap' : ''}. ${satellites.assets.length ? satellites.assets.map((row) => `${escape(row.asset)} ${percent(row.weight)} / 10%${row.overCap ? ' · over cap' : ''}`).join('; ') : 'No satellite holdings.'}`);
    if (external) notes.push('Outside venues are counted in total holdings and weights, not traded by the treasury run, and not satellites. Open prediction-market positions are excluded from the drawdown basis. Prediction-market cash stays in.');
    el('allocation-content').innerHTML = notes.map((note) => `<p class="jk-note">${note}</p>`).join('');
    el('trim-content').innerHTML = `<b>Trim progress</b> · ${amount(concentration.trimmedAmount)} sAVAX completed · current weight ${percent(concentration.weight)} / 15% target.`;
    const gas = `Gas spent: ${amount(data.gasAvax, 9)} AVAX`;
    el('gas-content').textContent = data.execution.escalated ? `${gas} · Peak drawdown threshold reached; escalation required.` : gas;
  }

  function gauge({ label, width, tick, past, scale }) {
    const fill = past ? 'none' : 'var(--jk-accent)';
    const stroke = past ? 'var(--jk-fail)' : 'none';
    const dash = past ? '3 2' : '';
    return `<div class="gauge"><svg viewBox="0 0 100 14" preserveAspectRatio="none" role="img" aria-label="${escape(label)}"><rect x="0" y="4" width="100" height="6" rx="3" fill="var(--jk-hair)"></rect><rect x="0" y="3" width="${width.toFixed(2)}" height="8" rx="4" fill="${fill}" stroke="${stroke}" stroke-dasharray="${dash}" vector-effect="non-scaling-stroke"></rect><line x1="${tick}" x2="${tick}" y1="0" y2="14" stroke="var(--jk-ink)" stroke-width="1.25" vector-effect="non-scaling-stroke"></line></svg><div class="gauge-scale">${scale.map((item) => `<span>${escape(item)}</span>`).join('')}</div></div>`;
  }

  function renderDecisions(data) {
    if (!data || !Array.isArray(data.decisions)) return;
    const rows = [...data.decisions].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
    const latest = rows[0];
    if (!latest) {
      for (const id of ['latest-content', 'decisions-content', 'execution-content']) el(id).innerHTML = empty('No published decisions');
      setFigure('decisions-value', 'Unavailable');
      return;
    }
    const executed = rows.filter((row) => row.outcome === 'execute');
    setFigure('decisions-value', String(rows.length));
    el('decisions-cmp').innerHTML = `latest <b>${escape(OUTCOMES[latest.outcome]?.[0] || latest.outcome)}</b> · ${time(latest.date)} · <b>${executed.length}</b> executed in this record`;
    const sizeLine = latest.received
      ? `${amount(latest.size.amount)} ${escape(latest.size.asset)} → ${amount(latest.received.amount)} ${escape(latest.received.asset)}${finite(latest.size.usd) ? ` · ${money(latest.size.usd)}` : ''}`
      : `${escape(latest.action)} · ${amount(latest.size.amount)} ${escape(latest.size.asset)}${finite(latest.size.usd) ? ` · ${money(latest.size.usd)}` : ''}`;
    el('latest-content').innerHTML = `<div class="jk-lab" id="latest-label">The latest decision</div><p class="ledger-status">${outcomeMark(latest.outcome)}</p><p class="decision-title">${escape(latest.title)}</p><p class="jk-note">${escape(latest.reason)}</p><p class="jk-cmp">${sizeLine}</p><div class="receipts">${(latest.txs ?? []).map((tx) => receipt(tx)).join('')}</div><p class="jk-note">${time(latest.date)}</p><p class="jk-cmp"><a class="jk-a" href="#decisions">Decision feed</a></p>`;
    const execution = executed[0];
    el('execution-content').innerHTML = execution ? `<article class="tx"><div class="spread"><h3><span class="outcome ok">Executed</span> ${escape(execution.title)}</h3><span class="quiet">${time(execution.date)}</span></div><p>${amount(execution.size.amount)} ${escape(execution.asset)}${finite(execution.size.usd) ? ` · ${money(execution.size.usd)}` : ''}${execution.received ? ` → ${amount(execution.received.amount)} ${escape(execution.received.asset)}` : ''}</p><p>${escape(execution.reason)}</p></article><div>${(execution.txs ?? []).map((tx, index) => `<article class="tx"><div class="spread"><h3>${String(index + 1).padStart(2, '0')} <span class="quiet">/ ${escape(tx.label)}</span></h3>${receipt(tx)}</div><p>Block ${amount(tx.block, 0)} · gas ${amount(tx.gasUsed, 0)} · ${amount(tx.gasAvax, 9)} AVAX</p></article>`).join('')}</div>` : empty('No published executions');
    el('decisions-content').innerHTML = rows.map((row) => `<article><div class="spread">${outcomeMark(row.outcome)}<span class="quiet">${time(row.date)}</span></div><h3>${escape(row.title)}</h3><p>${escape(row.reason)}</p><p>${escape(row.action)} · ${amount(row.size.amount)} ${escape(row.size.asset)}${finite(row.size.usd) ? ` · ${money(row.size.usd)}` : ''}${row.received ? ` → ${amount(row.received.amount)} ${escape(row.received.asset)}` : ''}</p><div class="receipts">${(row.txs ?? []).map((tx) => receipt(tx)).join('')}</div></article>`).join('');
    updated('decisions-updated', data.updatedAt);
    updated('execution-updated', execution?.date);
  }

  function validHistory(data) {
    if (!Array.isArray(data)) return null;
    return data.filter((row) => row && finite(row.nav) && row.nav >= 0 && Number.isFinite(Date.parse(row.t)) && Date.parse(row.t) <= Date.now()).sort((a, b) => Date.parse(a.t) - Date.parse(b.t));
  }

  let chartWidth = 0;
  let chartViewport = 0;
  function chartHeight(width, viewportHeight) {
    // Forma: max(160, min(27% of the viewport, 24% of the width, 300)).
    // On the inner display the chapter is only ~550–850px wide, so 24% of
    // width pins the line to the 160 floor while a ~950px-tall canvas sits
    // empty. Let the width share rise there. A short folded landscape stays
    // under about a third of the viewport.
    const short = viewportHeight < 520;
    const widthShare = width < 900 ? 0.42 : 0.24;
    const viewportCap = viewportHeight * (short ? 0.30 : 0.27);
    return Math.round(Math.max(short ? 140 : 160, Math.min(viewportCap, width * widthShare, short ? 176 : 300)));
  }
  function renderChart(history, days) {
    const plot = el('history-plot');
    const box = el('history-chart');
    updated('history-updated', history?.at(-1)?.t);
    if (!history) { plot.innerHTML = empty(); box._points = []; return; }
    const rows = history.filter((row) => Date.parse(row.t) >= Date.now() - days * DAY);
    box._points = rows;
    if (rows.length < 2) {
      plot.innerHTML = empty(history.length < 2 ? 'History starts 17 Oct 2026' : 'Insufficient history for this period');
      el('history-caption').textContent = 'NAV history';
      return;
    }
    const width = Math.round(plot.clientWidth);
    if (width < 40) return;
    chartWidth = width;
    chartViewport = window.innerHeight;
    const low = Math.min(...rows.map((row) => row.nav));
    const high = Math.max(...rows.map((row) => row.nav));
    const span = high - low || Math.max(1, high * 0.02);
    const y0 = low - span * 0.12;
    const y1 = high + span * 0.12;
    const height = chartHeight(width, chartViewport);
    const padBottom = 28;
    const padTop = 14;
    const padRight = width < 420 ? 48 : 56;
    box.dataset.padRight = String(padRight);
    const xOf = (index) => index / (rows.length - 1) * (width - padRight);
    const yOf = (value) => padTop + (height - padTop - padBottom) * (1 - (value - y0) / (y1 - y0));
    const svg = svgEl('svg', { viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': `${days}-day treasury NAV, ${money(low)} to ${money(high)}, ${rows.length} readings` });
    [low, (low + high) / 2, high].forEach((value) => {
      const y = yOf(value);
      svg.append(svgEl('line', { x1: '0', x2: String(width - padRight), y1: y.toFixed(1), y2: y.toFixed(1), stroke: 'var(--jk-hair)' }));
      const label = svgEl('text', { x: String(width - padRight + 8), y: String(y + 4), 'font-size': '12', fill: 'var(--jk-t2)' });
      label.textContent = `$${Math.round(value).toLocaleString('en-US')}`;
      svg.append(label);
    });
    const line = rows.map((row, index) => `${index ? 'L' : 'M'}${xOf(index).toFixed(1)} ${yOf(row.nav).toFixed(1)}`).join(' ');
    const baseline = (height - padBottom).toFixed(1);
    svg.append(svgEl('path', {
      d: `${line} L${xOf(rows.length - 1).toFixed(1)} ${baseline} L${xOf(0).toFixed(1)} ${baseline} Z`,
      class: 'nav-area',
    }));
    const path = svgEl('path', {
      d: line,
      fill: 'none', stroke: 'var(--jk-accent)', 'stroke-width': '2.25', 'stroke-linejoin': 'round', 'stroke-linecap': 'round', class: 'nav-line',
    });
    svg.append(path);
    const last = rows.at(-1);
    svg.append(svgEl('circle', { cx: xOf(rows.length - 1).toFixed(1), cy: yOf(last.nav).toFixed(1), r: '3.5', fill: 'var(--jk-accent)', stroke: 'var(--jk-bg)', 'stroke-width': '2' }));
    const marks = width < 520 ? [0, rows.length - 1] : [0, Math.round((rows.length - 1) / 2), rows.length - 1];
    marks.forEach((index, nth) => {
      const label = svgEl('text', { x: Math.max(8, Math.min(width - padRight - 8, xOf(index))).toFixed(1), y: String(height - 8), 'text-anchor': nth === 0 ? 'start' : nth === marks.length - 1 ? 'end' : 'middle', 'font-size': '12', fill: 'var(--jk-t2)' });
      label.textContent = axisDay.format(new Date(rows[index].t));
      svg.append(label);
    });
    plot.replaceChildren(svg);
    const covered = (Date.parse(rows.at(-1).t) - Date.parse(rows[0].t)) / DAY;
    el('history-caption').textContent = `NAV, ${days}-day window · ${money(low)} to ${money(high)} · ${covered < days - 0.5 ? `${Math.max(1, Math.round(covered))} days on record, from ${axisDayYear.format(new Date(history[0].t))}` : `${rows.length} readings`} · the dot is the latest reading`;
    bindScrub(box);
  }
  // Keep empty/hidden tooltips out of the accessibility tree, and give the
  // populated tooltip a name. Same local fix as Predictie; vendor stays exact.
  function fixChartTooltip(tip) {
    const sync = () => {
      const name = Array.from(tip.childNodes, (node) => node.textContent).join(' ').trim().replace(/\s+/g, ' ');
      if (tip.classList.contains('on') && name) {
        tip.setAttribute('aria-label', name);
        tip.removeAttribute('aria-hidden');
        tip.setAttribute('role', 'tooltip');
      } else {
        tip.setAttribute('aria-hidden', 'true');
        tip.removeAttribute('role');
        tip.removeAttribute('aria-label');
      }
    };
    new MutationObserver(sync).observe(tip, {
      childList: true, characterData: true, subtree: true,
      attributes: true, attributeFilter: ['class'],
    });
    sync();
  }

  function bindScrub(box) {
    if (box._scrub) return;
    box._scrub = true;
    box.classList.add('jk-tipwrap');
    const tip = document.createElement('div');
    tip.className = 'jk-tip jk-glass';
    tip.setAttribute('role', 'tooltip');
    const hair = document.createElement('div');
    hair.className = 'jk-hair';
    box.append(tip, hair);
    fixChartTooltip(tip);
    const hide = () => { tip.classList.remove('on'); hair.classList.remove('on'); };
    const move = (clientX) => {
      const points = box._points || [];
      if (points.length < 2) return hide();
      const plot = el('history-plot');
      const svg = plot && plot.querySelector('svg');
      const svgRect = svg ? svg.getBoundingClientRect() : box.getBoundingClientRect();
      const pad = Number(box.dataset.padRight) || 0;
      const plotWidth = Math.max(1, svgRect.width - pad);
      const index = Math.max(0, Math.min(points.length - 1, Math.round((clientX - svgRect.left) / plotWidth * (points.length - 1))));
      const row = points[index];
      tip.replaceChildren();
      const when = document.createElement('div');
      when.className = 'd';
      when.textContent = stamp(row.t);
      const value = document.createElement('b');
      value.textContent = money(row.nav);
      tip.append(when, value);
      if (finite(row.managed)) {
        const extra = document.createElement('div');
        extra.className = 'd';
        extra.textContent = `Managed ${money(row.managed)}`;
        tip.append(extra);
      }
      tip.classList.add('on');
      hair.classList.add('on');
      const x = index / (points.length - 1) * plotWidth;
      hair.style.transform = `translateX(${x}px)`;
      const tipWidth = tip.offsetWidth;
      tip.style.transform = `translate(${Math.max(0, Math.min(svgRect.width - tipWidth, x - tipWidth / 2))}px, 8px)`;
    };
    box.addEventListener('pointerdown', (event) => move(event.clientX));
    box.addEventListener('pointermove', (event) => move(event.clientX));
    box.addEventListener('pointerleave', hide);
    box.addEventListener('pointercancel', hide);
  }

  function renderRisk(history, treasury) {
    if (!treasury || !finite(treasury.nav) || !treasury.drawdown) return;
    const risk = treasury.drawdown;
    const managed = risk.basis === 'managed';
    const sevenDay = finite(risk.sevenDay) ? risk.sevenDay : null;
    const fromPeak = finite(risk.fromPeak) ? risk.fromPeak : null;
    const basis = managed ? `<p class="jk-note risk-basis">Drawdown uses managed NAV ${money(risk.managedNav)}: the full treasury excluding open prediction-market positions (prediction-market cash stays in). Managed peak ${money(risk.peakNav)}; tracking started 18 Oct 2026.</p>` : '';
    const row = (label, value, max, word, threshold, fallback, end) => {
      const ref = window.MonyRef.drawdown(word, value, threshold);
      const line = finite(threshold) ? threshold : fallback;
      const thresholdText = `${window.MonyRef.limitPercent(line)} ${word} line`;
      const past = finite(value) && value <= line;
      const reading = finite(value) ? percent(value) : 'insufficient history';
      const state = !finite(value) ? 'No reading yet' : past ? `Past the ${thresholdText}` : `Within the ${thresholdText}`;
      const width = finite(value) ? Math.min(100, Math.max(0, -value * 100 / max * 100)) : 0;
      const tick = (Math.abs(line) * 100 / max * 100).toFixed(2);
      const comparison = finite(value) ? window.MonyRef.markup(reading, ref) : na();
      return `<div class="gauge"><div class="spread"><span>${label}</span><strong>${comparison}</strong></div><svg viewBox="0 0 100 14" preserveAspectRatio="none" role="img" aria-label="${escape(label)}: ${escape(reading)}; ${escape(state)}"><rect x="0" y="4" width="100" height="6" rx="3" fill="var(--jk-hair)"></rect><rect x="0" y="3" width="${width.toFixed(2)}" height="8" rx="4" fill="${past ? 'none' : 'var(--jk-accent)'}" stroke="${past ? 'var(--jk-fail)' : 'none'}" stroke-dasharray="${past ? '3 2' : ''}" vector-effect="non-scaling-stroke"></rect><line x1="${tick}" x2="${tick}" y1="0" y2="14" stroke="var(--jk-ink)" stroke-width="1.25" vector-effect="non-scaling-stroke"></line></svg><div class="gauge-scale"><span>0%</span><span>${escape(thresholdText)}</span><span>${escape(end)}</span></div><p class="jk-note">${escape(state)}</p></div>`;
    };
    el('risk-content').innerHTML = basis
      + row('7-day drawdown', sevenDay, 25, 'pause', risk.pauseThreshold, -0.10, '−25%')
      + row('From peak', fromPeak, 30, 'escalate', risk.escalateThreshold, -0.25, '−30%');
    updated('risk-updated', history?.at(-1)?.t ?? treasury.updatedAt);
  }

  function renderSignals(data, priceData) {
    if (!data || !Array.isArray(data.rows)) return;
    const rows = [...data.rows];
    if (!rows.some((row) => row.token === 'sAVAX')) rows.splice(1, 0, { token: 'sAVAX', modeledValue: null, buyLevel: null, marginOfSafety: null, gatePass: null, note: 'Not modeled' });
    const order = ['AVAX', 'sAVAX', 'PHAR', 'p33', 'NEAR', 'ZEC', 'VVV', 'AAVE', 'HYPE'];
    rows.sort((a, b) => (order.indexOf(a.token) < 0 ? 99 : order.indexOf(a.token)) - (order.indexOf(b.token) < 0 ? 99 : order.indexOf(b.token)));
    const passing = data.rows.filter((row) => row.gatePass === true).length;
    setFigure('signals-value', `${passing}/${data.rows.length}`);
    el('signals-summary').textContent = 'Watchlist';
    el('signals-cmp').innerHTML = `<b>${passing}</b> of ${data.rows.length} gates pass · quotes ${priceData ? time(priceData.updatedAt) : 'unavailable'}`;
    const gate = (row) => row.gatePass === true
      ? `<span class="outcome ok" title="${escape(row.note)}">Pass</span>`
      : row.gatePass === false
        ? `<span class="outcome bad" title="${escape(row.note)}">${row.buyLevel === null ? 'Fail · no model' : 'Fail'}</span>`
        : `<span class="outcome neutral" title="${escape(row.note)}">Not modeled</span>`;
    el('signals-content').innerHTML = rows.map((row) => {
      const quote = priceData?.prices?.[row.token];
      const ref = window.MonyRef.signal(quote?.priceUsd, row);
      const price = finite(quote?.priceUsd) ? window.MonyRef.markup(money(quote.priceUsd), ref) : na();
      const quoteStamp = quote ? `${ref ? '<span class="visually-hidden">, </span>' : ''}<small class="sub">${stamp(quote.updatedAt)}</small>` : '';
      return `<article class="sig"><header><span class="name">${escape(row.token)}</span>${window.MonyRef.link(ref)}${gate(row)}</header><dl><div><dt>Price</dt><dd>${price}${quoteStamp}</dd></div><div><dt>Modeled</dt><dd>${row.modeledValue === null ? '—' : money(row.modeledValue)}</dd></div><div><dt>Buy level</dt><dd>${row.buyLevel === null ? '—' : money(row.buyLevel)}</dd></div><div><dt>Margin of safety</dt><dd class="${row.marginOfSafety > 0 ? 'pos' : ''}">${percent(row.marginOfSafety)}</dd></div></dl></article>`;
    }).join('');
    updated('signals-updated', data.updatedAt);
    el('signals-updated').insertAdjacentHTML('beforeend', `<br>Quotes: ${priceData ? time(priceData.updatedAt) : 'unavailable'}. Each price shows its own timestamp.`);
  }

  const romeDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' });
  const day = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value ?? '') ? `<time datetime="${escape(value)}">${escape(dayLabel.format(new Date(`${value}T00:00:00Z`)))}</time>` : '—';
  function renderForecasts(data) {
    if (!data || !Array.isArray(data.rows)) return;
    const today = romeDay.format(new Date());
    const pct = (value) => `${Math.round(value * 100)}%`;
    const rows = data.rows.filter((row) => Array.isArray(row.band) && finite(row.band[0]) && finite(row.band[1]));
    const stale = rows.filter((row) => row.staleAfter && today > row.staleAfter).length;
    setFigure('forecasts-value', String(rows.length));
    el('forecasts-summary').textContent = data.source || 'Forecast book';
    el('forecasts-cmp').innerHTML = `as of <b>${day(data.asOf)}</b> · <b>${stale}</b> past review · ${escape(data.source || 'forecast book')}`;
    el('forecasts-content').innerHTML = rows.length ? `<ul class="jk-rows rows-forecast wrap" aria-label="Forecast probability bands">${rows.map((row) => {
      const [lo, hi] = row.band.map((value) => Math.min(1, Math.max(0, value)));
      const isStale = row.staleAfter && today > row.staleAfter;
      const linked = typeof row.treasuryLink === 'string' && row.treasuryLink;
      const width = Math.max(0.8, (hi - lo) * 100);
      return `<li><span class="t">${day(row.horizon)}</span><span>${escape(row.title)}<small class="sub">${escape(row.market)} · ${escape(row.confidence)} confidence${row.lastReviewed ? ` · reviewed ${dayLabel.format(new Date(`${row.lastReviewed}T00:00:00Z`))}` : ''}${isStale ? ' · stale' : ''}</small>${linked ? `<small class="sub"><span class="outcome neutral">Treasury</span> ${escape(row.treasuryLink)}</small>` : ''}</span><span class="r">${pct(lo)}–${pct(hi)}${isStale ? '<small class="sub"><span class="outcome warn">Stale</span></small>' : ''}</span><span class="jk-opt band"><svg viewBox="0 0 100 8" preserveAspectRatio="none" role="img" aria-label="Probability band ${pct(lo)} to ${pct(hi)}"><rect x="0" y="2" width="100" height="4" rx="2" fill="var(--jk-hair)"></rect><rect x="${(lo * 100).toFixed(2)}" y="1" width="${width.toFixed(2)}" height="6" rx="3" fill="${isStale ? 'none' : 'var(--jk-accent)'}" stroke="${isStale ? 'var(--jk-amb)' : 'none'}" stroke-dasharray="${isStale ? '2 1.5' : ''}"></rect></svg></span></li>`;
    }).join('')}</ul>` : empty('No active forecasts');
    el('forecasts-updated').innerHTML = `As of: ${day(data.asOf)} <span class="quiet">/ bands are probabilities of Yes</span>`;
  }

  function renderAudits(data) {
    if (!data || !Array.isArray(data.rows)) return;
    el('audit-content').innerHTML = data.rows.map((row) => {
      const mark = row.isSafe === true ? '<span class="outcome ok">True</span>' : row.isSafe === false ? '<span class="outcome bad">False</span>' : '<span class="outcome neutral">Unavailable</span>';
      return `<article class="sig"><header><span class="name">${escape(row.token)}</span>${mark}</header><p class="jk-note">${escape(row.assessment)}</p><p class="jk-note">Audit created ${row.createdAt ? time(row.createdAt) : '—'}</p></article>`;
    }).join('');
    updated('audit-updated', data.updatedAt);
  }

  function renderSources(data) {
    if (!data || !data.sources) return;
    const labels = { avalanche_rpc: 'Avalanche RPC', hyperliquid: 'Hyperliquid', polymarket: 'Polymarket', avantis: 'Avantis', yo: 'YO', evm_wallets: 'Other chains RPC', coingecko: 'CoinGecko', serialized_audit: 'Serialized Audit', decisions: 'Decisions' };
    const keys = [...Object.keys(labels), ...Object.keys(data.sources).filter((key) => !labels[key])];
    const fresh = keys.filter((key) => data.sources[key]?.status === 'ok').length;
    setFigure('sources-value', `${fresh}/${keys.length}`);
    el('sources-cmp').innerHTML = `last refresh ${data.generatedAt ? time(data.generatedAt) : 'unavailable'} · Europe/Rome`;
    el('sources-content').innerHTML = keys.map((key) => {
      const row = data.sources[key];
      const label = labels[key] || key.replaceAll('_', ' ');
      return `<article class="sig"><header><span class="name">${escape(label)}</span>${outcomeMark(row?.status ?? 'error')}</header><p class="jk-note">${escape(row?.note ?? 'Unavailable')}</p><p class="jk-note">${row?.updatedAt ? `Updated ${time(row.updatedAt)}` : 'No snapshot'}${row?.lastSuccessAt ? ` · last success ${time(row.lastSuccessAt)}` : ''}</p></article>`;
    }).join('');
    updated('sources-updated', data.generatedAt);
  }

  function hintScroll(node) {
    if (!node) return;
    const nav = node.querySelector('#chapter-nav');
    const update = () => {
      const overflow = node.scrollWidth > node.clientWidth + 1;
      node.classList.toggle('can-scroll', overflow);
      node.classList.toggle('at-start', node.scrollLeft <= 1);
      node.classList.toggle('at-end', !overflow || node.scrollLeft + node.clientWidth >= node.scrollWidth - 1);
    };
    const refresh = () => {
      const active = nav?.querySelector('button[aria-pressed="true"]');
      if (active) revealDock(active);
      update();
    };
    node.addEventListener('scroll', update, { passive: true });
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(refresh);
      observer.observe(node);
      if (nav) observer.observe(nav);
    }
    if (nav) new MutationObserver(refresh).observe(nav, { attributes: true, subtree: true, attributeFilter: ['aria-pressed'] });
    addEventListener('resize', refresh);
    if (document.fonts?.ready) document.fonts.ready.then(refresh);
    refresh();
  }

  function revealDock(button) {
    const scroller = button.closest('.dock-scroll');
    if (!scroller) return;
    // Rects account for the nested pill's offset and border. Move only this
    // scroller, reserving the same 24px as the masks at either hidden edge.
    const view = scroller.scrollLeft;
    const rect = button.getBoundingClientRect();
    const left = rect.left - scroller.getBoundingClientRect().left - scroller.clientLeft + view;
    const right = left + rect.width;
    let target = view;
    if (left < view + 24) target = left - 24;
    else if (right > view + scroller.clientWidth - 24) target = right - scroller.clientWidth + 24;
    scroller.scrollLeft = Math.max(0, Math.min(scroller.scrollWidth - scroller.clientWidth, target));
  }

  async function main() {
    hintScroll(document.querySelector('.jk-links'));
    hintScroll(document.querySelector('.dock-scroll'));
    const [treasury, prices, historyData, sources, decisions, valuation, audits, forecasts, positionsHistory] = await Promise.all(['treasury', 'prices', 'nav-history', 'sources', 'decisions', 'valuation', 'audits', 'forecasts', 'positions-history'].map(load));
    const history = validHistory(historyData);
    let days = 7;
    safeRender(['nav-title', 'venues-content', 'holdings-content', 'allocation-content', 'trim-content', 'savax-value'], () => renderTreasury(treasury, history, positionsHistory));
    if (!treasury || !finite(treasury.nav) || !Array.isArray(treasury.positions)) {
      el('holdings-content').innerHTML = empty('Holdings unavailable');
    }
    safeRender(['latest-content', 'decisions-content', 'execution-content', 'decisions-value'], () => renderDecisions(decisions));
    safeRender(['history-plot'], () => renderChart(history, days));
    safeRender(['risk-content'], () => renderRisk(history, treasury));
    safeRender(['signals-content', 'signals-value'], () => renderSignals(valuation, prices));
    safeRender(['forecasts-content', 'forecasts-value'], () => renderForecasts(forecasts));
    safeRender(['audit-content'], () => renderAudits(audits));
    safeRender(['sources-content', 'sources-value'], () => renderSources(sources));
    const period = el('history-period');
    if (window.JaackPill && period) {
      JaackPill.init(period, (value) => {
        days = Number(value);
        safeRender(['history-plot'], () => renderChart(history, days));
      });
    }
    const nav = el('chapter-nav');
    const chapterIds = ['treasury', 'holdings', 'rules', 'signals', 'forecasts', 'decisions', 'sources'];
    if (window.JaackPill && nav) {
      const pill = JaackPill.init(nav, (value) => {
        const section = el(value);
        if (section) section.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
      });
      let ticking = false;
      const spy = () => {
        ticking = false;
        let current = chapterIds[0];
        for (const id of chapterIds) {
          const section = el(id);
          if (section && section.getBoundingClientRect().top < window.innerHeight * 0.34) current = id;
        }
        if (current === nav.dataset.current) return;
        nav.dataset.current = current;
        pill.set(current);
        const button = nav.querySelector(`button[data-v="${current}"]`);
        if (button) revealDock(button);
      };
      addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(spy); } }, { passive: true });
      spy();
    }
    const redraw = () => {
      const plot = el('history-plot');
      if (!plot) return;
      const vh = window.innerHeight;
      if (Math.abs(plot.clientWidth - chartWidth) < 2 && Math.abs(vh - chartViewport) < 12) return;
      safeRender(['history-plot'], () => renderChart(history, days));
    };
    if ('ResizeObserver' in window) new ResizeObserver(redraw).observe(el('history-plot'));
    addEventListener('resize', redraw);
    if (window.visualViewport) visualViewport.addEventListener('resize', redraw);
    document.documentElement.dataset.ready = 'true';
  }
  main();
})();
