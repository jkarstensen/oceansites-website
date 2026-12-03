"""Build data/pangaea.json from a raw PANGAEA harvest (see fetch_pangaea.py).
Raw rows: [id, site_id, title, authors, pubyear, start, end, minElev, maxElev, nPoints, params, methods, license, [lat,lon]]
"""
import json, sys, datetime as dt, collections
raw, sites_file, out = sys.argv[1:4]
D = json.load(open(raw)); SL = {s[0]: s for s in json.load(open(sites_file))}
KEEP_ALL = {'OBSEA', 'ALOHA'}
META = {'Duration, number of days', 'Gear identification number', 'Date/time end', 'Date/time start', 'Quality flag', 'Days, cumulated', 'Sample type', 'Algorithm', 'Distance', 'Number', 'Flag', 'Quality flag, current speed', 'Identification', 'Sample ID', 'Sample number', 'Cup number'}
def span(r):
    try: return (dt.date.fromisoformat(r[6]) - dt.date.fromisoformat(r[5])).days
    except Exception: return None
D = [r for r in D if SL[r[1]][1] in KEEP_ALL or (span(r) or 0) >= 3]
D = list({r[0]: r for r in D}.values())
pc = collections.Counter(p for r in D for p in r[10])
params = [p for p, _ in pc.most_common()]
pi = {p: i for i, p in enumerate(params)}
by = collections.defaultdict(list)
for r in D: by[r[1]].append(r)
order = sorted(by, key=lambda k: -len(by[k]))
si = {k: i for i, k in enumerate(order)}
def dep(e): return None if e is None else abs(round(e))  # ES min/maxElevation hold water depth (mostly positive); sign is inconsistent
sites = []
for k in order:
    rs = by[k]; s = SL[k]
    st = sorted(r[5] for r in rs if r[5]); en = sorted(r[6] for r in rs if r[6])
    zs = [dep(r[8]) for r in rs if r[8] is not None] + [dep(r[7]) for r in rs if r[7] is not None]
    top = collections.Counter(p for r in rs for p in r[10] if p not in META).most_common(6)
    sites.append([s[1], s[2], s[3], len(rs), st[0][:4] if st else '', en[-1][:4] if en else '',
                  min(zs) if zs else None, max(zs) if zs else None, [pi[p] for p, _ in top]])
ds = []
for r in sorted(D, key=lambda r: (si[r[1]], r[5] or '', r[0])):
    a, b = sorted([dep(r[7]) or 0, dep(r[8]) or 0]) if (r[7] is not None or r[8] is not None) else (None, None)
    ds.append([r[0], si[r[1]], r[2], r[3], r[4], r[5], r[6], a, b, r[9], [pi[p] for p in r[10]], r[12]])
json.dump({'retrieved': dt.date.today().isoformat(),
           'source': 'PANGAEA metadata (ws.pangaea.de), datasets within ±0.5° of an OceanSITES site (±0.05° for OBSEA) from moorings, sediment traps, current meters and moored instruments; ship-based data excluded except the HOT programme at ALOHA; all OBSEA observatory data included.',
           'params': params, 'sites': sites, 'ds': ds}, open(out, 'w'), separators=(',', ':'), ensure_ascii=False)
print(len(ds), 'datasets', len(sites), 'sites', len(params), 'parameters')
