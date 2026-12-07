"""OceanSITES metrics from an OceanOPS API snapshot made by fetch_oceanops.py.

Usage: python scripts/metrics.py raw.json sites/data

Definitions
- platform = one OceanOPS platform record (usually one mooring deployment)
- site     = OceanOPS site (sitePtfs.siteId); name = the site label most often
             attached to its platforms in the OceanSITES locations layer
- active in year Y: deployment year <= Y <= end year. End = endingDate, else
  retrieval date, else (status OPERATIONAL / INACTIVE / REGISTERED) the snapshot year
- instrument = one sensor on one platform: sensor model + serial number
  (sensor model + depth when the serial is missing)
- ship = ICES ship code of the deployment / retrieval ship record, else the
  first 4 characters of a valid EXPOCODE cruise name (CCSSYYYYMMDD)
"""
import json, re, collections, sys
import pandas as pd

RAW = sys.argv[1] if len(sys.argv) > 1 else 'raw.json'
OUT = sys.argv[2] if len(sys.argv) > 2 else 'sites/data'
d = json.load(open(RAW))
SNAP_YEAR = int(d['retrieved'][:4])
CURRENT = {'OPERATIONAL', 'INACTIVE', 'REGISTERED'}
EXPO = re.compile(r'^([0-9]{2}[0-9A-Z]{2})(\d{4})(\d{2})(\d{2})$')

def year(s):
    if not s: return None
    y = int(s[:4]); return y if y >= 1950 else None

ship_names = {}
for p in d['platforms']:
    for k in ('ptfDepl', 'retrieval'):
        s = ((p.get(k) or {}).get('ship') or {})
        if s.get('ref') and s.get('name'): ship_names[s['ref']] = s['name'].strip()

def ship_of(ev):
    ev = ev or {}
    s = ev.get('ship') or {}
    if s.get('ref'): return s['ref'], 'ship record'
    m = EXPO.match((ev.get('cruiseName') or '').strip())
    if m and 1950 <= int(m.group(2)) <= SNAP_YEAR + 1: return m.group(1), 'EXPOCODE'
    return None, None

# site names
loc = {l['ptf_id']: l for l in d['oceansites_locations']}
ogc = {s['id']: s.get('name_short') for s in d['sites_ogc']}
tok = collections.defaultdict(collections.Counter)
for p in d['platforms']:
    l = loc.get(p['id'])
    if not l or not l.get('site_name'): continue
    for x in p.get('sitePtfs') or []:
        for t in l['site_name'].split(';'):
            tok[x['siteId']][t.strip()] += 1
def site_name(i):
    if tok[i]: return tok[i].most_common(1)[0][0]
    return ogc.get(i) or f'Site {i}'

P, I, E = [], [], []
for p in d['platforms']:
    de, rt = p.get('ptfDepl') or {}, p.get('retrieval') or {}
    st = (p.get('ptfStatus') or {}).get('name')
    y0 = year(de.get('deplDate'))
    y1 = year(p.get('endingDate')) or year(rt.get('startDate')) or (SNAP_YEAR if st in CURRENT else y0)
    prog = p.get('program') or {}
    sites = [x['siteId'] for x in p.get('sitePtfs') or []] or [None]
    nets = sorted({((n.get('network') or {}).get('nameShort') or '') for n in p.get('networkPtfs') or []} - {'', 'OceanSITES', 'Eulerian'})
    for sid in sites:
        P.append(dict(id=p['id'], site_id=sid, status=st, y0=y0, y1=y1, lat=de.get('lat'), lon=de.get('lon'), nets=nets,
                      country=(prog.get('country') or {}).get('name') or 'unknown', programme=prog.get('nameShort') or 'unknown',
                      ptype=((p.get('ptfModel') or {}).get('ptfType') or {}).get('name') or 'unknown'))
    for kind, ev, yy in (('deployment', de, y0), ('recovery', rt, year(rt.get('startDate')))):
        code, how = ship_of(ev)
        for sid in sites:
            E.append(dict(id=p['id'], site_id=sid, kind=kind, ship_code=code, how=how, year=yy))
    seen = set()
    for v in p.get('ptfVariables') or []:
        sm = (v.get('sensorModel') or {}).get('name') or 'unknown model'
        ser = (v.get('serialNo') or '').strip()
        key = (sm, ser) if ser else (sm, f"@{v.get('height')}")
        for sid in sites:
            I.append(dict(id=p['id'], site_id=sid, sensor_model=sm, inst_key=f'{key[0]}|{key[1]}', serial=ser or None,
                          variable=(v.get('variable') or {}).get('name') or 'unknown', height=v.get('height')))

