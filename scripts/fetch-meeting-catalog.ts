// Run with Node 24+ built-in TypeScript support and meeting-source-loader.mjs.
// The existing meeting project and its dependencies are read-only references.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { publishMeetingSnapshot } from './publish-meeting-snapshot.mjs';

const root = process.env.MEETING_AGGREGATOR_ROOT || '/mnt/dev/23/nextChapter/NextChapterAssignments/ReEntryApp/meetAggergator';
const source = (file: string) => pathToFileURL(resolve(root, file)).href;
const { sourceRegistry } = await import(source('apps/api/src/sources/registry.ts'));
const { createTimezoneResolver } = await import(source('apps/api/src/timezone.ts'));
const { meetingInputSchema } = await import(source('packages/shared/src/index.ts'));
const fillTimezone = createTimezoneResolver();
const pilot = process.argv.includes('--phoenix-pilot');
const output = resolve(new URL(pilot ? '../catalog/phoenix-meetings.json' : '../catalog/meetings.json', import.meta.url).pathname);
const selected = pilot ? ['phoenix-aa','arizona-na'] : ['phoenix-aa','tucson-aa','arizona-na','arizona-cma','arizona-ma'];
const sources = await Promise.all(selected.map(async (key) => {
  const definition = sourceRegistry[key];
  const directory = pilot && key === 'arizona-na' ? 'https://arizona-na.org/meetings/metro-phoenix-area-meetings/' : definition.url;
  const base = { key, name: definition.name, directory_url: directory, attribution: definition.attribution, fetched_at: new Date().toISOString(), luna_enabled: false };
  try {
    const input = await definition.adapter.fetch();
    const normalized = (await definition.adapter.normalize(input)).map(fillTimezone);
    const meetings: unknown[] = [];
    let rejected = 0;
    for (const row of normalized) {
      const parsed = meetingInputSchema.safeParse(row);
      if (!parsed.success) { rejected++; continue; }
      const { rawSourceData, onlineNotes, ...m } = parsed.data;
      // Do not copy meeting access passwords, contacts or raw feed payloads.
      if (pilot) m.onlineUrl = null;
      if (m.onlineUrl) {
        const url = new URL(m.onlineUrl);
        for (const param of [...url.searchParams.keys()]) if (/pwd|pass|token|secret|auth|key/i.test(param)) url.searchParams.delete(param);
        url.username = ''; url.password = ''; url.hash = '';
        m.onlineUrl = url.toString();
        // Some feeds append passcode instructions in a URL path instead of a
        // query field. Omit those links rather than copying access credentials.
        try { if (/password|passcode|\bpwd\b/i.test(decodeURIComponent(m.onlineUrl))) m.onlineUrl = null; }
        catch { m.onlineUrl = null; }
      }
      const area = pilot && key === 'arizona-na' ? String(rawSourceData?.service_body_bigint ?? '') : null;
      if (area !== null && !/^\d{1,12}$/.test(area)) throw new Error('Published NA row has no valid service-area ID.');
      meetings.push({ ...m, onlineNotes: null, ...(area === null ? {} : { service_area_id: area }), timezone_assumption_note: rawSourceData?.timezoneAssumptionNote || null, timezone_resolution: rawSourceData?.timezoneResolution || null });
    }
    const ids = meetings.map((m: any) => m.sourceMeetingId);
    if (!meetings.length || new Set(ids).size !== ids.length) throw new Error('Invalid complete source batch.');
    return { ...base, status: rejected ? 'partial' : 'success', normalized_count: normalized.length, rejected_count: rejected, meetings };
  } catch (error) {
    console.error(`${key}: ${error instanceof Error ? error.message : 'Fetch or validation failed.'}`);
    return { ...base, status: 'failed', normalized_count: 0, rejected_count: 0, meetings: [], error: 'Fetch or validation failed. Existing stored meetings must be preserved.' };
  }
}));
const provenance = [];
for (const file of ['apps/api/src/sources/registry.ts','apps/api/src/sources/phoenix-aa.ts','apps/api/src/sources/tucson-aa.ts','apps/api/src/sources/arizona-na.ts','apps/api/src/sources/arizona-cma.ts','apps/api/src/sources/arizona-ma.ts','apps/api/src/timezone.ts','packages/shared/src/index.ts']) {
  provenance.push({ file, sha256: createHash('sha256').update(await readFile(resolve(root,file))).digest('hex') });
}
const candidate = {schema_version:1,region:'Arizona',source_project:process.env.MEETING_AGGREGATOR_PROVENANCE || root,adapter_provenance:provenance,sources};
if (pilot) {
  await publishMeetingSnapshot(output, candidate);
} else {
  await mkdir(resolve(output,'..'), {recursive:true});
  const temporary = `${output}.${process.pid}.tmp`;
  await writeFile(temporary,JSON.stringify(candidate,null,2)+'\n');
  await rename(temporary, output);
}
console.log(JSON.stringify(sources.map(({key,status,meetings,rejected_count})=>({key,status,meeting_count:meetings.length,rejected_count})),null,2));
if (sources.some((s)=>s.status==='failed')) process.exitCode=2;
