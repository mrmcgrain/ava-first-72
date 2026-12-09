// App-owned capability declarations, shared by health and the scope dashboard.
export const capabilities = Object.freeze({
  resource_search: true, routing: false, combined_plans: false, persistence: false,
  transfers: false, meeting_search: false, public_contacts: true, sms: false, phone: false, device_location: false,
});

export function scopeFeatures(config) {
  return [
    { key: 'voice', label: 'Browser voice conversation', enabled: Boolean(config.apiKey), detail: 'Ava listens and speaks through your browser. Voice is processed by OpenAI online.' },
    { key: 'resource_search', label: 'Resource lookup through Luna', enabled: capabilities.resource_search, detail: 'Only enabled service gates can return provider listings. Listed facts need confirmation.' },
    { key: 'meeting_search', label: 'Recovery meeting search', enabled: config.meetingSearch?.available() || false, detail: config.meetingSearch?.available() ? 'Published in-person and hybrid AA and NA meetings in metro Phoenix. Confirm the schedule before travelling.' : 'The private metro Phoenix meeting pilot is unavailable or needs a source refresh.' },
    { key: 'public_contacts', label: 'UA, probation and parole contacts', enabled: capabilities.public_contacts && config.fictional === false, detail: 'Luna can return public contacts in enabled gates. Unresolved source discrepancies stay on review hold. A directory does not establish a caller\'s assigned office.' },
    { key: 'routing', label: 'Walking and bus directions', enabled: Boolean(config.transitEnabled) && config.fictional === false, detail: config.transitEnabled ? 'Calculates a trip after confirming the start and destination. Compares arrival with a caller-confirmed intake deadline using a ten-minute buffer. Unknown deadlines stay unknown; fares and admission are not confirmed.' : 'Routes, travel times, fares and arrival before intake have not been calculated.' },
    { key: 'combined_plans', label: 'A plan across several services', enabled: capabilities.combined_plans, detail: 'Ava cannot build or verify a combined itinerary yet.' },
    { key: 'persistence', label: 'Saved plans and return history', enabled: capabilities.persistence, detail: 'The app keeps temporary conversation context only. It clears when the session ends.' },
    { key: 'sms', label: 'Text messages', enabled: capabilities.sms, detail: 'Sending plans, reminders or private return codes is not enabled.' },
    { key: 'phone', label: 'Telephone calls and human transfers', enabled: capabilities.phone || capabilities.transfers, detail: 'The pilot runs in the browser. It cannot dial a provider or transfer the caller.' },
    { key: 'device_location', label: 'Automatic device location', enabled: capabilities.device_location, detail: 'Ava uses the city, ZIP or landmark the caller supplies.' },
  ];
}
