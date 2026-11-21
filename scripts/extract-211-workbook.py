"""Preserve the downloaded workbook as a reproducible, lossless JSON catalog.

Requires openpyxl for this offline conversion only. The app reads PostgreSQL.
"""
import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path

import openpyxl


def extract(path):
    book = openpyxl.load_workbook(path, data_only=True)
    rows = lambda name: list(book[name].iter_rows(min_row=2))
    topics = [dict(id=r[0].value, label=r[1].value, subtopic_count=r[3].value) for r in rows('Topics')]
    subtopics = [dict(id=r[0].value, topic_id=r[1].value, label=r[2].value, url=r[3].hyperlink.target) for r in rows('Subtopics')]
    exports = [dict(id=r[0].value, label=r[1].value, source_rows=r[2].value, url=r[3].hyperlink.target, downloaded_at=r[4].value) for r in rows('Exports')]
    topic_ids = {t['label']: t['id'] for t in topics}
    export_ids = {e['label']: e['id'] for e in exports}
    crosswalk = [dict(topic_id=topic_ids[r[0].value], export_id=export_ids[r[1].value], relationship=r[2].value) for r in rows('Topic to export')]
    memberships = [dict(resource_id=r[0].value, export_id=r[1].value, original_row=r[2].value) for r in rows('Resource exports')]
    resources = []
    for row in rows('Resources'):
        v = [c.value for c in row]
        resources.append(dict(id=v[0], fictional=False, name=v[1], description=v[2], eligibility_text=v[3], intake_text=v[4], address=v[5], hours_text=v[6], contact=dict(phone=v[7], website=v[8], email=v[9]), original_review_status=v[10], first_export_id=v[11], review_status='imported_unverified'))
    resource_ids = {r['id'] for r in resources}
    assert len(resource_ids) == len(resources), 'Duplicate resource IDs'
    assert all(m['resource_id'] in resource_ids for m in memberships), 'Unknown resource membership'
    assert all(m['export_id'] in {e['id'] for e in exports} for m in memberships), 'Unknown export'
    assert len({(m['resource_id'], m['export_id'], m['original_row']) for m in memberships}) == len(memberships), 'Duplicate source row'
    counts = Counter(m['export_id'] for m in memberships)
    assert all(counts[e['id']] == e['source_rows'] for e in exports), 'Source row counts do not match'
    return dict(schema_version=1, fictional=False, dataset='211-arizona', workbook_name=path.name, workbook_sha256=sha256(path.read_bytes()).hexdigest(), downloaded_at=exports[0]['downloaded_at'], coverage='Eight downloaded statewide English community guides. Full 211 directory coverage, exact subtopic membership, current availability and ongoing feed access are unverified.', topics=topics, subtopics=subtopics, topic_exports=crosswalk, exports=exports, resources=resources, memberships=memberships)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('workbook', type=Path)
    parser.add_argument('--output', type=Path, default=Path(__file__).resolve().parents[1] / 'catalog/211-arizona.json')
    args = parser.parse_args()
    data = extract(args.workbook)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'resources': len(data['resources']), 'memberships': len(data['memberships']), 'exports': len(data['exports']), 'topics': len(data['topics']), 'subtopics': len(data['subtopics']), 'workbook_sha256': data['workbook_sha256']}))
