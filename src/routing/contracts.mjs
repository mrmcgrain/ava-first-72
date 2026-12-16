import { z } from 'zod';

export const journeyRequestSchema = z.object({
  resource_id: z.string().trim().min(1).max(160),
  origin: z.string().trim().min(4).max(200).describe('Combine the caller’s public landmark or both cross streets with their city, e.g. 19th Ave & Camelback Rd, Phoenix. No home address needed.'),
  confirm_locations: z.boolean(),
  destination_entrance: z.string().trim().min(4).max(200).optional(),
  accepts_long_walk: z.boolean().optional().describe('True only if the client explicitly accepts longer walking without a numeric maximum. A stated limit still applies.'),
  max_walk_minutes: z.number().int().min(0).max(120).optional().describe('Caller-reported total walking time across all legs. Omit when only a distance is given.'),
  max_walk_miles: z.number().min(0).max(10).optional().describe('Caller-reported total walking distance in miles, including transfers. Use 0.5 for half a mile. Do not infer a time limit.'),
  walking_pace: z.enum(['standard', 'slow']).optional(),
  intake_cutoff: z.object({
    local_date: z.iso.date(),
    local_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    confirmed_by_caller: z.literal(true),
  }).strict().optional(),
}).strict();

const { $schema, ...parameters } = z.toJSONSchema(journeyRequestSchema);
export const journeyTool = Object.freeze({
  type: 'function', name: 'luna_plan_journey',
  description: 'Plan a bus/walking trip NOW to a physical resource returned by Luna in this conversation. Use its exact resource_id. For a public Phoenix or Mesa probation or parole office, use the caller-reported public starting point and return the planned trip when available. First call with confirm_locations=false and the caller-reported address or landmark. If the result is needs_confirmation, read back BOTH matched locations and ask the caller to confirm before calling with confirm_locations=true. If the listing specifies a different entrance, provide its caller/provider-confirmed address or cross streets in destination_entrance; the backend checks it is near the selected site. Never infer an assigned office. Pass a dated intake_cutoff only when the caller explicitly confirms that intake deadline; office closing hours alone are insufficient. Unknown cutoffs remain unknown. Supply only caller-reported walking limits or pace. The server calculates routes, updates, transfers and arrival comparison; do not invent any of them.',
  parameters,
});
