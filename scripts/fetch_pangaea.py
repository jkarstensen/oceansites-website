"""Harvest PANGAEA datasets at OceanSITES sites and rebuild data/pangaea.json.

Usage: python scripts/fetch_pangaea.py sites/data/sites.json data/pangaea.json

Queries PANGAEA's public Elasticsearch index (ws.pangaea.de) per site with a
bounding box around the site, keeps datasets from moorings, sediment traps,
current meters and other moored instruments (ship-based data excluded, except
the HOT programme at ALOHA and all OBSEA observatory data), then reads each
kept dataset's metadata XML for its title and parameter names.
The selection mirrors the one used to build the first list on 3 Dec 2026.
"""
import json, math, os, re, subprocess, sys, tempfile, time, urllib.request
import xml.etree.ElementTree as ET

ES = 'https://ws.pangaea.de/es/pangaea/panmd/_search'
UA = 'oceansites.org site inventory (projectoffice@oceansites.org)'

STRONG = re.compile(r'mooring|^trap$|trap, sediment$|sediment trap|current meter|rcm\d|seaguard|doppler current sensor|microcat|inverted echo|temperature recorder|sono\.vault|upward looking sonar|^buoy$|meteorological buoy', re.I)
WEAK = re.compile(r'adcp|acoustic doppler current profil|thermistor chain|observatory|awac|aquadopp', re.I)
SHIP = re.compile(r'shipboard|vessel|lowered|ladcp|underway|thermosalinograph|xbt|ctd/rosette|socat|cruise track|world ocean atlas|reanalysis|globalview|multicorer|box corer|gravity corer|net,|plankton net|bottle', re.I)
NOT_MOORED = re.compile(r'drifting|floating|ice', re.I)
DROP_PARAMS = {'Event label', 'Date/Time of event', 'Elevation of event', 'Latitude of event', 'Longitude of event',
               'Sample code/label', 'Comment', 'Optional event label', 'Station label', 'Campaign of event'}
FIELDS = ['URI', 'agg-author', 'agg-pubYear', 'agg-method', 'agg-campaign', 'agg-project', 'minDateTime', 'maxDateTime',
          'minElevation', 'maxElevation', 'nDataPoints', 'meanPosition',
          'northBoundLatitude', 'southBoundLatitude', 'eastBoundLongitude', 'westBoundLongitude']


