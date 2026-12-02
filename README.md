# OceanSITES website

Static website for **www.oceansites.org**: the network homepage and a Sites dashboard built from OceanOPS metadata. No server and no build step: GitHub Pages serves the files as they are.

```
index.html                     homepage
sites/index.html             network and site metrics (dashboard)
sites/metrics.js             dashboard code (d3)
sites/data/*.json            metrics snapshot, refreshed daily
sites/data/regions.json      ocean regions used on the map (edit here)
sites/land.js                land outline (Natural Earth, public domain)
sites/vendor/d3.min.js       d3 v7.9.0 (ISC licence)
scripts/fetch_oceanops.py      downloads OceanSITES metadata from the OceanOPS API
scripts/metrics.py             turns that download into metrics/data/*.json
.github/workflows/update-metrics.yml   daily refresh (03:17 UTC)
```

## 1. Switch on GitHub Pages

1. Repository **Settings → Pages**.
2. *Source*: **Deploy from a branch**; *Branch*: `main`, folder `/ (root)`; **Save**.
3. After a minute the site is at `https://jkarstensen.github.io/oceansites-website/`.

## 2. Allow the daily update to write

**Settings → Actions → General → Workflow permissions**: choose **Read and write permissions** and save.
To run it once by hand: **Actions → Update OceanSITES metrics → Run workflow**. It only commits when the metrics have changed.

## 3. Use the domain oceansites.org (later)

1. In **Settings → Pages → Custom domain** enter `www.oceansites.org` and save (this adds a `CNAME` file).
2. At the DNS provider of oceansites.org:
   - `www` — **CNAME** → `jkarstensen.github.io`
   - `@` (root) — four **A** records → `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
3. Once the check passes, tick **Enforce HTTPS**.

Check GitHub’s current instructions (“Managing a custom domain for your GitHub Pages site”) before changing DNS, in case the addresses change.

## Running the update locally

```
pip install pandas
python scripts/fetch_oceanops.py raw.json
python scripts/metrics.py raw.json sites/data
```

To preview the site locally: `python -m http.server` in the repository folder, then open http://localhost:8000/.

## Data and credit

Platform metadata: [OceanOPS](https://www.ocean-ops.org) (WMO-IOC), used under its terms of use with acknowledgement. Land outline: [Natural Earth](https://www.naturalearthdata.com) 1:110m, public domain, via world-atlas. Definitions and known gaps of every metric are listed at the bottom of the metrics page.

## Publications page (`publications/`)

The list is rebuilt daily by `scripts/fetch_openalex.py` (same GitHub Action as the metrics):

* works with "OceanSITES" in title or abstract → tagged **About OceanSITES**
* articles, reviews, chapters, books, reports, theses, preprints whose full text mentions OceanSITES → **Mentions OceanSITES**
* everything in `publications/data/manual.json` → **Listed** (references sent to the Project Office)

Adding a reference sent to the Project Office — edit `publications/data/manual.json` on GitHub:

```json
[
  {"doi": "10.1029/2022JC018901"},
  {"authors": ["A. Author", "B. Author"], "year": 2024, "title": "Title", "journal": "Journal", "url": "https://..."}
]
```

A DOI is enough; the script looks up the rest in OpenAlex. Removing a work that does not belong — add its OpenAlex id (e.g. `"W4311718432"`) or DOI to `publications/data/exclude.json`.

The Google Scholar indicators are a snapshot in `publications/data/scholar.json` (Scholar has no API); update the numbers by hand when needed.

OpenAlex works without a key here (page-based paging). If it ever starts asking for one, get a free key at openalex.org and store it as the repository secret `OPENALEX_API_KEY` (Settings → Secrets and variables → Actions).

Run locally: `python scripts/fetch_openalex.py publications/data`

## Logo

`assets/logo/` holds the refreshed OceanSITES logo (SVG, PNG, JPG, favicon). The homepage and all subpages use it; downloads are offered on the Documents page.
