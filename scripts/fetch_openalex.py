#!/usr/bin/env python3
"""Build the OceanSITES publication list from OpenAlex.

Three sources go into publications/data/publications.json:
  about     works with "OceanSITES" in the title or abstract (OpenAlex search)
  mentions  works that mention "OceanSITES" in their full text
  listed    works the Project Office added by hand (publications/data/manual.json)

Works whose OpenAlex id or DOI is in publications/data/exclude.json are dropped.
Datasets, software and similar non-publication records are dropped too.

Standard library only. OpenAlex allows page-based paging (up to 10,000 results)
without an API key; set OPENALEX_API_KEY to use a key anyway.

Usage:
  python scripts/fetch_openalex.py publications/data            # download and build
  python scripts/fetch_openalex.py publications/data raw.json   # build from a saved download
     (raw.json: {"ta": [...works...], "ft": [...works...]})
"""
import json, os, sys, time, urllib.parse, urllib.request
from datetime import datetime, timezone

API = "https://api.openalex.org/works"
SELECT = "id,doi,title,publication_year,type,primary_location,authorships,cited_by_count,biblio,open_access"
MAILTO = "projectoffice@oceansites.org"
FILTERS = {
    "ta": "title_and_abstract.search:OceanSITES",
    "ft": "fulltext.search:OceanSITES,type:article|review|book-chapter|preprint|book|dissertation|report|data-paper",
}
DROP_TYPES = {"dataset", "software", "paratext", "peer-review", "erratum", "retraction", "supplementary-materials", "other"}


def get(url, tries=4):
    key = os.environ.get("OPENALEX_API_KEY")
    if key:
        url += ("&" if "?" in url else "?") + "api_key=" + urllib.parse.quote(key)
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": f"oceansites-website (mailto:{MAILTO})"})
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except Exception as e:  # network hiccup or rate limit
            if i == tries - 1:
                raise
            print("retry", url, e, file=sys.stderr)
            time.sleep(5 * (i + 1))


def fetch(filt):
    out, page = [], 1
    while True:
        q = urllib.parse.urlencode({"filter": filt, "per-page": 200, "page": page, "select": SELECT, "mailto": MAILTO})
        j = get(f"{API}?{q}")
        out += j["results"]
        if not j["results"] or len(out) >= j["meta"]["count"] or page >= 50:
            return out
        page += 1
        time.sleep(0.2)


def norm_doi(d):
    if not d:
        return None
    d = d.strip().lower()
    for p in ("https://doi.org/", "http://doi.org/", "http://dx.doi.org/", "https://dx.doi.org/", "doi:"):
        if d.startswith(p):
            d = d[len(p):]
    return d or None


def compact(w, match):
    loc = w.get("primary_location") or {}
    src = loc.get("source") or {}
    names = [a["author"]["display_name"] for a in (w.get("authorships") or []) if a.get("author", {}).get("display_name")]
    oa = w.get("open_access") or {}
    return {
        "id": w["id"].rsplit("/", 1)[-1],
        "doi": norm_doi(w.get("doi")),
        "title": (w.get("title") or "").strip(),
        "year": w.get("publication_year"),
        "type": w.get("type"),
        "venue": src.get("display_name"),
        "authors": names[:8],
        "n_authors": len(names),
        "cites": w.get("cited_by_count") or 0,
        "url": oa.get("oa_url") or loc.get("landing_page_url"),
        "match": match,
    }


def main():
    outdir = sys.argv[1]
    raw = json.load(open(sys.argv[2])) if len(sys.argv) > 2 else {k: fetch(f) for k, f in FILTERS.items()}
    if len(sys.argv) <= 2 and len(raw["ta"]) + len(raw["ft"]) < 200:
        sys.exit("OpenAlex returned suspiciously few works; keeping the old list.")

    def load(name, default):
        p = os.path.join(outdir, name)
        return json.load(open(p)) if os.path.exists(p) else default

    manual = load("manual.json", [])
    exclude = {str(x).lower() for x in load("exclude.json", [])}

    works = {}
    for w in raw["ft"]:
        works[w["id"]] = compact(w, "mentions")
    for w in raw["ta"]:
        works[w["id"]] = compact(w, "about")  # title/abstract match wins over full text

    # Hand-added entries: a DOI is looked up in OpenAlex; a full reference is kept as given.
    extra = []
    for m in manual:
        doi = norm_doi(m.get("doi"))
        rec = None
        if doi:
            try:
                rec = get(f"{API}/doi:{urllib.parse.quote(doi)}?select={SELECT}&mailto={MAILTO}")
            except Exception as e:
                print("DOI not found in OpenAlex:", doi, e, file=sys.stderr)
        if rec:
            c = compact(rec, "listed")
            works[rec["id"]] = c
        else:
            extra.append({
                "id": None, "doi": doi, "title": m.get("title", ""), "year": m.get("year"),
                "type": m.get("type", "article"), "venue": m.get("journal") or m.get("venue"),
                "authors": m.get("authors", []) if isinstance(m.get("authors"), list) else [m.get("authors", "")],
                "n_authors": len(m["authors"]) if isinstance(m.get("authors"), list) else 1,
                "cites": None, "url": m.get("url") or (f"https://doi.org/{doi}" if doi else None), "match": "listed",
            })

    rows = []
    for c in list(works.values()) + extra:
        if c["match"] != "listed" and c["type"] in DROP_TYPES:
            continue
        if (c["id"] and c["id"].lower() in exclude) or (c["doi"] and c["doi"] in exclude):
            continue
        if not c["title"]:
            continue
        rows.append(c)
    rows.sort(key=lambda c: (-(c["year"] or 0), c["title"].lower()))

    os.makedirs(outdir, exist_ok=True)
    with open(os.path.join(outdir, "publications.json"), "w") as f:
        json.dump(rows, f, ensure_ascii=False, separators=(",", ":"))
    meta = {
        "updated": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "n": len(rows),
        "by_match": {k: sum(r["match"] == k for r in rows) for k in ("listed", "about", "mentions")},
    }
    with open(os.path.join(outdir, "publications_meta.json"), "w") as f:
        json.dump(meta, f, indent=1)
    print(meta)


if __name__ == "__main__":
    main()
