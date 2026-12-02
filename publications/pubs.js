/* OceanSITES publications page */
(async function () {
  const fmt = d3.format(",");
  const $ = (id) => document.getElementById(id);
  const TYPE_LABEL = {
    article: "Article", review: "Review", "book-chapter": "Book chapter", book: "Book", report: "Report",
    dissertation: "Thesis", preprint: "Preprint", "conference-paper": "Conference paper",
    "conference-abstract": "Conference abstract", "data-paper": "Data paper", letter: "Letter", editorial: "Editorial"
  };
  const MATCH_LABEL = { about: "About OceanSITES", mentions: "Mentions OceanSITES", listed: "Listed" };
  const typeLabel = (t) => TYPE_LABEL[t] || (t ? t[0].toUpperCase() + t.slice(1).replace(/-/g, " ") : "Other");

  let pubs, scholar, meta;
  try {
    [pubs, scholar, meta] = await Promise.all([
      d3.json("data/publications.json"), d3.json("data/scholar.json"), d3.json("data/publications_meta.json")
    ]);
  } catch (e) {
    $("count").textContent = "The publication data could not be loaded.";
    return;
  }

  /* ---------- indicators ---------- */
  const t = scholar.totals;
  const snap = d3.timeFormat("%-d %B %Y")(d3.timeParse("%Y-%m-%d")(scholar.snapshot));
  $("scholar_note").textContent = `Google Scholar profile “${scholar.profile}”, snapshot of ${snap}; OpenAlex list as of ${meta.updated}.`;
  $("k_entries").textContent = fmt(t.entries);
  $("k_cites").textContent = fmt(t.citations);
  $("k_cites_d").textContent = `${fmt(t.citations_since_2021)} since 2021`;
  $("k_h").textContent = t.h;
  $("k_h_d").textContent = `${t.h_since_2021} since 2021`;
  $("k_i10").textContent = fmt(t.i10);
  $("k_i10_d").textContent = `${fmt(t.i10_since_2021)} since 2021`;
  $("k_oa").textContent = fmt(pubs.length);
  $("k_oa_d").textContent = `${fmt(pubs.filter((p) => p.match !== "mentions").length)} about OceanSITES or listed`;
  $("updated").textContent = `List updated ${meta.updated}.`;
  const lastCite = scholar.cites_year[scholar.cites_year.length - 1][0];
  $("cites_note").textContent = `${lastCite} is not complete yet.`;

  /* ---------- charts ---------- */
  function chart(el, { bars, line, color, lineColor, label }) {
    const box = $(el); box.innerHTML = "";
    const W = Math.max(300, box.clientWidth), H = 240, m = { t: 10, r: 10, b: 26, l: 48 };
    const years = d3.range(d3.min([...bars, ...(line || [])], (d) => d[0]), d3.max([...bars, ...(line || [])], (d) => d[0]) + 1);
    const x = d3.scaleBand(years, [m.l, W - m.r]).padding(0.15);
    const ymax = d3.max([...bars, ...(line || [])], (d) => d[1]);
    const y = d3.scaleLinear([0, ymax], [H - m.b, m.t]).nice();
    const svg = d3.select(box).append("svg").attr("width", W).attr("height", H).attr("role", "img").attr("aria-label", label);
    svg.append("g").selectAll("line").data(y.ticks(5)).join("line")
      .attr("x1", m.l).attr("x2", W - m.r).attr("y1", y).attr("y2", y).attr("stroke", "var(--grid)");
    svg.append("g").attr("transform", `translate(0,${H - m.b})`)
      .call(d3.axisBottom(x).tickValues(years.filter((v) => v % 10 === 0)).tickSize(0).tickPadding(8)).call((g) => g.select(".domain").remove());
    svg.append("g").attr("transform", `translate(${m.l},0)`)
      .call(d3.axisLeft(y).ticks(5, "~s").tickSize(0).tickPadding(6)).call((g) => g.select(".domain").remove());
    const bmap = new Map(bars), lmap = new Map(line || []);
    svg.append("g").selectAll("rect").data(bars).join("rect")
      .attr("x", (d) => x(d[0])).attr("width", x.bandwidth()).attr("y", (d) => y(d[1])).attr("height", (d) => y(0) - y(d[1]))
      .attr("rx", 1.5).attr("fill", color);
    if (line) {
      svg.append("path").datum(line).attr("fill", "none").attr("stroke", lineColor).attr("stroke-width", 2.5)
        .attr("d", d3.line().x((d) => x(d[0]) + x.bandwidth() / 2).y((d) => y(d[1])));
    }
    const tip = d3.select(box).append("div").attr("class", "tip").style("display", "none");
    svg.append("g").selectAll("rect").data(years).join("rect")
      .attr("x", (d) => x(d) - (x.step() * x.padding()) / 2).attr("width", x.step()).attr("y", m.t).attr("height", H - m.t - m.b)
      .attr("fill", "transparent")
      .on("mousemove", (ev, yr) => {
        const [px, py] = d3.pointer(ev, box);
        let h = `<b>${yr}</b><br>${label}: ${fmt(bmap.get(yr) || 0)}`;
        if (line) h += `<br>Found in OpenAlex: ${fmt(lmap.get(yr) || 0)}`;
        tip.style("display", null).html(h).style("left", Math.min(px + 12, W - 170) + "px").style("top", py - 10 + "px");
      })
      .on("mouseleave", () => tip.style("display", "none"));
  }
  const oaYear = d3.rollups(pubs.filter((p) => p.year && p.year >= 1985), (v) => v.length, (p) => p.year).sort((a, b) => a[0] - b[0]);
  const draw = () => {
    chart("ch_pubs", { bars: scholar.entries_year, line: oaYear, color: "var(--c2)", lineColor: "var(--c1)", label: "In the Scholar profile" });
    chart("ch_cites", { bars: scholar.cites_year, color: "var(--c0)", label: "Citations" });
  };
  draw();
  let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(draw, 150); });

  /* ---------- list ---------- */
  pubs.forEach((p) => {
    p._hay = [p.title, p.venue, p.doi, p.year, ...(p.authors || [])].join(" ").toLowerCase();
  });
  const types = d3.rollups(pubs, (v) => v.length, (p) => p.type).sort((a, b) => b[1] - a[1]);
  for (const [ty, n] of types) $("f_type").add(new Option(`${typeLabel(ty)} (${n})`, ty));
  const yrs = [...new Set(pubs.map((p) => p.year).filter(Boolean))].sort((a, b) => b - a);
  for (const y of yrs) $("f_year").add(new Option(y, y));

  const PAGE = 50;
  let shown = PAGE, current = [];

  function authorsText(p) {
    const a = (p.authors || []).filter(Boolean);
    if (!a.length) return "";
    if (p.n_authors > 3) return `${a[0]}, ${a[1]}, ${a[2]} et al.`;
    return a.join(", ");
  }
  function esc(s) { return String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
  function safeUrl(u) { return /^https?:\/\//i.test(u || "") ? u : null; }

  function filter() {
    const q = $("q").value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const fm = $("f_match").value, ft = $("f_type").value, fy = +$("f_year").value || null, s = $("f_sort").value;
    current = pubs.filter((p) => (!fm || p.match === fm) && (!ft || p.type === ft) && (!fy || p.year === fy) && q.every((w) => p._hay.includes(w)));
    if (s === "cites") current.sort((a, b) => (b.cites ?? -1) - (a.cites ?? -1));
    else if (s === "title") current.sort((a, b) => a.title.localeCompare(b.title));
    else current.sort((a, b) => (b.year || 0) - (a.year || 0) || a.title.localeCompare(b.title));
    shown = PAGE; render();
  }
  function render() {
    const part = current.slice(0, shown);
    $("count").textContent = current.length === pubs.length
      ? `${fmt(pubs.length)} publications.`
      : `${fmt(current.length)} of ${fmt(pubs.length)} publications match.`;
    $("pubs").innerHTML = part.map((p) => {
      const doi = p.doi ? `<a href="https://doi.org/${encodeURI(p.doi)}" rel="noopener">doi:${esc(p.doi)}</a>` : "";
      const url = safeUrl(p.url);
      const link = url && !(p.doi && url.includes(p.doi)) ? `<a href="${esc(url)}" rel="noopener">Full text</a>` : "";
      const oa = p.id ? `<a href="https://openalex.org/${esc(p.id)}" rel="noopener">OpenAlex</a>` : "";
      const cites = p.cites != null ? `${fmt(p.cites)} citation${p.cites === 1 ? "" : "s"}` : "";
      return `<li><div class="t">${esc(p.title)}<span class="tag ${p.match}">${MATCH_LABEL[p.match]}</span></div>
        <div class="a">${esc(authorsText(p))}${p.year ? ` (${p.year})` : ""}${p.venue ? `. <i>${esc(p.venue)}</i>` : ""}. ${esc(typeLabel(p.type))}.</div>
        <div class="s">${doi} ${link} ${oa} ${cites ? `<span>${cites}</span>` : ""}</div></li>`;
    }).join("");
    $("more").hidden = shown >= current.length;
    $("more").textContent = `Show ${Math.min(PAGE, current.length - shown)} more`;
  }
  $("more").addEventListener("click", () => { shown += PAGE; render(); });
  let qt; $("q").addEventListener("input", () => { clearTimeout(qt); qt = setTimeout(filter, 150); });
  for (const id of ["f_match", "f_type", "f_year", "f_sort"]) $(id).addEventListener("change", filter);

  $("dl").addEventListener("click", () => {
    const cols = ["year", "authors", "title", "venue", "type", "doi", "url", "cites", "match", "id"];
    const rows = current.map((p) => cols.map((c) => {
      let v = c === "authors" ? (p.authors || []).join("; ") + (p.n_authors > (p.authors || []).length ? "; et al." : "") : p[c];
      v = v == null ? "" : String(v);
      return /[",\n;]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
    }).join(","));
    const blob = new Blob(["﻿" + [cols.join(","), ...rows].join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "oceansites_publications.csv"; a.click();
  });

  filter();
})();
