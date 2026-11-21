export { searchTool } from '../luna/contracts.mjs';

// Append only scoped guidance. Keep the session's accuracy and guest rules intact.
export function guidanceFor(output) {
  if (output.status === 'error') return 'Luna could not complete the lookup. Say so plainly. Do not give a provider recommendation or invent a route.';
  if (output.fictional === false) return output.status === 'no_match'
    ? 'No matching listing was found in the downloaded 211 guides. Explain that this is a limited dated catalog. Do not invent a provider or claim a live directory search. The app cannot transfer to a human.'
    : 'Use only the returned real 211 listing facts. Explain one call-first contact and attribute published hours and requirements to the downloaded listing. Current availability, eligibility, hours and travel need confirmation. No eligible primary or backup is asserted. Do not call these providers fictional or promise access. Pause to check understanding.';
  if (output.status === 'no_match') return 'Luna found no reviewed matching resource that passed screening. Explain the no-match honestly. Do not invent a primary, backup or route. The demo cannot connect a human operator.';
  if (!output.primary) return 'Luna returned records with unresolved eligibility questions. Ask the returned clarification before calling any option eligible. Explain the fictional demo and unavailable routing. Do not fabricate missing facts.';
  return 'Use only Luna\'s returned facts. Explain the reviewed fictional primary meal record in short natural speech, disclose unknown supply and uncalculated travel feasibility, and give the returned fictional backup if useful. Make clear this is practice and nobody should call or travel to the fictional sites. Pause to check understanding. Do not say a service was received, a plan was saved or a route was calculated.';
}
