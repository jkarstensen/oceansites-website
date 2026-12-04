// From instruments to Essential Ocean Variables: an interactive three-column flow diagram (Sankey style).
// Measurement → EOV mapping: OceanSITES EOV mapping table (EOV_mapping_short.xlsx).
// Instrument → measurement: typical instrument classes on OceanSITES moorings; counts from OceanOPS sensor models.
(() => {
  'use strict';
  const LOC = {Subsurface: '#0a5a85', Surface: '#18a6a0', Seafloor: '#7a6a55'};
  const CAT = {phys: '#1f3f8f', bgc: '#e8892b'};

  // ---- EOVs (GOOS), with ECV status ----
  const EOV = [
    ['Sea Surface Temperature', 'phys', true], ['Subsurface Temperature', 'phys', true],
    ['Sea Surface Salinity', 'phys', true], ['Subsurface Salinity', 'phys', true],
    ['Subsurface Currents', 'phys', true], ['Sea Surface Height', 'phys', true],
    ['Ocean Bottom Pressure', 'phys', false], ['Ocean Surface Stress', 'phys', true],
    ['Ocean Surface Heat Flux', 'phys', true], ['Sea Ice', 'phys', true],
    ['Oxygen', 'bgc', true], ['Nutrients', 'bgc', true],
  ];

  // ---- measured quantity (location) → EOV, from the mapping table ----
  const MAP = [
    ['Subsurface', 'Pressure', 'Subsurface Temperature'], ['Subsurface', 'Temperature', 'Subsurface Temperature'],
    ['Surface', 'Temperature', 'Sea Surface Temperature'],
    ['Surface', 'Vector Current', 'Ocean Surface Stress'], ['Surface', 'Vector Wind', 'Ocean Surface Stress'],
    ['Subsurface', 'Pressure', 'Subsurface Salinity'], ['Subsurface', 'Salinity', 'Subsurface Salinity'], ['Subsurface', 'Temperature', 'Subsurface Salinity'],
    ['Surface', 'Temperature', 'Sea Surface Salinity'], ['Surface', 'Salinity', 'Sea Surface Salinity'],
    ['Surface', 'Temperature', 'Sea Ice'], ['Surface', 'Lead Fraction', 'Sea Ice'], ['Surface', 'Polynya Distribution', 'Sea Ice'],
    ['Surface', 'Ocean Waves', 'Sea Ice'], ['Surface', 'Vector Wind', 'Sea Ice'], ['Surface', 'Snowfall', 'Sea Ice'],
    ['Subsurface', 'Pressure', 'Sea Surface Height'], ['Subsurface', 'Temperature', 'Sea Surface Height'], ['Seafloor', 'Travel Time', 'Sea Surface Height'],
    ['Surface', 'Sea Level', 'Sea Surface Height'], ['Surface', 'Barometric Pressure', 'Sea Surface Height'], ['Surface', 'Ocean Waves', 'Sea Surface Height'],
    ['Surface', 'Vector Wind', 'Sea Surface Height'],
    ['Subsurface', 'Pressure', 'Subsurface Currents'], ['Subsurface', 'Salinity', 'Subsurface Currents'], ['Subsurface', 'Temperature', 'Subsurface Currents'],
    ['Subsurface', 'Vector Current', 'Subsurface Currents'],
    ['Seafloor', 'Bottom Pressure', 'Ocean Bottom Pressure'],
    ['Surface', 'Temperature', 'Ocean Surface Heat Flux'], ['Surface', 'Air Temperature', 'Ocean Surface Heat Flux'], ['Surface', 'Humidity', 'Ocean Surface Heat Flux'],
    ['Surface', 'Sea State', 'Ocean Surface Heat Flux'], ['Surface', 'Vector Current', 'Ocean Surface Heat Flux'], ['Surface', 'Longwave Radiation', 'Ocean Surface Heat Flux'],
    ['Surface', 'Precipitation', 'Ocean Surface Heat Flux'], ['Surface', 'Shortwave Radiation', 'Ocean Surface Heat Flux'],
    ['Subsurface', 'Pressure', 'Oxygen'], ['Subsurface', 'Dissolved Oxygen', 'Oxygen'], ['Subsurface', 'Temperature', 'Oxygen'],
    ['Subsurface', 'Pressure', 'Nutrients'], ['Subsurface', 'Total Nitrate', 'Nutrients'], ['Subsurface', 'Temperature', 'Nutrients'], ['Subsurface', 'Salinity', 'Nutrients'],
    // direct (eddy-covariance) route, alternative to the bulk formulae
    ['Surface', 'Turbulent Fluxes', 'Ocean Surface Stress'], ['Surface', 'Turbulent Fluxes', 'Ocean Surface Heat Flux'],
  ];

  // ---- how the uncertainty of each measured quantity is tied to a reference ----
  const REF = {
    'Temperature': 'Laboratory calibration against standard platinum resistance thermometers in a temperature bath, traceable to the International Temperature Scale (ITS-90).',
    'Salinity': 'Conductivity calibrated against IAPSO Standard Seawater; salinity on the Practical Salinity Scale (PSS-78) or as Absolute Salinity (TEOS-10).',
    'Pressure': 'Calibration with a deadweight tester traceable to national pressure standards; drift checked before and after deployment.',
    'Dissolved Oxygen': 'Calibration and in situ checks against Winkler titrations of water samples.',
    'Total Nitrate': 'Checks against laboratory analyses of water samples, which use certified reference materials for nutrients in seawater.',
    'Vector Current': 'Compass calibration and sound-speed correction; checks by comparison with other current meters. There is no primary reference standard.',
    'Vector Wind': 'Wind-tunnel calibration of the anemometer, with compass and tilt corrections on the buoy.',
    'Turbulent Fluxes': 'Direct covariance from fast sonic anemometers and hygrometers, with corrections for buoy motion; used to tune the bulk formulae and drag coefficients.',
    'Air Temperature': 'Laboratory calibration against reference thermometers; radiation shield and ventilation errors assessed separately.',
    'Humidity': 'Calibration against a reference dew-point hygrometer or saturated-salt standards.',
    'Barometric Pressure': 'Calibration against transfer standards traceable to national pressure standards.',
    'Precipitation': 'Volumetric calibration of the rain gauge; wind-induced undercatch assessed separately.',
    'Shortwave Radiation': 'Pyranometer calibration traceable to the World Radiometric Reference (WRR) at PMOD/WRC, Davos.',
    'Longwave Radiation': 'Pyrgeometer calibration traceable to the World Infrared Standard Group (WISG) at PMOD/WRC, Davos.',
    'Sea Level': 'Tide-gauge datum control by levelling and GNSS.',
    'Bottom Pressure': 'Quartz pressure sensors; drift removed with independent sea-level or repeat measurements.',
    'Travel Time': 'Converted with hydrographic (CTD) data from the site.',
    'Ocean Waves': 'Calibration of the motion sensor; comparison with reference wave buoys.',
    'Sea State': 'Calibration of the motion sensor; comparison with reference wave buoys.',
  };

  // ---- instrument classes → measured quantities (location|quantity), with OceanOPS model patterns ----
  const INST = [
    ['CTD logger', 'e.g. SBE37 MicroCAT, SBE16 SeaCAT', /SBE37(?!.*ODO)|SBE16|MICROCAT|SEACAT|SBE19/i,
      ['Subsurface|Temperature', 'Subsurface|Salinity', 'Subsurface|Pressure', 'Surface|Temperature', 'Surface|Salinity']],
    ['Temperature logger', 'e.g. SBE39, SBE56, Star-Oddi, RBR', /SBE39|SBE56|STARMON|MINILOG|TDR|_TR2|RBR|TP_LOGGER/i,
      ['Subsurface|Temperature', 'Subsurface|Pressure', 'Surface|Temperature']],
    ['Oxygen optode', 'e.g. Aanderaa optode, SBE63, SBE37-ODO', /ODO|OPTODE|SBE63|DO_LOGGER/i,
      ['Subsurface|Dissolved Oxygen', 'Subsurface|Temperature']],
    ['Nitrate sensor', 'e.g. SUNA, ISUS', /SUNA|ISUS|NITRATE/i, ['Subsurface|Total Nitrate']],
    ['ADCP', 'e.g. Teledyne RDI, Nortek', /ADCP|RDI|SENTINEL|WORKHORSE|LONGRANGER|SIGNATURE/i,
      ['Subsurface|Vector Current', 'Surface|Vector Current', 'Subsurface|Pressure', 'Subsurface|Temperature']],
    ['Current meter', 'e.g. Aanderaa RCM, SeaGuard, VMCM, Aquadopp', /RCM|SEAGUARD|VMCM|VACM|AQUADOPP|ARGONAUT|NOBSKA|FSI/i,
      ['Subsurface|Vector Current', 'Surface|Vector Current', 'Subsurface|Temperature', 'Subsurface|Pressure']],
    ['Surface thermistor', 'e.g. YSI', /YSI|THERMISTOR/i, ['Surface|Temperature']],
    ['Anemometer', 'e.g. RM Young 05103, Gill', /05103|05106|YOUNG_8|GILL|LAMBRECHT|WINDSONIC|WM30/i, ['Surface|Vector Wind']],
    ['Eddy-covariance system', 'sonic anemometer and fast hygrometer', /IRGASON|CSAT|LICOR|LI-7/i, ['Surface|Turbulent Fluxes']],
    ['Air temperature & humidity', 'e.g. Rotronic MP101A, Vaisala HMP', /ROTRONIC|HMP|MP10/i, ['Surface|Air Temperature', 'Surface|Humidity']],
    ['Barometer', 'e.g. Paroscientific MET', /PAROSCIENTIFIC_MET|BAROM|PTB/i, ['Surface|Barometric Pressure']],
    ['Rain gauge', 'e.g. RM Young 50203', /50203|RAIN/i, ['Surface|Precipitation']],
    ['Pyranometer', 'e.g. Eppley PSP, Kipp & Zonen CMP', /PSP|CMP\d|SPN|PYRANOM/i, ['Surface|Shortwave Radiation']],
    ['Pyrgeometer', 'e.g. Eppley PIR, Kipp & Zonen CGR', /PIR\b|_PIR|CGR\d|PYRGEOM/i, ['Surface|Longwave Radiation']],
    ['Wave sensor', 'motion package or wave buoy', /WAVE|TRIAXYS|DATAWELL/i, ['Surface|Ocean Waves', 'Surface|Sea State']],
    ['Ice-profiling sonar', 'upward-looking sonar', /ULS|IPS\d/i, ['Surface|Lead Fraction', 'Surface|Polynya Distribution']],
    ['Snow depth sensor', 'acoustic, on ice buoys', /SNOW/i, ['Surface|Snowfall']],
    ['Tide gauge', 'sea-level station', /TIDE/i, ['Surface|Sea Level']],
    ['Bottom pressure / PIES', 'pressure recorder, inverted echo sounder', /PIES|BPR|IES\b/i, ['Seafloor|Bottom Pressure', 'Seafloor|Travel Time']],
  ];

  const ROUTE = {
    'Ocean Surface Stress': 'Two routes: directly from turbulent (eddy-covariance) fluxes, or from wind and surface current with a chosen drag coefficient in a bulk formula.',
    'Ocean Surface Heat Flux': 'Usually from bulk formulae (for example the COARE algorithm) that combine the surface meteorology with sea surface temperature and current; the radiative terms are measured directly. Eddy-covariance fluxes are the direct alternative for the turbulent terms.',
    'Sea Surface Height': 'Several routes: steric height from temperature, salinity and pressure profiles, inverted echo sounder travel times, or sea-level gauges corrected for air pressure, waves and wind.',
  };
  const root = document.getElementById('eov-flow'); if (!root) return;
  const panel = document.getElementById('eov-info');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

  // ---- graph ----
  const nodes = new Map(); const links = [];
  const add = (id, o) => { if (!nodes.has(id)) nodes.set(id, {id, ins: [], outs: [], ...o}); return nodes.get(id); };
  EOV.forEach(([n, c, ecv], i) => add('E|' + n, {col: 2, name: n, cat: c, ecv, order: i}));
  MAP.forEach(([loc, q, e]) => {
    const m = add('M|' + loc + '|' + q, {col: 1, name: q, loc});
    const t = nodes.get('E|' + e); const l = {s: m, t}; links.push(l); m.outs.push(l); t.ins.push(l);
  });
  INST.forEach(([n, ex, re, ms]) => {
    const i = add('I|' + n, {col: 0, name: n, ex, re, count: 0});
    ms.forEach((k) => { const m = nodes.get('M|' + k); if (!m) return; const l = {s: i, t: m}; links.push(l); i.outs.push(l); m.ins.push(l); });
  });
  const cols = [0, 1, 2].map((c) => [...nodes.values()].filter((n) => n.col === c));

  // order: EOVs fixed; measurements and instruments by barycentre of their neighbours
  cols[2].forEach((n, i) => (n.y = i));
  const bary = (n, side) => { const ls = side === 'out' ? n.outs : n.ins; return ls.length ? d3.mean(ls, (l) => (side === 'out' ? l.t.y : l.s.y)) : 0; };
  for (let it = 0; it < 4; it++) {
    cols[1].forEach((n) => (n.b = bary(n, 'out') * 0.8 + (n.ins.length ? bary(n, 'in') * 0.2 : bary(n, 'out') * 0.2)));
    cols[1].sort((a, b) => a.b - b.b || a.name.localeCompare(b.name)).forEach((n, i) => (n.y = i));
    cols[0].forEach((n) => (n.b = bary(n, 'out'))); cols[0].sort((a, b) => a.b - b.b).forEach((n, i) => (n.y = i));
  }

  let selected = null;
  function draw() {
    root.replaceChildren();
    const W = Math.max(640, root.clientWidth), narrow = W < 860;
    const unit = 9, gap = 10;
    const colH = cols.map((c) => d3.sum(c, (n) => Math.max(n.ins.length, n.outs.length, 1) * unit + gap));
    const H = Math.max(...colH) + 44;
    const nodeW = 10, labW = narrow ? 150 : 190;
    const xs = [labW, W * 0.47 - nodeW / 2, W - labW - nodeW];
    cols.forEach((c, ci) => {
      const extra = (H - 44 - colH[ci]) / Math.max(1, c.length);
      let y = 34;
      c.forEach((n) => { n.h = Math.max(n.ins.length, n.outs.length, 1) * unit; n.x = xs[ci]; n.y0 = y; y += n.h + gap + extra; });
    });
    // link slots
    nodes.forEach((n) => {
      n.outs.sort((a, b) => a.t.y0 - b.t.y0).forEach((l, i) => (l.sy = n.y0 + (i + 0.5) * (n.h / n.outs.length)));
      n.ins.sort((a, b) => a.s.y0 - b.s.y0).forEach((l, i) => (l.ty = n.y0 + (i + 0.5) * (n.h / n.ins.length)));
    });
    const svg = d3.select(root).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('width', '100%').attr('role', 'img')
      .attr('aria-label', 'Flow from instruments to measured quantities to Essential Ocean Variables');
    const lk = svg.append('g').attr('fill', 'none').selectAll('path').data(links).join('path')
      .attr('d', (l) => { const x0 = l.s.x + nodeW, x1 = l.t.x, xm = (x0 + x1) / 2; return `M${x0},${l.sy}C${xm},${l.sy} ${xm},${l.ty} ${x1},${l.ty}`; })
      .attr('stroke', (l) => (l.t.col === 2 ? CAT[l.t.cat] : LOC[l.t.loc])).attr('stroke-width', unit * 0.75).attr('stroke-opacity', 0.22);
    const ng = svg.append('g').selectAll('g').data([...nodes.values()]).join('g').style('cursor', 'pointer')
      .on('mouseenter', (ev, n) => { if (!selected) highlight(n); })
      .on('mouseleave', () => { if (!selected) highlight(null); })
      .on('click', (ev, n) => { selected = selected === n ? null : n; highlight(selected); info(selected); });
    ng.append('rect').attr('x', (n) => n.x).attr('y', (n) => n.y0).attr('width', nodeW).attr('height', (n) => n.h).attr('rx', 2)
      .attr('fill', (n) => (n.col === 2 ? CAT[n.cat] : n.col === 1 ? LOC[n.loc] : '#5b6f7c'))
      .attr('stroke', (n) => (n.col === 2 && n.ecv ? '#e5604f' : 'none')).attr('stroke-width', 2).attr('stroke-dasharray', '3 2');
    ng.append('text').attr('x', (n) => (n.col === 0 ? n.x - 8 : n.x + nodeW + 8)).attr('y', (n) => n.y0 + n.h / 2).attr('dy', '0.35em')
      .attr('text-anchor', (n) => (n.col === 0 ? 'end' : 'start'))
      .style('font', (n) => `${n.col === 2 ? 600 : 400} ${narrow ? 11 : 12.5}px Inter, system-ui, sans-serif`).style('fill', '#0b1e2b')
      .text((n) => (n.col === 1 && n.loc !== 'Subsurface' ? `${n.name} · ${n.loc.toLowerCase()}` : n.name));
    ng.append('title').text((n) => (n.col === 0 ? `${n.name} (${n.ex})` : n.name));
    const heads = ['Instruments', 'Measured quantities', 'EOVs and ECVs'];
    svg.append('g').selectAll('text').data(heads).join('text').attr('x', (d, i) => (i === 0 ? xs[0] + nodeW : i === 1 ? xs[1] : xs[2]))
      .attr('y', 14).attr('text-anchor', (d, i) => (i === 0 ? 'end' : i === 1 ? 'start' : 'start'))
      .style('font', '600 11px ui-monospace, Menlo, monospace').style('letter-spacing', '.06em').style('fill', '#5b6f7c').text((d) => d.toUpperCase());
    function highlight(n) {
      if (!n) { lk.attr('stroke-opacity', 0.22); ng.style('opacity', 1); return; }
      const on = new Set([n]), onL = new Set();
      const up = (x) => x.ins.forEach((l) => { onL.add(l); if (!on.has(l.s)) { on.add(l.s); up(l.s); } });
      const down = (x) => x.outs.forEach((l) => { onL.add(l); if (!on.has(l.t)) { on.add(l.t); down(l.t); } });
      up(n); down(n);
      lk.attr('stroke-opacity', (l) => (onL.has(l) ? 0.6 : 0.05)); ng.style('opacity', (x) => (on.has(x) ? 1 : 0.25));
    }
    highlight(selected);
  }

  function info(n) {
    if (!n) { panel.innerHTML = '<p class="sub" style="margin:0">Click an instrument, a measured quantity or an EOV to follow its connections and see how its uncertainty is tied to a reference.</p>'; return; }
    const obps = (q) => `https://repository.oceanbestpractices.org/search?spc.page=1&query=${encodeURIComponent(q)}`;
    if (n.col === 2) {
      const ms = n.ins.map((l) => l.s);
      panel.innerHTML = `<h3>${esc(n.name)}</h3><p class="tag">${n.cat === 'phys' ? 'Physical EOV' : 'Biogeochemical EOV'}${n.ecv ? ' · also an Essential Climate Variable (ECV)' : ''}</p>
        ${ROUTE[n.name] ? `<p>${esc(ROUTE[n.name])}</p>` : ''}<p>Derived from ${ms.length} measured quantities:</p><ul>${ms.map((m) => `<li>${esc(m.name)} <span class="loc">${esc(m.loc.toLowerCase())}</span></li>`).join('')}</ul>
        <p>Each brings its own uncertainty; the uncertainty of the EOV combines them, following documented procedures (SOPs, best practices). <a href="${obps(n.name + ' mooring')}">Search the Ocean Best Practices System →</a></p>`;
    } else if (n.col === 1) {
      const ref = REF[n.name] || 'No common reference standard yet; uncertainties come from intercomparisons.';
      panel.innerHTML = `<h3>${esc(n.name)} <span class="loc">${esc(n.loc.toLowerCase())}</span></h3>
        <p><b>Measured by:</b> ${n.ins.map((l) => esc(l.s.name)).join(', ') || '–'}</p>
        <p><b>Used for:</b> ${n.outs.map((l) => esc(l.t.name)).join(', ')}</p>
        <p><b>Traceability:</b> ${esc(ref)}</p>
        <p><a href="${obps(n.name)}">SOPs and best practices for ${esc(n.name.toLowerCase())} in the Ocean Best Practices System →</a></p>`;
    } else {
      const ms = n.outs.map((l) => l.t); const eovs = [...new Set(ms.flatMap((m) => m.outs.map((l) => l.t.name)))];
      panel.innerHTML = `<h3>${esc(n.name)}</h3><p class="tag">${esc(n.ex)}</p>
        <p><b>Measures:</b> ${ms.map((m) => `${esc(m.name)} <span class="loc">${esc(m.loc.toLowerCase())}</span>`).join(', ')}</p>
        <p><b>Contributes to:</b> ${eovs.map(esc).join(', ')}</p>
        <p>Each measured quantity has its own SOP and calibration, so one instrument feeds several uncertainty budgets.</p>
        ${n.count ? `<p class="tag">${n.count.toLocaleString('en')} matching sensors registered on OceanSITES moorings in OceanOPS.</p>` : ''}`;
    }
  }

  // counts of registered sensors per instrument class (OceanOPS)
  d3.json('../sites/data/site_variables_sensors.json').then((rows) => {
    const byModel = d3.rollup(rows.filter((r) => r.sensor_model !== 'unknown model'), (v) => d3.max(v, (r) => r.instruments) && d3.sum(d3.rollup(v, (w) => d3.max(w, (r) => r.instruments), (r) => r.site_id).values()), (r) => r.sensor_model);
    cols[0].forEach((n) => { n.count = 0; byModel.forEach((c, m) => { if (n.re.test(m)) n.count += c; }); });
  }).catch(() => {});

  draw(); info(null);
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(draw, 150); });
})();
