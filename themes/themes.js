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
    const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    set("d-inst", fmt(d.deep_instruments)); if (d.by_deployment_year.length) set("d-inst-l", `instrument deployments below 2000 m since ${d.by_deployment_year[0].year}`); set("d-sites", fmt(d.deep_sites)); set("d-cur", fmt(d.deep_current));
    const pct = Math.round(100 * d.instruments_with_depth / d.instruments_total);
    const deep = d.by_depth.map((b) => `${fmt(b.instruments)} at ${b.from_m / 1000}–${Math.min(b.to_m, 6000) / 1000} km`).join(", ");
    set("d-note", `One instrument is one sensor on one mooring deployment, so an instrument redeployed each year counts each time; ${fmt(d.deep_physical_sensors)} distinct serial numbers. By depth: ${deep}. “Current” means OceanOPS status operational, inactive or registered. Only ${pct}% of the instruments in OceanOPS have a depth recorded, so the true numbers are higher. Source: OceanOPS, updated daily (last ${d.retrieved.slice(0, 10)}).`);
  }).catch(() => {});
  let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { drawGOW(); drawTMA(); }, 200); });
})();
