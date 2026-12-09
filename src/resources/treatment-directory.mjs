import { z } from 'zod';
import data from '../../catalog/metro-phoenix-treatment.json' with { type: 'json' };
import { catalogSummary } from './211-contracts.mjs';

const text = z.string().trim().min(1);
const secureUrl = z.url().refine((value) => new URL(value).protocol === 'https:');
const sources = {
  CARF: 'https://carf.org/find-a-provider/',
  AHCCCS: 'https://www.azahcccs.gov/Members/BehavioralHealthServices/OpioidUseDisorderAndTreatment/Locating_Treatment.html',
  SAMHSA: 'https://www.samhsa.gov/data/report/2025-national-directory-drug-and-alcohol-use-treatment',
};
const listings = z.array(z.object({
  id: text.regex(/^treatment-metro-[a-z0-9-]+$/), name: text, address: text, phone: text,
  levels: z.array(z.enum(['detox', 'outpatient', 'residential'])).min(1),
  description: text, intake: text, provider_url: secureUrl, directory: z.enum(['AHCCCS', 'SAMHSA', 'CARF', 'Provider']),
  directory_url: secureUrl, additional_sources: z.array(secureUrl), checked_at: z.iso.date(),
  intake_address: text.optional(), intake_confirmation: text.optional(), detox_setting: z.enum(['inpatient', 'ambulatory']).optional(),
}).strict()).refine((rows) => new Set(rows.map((row) => row.id)).size === rows.length).parse(data);

const exportId = (directory) => `treatment-${directory.toLowerCase()}`;

export function includeTreatmentDirectory(snapshot) {
  if (!snapshot.gates.some((gate) => gate.key === 'substance-use' && gate.enabled)) {
    return { ...snapshot, imported_summary: catalogSummary(snapshot) };
  }
  // The normalized 211 database remains the original workbook. The private
  // runtime appends these separately sourced records before applying its gate.
  const treatmentResources = listings.map((record) => ({
    id: record.id, name: record.name, fictional: false, address: record.address, description: record.description,
    contact: { phone: record.phone, website: record.provider_url, email: null }, intake_text: record.intake,
    hours_text: null, eligibility_text: null, review_status: 'provider_source_reviewed',
    first_export_id: exportId(record.directory),
    provider_review: {
      url: record.provider_url, checked_at: record.checked_at, scope: 'local', topic: 'general',
      directory: record.directory, directory_url: record.directory_url, additional_sources: record.additional_sources,
      levels: record.levels, intake_address: record.intake_address, intake_confirmation: record.intake_confirmation, detox_setting: record.detox_setting,
    },
  }));
  const treatmentExports = [...new Set(listings.map((row) => row.directory))].map((agency) => ({
    id: exportId(agency), label: agency === 'Provider' ? 'Treatment provider publications' : `${agency} treatment directory`, url: sources[agency] || listings.find((row) => row.directory === agency).directory_url,
    source_rows: listings.filter((row) => row.directory === agency).length,
    downloaded_at: listings.filter((row) => row.directory === agency).map((row) => row.checked_at).sort()[0],
  }));
  return {
    ...snapshot,
    imported_summary: catalogSummary(snapshot),
    resources: [...snapshot.resources, ...treatmentResources],
    exports: [...snapshot.exports, ...treatmentExports],
    memberships: [...snapshot.memberships, ...listings.map((row, index) => ({
      resource_id: row.id, export_id: exportId(row.directory), original_row: index + 1,
    }))],
    resource_gates: [...snapshot.resource_gates, ...listings.map((row) => ({ resource_id: row.id, gate_key: 'substance-use' }))],
  };
}
