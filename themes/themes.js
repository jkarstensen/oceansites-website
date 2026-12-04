/* Figures for the Global design goals page */
(function () {
  const fmt = d3.format(",");
  const LAND = window.OSM_LAND || [];

  function worldMap(el, { lonMin = -180, lonMax = 180, latMin = -78, latMax = 84 } = {}) {
    el.replaceChildren();
    const W = Math.max(300, el.clientWidth);
    const proj = d3.geoEquirectangular();
    const box = { type: "Feature", geometry: { type: "Polygon", coordinates: [[[lonMin, latMin], [lonMax, latMin], [lonMax, latMax], [lonMin, latMax], [lonMin, latMin]]] } };
    proj.fitWidth(W, box);
    const [[, y0], [, y1]] = d3.geoPath(proj).bounds(box);
    const H = Math.round(y1 - y0);
    proj.translate([proj.translate()[0], proj.translate()[1] - y0]);
    const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("width", "100%").attr("role", "img");
    svg.append("rect").attr("width", W).attr("height", H).attr("rx", 10).style("fill", "#d6e9f3");
    const clip = "c" + Math.random().toString(36).slice(2);
    svg.append("clipPath").attr("id", clip).append("rect").attr("width", W).attr("height", H).attr("rx", 10);
    const g = svg.append("g").attr("clip-path", `url(#${clip})`);
    const line = d3.line();
    g.append("g").selectAll("path").data(LAND).join("path")
      .attr("d", (f) => { const p = []; for (let i = 0; i < f.length; i += 2) p.push(proj([f[i], f[i + 1]])); return line(p) + "Z"; })
      .style("fill", "#d9d2c3");
    return { svg, g, proj, W, H };
  }

  function tipper(el) {
    const t = d3.select(el).append("div").attr("class", "tip").style("display", "none");
    return {
      show(ev, html) { const [x, y] = d3.pointer(ev, el); t.style("display", null).html(html).style("left", Math.min(x + 12, el.clientWidth - 180) + "px").style("top", y - 10 + "px"); },
      hide() { t.style("display", "none"); },
    };
  }

  /* ---- 02 Global Ocean Watch: sites by record length ---- */
  let sites = [];
  const col = (n) => (n >= 20 ? "#00527A" : n >= 10 ? "#18a6a0" : "#9fcbe0");
  let GOALS = null, gowView = "disc";
  const DCOL = { phys: "#9fcbe0", bgc: "#18a6a0", bio: "#c2410c" };
  function drawGOW() {
    const el = document.getElementById("map-gow"); if (!el) return;
    const { g, proj } = worldMap(el);
    const tip = tipper(el);
    const leg = document.getElementById("gow-leg"), cap = document.getElementById("gow-cap");
    if (gowView === "disc" && GOALS) {
      const lvl = (d) => (d.bio.length ? "bio" : d.bgc.length ? "bgc" : "phys");
      const pts = GOALS.filter((d) => d.lat != null && d.lon != null).map((d) => ({ ...d, l: lvl(d) }))
        .sort((a, b) => ["phys", "bgc", "bio"].indexOf(a.l) - ["phys", "bgc", "bio"].indexOf(b.l));
      const n = (k) => pts.filter((d) => d.l === k).length;
      g.append("g").selectAll("circle").data(pts).join("circle")
        .attr("cx", (d) => proj([d.lon, d.lat])[0]).attr("cy", (d) => proj([d.lon, d.lat])[1])
        .attr("r", (d) => (d.l === "phys" ? 2.6 : 4.2))
        .style("fill", (d) => DCOL[d.l]).style("stroke", (d) => (d.current ? "#05243a" : "#fff")).style("stroke-width", (d) => (d.current ? 1.1 : 0.6))
        .on("pointermove", (ev, d) => tip.show(ev, `<b>${d.site}</b> · ${d.first_year}–${d.last_year}${d.bgc.length ? `<br>Biogeochemistry: ${d.bgc.join(", ")}` : ""}${d.bio.length ? `<br>Biology: ${d.bio.join(", ")}` : ""}${!d.bgc.length && !d.bio.length ? "<br>Physical and meteorological sensors" : ""}`))
        .on("pointerleave", () => tip.hide());
      leg.innerHTML = `<span><i style="background:${DCOL.phys}"></i>physics only (${n("phys")})</span><span><i style="background:${DCOL.bgc}"></i>with biogeochemistry (${n("bgc")})</span><span><i style="background:${DCOL.bio}"></i>with biology or acoustics (${n("bio")})</span><span><i style="background:#fff;border:1.5px solid #05243a"></i>platform in water or planned</span>`;
      cap.textContent = "OceanSITES sites by the disciplines of the sensors registered in OceanOPS. Biogeochemistry: oxygen, carbon, nutrients, optics, particle flux. Biology: plankton samplers, cameras, passive acoustics. Many sites take samples that are not registered as sensors, so the multidisciplinary sites are undercounted.";
      return;
    }
    const pts = sites.filter((s) => s.lat != null && s.lon != null && s.first_year)
      .map((s) => ({ ...s, n: (s.last_year || s.first_year) - s.first_year + 1 }))
      .sort((a, b) => a.n - b.n);
    g.append("g").selectAll("circle").data(pts).join("circle")
      .attr("cx", (d) => proj([d.lon, d.lat])[0]).attr("cy", (d) => proj([d.lon, d.lat])[1])
      .attr("r", (d) => (d.n >= 20 ? 4.2 : d.n >= 10 ? 3.4 : 2.6))
      .style("fill", (d) => col(d.n)).style("stroke", "#fff").style("stroke-width", 0.6)
      .on("pointermove", (ev, d) => tip.show(ev, `<b>${d.site}</b><br>${d.first_year}–${d.last_year} · ${d.n} years<br>${d.countries || ""}`))
      .on("pointerleave", () => tip.hide());
    leg.innerHTML = '<span><i style="background:#9fcbe0"></i>under 10 years</span><span><i style="background:#18a6a0"></i>10–20 years</span><span><i style="background:#00527A"></i>20 years or more</span>';
    cap.textContent = "OceanSITES sites by length of record (first to last year with a registered platform). Source: OceanOPS platform metadata, updated daily.";
  }
  document.querySelectorAll("#ocean-watch .seg button").forEach((b) => b.addEventListener("click", () => {
    gowView = b.dataset.v; document.querySelectorAll("#ocean-watch .seg button").forEach((x) => x.classList.toggle("on", x === b)); drawGOW();
  }));

  /* ---- 03 Transport arrays ---- */
  const ARR = [
    { n: "SAMBA 34.5°S", kind: 0, line: [[-51, -34.5], [18, -34.5]], lab: [-50, -38] },
    { n: "11°S", kind: 0, line: [[-36, -11], [13, -11]], lab: [-34, -14.5] },
    { n: "MOVE 16°N", kind: 0, line: [[-61, 16], [-51, 16]], lab: [-49, 13.5] },
    { n: "RAPID 26.5°N", kind: 0, line: [[-80, 26.5], [-14, 26.5]], lab: [-11, 25.5] },
    { n: "NOAC 47°N", kind: 0, line: [[-50, 47], [-38, 47]], lab: [-36, 46] },
    { n: "OSNAP", kind: 0, line: [[-56, 52.5], [-48, 60.5], [-44, 60], [-30, 58], [-6, 57]], lab: [-28, 54.5] },
    { n: "Greenland–Scotland Ridge", kind: 0, line: [[-30, 67], [-14, 65], [-7, 62], [-4, 59]], lab: [-1, 64] },
    { n: "East Australian Current", kind: 1, line: [[153.6, -27.3], [155.4, -27.3]], lab: [96, -45], pt: true },
    { n: "Canek · Yucatan Channel", kind: 1, line: [[-86.8, 21.6], [-85, 21.9]], lab: [-132, 3], pt: true },
  ];
  const TCOL = { overturning: "#0a5a85", strait: "#c27c0e", boundary: "#18a6a0", transport: "#8fa3ad" };
  const TNAME = { overturning: "overturning array", strait: "strait or passage", boundary: "boundary current", transport: "transport site" };
  function drawTMA() {
    const el = document.getElementById("map-tma"); if (!el) return;
    const { g, proj, W } = worldMap(el, { lonMin: -180, lonMax: 180, latMin: -62, latMax: 82 });
    const tip = tipper(el);
    const ln = d3.line();
    ARR.forEach((a) => {
      g.append("path").attr("d", ln(a.line.map((p) => proj(p)))).style("fill", "none").style("stroke", "#0a5a85").style("stroke-opacity", 0.28).style("stroke-width", 6).style("stroke-linecap", "round");
      const [lx, ly] = proj(a.lab);
      g.append("text").attr("x", lx).attr("y", ly).text(a.n)
        .style("font", `500 ${W < 520 ? 8.5 : 9.5}px Inter, sans-serif`).style("fill", "#33505f")
        .style("paint-order", "stroke").style("stroke", "#d6e9f3").style("stroke-width", 3);
    });
    if (!GOALS) return;
    const pts = GOALS.filter((d) => d.transport && d.lat != null && d.lon != null);
    const order = ["transport", "boundary", "strait", "overturning"];
    pts.sort((a, b) => order.indexOf(a.transport) - order.indexOf(b.transport));
    g.append("g").selectAll("circle").data(pts).join("circle")
      .attr("cx", (d) => proj([d.lon, d.lat])[0]).attr("cy", (d) => proj([d.lon, d.lat])[1]).attr("r", W < 520 ? 3 : 3.6)
      .style("fill", (d) => TCOL[d.transport]).style("stroke", (d) => (d.current ? "#05243a" : "#fff")).style("stroke-width", (d) => (d.current ? 1.2 : 0.7))
      .on("pointermove", (ev, d) => tip.show(ev, `<b>${d.site}</b> · ${TNAME[d.transport]}<br>${d.first_year}–${d.last_year} · ${d.platforms} deployments<br>${d.networks.filter((n) => !/^(DBCP|MBN|EOOS|ATLANTOS)$/.test(n)).slice(0, 4).join(", ")}`))
      .on("pointerleave", () => tip.hide());
    const c = (k) => pts.filter((d) => d.transport === k).length;
    document.getElementById("tma-cap").textContent = `${pts.length} OceanSITES sites tagged as transport moorings in OceanOPS: ${c("overturning")} in overturning arrays, ${c("strait")} in straits and passages, ${c("boundary")} in boundary-current arrays and ${c("transport")} other transport sites. Shaded lines show the arrays named on this page. Hover for names.`;
  }

  /* ---- 04 Air–sea: typical error bars (Cronin et al. 2019, Table 2; after Colbo & Weller 2009) ---- */
  function drawBars() {
    const g = d3.select("#bars4"); if (g.empty()) return;
    const data = [["Net heat flux", 10], ["Latent heat", 7], ["Shortwave", 5], ["Longwave", 3.9], ["Sensible heat", 2]];
    const x0 = 130, x1 = 470, y0 = 300, bh = 18, gap = 7;
    const x = d3.scaleLinear([0, 12], [x0, x1]);
    data.forEach(([k, v], i) => {
      const y = y0 + i * (bh + gap);
      g.append("text").attr("x", x0 - 8).attr("y", y + 13).attr("text-anchor", "end").attr("class", "fig-text").text(k);
      g.append("rect").attr("x", x0).attr("y", y).attr("width", x(v) - x0).attr("height", bh).attr("rx", 4).style("fill", i === 0 ? "#00527A" : "#9fcbe0");
      g.append("text").attr("x", x(v) + 6).attr("y", y + 13).attr("class", "fig-text").text(v + " W m⁻²");
    });
  }


  /* ---- 05b deep metrics ---- */
  const VNAME = { "Ocean temperature": "Temperature", "Ocean salinity": "Salinity", "Ocean Current - Speed": "Currents",
    "Pressure": "Pressure", "Ocean suspended sediments concentration": "Sediment traps", "Oxygen, dissolved": "Oxygen",
    "Speed Of Sound In Sea Water": "Sound speed" };
  const BANDS = ["2-3 km", "3-4 km", "4-5 km", ">5 km"], BCOL = ["#9fcbe0", "#3d8fbf", "#0a5a85", "#062f4d"];
  let DEEP = null;
  function drawDeepMap() {
    const el = document.getElementById("dm-map"); if (!el || !DEEP) return;
    const { g, proj } = worldMap(el);
    const tip = tipper(el);
    const pts = DEEP.by_site.filter((s) => s.lat != null && s.lon != null).sort((a, b) => b.instruments - a.instruments);
    const r = d3.scaleSqrt([0, d3.max(pts, (d) => d.instruments)], [0, 13]);
    g.append("g").selectAll("circle").data(pts).join("circle")
      .attr("cx", (d) => proj([d.lon, d.lat])[0]).attr("cy", (d) => proj([d.lon, d.lat])[1]).attr("r", (d) => Math.max(2.5, r(d.instruments)))
      .style("fill", (d) => (d.current ? "#18a6a0" : "#5b7f99")).style("fill-opacity", 0.8).style("stroke", "#fff").style("stroke-width", 0.8)
      .on("pointermove", (ev, d) => tip.show(ev, `<b>${d.site}</b> · ${d.countries || ""}<br>${fmt(d.instruments)} deep instrument deployments<br>deepest ${fmt(d.deepest_m)} m · ${d.first_year}–${d.last_year}${d.current ? `<br>${d.current} on current deployments` : ""}`))
      .on("pointerleave", () => tip.hide());
  }
  function drawDeepYears() {
    const el = document.getElementById("dm-years"); if (!el || !DEEP) return; el.replaceChildren();
    const W = Math.max(280, el.clientWidth), H = 220, m = { t: 8, r: 6, b: 24, l: 34 };
    const years = d3.range(DEEP.by_year_band[0].year, d3.max(DEEP.by_year_band, (d) => d.year) + 1);
    const tab = years.map((y) => { const o = { year: y }; BANDS.forEach((b) => (o[b] = 0)); return o; });
    DEEP.by_year_band.forEach((d) => { tab[d.year - years[0]][d.band] += d.instruments; });
    const st = d3.stack().keys(BANDS)(tab);
    const x = d3.scaleBand(years, [m.l, W - m.r]).padding(0.15);
    const y = d3.scaleLinear([0, d3.max(st[st.length - 1], (d) => d[1])], [H - m.b, m.t]).nice();
    const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("width", "100%");
    svg.append("g").selectAll("line").data(y.ticks(4)).join("line").attr("x1", m.l).attr("x2", W - m.r).attr("y1", y).attr("y2", y).attr("stroke", "#e3edf3");
    svg.append("g").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickSize(0).tickPadding(6)).call((g) => g.select(".domain").remove()).selectAll("text").style("font-size", "11px").style("fill", "#5b6f7c");
    svg.append("g").attr("transform", `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickValues(years.filter((v) => v % 5 === 0)).tickSize(0).tickPadding(6)).call((g) => g.select(".domain").remove()).selectAll("text").style("font-size", "11px").style("fill", "#5b6f7c");
    const tip = tipper(el);
    svg.append("g").selectAll("g").data(st).join("g").style("fill", (d, i) => BCOL[i])
      .selectAll("rect").data((d) => d.map((v) => Object.assign(v, { key: d.key }))).join("rect")
      .attr("x", (d) => x(d.data.year)).attr("width", x.bandwidth()).attr("y", (d) => y(d[1])).attr("height", (d) => Math.max(0, y(d[0]) - y(d[1])))
      .on("pointermove", (ev, d) => tip.show(ev, `<b>${d.data.year}</b><br>${BANDS.map((b) => `${b}: ${d.data[b]}`).join("<br>")}`))
      .on("pointerleave", () => tip.hide());
    document.getElementById("dm-years-leg").innerHTML = BANDS.map((b, i) => `<span><i style="background:${BCOL[i]};border-radius:2px"></i>${b.replace("-", "–")}</span>`).join("");
  }
  function drawDeepVars() {
    const el = document.getElementById("dm-vars"); if (!el || !DEEP) return; el.replaceChildren();
    const data = DEEP.by_variable.filter((d) => VNAME[d.variable]).map((d) => ({ k: VNAME[d.variable], v: d.instruments }));
    const W = Math.max(280, el.clientWidth), bh = 20, gap = 8, l = 100, H = data.length * (bh + gap);
    const x = d3.scaleLinear([0, d3.max(data, (d) => d.v)], [l, W - 44]);
    const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("width", "100%");
    const row = svg.selectAll("g").data(data).join("g").attr("transform", (d, i) => `translate(0,${i * (bh + gap)})`);
    row.append("text").attr("x", l - 8).attr("y", bh / 2 + 4).attr("text-anchor", "end").style("font", "500 12.5px Inter, sans-serif").style("fill", "#0b1e2b").text((d) => d.k);
    row.append("rect").attr("x", l).attr("width", (d) => x(d.v) - l).attr("height", bh).attr("rx", 4).style("fill", (d, i) => (i < 2 ? "#00527A" : "#9fcbe0"));
    row.append("text").attr("x", (d) => x(d.v) + 6).attr("y", bh / 2 + 4).style("font", "500 12px Inter, sans-serif").style("fill", "#5b6f7c").text((d) => fmt(d.v));
  }
  function fillDeepTable() {
    const tb = document.querySelector("#dm-table tbody"); if (!tb || !DEEP) return;
    tb.innerHTML = DEEP.by_site.slice(0, 12).map((s) => `<tr><td><a href="../sites/#site=${s.site_id}">${s.site}</a></td><td>${s.countries || ""}</td><td class="r">${fmt(s.instruments)}</td><td class="r">${fmt(s.deepest_m)}</td><td class="r">${s.first_year}–${s.last_year}</td><td class="r">${s.current || "–"}</td></tr>`).join("");
  }


  /* ---- 04b air–sea metrics ---- */
  const SUITE = { full: "Complete suite", heat: "Complete suite", turbulent: "Turbulent only", partial: "Some met sensors" };
  const SCOL = { full: "#00527A", heat: "#00527A", turbulent: "#18a6a0", partial: "#b9c7cf" };
  let AS = null;
  function drawASMap() {
    const el = document.getElementById("am-map"); if (!el || !AS) return;
    const { g, proj } = worldMap(el);
    const tip = tipper(el);
    const order = { partial: 0, turbulent: 1, heat: 2, full: 2 };
    const pts = AS.by_site.filter((s) => s.lat != null && s.lon != null).sort((a, b) => order[a.best_suite] - order[b.best_suite]);
    const r = d3.scaleSqrt([0, d3.max(pts, (d) => d.met_platforms)], [0, 11]);
    g.append("g").selectAll("circle").data(pts).join("circle")
      .attr("cx", (d) => proj([d.lon, d.lat])[0]).attr("cy", (d) => proj([d.lon, d.lat])[1]).attr("r", (d) => Math.max(2.5, r(d.met_platforms)))
      .style("fill", (d) => SCOL[d.best_suite]).style("fill-opacity", 0.85).style("stroke", "#fff").style("stroke-width", 0.8)
      .on("pointermove", (ev, d) => tip.show(ev, `<b>${d.site}</b> · ${d.countries || ""}<br>${SUITE[d.best_suite]} · ${d.first_year}–${d.last_year}<br>${d.met_platforms} deployments with met sensors${d.current_heat ? `<br>${d.current_heat} current with complete suite` : ""}`))
      .on("pointerleave", () => tip.hide());
  }
  function drawASYears() {
    const el = document.getElementById("am-years"); if (!el || !AS) return; el.replaceChildren();
    const K = ["full", "turbulent", "partial"], C = [SCOL.full, SCOL.turbulent, SCOL.partial];
    const tab = AS.by_year.map((d) => ({ year: d.year, full: d.full + d.heat, turbulent: d.turbulent, partial: d.partial }));
    const W = Math.max(280, el.clientWidth), H = 220, m = { t: 8, r: 6, b: 24, l: 34 };
    const st = d3.stack().keys(K)(tab);
    const x = d3.scaleBand(tab.map((d) => d.year), [m.l, W - m.r]).padding(0.15);
    const y = d3.scaleLinear([0, d3.max(st[st.length - 1], (d) => d[1])], [H - m.b, m.t]).nice();
    const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("width", "100%");
    svg.append("g").selectAll("line").data(y.ticks(4)).join("line").attr("x1", m.l).attr("x2", W - m.r).attr("y1", y).attr("y2", y).attr("stroke", "#e3edf3");
    svg.append("g").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickSize(0).tickPadding(6)).call((g) => g.select(".domain").remove()).selectAll("text").style("font-size", "11px").style("fill", "#5b6f7c");
    svg.append("g").attr("transform", `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickValues(tab.map((d) => d.year).filter((v) => v % 10 === 0)).tickSize(0).tickPadding(6)).call((g) => g.select(".domain").remove()).selectAll("text").style("font-size", "11px").style("fill", "#5b6f7c");
    const tip = tipper(el);
    svg.append("g").selectAll("g").data(st).join("g").style("fill", (d, i) => C[i])
      .selectAll("rect").data((d) => d).join("rect")
      .attr("x", (d) => x(d.data.year)).attr("width", x.bandwidth()).attr("y", (d) => y(d[1])).attr("height", (d) => Math.max(0, y(d[0]) - y(d[1])))
      .on("pointermove", (ev, d) => tip.show(ev, `<b>${d.data.year}</b><br>Complete suite: ${d.data.full}<br>Turbulent only: ${d.data.turbulent}<br>Some met sensors: ${d.data.partial}`))
      .on("pointerleave", () => tip.hide());
    document.getElementById("am-years-leg").innerHTML = K.map((k, i) => `<span><i style="background:${C[i]};border-radius:2px"></i>${SUITE[k]}</span>`).join("");
  }
  function drawASVars() {
    const el = document.getElementById("am-vars"); if (!el || !AS) return; el.replaceChildren();
    const data = AS.by_variable.filter((d) => d.instruments >= 10).map((d) => ({ k: d.variable, v: d.instruments }));
    const W = Math.max(280, el.clientWidth), bh = 18, gap = 7, l = 178, H = data.length * (bh + gap);
    const x = d3.scaleLinear([0, d3.max(data, (d) => d.v)], [l, W - 50]);
    const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("width", "100%");
    const row = svg.selectAll("g").data(data).join("g").attr("transform", (d, i) => `translate(0,${i * (bh + gap)})`);
    row.append("text").attr("x", l - 8).attr("y", bh / 2 + 4).attr("text-anchor", "end").style("font", "500 12.5px Inter, sans-serif").style("fill", "#0b1e2b").text((d) => d.k);
    row.append("rect").attr("x", l).attr("width", (d) => x(d.v) - l).attr("height", bh).attr("rx", 4).style("fill", (d) => (/radiation/.test(d.k) ? "#18a6a0" : "#9fcbe0"));
    row.append("text").attr("x", (d) => x(d.v) + 6).attr("y", bh / 2 + 4).style("font", "500 12px Inter, sans-serif").style("fill", "#5b6f7c").text((d) => fmt(d.v));
  }
  function fillASTable() {
    const tb = document.querySelector("#am-table tbody"); if (!tb || !AS) return;
    const core = new Set(["Wind", "Air temperature", "Humidity", "Sea surface temperature", "Shortwave radiation", "Longwave radiation"]);
    const ARRAYS = [[/^T\d/, "TAO/TRITON array, tropical Pacific"], [/^P\d/, "PIRATA array, tropical Atlantic"], [/^R\d|^RAMA/, "RAMA array, Indian Ocean"], [/^NDBP/, "NDBP buoys, Indian Ocean"]];
    const groups = new Map();
    AS.by_site.filter((s) => s.current_heat > 0).forEach((s) => {
      const a = ARRAYS.find(([re]) => re.test(s.site));
      const key = a ? a[1] : s.site;
      const g = groups.get(key) || { name: key, link: a ? null : s.site_id, countries: new Set(), first: s.first_year, n: 0, heat: 0, vars: new Set(), one: s };
      g.n += 1; g.heat += s.heat_platforms; g.first = Math.min(g.first, s.first_year);
      (s.countries || "").split(/;\s*/).filter(Boolean).forEach((c) => g.countries.add(c));
      s.variables.filter((v) => !core.has(v)).forEach((v) => g.vars.add(v));
      groups.set(key, g);
    });
    const rows = [...groups.values()].map((g) => (g.n === 1 ? { ...g, name: g.one.site, link: g.one.site_id } : g)).sort((a, b) => a.first - b.first);
    tb.innerHTML = rows.map((g) => `<tr><td>${g.link != null ? `<a href="../sites/#site=${g.link}">${g.name}</a>` : `${g.name} <span style="color:var(--muted)">(${g.n} moorings)</span>`}</td><td>${[...g.countries].join(", ")}</td><td class="r">${g.first}</td><td class="r">${g.heat}</td><td>${[...g.vars].sort().join(", ")}</td></tr>`).join("");
  }


  drawBars();
  d3.json("../sites/data/sites.json").then((d) => {
    sites = d;
    const pts = d.filter((s) => s.first_year);
    document.getElementById("f-sites").textContent = fmt(d.length);
    document.getElementById("f-20y").textContent = fmt(pts.filter((s) => (s.last_year || s.first_year) - s.first_year + 1 >= 20).length);
    document.getElementById("f-active").textContent = fmt(d.filter((s) => (s.last_year || 0) >= 2025).length);
    drawGOW();
  }).catch(() => {});
  d3.json("../sites/data/goals.json").then((d) => { GOALS = d; drawGOW(); drawTMA(); }).catch(() => { gowView = "rec"; drawGOW(); drawTMA(); });
  d3.json("../sites/data/deep.json").then((d) => {
    const set = (id, v) => { const e = document.getElementById(id); if (e) e.innerHTML = v; };
    set("d-inst", fmt(d.deep_instruments)); if (d.by_deployment_year.length) set("d-inst-l", `instrument deployments below 2000 m since ${d.by_deployment_year[0].year}`); set("d-sites", fmt(d.deep_sites)); set("d-cur", fmt(d.deep_current));
    const pct = Math.round(100 * d.instruments_with_depth / d.instruments_total);
    const deep = d.by_depth.map((b) => `${fmt(b.instruments)} at ${b.from_m / 1000}–${Math.min(b.to_m, 6000) / 1000} km`).join(", ");
    set("d-note", `${fmt(d.deep_physical_sensors)} distinct sensors (serial numbers); an instrument redeployed each year counts once per deployment. Lower limits, see the <a href="#deep-metrics">numbers below</a>.`);
    DEEP = d; drawDeepMap(); drawDeepYears(); drawDeepVars(); fillDeepTable();
    const deepest = d3.max(d.by_site, (s) => s.deepest_m);
    set("dm-sub", `${fmt(d.deep_instruments)} instrument deployments at ${fmt(d.deep_sites)} sites, down to ${fmt(deepest)} m. ${fmt(d.deep_current)} are on current deployments.`);
    set("dm-note", `Counted from the instrument depths registered in OceanOPS (last update ${d.retrieved.slice(0, 10)}). One instrument deployment is one sensor on one mooring deployment. Only ${pct}% of OceanSITES instruments in OceanOPS have a depth recorded, so all numbers are lower limits; recent years may also be incomplete until metadata are entered. “Current” means OceanOPS status operational, inactive or registered.`);
  }).catch(() => {});
  d3.json("../sites/data/airsea.json").then((d) => {
    AS = d; drawASMap(); drawASYears(); drawASVars(); fillASTable();
    const e = (id, v) => { const x = document.getElementById(id); if (x) x.innerHTML = v; };
    e("am-sub", `${fmt(d.met_instruments)} meteorological and sea-surface sensors on ${fmt(d.met_platforms)} deployments at ${fmt(d.sites)} sites. ${fmt(d.sites_full + d.sites_heat)} sites have had a complete flux suite registered at some time; ${fmt(d.sites_current_heat)} have one on a current deployment.`);
    e("am-note", `Counted from the sensors registered in OceanOPS (last update ${d.retrieved.slice(0, 10)}). A deployment counts as a complete suite when wind, air temperature, humidity, sea surface temperature (or ocean temperature in the upper 5 m) and short- and longwave radiation are all registered on it; “turbulent only” lacks the radiation sensors. The classes show what is registered, not what is measured: several reference sites known to carry complete flux packages appear here with incomplete sensor lists. “Current” means OceanOPS status operational, inactive or registered.`);
  }).catch(() => {});
  let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { drawGOW(); drawTMA(); drawDeepMap(); drawDeepYears(); drawDeepVars(); drawASMap(); drawASYears(); drawASVars(); }, 200); });
})();
