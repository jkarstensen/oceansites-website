/* Figures for the Coordination themes page */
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
  function drawGOW() {
    const el = document.getElementById("map-gow"); if (!el) return;
    const { g, proj } = worldMap(el);
    const tip = tipper(el);
    const pts = sites.filter((s) => s.lat != null && s.lon != null && s.first_year)
      .map((s) => ({ ...s, n: (s.last_year || s.first_year) - s.first_year + 1 }))
      .sort((a, b) => a.n - b.n);
    g.append("g").selectAll("circle").data(pts).join("circle")
      .attr("cx", (d) => proj([d.lon, d.lat])[0]).attr("cy", (d) => proj([d.lon, d.lat])[1])
      .attr("r", (d) => (d.n >= 20 ? 4.2 : d.n >= 10 ? 3.4 : 2.6))
      .style("fill", (d) => col(d.n)).style("stroke", "#fff").style("stroke-width", 0.6)
      .on("pointermove", (ev, d) => tip.show(ev, `<b>${d.site}</b><br>${d.first_year}–${d.last_year} · ${d.n} years<br>${d.countries || ""}`))
      .on("pointerleave", () => tip.hide());
  }

  /* ---- 03 Transport arrays ---- */
  const ARR = [
    { n: "SAMBA 34.5°S", kind: 0, line: [[-51, -34.5], [18, -34.5]], lab: [-50, -38] },
    { n: "11°S", kind: 0, line: [[-36, -11], [13, -11]], lab: [-34, -14.5] },
    { n: "MOVE 16°N", kind: 0, line: [[-61, 16], [-51, 16]], lab: [-49, 13.5] },
    { n: "RAPID 26.5°N", kind: 0, line: [[-80, 26.5], [-14, 26.5]], lab: [-11, 25.5] },
    { n: "NOAC 47°N", kind: 0, line: [[-50, 47], [-38, 47]], lab: [-36, 46] },
    { n: "OSNAP", kind: 0, line: [[-56, 52.5], [-48, 60.5], [-44, 60], [-30, 58], [-6, 57]], lab: [-28, 54.5] },
    { n: "Greenland–Scotland Ridge", kind: 0, line: [[-30, 67], [-14, 65], [-7, 62], [-4, 59]], lab: [-1, 64] },
    { n: "East Australian Current", kind: 1, line: [[153.6, -27.3], [155.4, -27.3]], lab: [93, -38], pt: true },
    { n: "Canek · Yucatan Channel", kind: 1, line: [[-86.8, 21.6], [-85, 21.9]], lab: [-109, 33], pt: true },
  ];
  function drawTMA() {
    const el = document.getElementById("map-tma"); if (!el) return;
    const { svg, g, proj, W } = worldMap(el, { lonMin: -110, lonMax: 175, latMin: -50, latMax: 72 });
    const tip = tipper(el);
    const C = ["#00527A", "#18a6a0"];
    const ln = d3.line();
    ARR.forEach((a) => {
      const pts = a.line.map((p) => proj(p));
      g.append("path").attr("d", ln(pts)).style("fill", "none").style("stroke", C[a.kind]).style("stroke-width", 3.2).style("stroke-linecap", "round")
        .on("pointermove", (ev) => tip.show(ev, `<b>${a.n}</b>`)).on("pointerleave", () => tip.hide());
      if (a.pt) {
        const [x, y] = pts[0];
        g.append("circle").attr("cx", x).attr("cy", y).attr("r", 7).style("fill", "none").style("stroke", C[a.kind]).style("stroke-width", 1.6);
      }
      const [lx, ly] = proj(a.lab);
      g.append("text").attr("x", lx).attr("y", ly).text(a.n)
        .style("font", `500 ${W < 520 ? 9 : 10.5}px Inter, sans-serif`).style("fill", "#0b1e2b")
        .style("paint-order", "stroke").style("stroke", "#d6e9f3").style("stroke-width", 3);
    });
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

  drawBars();
  d3.json("../sites/data/sites.json").then((d) => {
    sites = d;
    const pts = d.filter((s) => s.first_year);
    document.getElementById("f-sites").textContent = fmt(d.length);
    document.getElementById("f-20y").textContent = fmt(pts.filter((s) => (s.last_year || s.first_year) - s.first_year + 1 >= 20).length);
    document.getElementById("f-active").textContent = fmt(d.filter((s) => (s.last_year || 0) >= 2025).length);
    drawGOW();
  }).catch(() => {});
  drawTMA();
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
  let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { drawGOW(); drawTMA(); drawDeepMap(); drawDeepYears(); drawDeepVars(); }, 200); });
})();