P, E, I = pd.DataFrame(P), pd.DataFrame(E), pd.DataFrame(I)
P_unique = P.drop_duplicates('id')
P = P[P.site_id.notna()].copy(); P['site_id'] = P.site_id.astype(int)
E = E[E.site_id.notna()].copy(); E['site_id'] = E.site_id.astype(int)
I = I[I.site_id.notna()].copy(); I['site_id'] = I.site_id.astype(int)
names = {i: site_name(i) for i in P.site_id.unique()}

# ---------- network per year ----------
years = range(1980, SNAP_YEAR + 1)
Pv = P[P.y0.notna()]
Pu = P_unique[P_unique.y0.notna()]
Ev = E[E.ship_code.notna() & E.year.notna()]
rows, seen_sites, seen_c = [], set(), set()
for y in years:
    a = Pv[(Pv.y0 <= y) & (Pv.y1 >= y)]; au = Pu[(Pu.y0 <= y) & (Pu.y1 >= y)]
    seen_sites |= set(a.site_id); seen_c |= set(au.country) - {'unknown'}
    rows.append(dict(year=y, active_platforms=len(au), active_sites=a.site_id.nunique(),
                     active_countries=au.country[au.country != 'unknown'].nunique(),
                     new_deployments=int((Pu.y0 == y).sum()),
                     ships_used=Ev[Ev.year == y].ship_code.nunique(),
                     cumulative_sites=len(seen_sites), cumulative_countries=len(seen_c)))
net = pd.DataFrame(rows)

# ---------- countries ----------
cty = (Pu[Pu.country != 'unknown'].groupby('country')
       .agg(first_year=('y0', 'min'), last_year=('y1', 'max'), platforms=('id', 'nunique'),
            current_platforms=('status', lambda s: int(s.isin(CURRENT).sum()))).reset_index())
cty['sites'] = cty.country.map(P.groupby('country').site_id.nunique())
cty['in_water'] = cty.country.map(Pu[Pu.status == 'OPERATIONAL'].groupby('country').id.nunique()).fillna(0).astype(int)
cty['planned'] = cty.country.map(Pu[Pu.status == 'REGISTERED'].groupby('country').id.nunique()).fillna(0).astype(int)
cty = cty.sort_values('platforms', ascending=False)
# active platforms and new deployments per country and year (national view)
cy = []
Pc = Pu[Pu.country != 'unknown']
for y in years:
    a = Pc[(Pc.y0 <= y) & (Pc.y1 >= y)].groupby('country').id.nunique()
    n = Pc[Pc.y0 == y].groupby('country').id.nunique()
    for c in sorted(set(a.index) | set(n.index)):
        cy.append(dict(year=y, country=c, active_platforms=int(a.get(c, 0)), new_deployments=int(n.get(c, 0))))
country_year = pd.DataFrame(cy)
for c in ('first_year', 'last_year'): cty[c] = cty[c].astype('Int64')

# ---------- sites ----------
def join(s, n=6):
    c = collections.Counter(s); return '; '.join(k for k, _ in c.most_common(n))
srows = []
for sid, g in P.groupby('site_id'):
    ii = I[I.site_id == sid]; ee = E[(E.site_id == sid)]
    srows.append(dict(site_id=sid, site=names[sid], lat=round(g.lat.median(), 3) if g.lat.notna().any() else None,
        lon=round(g.lon.median(), 3) if g.lon.notna().any() else None,
        countries=join(g.country), programmes=join(g.programme), platform_types=join(g.ptype, 3),
        first_year=g.y0.min(), last_year=g.y1.max(),
        platforms=g.id.nunique(), current_platforms=int(g.drop_duplicates('id').status.isin(CURRENT).sum()),
        operational=int((g.drop_duplicates('id').status == 'OPERATIONAL').sum()),
        instruments=ii.groupby('id').inst_key.nunique().sum() if len(ii) else 0,
        distinct_serial_instruments=ii[ii.serial.notna()].inst_key.nunique(),
        sensor_models=ii.sensor_model.nunique(), variables=ii.variable.nunique(),
        ships=ee.ship_code.dropna().nunique(),
        ship_events=int(ee.ship_code.notna().sum()), ship_events_unknown=int(ee[ee.year.notna() | (ee.kind == 'deployment')].ship_code.isna().sum())))
sites = pd.DataFrame(srows)
for c in ('first_year', 'last_year'): sites[c] = sites[c].astype('Int64')
sites = sites.sort_values('platforms', ascending=False)

