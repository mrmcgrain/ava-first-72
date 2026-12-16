"""Build public origin hints from the same OpenStreetMap extract as OTP.
Usage: python scripts/build-origin-index.py .local/transit/graph/phoenix.osm.pbf catalog/origins.json.gz
Requires pyosmium. Derived data © OpenStreetMap contributors, ODbL 1.0.
"""
import gzip
import itertools
import json
import sys
from collections import Counter, defaultdict
import osmium

# Address tags supply neighborhood-level city hints, never private output addresses.
cells = defaultdict(Counter)
streets = defaultdict(set)
points = {}
places = set()
roads = set('trunk primary secondary tertiary residential unclassified living_street pedestrian'.split())
public = set('amenity leisure tourism shop public_transport railway office aeroway'.split())
def cell(lat, lon):
    return round(lat * 300), round(lon * 250)

for obj in osmium.FileProcessor(sys.argv[1]).with_locations().with_filter(osmium.filter.KeyFilter('addr:city', 'name')):
    t = obj.tags
    name, city = t.get('name'), t.get('addr:city')
    if obj.is_way() and name and t.get('highway') in roads:
        for n in obj.nodes:
            if n.location.valid():
                streets[n.ref].add(name)
                points[n.ref] = (n.lat, n.lon)
    if not (city or (name and any(k in t for k in public))):
        continue
    if obj.is_node():
        lat, lon = obj.location.lat, obj.location.lon
    elif obj.is_way() and obj.is_closed() and all(n.location.valid() for n in obj.nodes):
        nodes = list(obj.nodes)[:-1]
        if not nodes:
            continue
        lat = sum(n.lat for n in nodes)/len(nodes)
        lon = sum(n.lon for n in nodes)/len(nodes)
    else:
        continue
    if city:
        cells[cell(lat, lon)][city.title()] += 1
    if name and any(k in t for k in public) and t.get('access') != 'private' and t.get('amenity') != 'shelter':
        places.add((name, '', city or '', lat, lon))

def nearby(lat, lon):
    x, y = cell(lat, lon)
    if cells.get((x,y)):
        return cells[x,y].most_common(1)[0][0]
    counts = Counter()
    for i,j in itertools.product(range(-2,3),repeat=2):
        for c,n in cells.get((x+i,y+j),{}).items():
            counts[c] += min(10,n)/(i*i+j*j)
    return counts.most_common(1)[0][0] if counts else ''

for key, names in streets.items():
    for a,b in itertools.combinations(sorted(names),2):
        places.add((a,b,'',*points[key]))
rows = [[a,b,c or nearby(lat,lon),round(lat,6),round(lon,6)] for a,b,c,lat,lon in sorted(places)]
with gzip.GzipFile(sys.argv[2], 'wb', mtime=0) as out:
    out.write(json.dumps([r for r in rows if r[2]],separators=(',',':')).encode())
print(len(rows), 'locations processed')
