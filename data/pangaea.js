// "Data in PANGAEA": per-site list of PANGAEA datasets from data/pangaea.json
(async function () {
  const box = document.getElementById('pg-app');
  if (!box) return;
  let J;
  try { J = await (await fetch('pangaea.json')).json(); }
  catch (e) { box.textContent = 'The PANGAEA list could not be loaded.'; return; }
  const P = J.params, S = J.sites, D = J.ds;
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const doi = id => 'https://doi.pangaea.de/10.1594/PANGAEA.' + id;
  const yr = s => (s || '').slice(0, 4);
  const per = (a, b) => !a ? '–' : (yr(a) === yr(b) ? a.slice(0, 7) + (b && b.slice(0, 7) !== a.slice(0, 7) ? '…' + b.slice(5, 7) : '') : yr(a) + '–' + yr(b));
  const dep = (a, b) => a == null ? '–' : (a === b ? a + ' m' : a + '–' + b + ' m');

  document.getElementById('pg-n').textContent = D.length.toLocaleString('en');
  document.getElementById('pg-s').textContent = S.length;
  document.getElementById('pg-date').textContent = new Date(J.retrieved).toLocaleDateString('en-GB', {day:'numeric', month:'long', year:'numeric'});

  const sel = document.getElementById('pg-site'), q = document.getElementById('pg-q');
  sel.innerHTML = '<option value="-1">All sites (' + S.length + ')</option>' +
    S.map((s, i) => `<option value="${i}">${esc(s[0])} (${s[3]})</option>`).join('');

  // site summary table
  const st = document.getElementById('pg-sites');
  st.innerHTML = S.map((s, i) => `<tr data-i="${i}"><td><a href="#pangaea" data-i="${i}">${esc(s[0])}</a></td><td class="r">${s[3]}</td><td>${s[4]}${s[5] && s[5] !== s[4] ? '–' + s[5] : ''}</td><td>${dep(s[6], s[7])}</td><td class="pp">${s[8].map(k => esc(P[k])).join(' · ')}</td></tr>`).join('');
  st.addEventListener('click', e => {
    const a = e.target.closest('[data-i]'); if (!a) return; e.preventDefault();
    sel.value = a.dataset.i; render();
    document.getElementById('pg-list').scrollIntoView({behavior: 'smooth', block: 'start'});
  });

  const tb = document.getElementById('pg-rows'), info = document.getElementById('pg-info');
  let cur = [];
  function render() {
    const si = +sel.value, t = q.value.trim().toLowerCase();
    cur = D.filter(d => (si < 0 || d[1] === si) &&
      (!t || (d[2] + ' ' + d[3] + ' ' + S[d[1]][0] + ' ' + d[10].map(k => P[k]).join(' ')).toLowerCase().includes(t)));
    const show = cur.slice(0, 300);
    tb.innerHTML = show.map(d => {
      const pars = d[10].map(k => P[k]);
      const pv = pars.slice(0, 6).map(esc).join(' · ') + (pars.length > 6 ? ` <span class="more" title="${esc(pars.join(' · '))}">+${pars.length - 6}</span>` : '');
      return `<tr><td>${esc(S[d[1]][0])}</td><td><a href="${doi(d[0])}">${esc(d[2])}</a><div class="au">${esc(d[3])}${d[4] ? ' (' + d[4] + ')' : ''}</div></td><td>${per(d[5], d[6])}</td><td>${dep(d[7], d[8])}</td><td class="pp">${pv}</td><td class="dl"><a href="${doi(d[0])}?format=textfile" title="Tab-separated text">TXT</a></td></tr>`;
    }).join('');
    info.textContent = cur.length.toLocaleString('en') + ' datasets' + (cur.length > 300 ? ' (first 300 shown; narrow the search to see the rest)' : '');
    const ids = cur.map(d => d[0]);
    document.getElementById('pg-py').textContent =
`# pip install pangaeapy
from pangaeapy import PanDataSet
ids = [${ids.slice(0, 8).join(', ')}${ids.length > 8 ? ', ...' : ''}]   # ${ids.length} datasets, full list in the CSV
frames = {i: PanDataSet(i).data for i in ids}   # pandas DataFrames`;
  }
  sel.addEventListener('change', render);
  q.addEventListener('input', render);
  render();

  document.getElementById('pg-csv').addEventListener('click', () => {
    const rows = [['site', 'doi', 'title', 'authors', 'year', 'start', 'end', 'depth_min_m', 'depth_max_m', 'data_points', 'parameters', 'license', 'textfile_url']];
    for (const d of cur) rows.push([S[d[1]][0], '10.1594/PANGAEA.' + d[0], d[2], d[3], d[4], d[5], d[6], d[7], d[8], d[9], d[10].map(k => P[k]).join('; '), d[11], doi(d[0]) + '?format=textfile']);
    const csv = rows.map(r => r.map(v => { v = String(v ?? ''); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], {type: 'text/csv'}));
    const si = +sel.value; a.download = 'oceansites_pangaea_' + (si < 0 ? 'all' : S[si][0].replace(/\W+/g, '_')) + '.csv';
    a.click();
  });
})();
