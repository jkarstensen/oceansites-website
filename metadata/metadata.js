// OceanSITES metadata browser: reads api/index.json, api/sites.json and api/sites/<SITE>.json
(async () => {
  'use strict';
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  // the metadata live in their own repository: github.com/jkarstensen/oceansites-metadata
  const BASE = 'https://raw.githubusercontent.com/jkarstensen/oceansites-metadata/main/';
  const J = (u) => fetch(BASE + u).then((r) => r.json());
  const SRC = {'Project Office / PI': 's-po', 'data files': 's-files', 'OceanOPS export': 's-exp', 'OceanOPS': 's-oo'};
  const badge = (s) => (s ? `<span class="badge ${SRC[s] || 's-der'}">${esc(s)}</span>` : '');
  document.getElementById('base').textContent = BASE + 'api/';
  document.querySelectorAll('a[data-api]').forEach((a) => (a.href = BASE + 'api/' + a.dataset.api));
  const [idx, list] = await Promise.all([J('api/index.json'), J('api/sites.json')]);
  document.getElementById('k-s').textContent = idx.sites.toLocaleString('en');
  document.getElementById('k-d').textContent = idx.deployments.toLocaleString('en');
  document.getElementById('k-i').textContent = idx.instruments.toLocaleString('en');
  document.getElementById('k-u').textContent = idx.oceanops_updates.toLocaleString('en');
  const sites = list.sites.filter((s) => s.site !== 'unknown').sort((a, b) => a.site.localeCompare(b.site));
  const sel = document.getElementById('site'), q = document.getElementById('q');
  sel.innerHTML = sites.map((s) => `<option value="${esc(s.file)}">${esc(s.site)} (${s.deployments})</option>`).join('');
  const want = decodeURIComponent((location.hash.match(/site=([^&]+)/) || [])[1] || '');
  const start = sites.find((s) => s.site === want) || sites.find((s) => s.sources.length > 1) || sites[0];
  if (start) sel.value = start.file;
  let cur = null, open = null;

  async function load() {
    const s = sites.find((x) => x.file === sel.value);
    cur = await J('api/' + sel.value);
    history.replaceState(null, '', '#site=' + encodeURIComponent(s.site));
    document.getElementById('site-sum').innerHTML = `${s.deployments} deployments, ${s.first}–${s.last}. Sources: ${s.sources.map(badge).join(' ')}. ${s.issues} open issues, ${s.oceanops_updates} updates proposed to OceanOPS.`;
    open = null; render();
  }
  const ship = (x) => [x.cruise, x.ship ? x.ship + (x.ship_ices ? ` (${x.ship_ices})` : '') : x.ship_ices].filter(Boolean).join(' · ');
  function render() {
    const t = q.value.trim().toLowerCase();
    const rows = cur.deployments.filter((d) => !t || JSON.stringify([d.name, d.deployed, d.recovered, d.instruments]).toLowerCase().includes(t));
    document.getElementById('rows').innerHTML = rows.map((d, i) => `<tr class="dep${open === d.name ? ' sel' : ''}" data-n="${esc(d.name)}">
      <td>${esc(d.name)}</td><td>${esc(d.status || '')}</td><td>${esc(d.deployed.date || '')}</td><td>${esc(ship(d.deployed))}</td>
      <td>${esc(d.recovered.date || '')}</td><td>${esc(ship(d.recovered))}</td><td class="r">${d.instruments.length}</td>
      <td class="r${d.issues.length ? ' iss' : ''}">${d.issues.length}</td></tr>`).join('');
    detail();
  }
  function detail() {
    const el = document.getElementById('detail');
    const d = cur.deployments.find((x) => x.name === open);
    if (!d) { el.innerHTML = '<p class="note">Click a deployment for its full record, with the source of every field.</p>'; return; }
    const P = d.provenance || {};
    const f = (label, v, key) => (v === undefined || v === null || v === '' ? '' : `<dt>${label}</dt><dd>${esc(v)} ${badge(P[key])}</dd>`);
    const ins = d.instruments.map((i) => `<tr><td>${esc(i.model || '')}</td><td>${esc(i.l22 || '')}</td><td>${esc(i.serial || '–')}</td>
      <td class="r">${i.depth_m != null ? i.depth_m + ' m' : i.height_m != null ? '+' + i.height_m + ' m' : i.depth_range_m ? i.depth_range_m.join('–') + ' m' : esc(i.mount || '')}</td>
      <td>${esc((i.variables || []).filter(Boolean).join(', '))}</td></tr>`).join('');
    el.innerHTML = `<div class="detail"><h3 style="margin:0 0 10px">${esc(d.name)} <span class="sub">${esc(d.site)}${d.oceanops ? ' · OceanOPS ' + esc(d.oceanops.ref) : ''}</span></h3>
      <dl>${f('Status', d.status, 'status')}${f('Programme', d.programme, 'programme')}${f('PI', d.pi, 'pi')}${f('WMO', d.wmo, 'wmo')}
      ${f('Deployed', d.deployed.date, 'deployed.date')}${f('Position', d.deployed.lat != null ? `${(+d.deployed.lat).toFixed(3)}, ${(+d.deployed.lon).toFixed(3)}` : '', 'deployed.lat')}
      ${f('Deployment cruise', d.deployed.cruise, 'deployed.cruise')}${f('Deployment ship', d.deployed.ship, 'deployed.ship')}${f('Ship ICES code', d.deployed.ship_ices, 'deployed.ship_ices')}
      ${f('Recovered', d.recovered.date, 'recovered.date')}${f('Recovery cruise', d.recovered.cruise, 'recovered.cruise')}${f('Recovery ship', d.recovered.ship, 'recovered.ship')}${f('Ship ICES code', d.recovered.ship_ices, 'recovered.ship_ices')}
      ${f('End of data', d.data_end, 'data_end')}${f('Water depth (m)', d.water_depth_m, 'water_depth_m')}</dl>
      ${d.notes.length ? `<p><b>Notes:</b> ${d.notes.map(esc).join('; ')}</p>` : ''}
      ${d.issues.length ? `<p class="iss"><b>Open issues:</b> ${d.issues.map(esc).join('; ')}</p>` : ''}
      <h4 style="margin:14px 0 6px">Instruments (${d.instruments.length}) ${badge(P.instruments)}</h4>
      ${d.instruments.length ? `<div class="scroll"><table><thead><tr><th>Model</th><th>L22</th><th>Serial</th><th class="r">Depth</th><th>Variables</th></tr></thead><tbody>${ins}</tbody></table></div>` : '<p class="note">None registered.</p>'}
      ${d.links.length ? `<p class="note">Files: ${d.links.map((l) => `<a href="${esc(l)}">${esc(l.split('/').pop())}</a>`).join(', ')}</p>` : ''}</div>`;
  }
  document.getElementById('rows').addEventListener('click', (e) => {
    const tr = e.target.closest('tr.dep'); if (!tr) return; open = open === tr.dataset.n ? null : tr.dataset.n; render();
  });
  sel.addEventListener('change', load); q.addEventListener('input', render);
  if (start) load();
})();
