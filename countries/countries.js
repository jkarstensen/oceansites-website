// Countries page: national contributions to OceanSITES, from the daily OceanOPS metrics in ../sites/data
(() => {
  'use strict';
  const DATA = '../sites/data/';
  const fmt = d3.format(',');
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const PAL = ['#00527A', '#18a6a0', '#e8892b', '#7b5ea7', '#c2410c', '#3d8fbf', '#9aa7ae'];

  function tipper(el) {
    const t = d3.select(el).append('div').attr('class', 'tip').style('display', 'none');
    return {
      show(ev, html) { const [x, y] = d3.pointer(ev, el); t.style('display', null).html(html).style('left', Math.min(x + 12, el.clientWidth - 200) + 'px').style('top', y - 10 + 'px'); },
      hide() { t.style('display', 'none'); },
    };
  }

  Promise.all(['countries', 'country_yearly', 'sites', 'goals', 'airsea', 'deep', 'meta'].map((f) => d3.json(DATA + f + '.json').catch(() => null)))
    .then(([C, CY, S, G, AS, DP, M]) => {
      C = (C || []).slice().sort((a, b) => b.platforms - a.platforms);
      const total = d3.sum(C, (c) => c.platforms);
      const top3 = d3.sum(C.slice(0, 3), (c) => c.platforms);
      document.getElementById('k-c').textContent = C.length;
      document.getElementById('k-s').textContent = fmt(M ? M.sites : S.length);
      document.getElementById('k-d').textContent = fmt(total);
      document.getElementById('k-top').textContent = Math.round((100 * top3) / total) + '%';
      document.getElementById('k-top-l').textContent = `of all deployments by ${C.slice(0, 3).map((c) => c.country).join(', ')}`;

      // ---- table ----
      const yrs = (c) => (c.first_year ? `${c.first_year}–${c.last_year}` : '–');
      d3.select('#ctab').selectAll('tr').data(C).join('tr')
        .on('click', (ev, c) => { sel.value = c.country; profile(c.country); document.getElementById('profile').scrollIntoView({behavior: 'smooth'}); })
        .html((c) => `<td class="n">${esc(c.country)}</td><td class="r">${fmt(c.sites)}</td><td class="r">${fmt(c.platforms)}</td>
          <td><div style="display:flex;align-items:center;gap:8px"><div class="bar" style="flex:1"><i style="width:${(100 * c.platforms) / C[0].platforms}%"></i></div><span style="font-size:13px;color:var(--muted);width:38px;text-align:right">${c.platforms / total < 0.001 ? '<0.1' : ((100 * c.platforms) / total).toFixed(c.platforms / total < 0.01 ? 1 : 0)}%</span></div></td>
          <td class="r">${c.in_water ?? '–'}</td><td class="r">${c.planned ?? '–'}</td><td class="r p">${yrs(c)}</td>`);

      // ---- stacked area: active platforms per year by country ----
      if (CY && CY.length) {
        const top = C.slice(0, 6).map((c) => c.country);
        const keys = [...top, 'Other countries'];
        const years = [...new Set(CY.map((r) => r.year))].sort();
        const rows = years.map((y) => {
          const o = {year: y}; keys.forEach((k) => (o[k] = 0));
          CY.filter((r) => r.year === y).forEach((r) => { o[top.includes(r.country) ? r.country : 'Other countries'] += r.active_platforms; });
          return o;
        });
        const el = document.getElementById('stack'); const W = Math.max(320, el.clientWidth), H = 300, m = {l: 44, r: 10, t: 10, b: 26};
        const x = d3.scaleLinear().domain(d3.extent(years)).range([m.l, W - m.r]);
        const st = d3.stack().keys(keys)(rows);
        const y = d3.scaleLinear().domain([0, d3.max(st[st.length - 1], (d) => d[1])]).nice().range([H - m.b, m.t]);
        const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('width', '100%').attr('role', 'img').attr('aria-label', 'Active OceanSITES platforms per year by country');
        svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickFormat(d3.format('d')).ticks(W < 500 ? 5 : 10)).call((g) => g.select('.domain').remove());
        svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5)).call((g) => g.select('.domain').remove())
          .call((g) => g.selectAll('.tick line').clone().attr('x2', W - m.l - m.r).attr('stroke', '#e3eef4'));
        svg.append('g').selectAll('path').data(st).join('path').attr('fill', (d, i) => PAL[i]).attr('fill-opacity', 0.9)
          .attr('d', d3.area().x((d) => x(d.data.year)).y0((d) => y(d[0])).y1((d) => y(d[1])).curve(d3.curveMonotoneX));
        svg.append('text').attr('x', m.l).attr('y', m.t + 4).attr('dy', '0.7em').attr('dx', 6).style('font-size', '12px').style('fill', '#5b6f7c').text('active platforms');
        const tip = tipper(el);
        const rule = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).attr('stroke', '#0b1e2b').attr('stroke-opacity', 0.3).style('display', 'none');
        svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', W - m.l - m.r).attr('height', H - m.t - m.b).attr('fill', 'transparent')
          .on('pointermove', (ev) => {
            const yr = Math.round(x.invert(d3.pointer(ev)[0])); const r = rows.find((o) => o.year === yr); if (!r) return;
            rule.style('display', null).attr('x1', x(yr)).attr('x2', x(yr));
            const sum = d3.sum(keys, (k) => r[k]);
            tip.show(ev, `<b>${yr}</b> · ${fmt(sum)} platforms<br>` + keys.filter((k) => r[k]).map((k) => `${esc(k)}: ${fmt(r[k])} (${Math.round((100 * r[k]) / sum)}%)`).join('<br>'));
          })
          .on('pointerleave', () => { rule.style('display', 'none'); tip.hide(); });
        document.getElementById('stack-leg').innerHTML = keys.map((k, i) => `<span><i style="background:${PAL[i]}"></i>${esc(k)}</span>`).join('');
      } else {
        document.getElementById('stack').innerHTML = '<p class="note">The yearly figures per country appear after the next daily update.</p>';
      }

      // ---- country profiles ----
      const sitesOf = (c) => S.filter((s) => (s.countries || '').split('; ').includes(c));
      const goals = new Map((G || []).map((g) => [g.site_id, g]));
      const heat = new Set(((AS && AS.by_site) || []).filter((r) => r.best_suite === 'heat' || r.best_suite === 'full').map((r) => r.site_id));
      const deep = new Set(((DP && DP.by_site) || []).map((r) => r.site_id));
      const sel = document.getElementById('csel');
      sel.innerHTML = C.map((c) => `<option>${esc(c.country)}</option>`).join('');
      sel.addEventListener('change', () => profile(sel.value));

      function profile(name) {
        const c = C.find((x) => x.country === name); const ss = sitesOf(name);
        const oldest = ss.filter((s) => s.first_year).sort((a, b) => (b.last_year - b.first_year) - (a.last_year - a.first_year))[0];
        document.getElementById('cdl').innerHTML = `
          <dt>Sites</dt><dd>${fmt(c.sites)}</dd><dt>Deployments</dt><dd>${fmt(c.platforms)} (${((100 * c.platforms) / total).toFixed(1)}% of the network)</dd>
          <dt>In water now</dt><dd>${c.in_water ?? '–'}</dd><dt>Planned</dt><dd>${c.planned ?? '–'}</dd>
          <dt>Years</dt><dd>${yrs(c)}</dd>
          ${oldest ? `<dt>Longest record</dt><dd>${esc(oldest.site)}, ${oldest.first_year}–${oldest.last_year}</dd>` : ''}`;
        const n = (f) => ss.filter(f).length;
        document.getElementById('cgoals').innerHTML = `
          <dt>Global Ocean Watch</dt><dd>${n((s) => { const g = goals.get(s.site_id); return g && (g.bgc.length || g.bio.length); })} multidisciplinary sites</dd>
          <dt>Transport arrays</dt><dd>${n((s) => { const g = goals.get(s.site_id); return g && g.transport; })} sites</dd>
          <dt>Air–sea fluxes</dt><dd>${n((s) => heat.has(s.site_id))} sites with heat-flux sensors</dd>
          <dt>Deep ocean</dt><dd>${n((s) => deep.has(s.site_id))} sites below 2000 m</dd>`;
        drawMap(ss);
      }

      function drawMap(ss) {
        const el = document.getElementById('cmap'); el.replaceChildren();
        const W = Math.max(300, el.clientWidth);
        const proj = d3.geoEquirectangular();
        const box = {type: 'Feature', geometry: {type: 'Polygon', coordinates: [[[-180, -78], [180, -78], [180, 84], [-180, 84], [-180, -78]]]}};
        proj.fitWidth(W, box);
        const [[, y0], [, y1]] = d3.geoPath(proj).bounds(box); const H = Math.round(y1 - y0);
        proj.translate([proj.translate()[0], proj.translate()[1] - y0]);
        const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('width', '100%').attr('role', 'img').attr('aria-label', 'Map of the sites of the selected country');
        svg.append('rect').attr('width', W).attr('height', H).attr('rx', 10).style('fill', '#d6e9f3');
        const line = d3.line();
        svg.append('g').selectAll('path').data(window.OSM_LAND || []).join('path')
          .attr('d', (f) => { const p = []; for (let i = 0; i < f.length; i += 2) p.push(proj([f[i], f[i + 1]])); return line(p) + 'Z'; }).style('fill', '#d9d2c3');
        const others = S.filter((s) => s.lat != null && !ss.includes(s));
        svg.append('g').selectAll('circle').data(others).join('circle').attr('cx', (d) => proj([d.lon, d.lat])[0]).attr('cy', (d) => proj([d.lon, d.lat])[1]).attr('r', 1.6).style('fill', '#9aa7ae').style('opacity', 0.5);
        const st = (s) => (s.operational ? 'w' : 'r');
        const COLS = {w: '#3ddc97', r: '#0a5a85'};
        const tip = tipper(el);
        svg.append('g').selectAll('circle').data(ss.filter((s) => s.lat != null).sort((a, b) => (st(a) === 'r') - (st(b) === 'r')).reverse())
          .join('circle').attr('cx', (d) => proj([d.lon, d.lat])[0]).attr('cy', (d) => proj([d.lon, d.lat])[1]).attr('r', 4.2)
          .style('fill', (d) => COLS[st(d)]).style('stroke', '#fff').style('stroke-width', 0.9)
          .on('pointermove', (ev, d) => tip.show(ev, `<b>${esc(d.site)}</b><br>${d.first_year}–${d.last_year} · ${fmt(d.platforms)} deployments<br>${esc(d.programmes)}`))
          .on('pointerleave', () => tip.hide())
          .on('click', (ev, d) => { location.href = `../sites/#site=${d.site_id}`; }).style('cursor', 'pointer');
      }
      const fromHash = decodeURIComponent((location.hash.match(/country=([^&]+)/) || [])[1] || '');
      const start = C.find((c) => c.country === fromHash) ? fromHash : C[0].country;
      sel.value = start; profile(start);
    });
})();