# ---------- per site per year ----------
sy = []
for sid, g in Pv.groupby('site_id'):
    for y in range(int(g.y0.min()), int(g.y1.max()) + 1):
        a = g[(g.y0 <= y) & (g.y1 >= y)]
        if len(a): sy.append(dict(site_id=sid, year=y, active_platforms=a.id.nunique(), new_deployments=int((g.y0 == y).sum())))
site_year = pd.DataFrame(sy)

# ---------- ships per site ----------
ev = E[E.ship_code.notna()]
ships = (ev.groupby(['site_id', 'ship_code'])
         .agg(deployments=('kind', lambda s: int((s == 'deployment').sum())), recoveries=('kind', lambda s: int((s == 'recovery').sum())),
              first_year=('year', 'min'), last_year=('year', 'max'),
              identified_by=('how', lambda s: ' + '.join(sorted(set(s))))).reset_index())
ships['ship_name'] = ships.ship_code.map(ship_names).fillna('(name not in OceanOPS)')
ships['site'] = ships.site_id.map(names)
for c in ('first_year', 'last_year'): ships[c] = ships[c].astype('Int64')
ships = ships[['site_id', 'site', 'ship_code', 'ship_name', 'deployments', 'recoveries', 'first_year', 'last_year', 'identified_by']]

# ---------- variables x sensor models per site ----------
vs = (I.groupby(['site_id', 'variable', 'sensor_model'])
      .agg(instruments=('inst_key', lambda s: int(len(set(zip(I.loc[s.index, 'id'], s))))), platforms=('id', 'nunique'),
           min_height_m=('height', 'min'), max_height_m=('height', 'max')).reset_index())
vs['site'] = vs.site_id.map(names)
vs = vs[['site_id', 'site', 'variable', 'sensor_model', 'instruments', 'platforms', 'min_height_m', 'max_height_m']]


# ---------- deep instruments (below 2000 m) ----------
# height in OceanOPS is negative below the sea surface; one instrument = one sensor on one platform
ATMOS = {'Air temperature', 'Air pressure', 'Relative humidity', 'Wind speed', 'Wind direction'}
Iu = I.drop_duplicates(['id', 'inst_key', 'variable'])
Iu = Iu[Iu.height.notna()]
dp = Iu[(Iu.height <= -2000) & ~Iu.variable.isin(ATMOS)]
inst = dp.groupby(['id', 'inst_key']).agg(height=('height', 'min'), serial=('serial', 'first'),
                                          variables=('variable', lambda s: sorted(set(s)))).reset_index()
inst = inst.merge(P_unique[['id', 'status', 'y0']], on='id', how='left')
bins = [(2000, 3000), (3000, 4000), (4000, 5000), (5000, 7000)]
deep = dict(
    retrieved=d['retrieved'],
    instruments_with_depth=int(Iu.drop_duplicates(['id', 'inst_key']).shape[0]),
    instruments_total=int(I.drop_duplicates(['id', 'inst_key']).shape[0]),
    deep_instruments=int(len(inst)),
    deep_physical_sensors=int(inst[inst.serial.notna()].inst_key.nunique()),
    deep_platforms=int(inst.id.nunique()),
    deep_sites=int(I[I.id.isin(inst.id)].site_id.nunique()),
    deep_current=int(inst.status.isin(CURRENT).sum()),
    deep_operational=int((inst.status == 'OPERATIONAL').sum()),
    by_depth=[dict(from_m=a, to_m=b, instruments=int(((-inst.height >= a) & (-inst.height < b)).sum())) for a, b in bins],
    by_variable=[dict(variable=k, instruments=int(v)) for k, v in
                 collections.Counter(x for vs_ in inst.variables for x in vs_).most_common()],
    by_deployment_year=[dict(year=int(y), instruments=int(n)) for y, n in inst.y0.dropna().astype(int).value_counts().sort_index().items()],
)
def band(h):
    h = -h
    return '2-3 km' if h < 3000 else '3-4 km' if h < 4000 else '4-5 km' if h < 5000 else '>5 km'
inst['band'] = inst.height.map(band)
yb = inst[inst.y0.notna()].groupby([inst.y0.dropna().astype(int), 'band']).size()
deep['by_year_band'] = [dict(year=int(y), band=b, instruments=int(n)) for (y, b), n in yb.items()]
ds = I[['id', 'site_id']].drop_duplicates().merge(inst, on='id')
loc_ = P.drop_duplicates('site_id').set_index('site_id')
srows_ = []
for sid, g in ds.groupby('site_id'):
    ll = sites.set_index('site_id').loc[sid] if sid in set(sites.site_id) else None
    srows_.append(dict(site_id=int(sid), site=names.get(sid, f'Site {sid}'),
                       lat=None if ll is None or pd.isna(ll.lat) else float(ll.lat), lon=None if ll is None or pd.isna(ll.lon) else float(ll.lon),
                       countries=None if ll is None else ll.countries,
                       instruments=int(len(g)), deepest_m=int(-g.height.min()), current=int(g.status.isin(CURRENT).sum()),
                       first_year=None if g.y0.dropna().empty else int(g.y0.min()), last_year=None if g.y0.dropna().empty else int(g.y0.max()),
                       variables=sorted(set(x for v in g.variables for x in v))))
