// OceanSITES metrics page: loads the daily snapshot in data/ and draws everything with d3.
(() => {
  'use strict';
  const FILES = ['meta', 'network_yearly', 'countries', 'sites', 'site_yearly', 'site_ships', 'site_variables_sensors', 'regions'];
  const DEFAULT_SITE = '141'; // 18N_24W_CVOO
  const COL = ['var(--c0)', 'var(--c1)', 'var(--c2)'];
  const fmt = d3.format(',');
  const sgn = (v) => (v > 0 ? '+' : v < 0 ? '−' : '±') + fmt(Math.abs(v));
  const $ = (id) => document.getElementById(id);
  const setText = (id, v) => { const e = $(id); if (e) e.textContent = v == null || v === '' ? '–' : v; };
  const D = {};
  const state = {site: DEFAULT_SITE, region: null, q: ''};

  // ---------- URL hash keeps the selection shareable ----------
  function readHash() {
    const p = new URLSearchParams(location.hash.slice(1));
    if (p.get('site')) state.site = p.get('site');
    if (p.get('region')) state.region = p.get('region');
  }
  function writeHash() {
    const p = new URLSearchParams();
    p.set('site', state.site); if (state.region) p.set('region', state.region);
    history.replaceState(null, '', '#' + p.toString());
  }

  // ---------- derived data ----------
  function assignRegions() {
    const regions = D.regions;
    D.siteRegions = D.sites.map((s) => {
      const lat = s.lat == null ? null : +s.lat;
      let lon = s.lon == null ? null : +s.lon;
      if (lon != null && lon > 180) lon -= 360;
      const r = lat == null || lon == null ? null :
        regions.find((g) => lat >= g.lat_min && lat <= g.lat_max && g.lon_ranges.some(([a, b]) => lon >= a && lon <= b));
      return {site_id: String(s.site_id), site: s.site, platforms: +s.platforms, lat, lon,
        region_id: r ? r.id : (lat == null ? 'no_position' : 'other'),
        region: r ? r.name : (lat == null ? 'Position unknown' : 'Outside the defined regions')};
    });
    D.regionOf = new Map(D.siteRegions.map((r) => [r.site_id, r]));
  }
  const curRegion = () => state.region || (D.regionOf.get(state.site) || {}).region_id || 'north_atlantic';
  function selectRegion(id) {
    const top = D.siteRegions.filter((x) => x.region_id === id).sort((a, b) => b.platforms - a.platforms)[0];
    state.region = id; if (top) state.site = top.site_id;
    update();
  }
  function selectSite(id, scroll) {
    state.site = String(id); const r = D.regionOf.get(state.site); if (r) state.region = r.region_id;
    update();
    if (scroll) $('site').scrollIntoView({behavior: 'smooth', block: 'start'});
  }

  // ---------- helpers ----------
  function tipper(el) {
    const t = document.createElement('div'); t.className = 'tip'; t.hidden = true; el.appendChild(t);
    return {
      show(ev, lines) {
        t.replaceChildren(...lines.map(([k, v], i) => { const d = document.createElement('div'); if (i === 0) { const b = document.createElement('b'); b.textContent = k; d.appendChild(b); } else d.textContent = `${k}: ${v}`; return d; }));
        t.hidden = false; const r = el.getBoundingClientRect(); let x = ev.clientX - r.left + 12; const y = ev.clientY - r.top + 12;
        if (x + t.offsetWidth > el.clientWidth) x = ev.clientX - r.left - t.offsetWidth - 12; t.style.left = Math.max(0, x) + 'px'; t.style.top = y + 'px';
      },
      hide() { t.hidden = true; },
    };
  }
  function empty(el, text) { el.replaceChildren(); const p = document.createElement('p'); p.className = 'empty'; p.textContent = text; el.appendChild(p); }

  function timeChart(el, rows, series, height = 240) {
    el.replaceChildren();
    if (!rows.length) { empty(el, 'No data.'); return; }
    const W = Math.max(260, el.clientWidth), H = height;
    const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img')
      .attr('aria-label', series.map((s) => s.label).join(', ') + ' per year');
    const xs = rows.map((r) => +r.year);
    const ymax = d3.max(rows, (r) => d3.max(series, (s) => +r[s.key])) || 1;
    const y = d3.scaleLinear().domain([0, ymax]).nice().range([H - 24, 8]);
    const probe = svg.append('text').text(fmt(y.domain()[1])); const lw = probe.node().getComputedTextLength() || 30; probe.remove();
    const m = {l: lw + 10, r: 8};
    const x = d3.scaleBand().domain(xs).range([m.l, W - m.r]).paddingInner(0.15);
    const xc = (v) => x(v) + x.bandwidth() / 2;
    svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickSize(-(W - m.l - m.r)).tickFormat(fmt))
      .call((g) => { g.select('.domain').remove(); g.selectAll('line').style('stroke', 'var(--grid)'); });
    const every = Math.ceil(xs.length / Math.max(2, Math.floor((W - m.l) / 46)));
    svg.append('g').attr('transform', `translate(0,${H - 24})`).call(d3.axisBottom(x).tickValues(xs.filter((v, i) => i % every === 0)).tickSize(3).tickFormat(d3.format('d')))
      .call((g) => { g.select('.domain').style('stroke', '#bbb'); g.selectAll('line').style('stroke', '#bbb'); });
    series.filter((s) => s.kind === 'bar').forEach((s) => {
      svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (r) => x(+r.year)).attr('width', x.bandwidth())
        .attr('y', (r) => y(+r[s.key])).attr('height', (r) => y(0) - y(+r[s.key])).style('fill', s.color).style('opacity', 0.6);
    });
    series.filter((s) => s.kind === 'line').forEach((s) => {
      svg.append('path').datum(rows).attr('fill', 'none').style('stroke', s.color).attr('stroke-width', 2)
        .attr('d', d3.line().x((r) => xc(+r.year)).y((r) => y(+r[s.key])));
    });
    const tip = tipper(el);
    const hl = svg.append('line').attr('y1', 8).attr('y2', H - 24).style('stroke', '#999').attr('visibility', 'hidden');
    svg.append('rect').attr('x', m.l).attr('y', 0).attr('width', W - m.l - m.r).attr('height', H - 24).attr('fill', 'transparent')
      .on('pointermove', (ev) => {
        const [px] = d3.pointer(ev); const i = Math.max(0, Math.min(xs.length - 1, Math.floor((px - m.l) / x.step()))); const r = rows[i];
        hl.attr('x1', xc(+r.year)).attr('x2', xc(+r.year)).attr('visibility', 'visible');
        tip.show(ev, [[String(r.year)], ...series.map((s) => [s.label, fmt(+r[s.key])])]);
      }).on('pointerleave', () => { hl.attr('visibility', 'hidden'); tip.hide(); });
  }
  function rowsInto(tb, rows, cols, opts = {}) {
    tb.replaceChildren(...rows.map((r) => {
      const tr = document.createElement('tr');
      if (opts.pick) { tr.className = 'pick' + (opts.on && opts.on(r) ? ' on' : ''); tr.addEventListener('click', () => opts.pick(r)); }
      for (const [k, right, f] of cols) { const td = document.createElement('td'); if (right) td.className = 'r'; const v = typeof k === 'function' ? k(r) : r[k]; td.textContent = v == null || v === '' ? '–' : f ? f(v) : String(v); tr.appendChild(td); }
      return tr;
    }));
  }

  // ---------- network (drawn once, and again on resize) ----------
  function drawNetwork() {
    const rows = [...D.network_yearly].sort((a, b) => a.year - b.year);
    const last = rows[rows.length - 1], prev = rows.find((r) => r.year === last.year - 10);
    const peak = rows.reduce((a, b) => (b.active_sites > a.active_sites ? b : a));
    $('takeaway').textContent = `In ${last.year}, ${fmt(last.active_platforms)} OceanSITES platforms were active at ${fmt(last.active_sites)} sites, run by programmes from ${fmt(last.active_countries)} countries. Active sites peaked at ${fmt(peak.active_sites)} in ${peak.year}.`;
    for (const [id, k] of [['sites', 'active_sites'], ['countries', 'active_countries'], ['platforms', 'active_platforms'], ['ships', 'ships_used']]) {
      setText('k_' + id, fmt(last[k]));
      const e = $('k_' + id + '_d');
      if (prev) { const d = last[k] - prev[k]; e.textContent = `${sgn(d)} vs ${prev.year}`; e.style.color = d > 0 ? 'var(--ok)' : d < 0 ? 'var(--bad)' : ''; }
    }
    setText('k_cum', fmt(last.cumulative_sites));
    timeChart($('ch_sites'), rows, [{key: 'active_sites', label: 'Active sites', kind: 'line', color: COL[0]}, {key: 'cumulative_sites', label: 'Sites ever occupied', kind: 'line', color: COL[2]}]);
    timeChart($('ch_countries'), rows, [{key: 'active_countries', label: 'Active countries', kind: 'line', color: COL[0]}, {key: 'cumulative_countries', label: 'Countries ever involved', kind: 'line', color: COL[2]}]);
    timeChart($('ch_platforms'), rows, [{key: 'new_deployments', label: 'New deployments', kind: 'bar', color: COL[1]}, {key: 'active_platforms', label: 'Active platforms', kind: 'line', color: COL[0]}]);
    timeChart($('ch_ships'), rows, [{key: 'ships_used', label: 'Ships used', kind: 'bar', color: COL[0]}]);
    rowsInto($('tb_countries'), [...D.countries].sort((a, b) => b.platforms - a.platforms),
      [['country'], ['first_year', 1], ['last_year', 1], ['platforms', 1, (v) => fmt(+v)], ['sites', 1], ['current_platforms', 1]]);
  }

  // ---------- region map ----------
  // Equirectangular map cut at 20°E, so its east and west edges fall on land (Africa, Europe, Antarctica)
  // and the Pacific is whole. The Mediterranean gets its own panel; the main map can be zoomed.
  const CUT = 20, LAT_TOP = 84, LAT_BOT = -78;
  const MED = {lon0: -7, lon1: 43, lat0: 29.5, lat1: 47.5};
  let zoomT = null, medT = null;
  function landPaths(g, X, Y, copies, W, land) {
    const line = d3.line();
    const ds = (land || window.OSM_LAND || []).map((f) => {
      const pts = []; let prev = null;
      for (let i = 0; i < f.length; i += 2) {
        let x = X(f[i]);
        if (prev != null) { while (x - prev > W / 2) x -= W; while (prev - x > W / 2) x += W; }
        pts.push([x, Y(f[i + 1])]); prev = x;
      }
      return line(pts) + 'Z';
    });
    copies.forEach((dx) => g.append('g').attr('transform', `translate(${dx},0)`).style('pointer-events', 'none')
      .selectAll('path').data(ds).join('path').attr('d', (d) => d).style('fill', 'var(--land)').style('stroke', 'none'));
  }
  function dotStyle(sel, reg, k) {
    sel.attr('r', (d) => (d.site_id === state.site ? 7 : d.region_id === reg ? 4 : 2.6) / k)
      .style('stroke-width', (d) => (d.site_id === state.site ? 2 : 0.8) / k);
  }
  function drawDots(g, dots, X, Y, reg, tip, k) {
    const c = g.append('g').selectAll('circle').data(dots).join('circle')
      .attr('cx', (d) => X(d.lon)).attr('cy', (d) => Y(d.lat))
      .style('fill', (d) => (d.site_id === state.site ? COL[1] : d.region_id === reg ? COL[0] : '#9aa7ae'))
      .style('stroke', (d) => (d.site_id === state.site ? 'var(--ink)' : '#fff'))
      .style('cursor', 'pointer')
      .on('pointermove', (ev, d) => tip.show(ev, [[d.site], ['Region', d.region], ['Platforms', fmt(d.platforms)]]))
      .on('pointerleave', () => tip.hide())
      .on('click', (ev, d) => selectSite(d.site_id));
    dotStyle(c, reg, k); return c;
  }
  function addZoom(svg, g, wrap, W, H, onZoom) {
    const zoom = d3.zoom().scaleExtent([1, 10]).translateExtent([[0, 0], [W, H]])
      .filter((ev) => (ev.type === 'wheel' ? ev.ctrlKey || ev.metaKey : !ev.button))
      .on('zoom', (ev) => { g.attr('transform', ev.transform); onZoom(ev.transform); });
    svg.call(zoom).on('dblclick.zoom', null);
    const ctl = wrap.append('div').attr('class', 'zctl');
    [['+', 'Zoom in', () => svg.transition().duration(250).call(zoom.scaleBy, 2)],
     ['−', 'Zoom out', () => svg.transition().duration(250).call(zoom.scaleBy, 0.5)],
     ['⟲', 'Reset view', () => svg.transition().duration(250).call(zoom.transform, d3.zoomIdentity)]]
      .forEach(([t, l, f]) => ctl.append('button').attr('type', 'button').attr('aria-label', l).attr('title', l).text(t).on('click', f));
    return zoom;
  }
  function declutter(texts, keepFirst) {
    const placed = [];
    texts.each(function () {
      const b = this.getBBox(); const hit = placed.some((p) => b.x < p.x + p.width && b.x + b.width > p.x && b.y < p.y + p.height && b.y + b.height > p.y);
      this.style.display = hit ? 'none' : null; if (!hit) placed.push(b);
    });
  }
  function drawMap() {
    const el = $('region_map'); el.replaceChildren();
    const W = Math.max(300, el.clientWidth), kx = W / 360, H = Math.round((LAT_TOP - LAT_BOT) * kx);
    const X = (lon) => ((((lon - CUT) % 360) + 360) % 360) * kx;
    const Y = (lat) => (LAT_TOP - lat) * kx;
    const wrap = d3.select(el).append('div').style('position', 'relative');
    const svg = wrap.append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').style('display', 'block').style('touch-action', 'none')
      .attr('aria-label', 'World map of OceanSITES sites grouped into ocean regions; choose a region or a site');
    svg.append('rect').attr('width', W).attr('height', H).style('fill', '#d6e9f3');
    const g = svg.append('g');
    const tip = tipper(el);
    const reg = curRegion();
    const cnt = d3.rollup(D.siteRegions, (v) => v.length, (d) => d.region_id);
    const boxes = (gg, Xf, Yf, copies, only) => D.regions.forEach((r) => {
      if (only && !only(r)) return;
      r.lon_ranges.forEach(([a, b]) => copies.forEach((dx) => {
        const lt = Math.min(r.lat_max, LAT_TOP), lb = Math.max(r.lat_min, LAT_BOT);
        gg.append('rect').attr('x', Xf(a) + dx).attr('y', Yf(lt)).attr('width', Math.max(0, (b - a) * kx))
          .attr('height', Math.max(0, Yf(lb) - Yf(lt)))
          .style('fill', r.id === reg ? COL[1] : COL[0]).style('fill-opacity', r.id === reg ? 0.28 : 0.07)
          .style('stroke', '#fff').style('stroke-width', 1.5).attr('vector-effect', 'non-scaling-stroke').style('cursor', 'pointer')
          .on('pointermove', (ev) => tip.show(ev, [[r.name], ['Sites', String(cnt.get(r.id) || 0)], ['Click', 'show its sites']]))
          .on('pointerleave', () => tip.hide())
          .on('click', () => selectRegion(r.id));
      }));
    });
    boxes(g, X, Y, [0, -W]);
    landPaths(g, X, Y, [0, -W, W], W);
    const dots = D.siteRegions.filter((d) => d.lat != null && d.lon != null)
      .sort((a, b) => (a.region_id === reg) - (b.region_id === reg) || (a.site_id === state.site) - (b.site_id === state.site));
    const k0 = zoomT ? zoomT.k : 1;
    const circ = drawDots(g, dots, X, Y, reg, tip, k0);
    // region labels at the middle of their widest stretch of ocean
    const labs = g.append('g');
    D.regions.forEach((r) => {
      if (r.id === 'mediterranean') return;
      const segs = r.lon_ranges.map(([a, b]) => [X(a), X(a) + (b - a) * kx]).sort((p, q) => p[0] - q[0]);
      const m = []; segs.forEach((sg) => { const l = m[m.length - 1]; if (l && sg[0] <= l[1] + 1) l[1] = Math.max(l[1], sg[1]); else m.push(sg.slice()); });
      const best = m.reduce((p, q) => (q[1] - q[0] > p[1] - p[0] ? q : p));
      let x = (best[0] + best[1]) / 2; if (x > W) x -= W;
      const y = Y((Math.max(r.lat_min, LAT_BOT) + Math.min(r.lat_max, LAT_TOP)) / 2);
      labs.append('text').attr('class', 'rl').attr('x', x).attr('y', y).attr('text-anchor', 'middle').attr('dy', '0.35em')
        .style('font-weight', r.id === reg ? 600 : 400).style('display', W < 560 && r.id !== reg ? 'none' : null)
        .text(`${r.name} · ${cnt.get(r.id) || 0}`);
    });
    const zm = addZoom(svg, g, wrap, W, H, (t) => {
      zoomT = t; dotStyle(circ, reg, t.k);
      labs.selectAll('text').style('font-size', `${12 / t.k}px`).style('stroke-width', `${3 / t.k}px`);
    });
    if (zoomT) svg.call(zm.transform, zoomT);
    wrap.append('div').attr('class', 'zhint').text('Zoom with the + and − buttons, by pinching or with Ctrl/⌘ + scroll; drag to pan. The same works on the Mediterranean map.');

    // Mediterranean & Black Sea panel
    const mw = W, mk = mw / (MED.lon1 - MED.lon0), mh = Math.round((MED.lat1 - MED.lat0) * mk);
    const MX = (lon) => (lon - MED.lon0) * mk, MY = (lat) => (MED.lat1 - lat) * mk;
    const box = d3.select(el).append('div').attr('class', 'medbox');
    box.append('div').attr('class', 'medh').text(`Mediterranean & Black Sea · ${cnt.get('mediterranean') || 0} sites`);
    const mwrap = box.append('div').style('position', 'relative');
    const ms = mwrap.append('svg').attr('width', '100%').attr('viewBox', `0 0 ${mw} ${mh}`).style('display', 'block').style('touch-action', 'none')
      .attr('role', 'img').attr('aria-label', 'Map of OceanSITES sites in the Mediterranean and Black Sea');
    ms.append('rect').attr('width', mw).attr('height', mh).style('fill', '#d6e9f3');
    const mg = ms.append('g');
    const mr = D.regions.find((r) => r.id === 'mediterranean');
    if (mr) mg.append('rect').attr('x', MX(mr.lon_ranges[0][0])).attr('y', MY(mr.lat_max)).attr('width', MX(mr.lon_ranges[0][1]) - MX(mr.lon_ranges[0][0])).attr('height', MY(mr.lat_min) - MY(mr.lat_max))
      .style('fill', mr.id === reg ? COL[1] : COL[0]).style('fill-opacity', mr.id === reg ? 0.2 : 0.07);
    landPaths(mg, MX, MY, [0], 1e9, window.MED_LAND);
    const mtip = tipper(mwrap.node());
    const md = dots.filter((d) => d.lon >= MED.lon0 && d.lon <= MED.lon1 && d.lat >= MED.lat0 && d.lat <= MED.lat1);
    const mc = drawDots(mg, md, MX, MY, reg, mtip, 1);
    const order = [...md].sort((p, q) => (q.site_id === state.site) - (p.site_id === state.site) || q.platforms - p.platforms);
    const mt = mg.append('g').style('pointer-events', 'none').selectAll('text').data(order).join('text').attr('class', 'rl')
      .attr('x', (d) => MX(d.lon) + 7).attr('y', (d) => MY(d.lat)).attr('dy', '0.35em')
      .style('font-size', '11px').style('font-weight', (d) => (d.site_id === state.site ? 600 : 400)).text((d) => d.site);
    declutter(mt);
    const mz = addZoom(ms, mg, mwrap, mw, mh, (t) => {
      medT = t; dotStyle(mc, reg, t.k);
      mt.attr('x', (d) => MX(d.lon) + 7 / t.k).style('font-size', `${11 / t.k}px`).style('stroke-width', `${3 / t.k}px`);
      declutter(mt);
    });
    if (medT) ms.call(mz.transform, medT);
  }

  // ---------- selects ----------
  function drawSelects() {
    const cnt = d3.rollup(D.siteRegions, (v) => v.length, (d) => d.region_id);
    const opts = D.regions.map((r) => [r.id, r.name]).concat([['other', 'Outside the defined regions'], ['no_position', 'Position unknown']]).filter(([id]) => cnt.get(id));
    const rs = $('region_select');
    rs.replaceChildren(...opts.map(([id, n]) => new Option(`${n} (${cnt.get(id)} sites)`, id)));
    rs.value = curRegion();
    const reg = curRegion();
    const rows = D.siteRegions.filter((r) => r.region_id === reg).sort((a, b) => a.site.localeCompare(b.site));
    const ss = $('site_select');
    ss.replaceChildren(...rows.map((r) => new Option(`${r.site} (${r.platforms} platforms)`, r.site_id)));
    ss.value = state.site;
  }

  // ---------- selected site ----------
  function drawSite() {
    const id = state.site;
    const s = D.sites.find((r) => String(r.site_id) === id) || {};
    $('site_where').textContent = s.site ? `${s.countries} · ${s.platform_types}${s.lat != null ? ` · ${(+s.lat).toFixed(2)}°, ${(+s.lon).toFixed(2)}°` : ''}` : '';
    for (const [e, f] of [['s_platforms', 'platforms'], ['s_current', 'current_platforms'], ['s_instr', 'instruments'], ['s_serial', 'distinct_serial_instruments'], ['s_models', 'sensor_models'], ['s_vars', 'variables'], ['s_ships', 'ships'], ['s_unknown', 'ship_events_unknown']])
      setText(e, s[f] == null ? null : fmt(+s[f]));
    setText('s_y0', s.first_year); setText('s_y1', s.last_year); setText('s_prog', s.programmes);
    timeChart($('ch_site_years'), D.site_yearly.filter((r) => String(r.site_id) === id).sort((a, b) => a.year - b.year),
      [{key: 'new_deployments', label: 'New deployments', kind: 'bar', color: COL[1]}, {key: 'active_platforms', label: 'Active platforms', kind: 'line', color: COL[0]}]);
    const ships = D.site_ships.filter((r) => String(r.site_id) === id).sort((a, b) => (b.deployments + b.recoveries) - (a.deployments + a.recoveries));
    rowsInto($('tb_ships'), ships, [['ship_code'], ['ship_name'], ['deployments', 1], ['recoveries', 1], ['first_year', 1], ['last_year', 1]]);
    $('ships_empty').hidden = ships.length > 0;
    drawMatrix(D.site_variables_sensors.filter((r) => String(r.site_id) === id));
  }

  function drawMatrix(rows) {
    const el = $('ch_matrix'); el.replaceChildren();
    if (!rows.length) { empty(el, 'OceanOPS holds no instrument metadata for this site.'); return; }
    const tot = (key) => d3.rollups(rows, (v) => d3.sum(v, (r) => +r.instruments), (r) => r[key]).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
    const models = tot('sensor_model'), vars = tot('variable');
    const svg = d3.select(el).append('svg');
    const probe = (t) => { const n = svg.append('text').text(t); const w = n.node().getComputedTextLength(); n.remove(); return w; };
    const short = (t, max) => (t.length > max ? t.slice(0, max - 1) + '…' : t);
    const mLab = models.map((m) => short(m, 32)), vLab = vars.map((v) => short(v, 38));
    const lw = d3.max(mLab, probe) + 12, vw = d3.max(vLab, probe) * 0.71, th = vw + 16;
    const cell = Math.max(18, Math.min(30, (el.clientWidth - lw - vw - 10) / vars.length));
    const W = lw + vars.length * cell + vw + 10, H = th + models.length * cell + 4;
    svg.attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', `Instruments per sensor model (${models.length}) and variable (${vars.length}) at the selected site`);
    const x = d3.scaleBand().domain(vars).range([lw, lw + vars.length * cell]).padding(0.06);
    const y = d3.scaleBand().domain(models).range([th, th + models.length * cell]).padding(0.06);
    const op = d3.scaleSqrt().domain([0, d3.max(rows, (r) => +r.instruments) || 1]).range([0.12, 1]);
    svg.append('g').selectAll('text').data(models).join('text').attr('x', lw - 8).attr('y', (m) => y(m) + y.bandwidth() / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text((m, i) => mLab[i]);
    svg.append('g').selectAll('text').data(vars).join('text').attr('transform', (v) => `translate(${x(v) + x.bandwidth() / 2},${th - 6}) rotate(-45)`).text((v, i) => vLab[i]);
    const tip = tipper(el);
    const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (r) => `translate(${x(r.variable)},${y(r.sensor_model)})`);
    g.append('rect').attr('width', x.bandwidth()).attr('height', y.bandwidth()).attr('rx', 3).style('fill', COL[0]).style('opacity', (r) => op(+r.instruments))
      .on('pointermove', (ev, r) => tip.show(ev, [[r.sensor_model], ['Variable', r.variable], ['Instruments', fmt(+r.instruments)], ['Platforms', fmt(+r.platforms)],
        ['Height/depth (m)', r.min_height_m == null ? 'not given' : r.min_height_m === r.max_height_m ? String(r.min_height_m) : `${r.min_height_m} to ${r.max_height_m}`]]))
      .on('pointerleave', () => tip.hide());
    if (cell >= 20) g.append('text').attr('class', 'cell').attr('x', x.bandwidth() / 2).attr('y', y.bandwidth() / 2).attr('dy', '0.35em').attr('text-anchor', 'middle').style('pointer-events', 'none').text((r) => r.instruments);
  }

  function drawSitesTable() {
    const q = state.q.trim().toLowerCase();
    const rows = D.sites.filter((r) => !q || `${r.site} ${r.countries} ${r.programmes} ${(D.regionOf.get(String(r.site_id)) || {}).region}`.toLowerCase().includes(q))
      .sort((a, b) => b.platforms - a.platforms);
    rowsInto($('tb_sites'), rows, [['site'], [(r) => (D.regionOf.get(String(r.site_id)) || {}).region], ['countries'], ['first_year', 1], ['last_year', 1], ['platforms', 1], ['current_platforms', 1], ['instruments', 1, (v) => fmt(+v)], ['variables', 1], ['ships', 1]],
      {pick: (r) => selectSite(r.site_id, true), on: (r) => String(r.site_id) === state.site});
  }

  function update() { writeHash(); drawSelects(); drawMap(); drawSite(); drawSitesTable(); }

  // ---------- start ----------
  async function start() {
    readHash();
    try {
      const got = await Promise.all(FILES.map((f) => fetch(`data/${f}.json`, {cache: 'no-cache'}).then((r) => { if (!r.ok) throw new Error(`${f}.json: HTTP ${r.status}`); return r.json(); })));
      FILES.forEach((f, i) => { D[f] = got[i]; });
    } catch (e) {
      const s = $('load-status'); s.hidden = false; s.textContent = `The data could not be loaded (${e.message}).`; $('takeaway').textContent = ''; return;
    }
    if (D.meta && D.meta.retrieved) {
      const d = new Date(D.meta.retrieved);
      $('asof').textContent = `All OceanOPS platforms tagged with the OceanSITES network (${fmt(D.meta.platforms)} records), data retrieved ${d.toISOString().slice(0, 10)}. A platform is usually one mooring deployment.`;
    }
    assignRegions();
    if (!D.regionOf.has(state.site)) state.site = DEFAULT_SITE;
    drawNetwork(); update();
    $('region_select').addEventListener('change', (e) => selectRegion(e.target.value));
    $('site_select').addEventListener('change', (e) => selectSite(e.target.value));
    $('site-search').addEventListener('input', (e) => { state.q = e.target.value; drawSitesTable(); });
    let w = innerWidth; addEventListener('resize', () => { if (Math.abs(innerWidth - w) < 40) return; w = innerWidth; drawNetwork(); drawMap(); drawSite(); });
  }
  start();
})();
