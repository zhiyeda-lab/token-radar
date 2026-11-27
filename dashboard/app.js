// Token Radar's dashboard. It reads window.RADAR (written beside dashboard/ by main.ts) and renders
// the ranked board, five filters, a per-protocol detail drawer with the model's full arithmetic, a
// live-token view of the protocols that already trade, and the comparable table the prices came
// from. No network: every byte it shows is in data.js, and every farm plan it prints is the exact
// string board.json carries for that row.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', conf: 'all', seg: 'all', tab: 'pre-token', sort: 'implied', dir: -1, selected: null };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtMult(n) { return n === null || n === undefined ? 'n/a' : n.toFixed(3) + 'x'; }
  // The page recomputes a row from the factors data.js ships and checks the number board.json
  // carries: the same arithmetic in two places, so a stale or hand-edited board would show here.
  function impliedOf(row) {
    return Math.max(1, Math.round(row.tvl_usd * row.multiple * row.momentum_multiplier * row.reach_multiplier * row.maturity_multiplier));
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    ['q', 'category', 'chain', 'conf', 'seg', 'tab'].forEach(function (k) { if (params.get(k)) state[k] = params.get(k); });
    if (params.get('p')) state.selected = params.get('p');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.conf !== 'all') params.set('conf', state.conf);
    if (state.seg !== 'all') params.set('seg', state.seg);
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function rows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.seg === 'watchlist' && !r.watchlist) return false;
      if (state.seg === 'early' && r.watchlist) return false;
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.conf !== 'all' && r.confidence_grade !== state.conf) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'rank') { av = a.rank; bv = b.rank; }
      else if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'multiple') { av = a.multiple; bv = b.multiple; }
      else if (key === 'conf') { av = a.confidence; bv = b.confidence; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.rank - b.rank;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { class: 'brand-name', text: 'Token Radar' })),
      el('div', { class: 'top-meta' },
        el('span', null, 'Snapshot ', el('b', { text: DATA.as_of })),
        el('span', { text: 'DefiLlama protocol index' }),
        el('span', null, 'Model ', el('b', { text: DATA.model_version }))
      )
    );
  }

  function lede() {
    var global = DATA.comps.filter(function (g) { return g.scope === 'global'; })[0];
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: 'Pre-token protocols, priced by the peers that already trade' }),
        el('p', null,
          'Every protocol here records no token. The radar prices each one the way the market already prices its traded peers: ',
          el('b', { text: 'TVL x the category\u2019s market-cap-to-TVL multiple' }),
          ', adjusted for seven-day momentum, chain reach and time run with no token. The ',
          el('b', { text: DATA.watchlist_size + ' watchlist protocols are all ranked' }),
          '; the early radar adds every pre-token protocol below the $' + Math.round(DATA.floor_usd / 1e6) + 'M floor that passes the same wrapped-product screen. Implied value is a model, not a promise.'
        )
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows scored' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Early rows below the floor' }), el('b', { text: String(DATA.early_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Total implied value' }), el('b', { text: fmtUsd(DATA.total_implied_usd) })),
        el('div', { class: 'fact' }, el('span', { text: 'Traded peers pricing the board' }), el('b', { text: global ? String(global.n) : 'n/a' })),
        el('div', { class: 'fact' }, el('span', { text: 'Live-token protocols set aside' }), el('b', { text: String(DATA.live_size) }))
      )
    );
  }

  function selectField(id, label, value, options, onchange) {
    var select = el('select', { id: id, 'aria-label': label },
      options.map(function (o) { return el('option', { value: o[0], text: o[1], selected: o[0] === value ? 'selected' : null }); })
    );
    select.addEventListener('change', function () { onchange(select.value); writeHash(); render(); });
    return el('div', { class: 'field' }, el('label', { for: id, text: label }), select);
  }
  function tabButton(tab, label) {
    return el('button', { type: 'button', 'aria-pressed': state.tab === tab ? 'true' : 'false', text: label, onclick: function () { state.tab = tab; writeHash(); render(); } });
  }
  function segButton(seg, label) {
    return el('button', { type: 'button', 'aria-pressed': state.seg === seg ? 'true' : 'false', text: label, onclick: function () { state.seg = seg; writeHash(); render(); } });
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chainCount = {};
    DATA.rows.forEach(function (r) { (r.chains || []).forEach(function (c) { chainCount[c] = (chainCount[c] || 0) + 1; }); });
    var chains = Object.keys(chainCount).sort(function (a, b) { return chainCount[b] - chainCount[a] || (a < b ? -1 : 1); });
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var kids = [
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      selectField('category', 'Category', state.category, [['all', 'All categories']].concat(categories.map(function (c) { return [c, c]; })), function (v) { state.category = v; }),
      selectField('chain', 'Chain', state.chain, [['all', 'All chains']].concat(chains.map(function (c) { return [c, c]; })), function (v) { state.chain = v; }),
      selectField('conf', 'Confidence', state.conf, [['all', 'Any confidence'], ['High', 'High'], ['Medium', 'Medium'], ['Low', 'Low']], function (v) { state.conf = v; }),
      el('div', { class: 'field' }, el('span', { class: 'sub-label', text: 'Board segment' }),
        el('div', { class: 'tabs' }, segButton('all', 'All rows'), segButton('watchlist', 'Watchlist'), segButton('early', 'Early radar'))),
      el('div', { class: 'field' }, el('span', { class: 'sub-label', text: 'Token status' }),
        el('div', { class: 'tabs' }, tabButton('pre-token', 'Pre-token'), tabButton('live', 'Live token')))
    ];
    kids.push(el('span', { class: 'count', text: state.tab === 'pre-token' ? rows().length + ' of ' + DATA.board_size + ' rows' : DATA.live.length + ' live-token protocols' }));
    return el('div', { class: 'controls' }, kids);
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () {
        if (state.sort === key) state.dir = -state.dir;
        else { state.sort = key; state.dir = key === 'rank' || key === 'name' ? 1 : -1; }
        render();
      } },
        label,
        state.sort === key ? el('span', { class: 'arrow', 'aria-hidden': 'true', text: state.dir < 0 ? ' \u25bc' : ' \u25b2' }) : null
      )
    );
  }

  function confPill(r) {
    return el('span', { class: 'pill ' + r.confidence_grade.toLowerCase(), text: r.confidence_grade + ' ' + r.confidence });
  }

  function boardTable() {
    var list = sortedRows(rows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches those filters' }),
        el('p', { text: 'Clear the search or widen a filter to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () {
          state.q = ''; state.category = 'all'; state.chain = 'all'; state.conf = 'all'; state.seg = 'all'; writeHash(); render();
        } })
      ));
    }
    var max = Math.max.apply(null, list.map(function (r) { return r.implied_value_usd; })) || 1;
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num rank', text: String(r.rank) }),
        el('td', null, el('div', { class: 'name' },
          el('b', null, r.name, r.watchlist ? el('span', { class: 'wl', text: 'WATCHLIST' }) : null),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 3).join(', ') + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') : 'an unnamed chain') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: r.change_7d === null ? 'n/a' : fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtMult(r.multiple) }),
        el('td', null, confPill(r)),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })
        )),
        el('td', null, el('span', { class: 'status', text: 'no token' }))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Pre-token protocols, strongest implied value first. Select a row for its pricing evidence and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('rank', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('multiple', 'Peer multiple'),
            sortHeader('conf', 'Confidence'),
            sortHeader('implied', 'Implied value'),
            el('th', { scope: 'col', text: 'Token' })
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num rank', text: 'live' }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtMult(r.ratio) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'status live', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Live token: these protocols already trade, so their market cap is a fact, not a model. Their market-cap-to-TVL ratios are the comparables the pre-token board is priced from; the largest by market cap are shown.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Mcap / TVL' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  function methodPanel() {
    var m = DATA.model;
    var famRows = DATA.comps.filter(function (g) { return g.scope !== 'category'; });
    var tbody = el('tbody');
    famRows.forEach(function (g) {
      tbody.appendChild(el('tr', null,
        el('td', null, el('span', { class: 'scope', text: g.scope }), ' ', g.name),
        el('td', { class: 'num', text: String(g.n) }),
        el('td', { class: 'num', text: fmtMult(g.median) }),
        el('td', { class: 'num', text: fmtMult(g.p25) + ' \u2013 ' + fmtMult(g.p75) }),
        el('td', { class: 'num', text: fmtMult(g.applied) })
      ));
    });
    return el('section', { class: 'panel method' },
      el('div', null,
        el('h2', { text: 'How the pricing works' }),
        el('p', { class: 'sub', text: 'One function prices every row, from the snapshot\u2019s own figures. No protocol name is special-cased, and no row is hand-picked.' })
      ),
      el('div', { class: 'cols' },
        el('div', null,
          el('h3', { text: '1 \u00b7 Comparable peers' }),
          el('p', null, 'A protocol is priced at the ', el('b', { text: 'market-cap-to-TVL multiple of its traded peers' }), ' in the same snapshot: protocols with a token, a market cap above zero and at least $' + Math.round(m.comp_min_tvl_usd / 1e6) + 'M of TVL, ratios winsorised to ' + m.ratio_floor + '\u2013' + m.ratio_cap + 'x so one runaway cannot bend a group. Exchanges are left out: their TVL is customer balances, not locked value.')
        ),
        el('div', null,
          el('h3', { text: '2 \u00b7 Shrinkage' }),
          el('p', null, 'A category\u2019s median is ', el('b', { text: 'shrunk toward its economic family\u2019s median' }), ' (weight ' + m.category_shrink_k + '), and the family toward the global median (weight ' + m.family_shrink_k + '). A category with many traded peers mostly speaks for itself; one with a single peer \u2014 or none \u2014 mostly inherits its family, and the detail view says which level priced each row.')
        ),
        el('div', null,
          el('h3', { text: '3 \u00b7 Adjustments' }),
          el('p', null, 'The multiple is then adjusted by ', el('b', { text: 'momentum' }), ' (seven-day TVL change, clamped to ' + m.momentum_floor + '%\u2013' + '+' + m.momentum_cap + '%, weight ' + m.momentum_weight + '), ', el('b', { text: 'reach' }), ' (+' + Math.round(m.reach_per_chain * 100) + '% per extra chain, up to ' + m.reach_max_extra_chains + ') and ', el('b', { text: 'maturity' }), ' (' + m.maturity_floor + ' rising to ' + (m.maturity_floor + m.maturity_range).toFixed(2) + ' over ' + Math.round(m.maturity_days / 365) + ' years run with no token). Confidence grades comp support, comp agreement, data completeness and scale.')
        )
      ),
      el('div', { class: 'formula' },
        'implied = round( tvl x ', el('b', { text: 'multiple' }), ' x (1 + clamp(change_7d, ' + m.momentum_floor + ', ' + m.momentum_cap + ') / 100 x ' + m.momentum_weight + ') x (1 + ' + m.reach_per_chain + ' x min(chains - 1, ' + m.reach_max_extra_chains + ')) x (' + m.maturity_floor + ' + min(age_days, ' + m.maturity_days + ') / ' + m.maturity_days + ' x ' + m.maturity_range + ') )'
      ),
      el('div', { class: 'table-wrap' },
        el('table', { class: 'comp-table' },
          el('caption', { class: 'sub', text: 'The comparable groups, from the snapshot itself. Applied is the multiple after shrinkage; a category is priced at its own applied multiple when at least 4 traded peers carry it, else at its family\u2019s.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Group' }), el('th', { scope: 'col', text: 'Peers' }), el('th', { scope: 'col', text: 'Median' }), el('th', { scope: 'col', text: 'Middle half' }), el('th', { scope: 'col', text: 'Applied' }))),
          tbody
        )
      )
    );
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); });

  function reasonsFor(row) {
    var out = [];
    var groupName = row.comp_level === 'category' ? (row.category || 'its category') : row.comp_family;
    out.push('Priced off ' + row.comp_n + ' traded ' + row.comp_level + ' peers (' + groupName + '), median ' + fmtMult(row.comp_median) + '.');
    var rel = (row.comp_p75 - row.comp_p25) / Math.max(row.comp_median, 0.01);
    if (rel <= 0.8) out.push('Those peers cluster tightly: the middle half spans ' + fmtMult(row.comp_p25) + ' to ' + fmtMult(row.comp_p75) + '.');
    else if (rel > 3) out.push('Those peers disagree widely: the middle half spans ' + fmtMult(row.comp_p25) + ' to ' + fmtMult(row.comp_p75) + ', so the multiple is soft.');
    if (row.change_7d === null) out.push('No seven-day growth on record: momentum held neutral at 1.00x.');
    if (row.listed_at === null || row.listed_at === undefined) out.push('No listing date on record: age assumed at ' + DATA.model.unknown_age_days + ' days for the maturity factor.');
    if (!row.watchlist) out.push('Below the $' + Math.round(DATA.floor_usd / 1e6) + 'M watchlist floor: an early-radar row, found by the screen, not by the list.');
    if (row.tvl_usd >= 250e6) out.push('Scale is substantial: TVL above $250M is deep enough for a liquid launch.');
    return out;
  }

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    dialog.textContent = '';
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + (row.watchlist ? ' \u00b7 watchlist' : ' \u00b7 early radar') }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    var recomputed = impliedOf(row);
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Implied value' }),
      el('div', { class: 'big-implied' },
        el('span', { class: 'value', text: fmtUsd(row.implied_value_usd) }),
        el('span', { class: 'range', text: 'peer range ' + fmtUsd(row.implied_low_usd) + ' \u2013 ' + fmtUsd(row.implied_high_usd) })
      ),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL (snapshot)' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Peer multiple (' + row.comp_level + ': ' + (row.comp_level === 'category' ? (row.category || 'Other') : row.comp_family) + ', ' + row.comp_n + ' peers)' }), el('b', { class: 'num', text: fmtMult(row.multiple) })),
        el('div', null, el('span', { text: 'Momentum (7d ' + (row.change_7d === null ? 'n/a' : fmtPct(row.change_7d)) + ')' }), el('b', { class: 'num', text: row.momentum_multiplier.toFixed(3) + 'x' })),
        el('div', null, el('span', { text: 'Reach (' + (row.chains ? row.chains.length : 0) + ' chains)' }), el('b', { class: 'num', text: row.reach_multiplier.toFixed(3) + 'x' })),
        el('div', null, el('span', { text: 'Maturity (age ' + fmtAge(row.age_days) + ' with no token)' }), el('b', { class: 'num', text: row.maturity_multiplier.toFixed(3) + 'x' })),
        el('div', { class: 'total' }, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) }))
      ),
      el('p', { class: 'note', text: recomputed === row.implied_value_usd
        ? 'Checked on this page: recomputing TVL x multiple x momentum x reach x maturity from the shipped factors gives ' + fmtUsd(recomputed) + ', the same number board.json carries. The peer range applies the peer group\u2019s middle-half multiples instead of its median. This is an estimate, not a price.'
        : 'Note: recomputing from the shipped factors gives ' + fmtUsd(recomputed) + ' against the board\u2019s ' + fmtUsd(row.implied_value_usd) + ': the data would be stale.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', null, 'Confidence \u00b7 ', el('span', { text: row.confidence_grade + ' (' + row.confidence + '/100)' })),
      el('ul', { class: 'reasons' }, reasonsFor(row).map(function (t) { return el('li', { text: t }); }))
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, row.farm_steps.map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    ));
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    shell.appendChild(controls());
    shell.appendChild(state.tab === 'pre-token' ? boardTable() : liveTable());
    if (state.tab === 'pre-token') shell.appendChild(methodPanel());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.selected) openDetail(state.selected);
    window.__shotReady = true;
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();