deep['by_site'] = sorted(srows_, key=lambda r: -r['instruments'])


# ---------- air-sea flux sensors at the surface ----------
MET = {'Air temperature': 'Air temperature', 'Relative humidity (with respect to water)': 'Humidity',
       'Horizontal wind speed at specified distance from reference surface': 'Wind',
       'Horizontal wind direction at specified distance from reference surface': 'Wind',
       'Atmospheric pressure': 'Air pressure', 'Downwelling Shortwave Flux In Air': 'Shortwave radiation',
       'Surface Downwelling Shortwave Flux In Air': 'Shortwave radiation',
       'Long-wave radiation (downwelling)': 'Longwave radiation', 'Rain': 'Rain', 'pCO2': 'pCO2',
       'Sea surface temperature': 'Sea surface temperature', 'Sea surface salinity': 'Sea surface salinity'}
Im = I.drop_duplicates(['id', 'inst_key', 'variable']).copy()
Im['met'] = Im.variable.map(MET)
# near-surface ocean temperature (upper 5 m) counts as sea surface temperature
ns = (Im.variable == 'Ocean temperature') & Im.height.between(-5, 1)
Im.loc[ns, 'met'] = 'Sea surface temperature'
Im.loc[(Im.variable == 'pCO2') & (Im.height < -10), 'met'] = None
Im = Im[Im.met.notna()]
# keep only deployments with at least one atmospheric sensor (drops moorings with sea surface temperature only)
OCEAN_ONLY = {'Sea surface temperature', 'Sea surface salinity', 'pCO2'}
has_atm = Im.groupby('id').met.agg(lambda s: bool(set(s) - OCEAN_ONLY))
Im = Im[Im.id.isin(has_atm[has_atm].index)]
TURB = {'Wind', 'Air temperature', 'Humidity', 'Sea surface temperature'}
HEAT = TURB | {'Shortwave radiation', 'Longwave radiation'}
FULL = HEAT | {'Rain', 'Air pressure'}
pv = Im.groupby('id').met.agg(lambda s: set(s))
pf = P_unique.set_index('id')
def suite(v):
    return 'full' if FULL <= v else 'heat' if HEAT <= v else 'turbulent' if TURB <= v else 'partial'
plat = pd.DataFrame(dict(id=pv.index, vars=pv.values))
plat['suite'] = plat.vars.map(suite)
plat = plat.merge(P_unique[['id', 'status', 'y0', 'y1']], on='id', how='left')
RANK = {'partial': 0, 'turbulent': 1, 'heat': 2, 'full': 3}
ps = I[['id', 'site_id']].drop_duplicates().merge(plat, on='id')
srow = []
for sid, g in ps.groupby('site_id'):
    best = max(g.suite, key=RANK.get)
    ll = sites.set_index('site_id').loc[sid] if sid in set(sites.site_id) else None
    srow.append(dict(site_id=int(sid), site=names.get(sid, f'Site {sid}'),
                     lat=None if ll is None or pd.isna(ll.lat) else float(ll.lat), lon=None if ll is None or pd.isna(ll.lon) else float(ll.lon),
                     countries=None if ll is None else ll.countries, best_suite=best,
                     met_platforms=int(g.id.nunique()), heat_platforms=int(g.suite.isin(['heat', 'full']).sum()),
                     current=int(g.status.isin(CURRENT).sum()), current_heat=int((g.status.isin(CURRENT) & g.suite.isin(['heat', 'full'])).sum()),
                     first_year=None if g.y0.dropna().empty else int(g.y0.min()), last_year=None if g.y1.dropna().empty else int(g.y1.max()),
                     variables=sorted(set().union(*g.vars))))
yrows = []
for y in range(1980, SNAP_YEAR + 1):
    a = ps[(ps.y0 <= y) & (ps.y1 >= y)]
    if not len(a): continue
    best = a.groupby('site_id').suite.agg(lambda s: max(s, key=RANK.get))
    yrows.append(dict(year=y, **{k: int((best == k).sum()) for k in ('full', 'heat', 'turbulent', 'partial')}))
