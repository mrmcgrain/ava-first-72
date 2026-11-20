export { searchTool } from '../luna/contracts.mjs';

// Append only scoped guidance. Keep the session's accuracy and guest rules intact.
export function guidanceFor(output) {
  if (output.status === 'error') return 'Luna could not complete the lookup. Say so plainly. Do not give a provider recommendation or invent a route.';
  if (output.status === 'no_match') return 'Luna found no reviewed matching resource that passed screening. Explain the no-match honestly. Do not invent a primary, backup or route. The demo cannot connect a human operator.';
  if (!output.primary) return 'Luna returned records with unresolved eligibility questions. Ask the returned clarification before calling any option eligible. Explain the fictional demo and unavailable routing. Do not fabricate missing facts.';
  return 'Use only Luna\'s returned facts. Explain the reviewed fictional primary meal record in short natural speech, disclose unknown supply and uncalculated travel feasibility, and give the returned fictional backup if useful. Make clear this is practice and nobody should call or travel to the fictional sites. Pause to check understanding. Do not say a service was received, a plan was saved or a route was calculated.';
}
