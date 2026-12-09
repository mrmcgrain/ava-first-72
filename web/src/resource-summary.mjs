export function mergeShareableFindings(previous, result) {
  if (!result) return {};
  if (result.kind === 'transit_journey') {
    const findings = { ...previous };
    const id = `journey:${result.resource_id}`;
    delete findings[id];
    const trip = result.itineraries?.[0];
    if (result.status === 'planned' && result.resource && trip) {
      findings[id] = { id, name: `Bus directions to ${result.resource.name}`, trip };
    }
    return findings;
  }

  const listings = (result.candidates ?? []).map((record) => ({
    ...record,
    fictional: result.fictional !== false,
  }));
  return { ...previous, ...Object.fromEntries(listings.map((record) => [record.id, record])) };
}

export function listingSummary(record) {
  if (record.source?.kind === 'official_meeting_directory') {
    return [
      record.name, record.address,
      `Listed meeting start: ${phoenixTime.format(new Date(record.starts_at))} Phoenix time.`,
      `Confirm the schedule and entrance: ${record.source.url}`,
    ].filter(Boolean).join('\n');
  }
  const phones = record.phones?.map(({ number, label }) => `${label}: ${number}`).join('\n')
    || record.contact?.phone;
  return [
    record.name,
    record.address,
    phones,
    record.contact?.website,
    record.hours_text && `Listed hours: ${record.hours_text}`,
    record.fictional ? null : 'Call first to confirm hours, intake and availability.',
    record.source?.kind === 'official_public_contact' && 'Confirm the assigned office or provider before reporting.',
  ].filter(Boolean).join('\n');
}

const phoenixTime = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Phoenix', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
});

export function journeySummary({ name, trip }) {
  const busSteps = trip.legs.filter((leg) => leg.mode === 'bus').map((leg) => {
    const direction = leg.headsign ? ` toward ${leg.headsign}` : '';
    return `Bus ${leg.route}${direction}: board at ${leg.from.name} around ${phoenixTime.format(new Date(leg.start_at))}, exit at ${leg.to.name}.`;
  });
  return [
    `${name} (first route option)`,
    ...busSteps,
    `Estimated arrival: ${phoenixTime.format(new Date(trip.arrival_at))} Phoenix time. About ${trip.walk_minutes} minutes of walking.`,
    trip.meeting_arrival ? 'Recheck the route and confirm the meeting schedule before leaving.' : 'Recheck the route and confirm intake before leaving.',
  ].join('\n');
}

export function smsRecipient(value) {
  const normalized = value.trim().replace(/[\s().-]/g, '');
  if (/^\d{10}$/.test(normalized)) return `+1${normalized}`;
  if (/^1\d{10}$/.test(normalized)) return `+${normalized}`;
  return /^\+[1-9]\d{7,14}$/.test(normalized) ? normalized : '';
}