airsea = dict(
    retrieved=d['retrieved'],
    met_instruments=int(Im.drop_duplicates(['id', 'inst_key']).shape[0]),
    met_platforms=int(plat.id.nunique()),
    sites=len(srow),
    sites_heat=sum(r['best_suite'] in ('heat', 'full') for r in srow),
    sites_full=sum(r['best_suite'] == 'full' for r in srow),
    sites_current_heat=sum(r['current_heat'] > 0 for r in srow),
    by_variable=[dict(variable=k, instruments=int(v)) for k, v in
                 Im.drop_duplicates(['id', 'inst_key', 'met']).met.value_counts().items()],
    by_year=yrows,
    by_site=sorted(srow, key=lambda r: (-RANK[r['best_suite']], -r['heat_platforms'], -r['met_platforms'])),
)

meta = dict(retrieved=d['retrieved'], platforms=len(P_unique), sites=len(sites), countries=int(cty.shape[0]),
            ptf_with_instruments=int(I.id.nunique()), instrument_rows=len(I),
            deployments_with_ship=int(E[(E.kind == 'deployment')].ship_code.notna().sum()),
            deployments=int((E.kind == 'deployment').sum()),
            expocode_valid=int(E[E.how == 'EXPOCODE'].shape[0]), ship_record=int(E[E.how == 'ship record'].shape[0]))
import os, math
os.makedirs(OUT, exist_ok=True)
def records(df):
    rows = json.loads(df.to_json(orient='records'))
    return rows
for name, df in [('network_yearly', net), ('countries', cty), ('country_yearly', country_year), ('sites', sites), ('site_yearly', site_year), ('site_ships', ships), ('site_variables_sensors', vs)]:
    with open(os.path.join(OUT, f'{name}.json'), 'w') as f:
        json.dump(records(df), f, separators=(',', ':'))
with open(os.path.join(OUT, 'airsea.json'), 'w') as f:
    json.dump(airsea, f, indent=1)
with open(os.path.join(OUT, 'deep.json'), 'w') as f:
    json.dump(deep, f, indent=1)

# ---------- design goals: per-site networks, disciplines and transport arrays ----------
BGC = {'Oxygen, dissolved', 'pCO2', 'pH', 'NO3- (nitrate)', 'Nutrient concentration', 'PO4= (phosphate)', 'NO2- (nitrite)',
       'SiO3= (metasilicate)', 'Total alkalinity (TA)', 'Chlorophyll concentration', 'Fluorescence (DOM)', 'Bisulfide',
       'Total Dissolved Gas Pressure', 'Sea water oxidation', 'Ocean suspended sediments concentration', 'Particle size',
       'Particle settling velocity', 'Backscatter', 'Diffuse attenuation coefficient (DAC), turbidity'}
BIO = {'Plankton', 'Video footage', 'Ambient noise/sound'}
# OceanOPS network tags that mark transport arrays, by kind
T_KIND = [('strait', {'DAVIS STRAIT', 'BERING STRAIT', 'DENMARKSTRAIT', 'ASOF', 'NACLIM', 'THOR', 'INDONESIAN THROUGHFLOW', 'INSTANT'}),
          ('overturning', {'RAPID-MOC', 'MOVE', 'OSNAP', 'WBTS', 'OVIDE'}),
          ('boundary', {'EAST AUSTRALIAN CURRENT'}),
          ('transport', {'OS-TRANSPORT'})]
goals = []
for sid, g in P.groupby('site_id'):
    nets = collections.Counter(n for ns in g.nets for n in ns)
    vars_ = set(I[I.site_id == sid].variable)
    kind = next((k for k, tags in T_KIND if tags & set(nets)), None)
    goals.append(dict(site_id=int(sid), site=names[sid],
                      lat=round(float(g.lat.median()), 3) if g.lat.notna().any() else None,
                      lon=round(float(g.lon.median()), 3) if g.lon.notna().any() else None,
                      first_year=int(g.y0.min()) if g.y0.notna().any() else None,
                      last_year=int(g.y1.max()) if g.y1.notna().any() else None,
                      current=int(g.status.isin(CURRENT).sum()), platforms=int(g.id.nunique()),
                      networks=[k for k, _ in nets.most_common()],
                      bgc=sorted(vars_ & BGC), bio=sorted(vars_ & BIO), transport=kind))
with open(os.path.join(OUT, 'goals.json'), 'w') as f:
    json.dump(goals, f, separators=(',', ':'))
with open(os.path.join(OUT, 'meta.json'), 'w') as f:
    json.dump(meta, f, indent=1)
print(json.dumps(meta, indent=1))