def es(body, tries=4):
    data = json.dumps(body).encode()
    for k in range(tries):
        try:
            req = urllib.request.Request(ES, data=data, headers={'Content-Type': 'application/json', 'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.load(r)
        except Exception as e:
            if k == tries - 1:
                raise
            print('  retry after', e, file=sys.stderr)
            time.sleep(5 * (k + 1))


def lst(v):
    return v if isinstance(v, list) else ([] if v is None else [v])


def box(lat, lon, d):
    return {'geo_bounding_box': {'meanPosition': {
        'top_left': {'lat': min(90, lat + d), 'lon': max(-180, lon - d)},
        'bottom_right': {'lat': max(-90, lat - d), 'lon': min(180, lon + d)}}}}


def keep(name, x):
    m = lst(x.get('agg-method'))
    if name == 'OBSEA':
        return True
    if name == 'ALOHA' and (any('HOT' in v for v in m) or
                            re.search('HOT|ALOHA', ' '.join(lst(x.get('agg-campaign')) + lst(x.get('agg-project'))))):
        return True
    strong = any(STRONG.search(v) and not NOT_MOORED.search(v) for v in m)
    ship = any(SHIP.search(v) for v in m)
    if strong:
        return not ship or any(re.search('mooring|trap', v, re.I) for v in m)
    return not ship and any(WEAK.search(v) for v in m)


def local(tag):
    return tag.rsplit('}', 1)[-1]


def parse_xml(s):
    title, params, lic = '', [], ''
    try:
        root = ET.fromstring(s)
    except ET.ParseError:
        return title, params, lic
    for el in root.iter():
        t = local(el.tag)
        if t == 'citation' and not title:
            for c in el:
                if local(c.tag) == 'title':
                    title = (c.text or '').strip()
                    break
        elif t == 'matrixColumn' and el.get('source') != 'geocode':
            p = next((c for c in el if local(c.tag) == 'parameter'), None)
            if p is not None:
                n = next((c for c in p if local(c.tag) == 'name'), None)
                if n is not None and n.text:
                    params.append(n.text.strip())
        elif t == 'license' and not lic:
            n = next((c for c in el if local(c.tag) in ('label', 'name')), None)
            lic = (n.text or '').strip() if n is not None else ''
    seen = set()
    params = [p for p in params if not (p in seen or seen.add(p)) and p not in DROP_PARAMS]
    return title, params, lic


def main(sites_file, out):
    sites = [[s['site_id'], s['site'], s['lat'], s['lon']] for s in json.load(open(sites_file))
             if s.get('lat') is not None and s.get('lon') is not None]
    found, best = {}, {}
    for i, (sid, name, la, lo) in enumerate(sites):
        d = 0.05 if name == 'OBSEA' else 0.5
        j = es({'size': 5000, 'query': {'bool': {'filter': [box(la, lo, d)]}}, '_source': FIELDS})
        for h in j.get('hits', {}).get('hits', []):
            x = h['_source']
            if not keep(name, x):
                continue
            if (x.get('northBoundLatitude', 0) - x.get('southBoundLatitude', 0)) > 2 or \
               abs(x.get('eastBoundLongitude', 0) - x.get('westBoundLongitude', 0)) > 2:
                continue  # regional or global compilations
            p = x.get('meanPosition') or {}
            dist = math.hypot(p.get('lat', 0) - la, (p.get('lon', 0) - lo) * math.cos(math.radians(la)))
            if h['_id'] not in best or dist < best[h['_id']][1]:
                best[h['_id']] = (sid, dist)
                found[h['_id']] = x
        if i % 50 == 0:
            print(f'{i}/{len(sites)} sites, {len(found)} datasets so far')
        time.sleep(0.2)
    ids = list(found)
    meta = {}
    for k in range(0, len(ids), 100):
        j = es({'size': 100, 'query': {'ids': {'values': ids[k:k + 100]}}, '_source': ['xml']})
        for h in j.get('hits', {}).get('hits', []):
            meta[h['_id']] = parse_xml(h['_source'].get('xml', ''))
        time.sleep(0.2)
    raw = []
    for k in ids:
        x = found[k]
        t, pars, lic = meta.get(k, ('', [], ''))
        p = x.get('meanPosition') or {}
        raw.append([int(k), best[k][0], t, '; '.join(lst(x.get('agg-author'))[:3]), x.get('agg-pubYear'),
                    (x.get('minDateTime') or '')[:10], (x.get('maxDateTime') or '')[:10],
                    x.get('minElevation'), x.get('maxElevation'), x.get('nDataPoints'), pars,
                    lst(x.get('agg-method')), lic, [p.get('lat'), p.get('lon')]])
    print(len(raw), 'datasets harvested')

    # safety: do not replace a good list with a broken harvest
    if os.path.exists(out):
        old = len(json.load(open(out)).get('ds', []))
        if len(raw) < 0.7 * old:
            sys.exit(f'Only {len(raw)} datasets against {old} before; keeping the old list.')

    tmp = tempfile.mkdtemp()
    rf, sf, nf = (os.path.join(tmp, n) for n in ('raw.json', 'sites.json', 'new.json'))
    json.dump(raw, open(rf, 'w'))
    json.dump([[s[0], s[1], s[2], s[3], []] for s in sites], open(sf, 'w'))
    subprocess.run([sys.executable, os.path.join(os.path.dirname(__file__), 'pangaea_build.py'), rf, sf, nf], check=True)

    new = json.load(open(nf))
    if os.path.exists(out):
        old = json.load(open(out))
        if {k: v for k, v in old.items() if k != 'retrieved'} == {k: v for k, v in new.items() if k != 'retrieved'}:
            print('No change in the PANGAEA list.')
            return
    os.replace(nf, out)
    print('Wrote', out)


if __name__ == '__main__':
    main(*sys.argv[1:3])
