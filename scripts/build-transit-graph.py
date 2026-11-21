#!/usr/bin/env python3
"""Build the private Valley Metro OTP graph from already downloaded public inputs.

Requires pyosmium 4.3.2 and Java 25+. Inputs and graph remain outside Git.
No caller locations or upstream API credentials are used by this build.
"""
from pathlib import Path
from datetime import datetime, timezone
from io import TextIOWrapper
import argparse
import csv
import hashlib
import json
import shutil
import subprocess
import sys
import zipfile

parser = argparse.ArgumentParser()
parser.add_argument('--directory', type=Path, required=True)
parser.add_argument('--java', required=True)
parser.add_argument('--osmium-python', type=Path)
parser.add_argument('--schedule-archive-url', default='https://files.mobilitydatabase.org/mdb-147/mdb-147-202611110057/mdb-147-202611110057.zip')
args = parser.parse_args()
base = args.directory.resolve()
if args.osmium_python:
    sys.path.insert(0, str(args.osmium_python.resolve()))
import osmium

gtfs = base / 'valley-metro.gtfs.zip'
osm = base / 'arizona.osm.pbf'
jar = base / 'otp.jar'
graph = base / 'graph'
graph.mkdir(exist_ok=True)
with zipfile.ZipFile(gtfs) as z:
    stops = list(csv.DictReader(TextIOWrapper(z.open('stops.txt'), encoding='utf-8-sig')))
    info = next(csv.DictReader(TextIOWrapper(z.open('feed_info.txt'), encoding='utf-8-sig')))
    routes = list(csv.DictReader(TextIOWrapper(z.open('routes.txt'), encoding='utf-8-sig')))
coords = [(float(s['stop_lon']), float(s['stop_lat'])) for s in stops]
bounds = [min(x for x,y in coords)-.05, min(y for x,y in coords)-.05,
          max(x for x,y in coords)+.05, max(y for x,y in coords)+.05]
def inside(location):
    return location.valid() and bounds[0] <= location.lon <= bounds[2] and bounds[1] <= location.lat <= bounds[3]
out = graph / 'phoenix.osm.pbf'
ways = set()
counts = {'nodes': 0, 'ways': 0, 'relations': 0}
print(json.dumps({'stage':'crop', 'bounds':bounds}), flush=True)
with osmium.BackReferenceWriter(out, ref_src=osm, overwrite=True, remove_tags=False) as writer:
    for obj in osmium.FileProcessor(osm).with_locations():
        if obj.is_node() and inside(obj.location):
            writer.add_node(obj)
            counts['nodes'] += 1
        elif obj.is_way() and any(inside(n.location) for n in obj.nodes):
            writer.add_way(obj)
            ways.add(obj.id)
            counts['ways'] += 1
        elif obj.is_relation() and obj.tags.get('type') in ('restriction', 'multipolygon') and any(m.type == 'w' and m.ref in ways for m in obj.members):
            writer.add_relation(obj)
            counts['relations'] += 1
shutil.copyfile(gtfs, graph / gtfs.name)
(graph/'build-config.json').write_text(json.dumps({'transitFeeds':[{'type':'gtfs','feedId':'VM','source':gtfs.name}]}, indent=2))
def sha(path):
    h = hashlib.sha256()
    with path.open('rb') as f:
        while chunk := f.read(1024*1024): h.update(chunk)
    return h.hexdigest()
manifest = {
    'schema_version':1, 'otp_version':'2.10.0',
    'created_at':datetime.now(timezone.utc).isoformat(),
    'schedule_source':'https://www.phoenixopendata.com/dataset/valley-metro-bus-schedule',
    'schedule_archive':args.schedule_archive_url,
    'schedule_sha256':sha(gtfs),
    'feed_version':info['feed_version'], 'feed_start_date':info['feed_start_date'], 'feed_end_date':info['feed_end_date'],
    'osm_source':'https://download.geofabrik.de/north-america/us/arizona/arizona-latest.osm.pbf',
    'osm_sha256':sha(osm), 'street_extract_sha256':sha(out), 'otp_sha256':sha(jar),
    'bounds':bounds, 'route_count':len(routes), 'stop_count':len(stops), 'crop_counts':counts,
    'attribution':['Route and arrival data provided by permission of Valley Metro','OpenStreetMap contributors, ODbL'],
}
(graph/'manifest.json').write_text(json.dumps(manifest, indent=2)+'\n')
print(json.dumps({'stage':'build', 'crop_counts':counts, 'street_bytes':out.stat().st_size}), flush=True)
subprocess.run([args.java,'-XX:ActiveProcessorCount=4','-Xmx10G','-jar',str(jar),'--build','--save','--abortOnUnknownConfig',str(graph)], check=True)
manifest['graph_sha256'] = sha(graph/'graph.obj')
(graph/'manifest.json').write_text(json.dumps(manifest, indent=2)+'\n')
print(json.dumps({'stage':'complete','graph_bytes':(graph/'graph.obj').stat().st_size,'manifest':str(graph/'manifest.json')}), flush=True)
