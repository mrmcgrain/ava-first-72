import { createHash, timingSafeEqual } from 'node:crypto';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { gateDefinitions } from './211-policy.mjs';
import { contactGroups } from './public-contacts.mjs';

const keys = [...gateDefinitions, ...contactGroups].map(({ key }) => key).concat('AA', 'NA');
export const gateChange = z.object({
  channel: z.enum(['web', 'sip']),
  key: z.enum(keys),
  enabled: z.boolean(),
}).strict();
const overrides = z.partialRecord(z.enum(keys), z.boolean());
const stateSchema = z.object({ web: overrides, sip: overrides }).strict();

export async function openChannelGates(directory, adminHash) {
  if (!directory && !adminHash) return null;
  if (!directory || !/^[a-f0-9]{64}$/.test(adminHash || '')) {
    throw new Error('Channel gate controls need a state directory and an administrator key hash.');
  }
  const file = join(directory, 'channel-gates.json');
  let state = { web: {}, sip: {} };
  try {
    state = stateSchema.parse(JSON.parse(await readFile(file, 'utf8')));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  let pending = Promise.resolve();
  return {
    current: () => state,
    authorized(key) {
      if (!key) return false;
      return timingSafeEqual(createHash('sha256').update(key).digest(), Buffer.from(adminHash, 'hex'));
    },
    set(change) {
      const { channel, key, enabled } = gateChange.parse(change);
      const update = pending.then(async () => {
        const next = { ...state, [channel]: { ...state[channel], [key]: enabled } };
        await writeFile(file + '.tmp', JSON.stringify(next) + '\n', { mode: 0o600 });
        await rename(file + '.tmp', file);
        state = next;
        return state;
      });
      pending = update.catch(() => {});
      return update;
    },
  };
}

export function channelCatalog(catalog, current) {
  const apply = (data) => ({
    ...data,
    gates: data.gates?.map((gate) => ({ ...gate, enabled: current()[gate.key] ?? gate.enabled })),
  });
  return {
    ...catalog,
    snapshot: async () => apply(await catalog.snapshot()),
    contactInventory: catalog.contactInventory && (async () => apply(await catalog.contactInventory())),
  };
}

export function channelMeetings(search, current) {
  if (!search) return null;
  return {
    search(request, wanted) {
      const allowed = new Set([...wanted].filter((program) => current()[program] !== false));
      if (!allowed.size) {
        return { kind: 'recovery_meetings', status: 'unavailable', candidates: [], directories: [], reason: 'Meeting search for the requested fellowship is off on this channel.' };
      }
      return search.search(request, allowed);
    },
    resolve(id) {
      const result = search.resolve(id);
      return result && current()[result.fellowship] !== false ? result : null;
    },
  };
}
