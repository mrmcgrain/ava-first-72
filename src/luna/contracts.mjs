import { z } from 'zod';
import { journeyRequestSchema } from '../routing/contracts.mjs';

const text = z.string().trim().min(1).max(160);
export const searchRequestSchema = z.object({
  needs: z.array(text).min(1).max(8),
  alternative_to: text.optional().describe('Previously returned record ID to exclude when the caller explicitly asks for another option.'),
  origin: z.object({
    description: text,
    confidence: z.enum(['caller_reported', 'unknown']),
  }).strict(),
  meeting_window: z.enum(['next', 'today', 'tonight', 'tomorrow']).optional(),
  constraints: z.object({
    gender: z.enum(['female', 'male', 'nonbinary', 'other']).optional().describe('Self-reported client gender only. Omit when unknown.'),
    age: z.number().int().min(0).max(120).optional(),
    has_photo_id: z.boolean().optional(),
    mobility: z.enum(['walking', 'transit', 'unknown']).optional(),
    max_walk_minutes: z.number().int().min(0).max(180).optional(),
  }).strict(),
}).strict();

/** @typedef {z.infer<typeof searchRequestSchema>} ResourceSearchRequest */
/** @typedef {{status: 'partial'|'no_match'|'error', fictional: true, candidates: object[], sources: object[], uncertainties: string[]}} ResourceSearchResult */

export const toolEnvelopeSchema = z.object({
  name: z.enum(['luna_search_resources', 'luna_plan_journey']),
  call_id: z.string().regex(/^[a-zA-Z0-9_-]{1,200}$/),
  arguments: z.union([z.string().max(8000), searchRequestSchema, journeyRequestSchema]),
}).strict();

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const resourceSchema = z.object({
  id: text,
  fictional: z.literal(true),
  name: text,
  categories: z.array(text).min(1),
  address: text,
  contact: z.object({ phone: z.string().regex(/^602-555-01\d{2}$/), fictional: z.literal(true) }).strict(),
  eligibility: z.object({ min_age: z.number().int().nonnegative(), photo_id_required: z.boolean() }).strict(),
  required_documents: z.array(text),
  appointment_required: z.boolean(),
  intake: z.object({
    timezone: z.literal('America/Phoenix'),
    weekdays: z.array(z.number().int().min(0).max(6)).min(1),
    opens: clock,
    cutoff: clock,
    service_ends: clock,
    valid_from: z.iso.date(),
    valid_through: z.iso.date(),
  }).strict(),
  accessibility: z.string().nullable(),
  unknowns: z.array(text),
  review: z.object({
    status: z.enum(['reviewed', 'pending']),
    reviewed_at: z.iso.datetime({ offset: true }),
    reviewer: text,
    scope: z.literal('synthetic_scenario_only'),
    disputed: z.boolean(),
  }).strict(),
  source: z.object({ id: text, kind: z.literal('authored_fictional_fixture'), locator: text }).strict(),
}).strict().superRefine((record, ctx) => {
  if (!(record.intake.opens < record.intake.cutoff && record.intake.cutoff <= record.intake.service_ends)) {
    ctx.addIssue({ code: 'custom', message: 'Invalid intake window.' });
  }
  if (record.intake.valid_from > record.intake.valid_through) ctx.addIssue({ code: 'custom', message: 'Invalid validity interval.' });
});

export const catalogSchema = z.object({
  schema_version: z.literal(1),
  fictional: z.literal(true),
  categories: z.array(z.object({ key: text, label: text, aliases: z.array(text) }).strict()),
  resources: z.array(resourceSchema),
}).strict().superRefine((catalog, ctx) => {
  const keys = catalog.categories.map((category) => category.key);
  if (new Set(keys).size !== keys.length) ctx.addIssue({ code: 'custom', message: 'Duplicate category key.' });
  const ids = catalog.resources.map((resource) => resource.id);
  if (new Set(ids).size !== ids.length) ctx.addIssue({ code: 'custom', message: 'Duplicate resource ID.' });
  for (const resource of catalog.resources) {
    if (resource.categories.some((key) => !keys.includes(key))) ctx.addIssue({ code: 'custom', message: 'Unknown resource category.' });
  }
});

const { $schema, ...parameters } = z.toJSONSchema(searchRequestSchema);
export const searchTool = Object.freeze({
  type: 'function',
  name: 'luna_search_resources',
  description: 'Ask Luna to search enabled resources or public Averhealth UA, Maricopa adult probation and Arizona state parole/community-supervision contacts by need, name or ID. For metro Phoenix peer meetings use the exact need AA, NA, or 12 step meetings, and set meeting_window when the caller asks for today, tonight or tomorrow. Supply caller-reported city or five-digit ZIP and constraints. Respect gates, source attribution, review holds and returned clarifications. Public contacts do not identify an assigned office or testing schedule. This tool returns listings only; use the separate journey tool for routes when it is enabled. No legal compliance, case lookup or save operation is available.',
  parameters,
});
