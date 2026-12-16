import { phoenixStation } from './greyhound.mjs';
import { publicOrigin } from './public-origin.mjs';
import { randomUUID } from 'node:crypto';
import { journeyRequestSchema } from './contracts.mjs';
import { createGeocoder, withinBounds } from './geocode.mjs';

const phoenix = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Phoenix', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
const local = (at) => Object.fromEntries(phoenix.formatToParts(new Date(at)).map((p) => [p.type, p.value]));
const iso = (at) => new Date(Number(at)).toISOString();
export const ARRIVAL_BUFFER_MINUTES = 10;
// Pin from the Mesa location's Get Directions link at https://averhealth.com/locations/.
// It identifies the site, not a separately verified suite entrance.
const MESA_AVERHEALTH = {
  id: 'averhealth-mesa-country-club',
  address: '423 N. Country Club Dr. Suite 19, Mesa, AZ 85201',
  lat: 33.4230854,
  lon: -111.8393347,
};
const PATH_TYPES = new Set(['sidewalk', 'path', 'footpath', 'parking aisle', 'crosswalk']);


export function assessIntake(arrival, cutoff, now = Date.now()) {
  if (!cutoff?.confirmed_by_caller) return { status: 'unknown', recommended_for_cutoff: false, reason: 'No confirmed intake deadline is available. Published office or service closing hours are not an intake cutoff.' };
  const p = local(now);
  const today = `${p.year}-${p.month}-${p.day}`;
  if (cutoff.local_date !== today) return { status: 'unknown', recommended_for_cutoff: false, reason: 'This route leaves now. Confirm today\'s intake deadline rather than reusing a different day.' };
  const deadline = new Date(`${cutoff.local_date}T${cutoff.local_time}:00-07:00`).getTime();
  if (!Number.isFinite(deadline) || !Number.isFinite(Number(arrival))) return { status: 'unknown', recommended_for_cutoff: false, reason: 'The arrival or intake deadline could not be validated.' };
  const remaining = (deadline - Number(arrival)) / 60_000;
  const status = remaining <= 0 ? 'estimated_after_cutoff' : remaining < ARRIVAL_BUFFER_MINUTES ? 'too_tight' : 'estimated_before_cutoff';
  return {
    status, recommended_for_cutoff: status === 'estimated_before_cutoff',
    arrival_at: iso(arrival), cutoff_at: iso(deadline), timezone: 'America/Phoenix',
    cutoff_basis: 'caller_confirmed', margin_minutes: Math.floor(remaining), buffer_minutes: ARRIVAL_BUFFER_MINUTES,
    reason: status === 'estimated_after_cutoff' ? 'The estimated arrival is at or after the intake cutoff the caller gave. Find another option.'
      : status === 'too_tight' ? 'The estimated arrival leaves less than ten minutes before the cutoff. Treat this option as too tight and look for an alternative.'
      : 'The estimated arrival is at least ten minutes before the intake cutoff the caller gave. This is an estimate conditional on that deadline, current service and provider confirmation, not a promise of admission.',
  };
}

export const PLAN_QUERY = `query AvaJourney($from: InputCoordinates!, $to: InputCoordinates!, $date: String!, $time: String!, $speed: Float!, $distance: Float!, $scheduled: Boolean!) {
  plan(from:$from, to:$to, date:$date, time:$time, arriveBy:false,
    transportModes:[{mode:WALK},{mode:BUS}], walkSpeed:$speed, maxWalkDistance:$distance,
    boardSlack:120, alightSlack:30, minTransferTime:300, maxTransfers:2,
    searchWindow:7200, numItineraries:5, omitCanceled:true, ignoreRealtimeUpdates:$scheduled) {
    routingErrors { code description }
    itineraries { startTime endTime duration walkTime walkDistance numberOfTransfers
      legs { mode startTime endTime duration distance realTime transitLeg headsign serviceDate
        route { gtfsId shortName longName } trip { gtfsId tripHeadsign }
        from { name lat lon stop { gtfsId code name } }
        to { name lat lon stop { gtfsId code name } }
        steps { distance streetName relativeDirection absoluteDirection bogusName }
        alerts { alertHeaderText alertDescriptionText alertEffect }
      }
    }
  }
}`;

function freshTrip(leg, update, at) {
  if (!update) return false;
  const id = leg.trip?.gtfsId?.replace(/^VM:/, '');
  const date = leg.serviceDate?.replaceAll('-', '');
  return [...update.freshTrips].some((key) => {
    const [trip, serviceDate, startTime] = key.split('|');
    // Frequency instances with a startTime require a richer instance match.
    // Use the schedule rather than claiming an unverified realtime match.
    const timestamp = update.tripTimestamps.get(key);
    return trip === id && (!serviceDate || serviceDate === date) && !startTime && Number.isFinite(timestamp) && at-timestamp <= 90_000 && timestamp-at <= 15_000;
  });
}

export function normalizeItinerary(raw, { departAt, maxWalkMinutes, bounds, updates, alertsFresh, cutoff }) {
  if (!Array.isArray(raw.legs) || !raw.legs.length || raw.legs.length > 12) return null;
  let previous = departAt;
  let walking = 0;
  let meters = 0;
  const legs = [];
  for (const leg of raw.legs) {
    const start = Number(leg.startTime), end = Number(leg.endTime);
    if (!['WALK','BUS'].includes(leg.mode) || !Number.isFinite(start) || !Number.isFinite(end) || end < start || start < previous - 1000
      || !withinBounds(leg.from || {}, bounds) || !withinBounds(leg.to || {}, bounds)) return null;
    previous = end;
    if (leg.mode === 'WALK') {
      walking += (end - start) / 1000;
      meters += Number.isFinite(leg.distance) && leg.distance >= 0 ? leg.distance : NaN;
    }
    if (leg.mode === 'BUS' && (!leg.route?.shortName || !leg.from?.stop || !leg.to?.stop)) return null;
    if (leg.mode === 'BUS' && updates && [...updates.canceledTrips].some((key) => {
      const [id, date] = key.split('|');
      return id === leg.trip?.gtfsId?.replace(/^VM:/,'') && (!date || date === leg.serviceDate?.replaceAll('-',''));
    })) return null;
    if (alertsFresh && (leg.alerts || []).some((a) => ['NO_SERVICE','STOP_MOVED'].includes(a.alertEffect))) return null;
    legs.push({
      mode: leg.mode.toLowerCase(), start_at: iso(start), end_at: iso(end), duration_minutes: Math.ceil((end-start)/60_000),
      distance_meters: Number.isFinite(leg.distance) ? Math.round(leg.distance) : null,
      from: { name: leg.from.name, stop_id: leg.from.stop?.gtfsId || null, stop_code: leg.from.stop?.code || null },
      to: { name: leg.to.name, stop_id: leg.to.stop?.gtfsId || null, stop_code: leg.to.stop?.code || null },
      ...(leg.mode === 'BUS' ? { route: leg.route.shortName, route_name: leg.route.longName, headsign: leg.headsign || leg.trip?.tripHeadsign || null, trip_id: leg.trip?.gtfsId, service_date: leg.serviceDate, basis: leg.realTime && freshTrip(leg, updates, departAt) ? 'live' : 'scheduled' } : {}),
      steps: leg.mode === 'WALK' ? (leg.steps || []).slice(0, 30).map((step) => ({
        street: step.bogusName && !PATH_TYPES.has(step.streetName) ? 'unnamed path' : step.streetName,
        direction: step.relativeDirection || step.absoluteDirection,
        heading: step.absoluteDirection || null,
        distance_meters: Math.round(step.distance || 0),
      })) : [],
      alerts: alertsFresh ? (leg.alerts || []).slice(0, 5).map((a) => ({ title: a.alertHeaderText, description: String(a.alertDescriptionText || '').slice(0, 1000), effect: a.alertEffect })) : [],
    });
  }
  const arrival = Number(raw.endTime);
  if (Math.ceil(walking) > maxWalkMinutes * 60 || !Number.isFinite(arrival) || arrival < previous || arrival - departAt > 4*3600_000) return null;
  const buses = legs.filter((l) => l.mode === 'bus');
  const live = buses.filter((l) => l.basis === 'live').length;
  return {
    departure_at: legs[0].start_at, arrival_at: iso(arrival), duration_minutes: Math.ceil((arrival-departAt)/60_000),
    walk_meters: Number.isFinite(meters) ? meters : null,
    walk_minutes: Math.ceil(walking/60), transfers: Math.max(0,buses.length-1),
    basis: !buses.length ? 'walking_network' : live === buses.length ? 'live' : live ? 'mixed_live_and_schedule' : 'scheduled',
    legs, intake: assessIntake(arrival, cutoff, departAt),
  };
}

export function createJourneyPlanner({ luna, manifest, engineUrl, feeds, fetchImpl = fetch, now = Date.now, geocoder = createGeocoder({ bounds: manifest.bounds }) }) {
  const endpoint = new URL('/otp/gtfs/v1', engineUrl);
  return Object.freeze({
    enabled: true,
    async plan(input, context) {
      const args = journeyRequestSchema.parse(input);
      const base = { kind: 'transit_journey', fictional: false, resource_id: args.resource_id, checked_at: iso(now()), timezone: 'America/Phoenix', itineraries: [], attribution: manifest.attribution };
      if (!context.allowedResourceIds.has(args.resource_id)) return { ...base, status: 'needs_resource', reason: 'Search for and select this resource in the current conversation before planning a trip.' };
      const resource = await luna.resolveJourneyDestination(args.resource_id);
      if (!resource || !resource.address || /po\s*box|confidential|undisclosed|not supplied/i.test(resource.address) || resource.kind === 'department_contact') return { ...base, status: 'unavailable', reason: 'No enabled, undisputed physical destination is available. Confirm the provider\'s physical location first.' };
      const p = local(now());
      const serviceDay = `${p.year}${p.month}${p.day}`;
      base.local_date = `${p.year}-${p.month}-${p.day}`;
      if (serviceDay < manifest.feed_start_date || serviceDay > manifest.feed_end_date) return { ...base, status: 'unavailable', reason: 'The loaded transit schedule does not cover today. It must be refreshed before giving directions.' };
      const publicReportingOffice = ['probation_office', 'community_supervision_office'].includes(resource.kind)
        && resource.source?.kind === 'official_public_contact'
        && ['Mesa', 'Phoenix'].includes(resource.city);
      base.resource = { id: resource.id, name: resource.name, address: resource.address, phone: resource.contact?.phone, intake_instructions: resource.intake_text || null, source: resource.source, confirmation_required: !publicReportingOffice };
      if (resource.kind === 'recovery_meeting') base.meeting = { starts_at: resource.starts_at, source: resource.source };
      if (/enter\s+(?:through|at|on)|entrance\s+(?:at|on|is)/i.test(resource.intake_text || '') && !args.destination_entrance) return { ...base, status:'needs_clarification', reason:'The listing has specific entrance instructions. Confirm that physical entrance address or cross streets and pass destination_entrance before planning. Do not route to a different side of the site.' };
      if (publicReportingOffice && /^(?:phoenix|mesa)(?:\s*,?\s+(?:az|arizona))?$/i.test(args.origin)) {
        return { ...base, status: 'needs_clarification', reason: 'A public starting landmark or intersection is needed for bus directions.' };
      }
      if (!context.locations) context.locations = new Map();
      const mesaAverhealth = resource.id === MESA_AVERHEALTH.id && resource.address === MESA_AVERHEALTH.address;
      let origin, destination;
      try {
        // Sequential calls also preserve Nominatim's service-wide rate limit.
        const cacheKey = 'public-origin:' + args.origin.toLowerCase();
        origin = context.locations.get(cacheKey);
        if (!origin) {
          origin = await publicOrigin(args.origin, manifest.bounds)
            ?? await geocoder.locate(args.origin, context.locations, {purpose:'origin'});
          if (origin.status === 'matched') context.locations.set(cacheKey, origin);
        }
        if (origin.status !== 'matched') return { ...base, status:'needs_clarification',origin,reason:origin.reason };
        // A suite is part of the spoken reporting address. The map indexes the street address.
        const destinationAddress = publicReportingOffice
          ? resource.address.replace(/,\s*(?:suite|ste\.?)\s+[\w-]+(?=,)/i, '')
          : resource.address;
        // Two OSM pins for this exact address are 12 m apart. Use the named
        // building, only while Luna still returns the matching public listing.
        const andreHouse = { lat: 33.44533, lon: -112.08664 };
        destination = resource.id === 'R0592' && resource.name === 'Andre House Dinner Service'
          && resource.address === '213 S 11th Ave, Phoenix, Maricopa, AZ, 85007-3132'
          && withinBounds(andreHouse, manifest.bounds)
          ? { status:'matched', label:resource.address, ...andreHouse, source:'OpenStreetMap contributors (Andre House building)' }
          : mesaAverhealth && withinBounds(MESA_AVERHEALTH, manifest.bounds)
          ? { status: 'matched', label: resource.address, lat: MESA_AVERHEALTH.lat, lon: MESA_AVERHEALTH.lon, source: 'Averhealth location directory map pin' }
          : await geocoder.locate(destinationAddress, context.locations, {purpose:'destination'});
        if (args.destination_entrance && destination.status === 'matched') {
          const entrance = await geocoder.locate(args.destination_entrance, context.locations, {purpose:'origin'});
          if (entrance.status !== 'matched' || Math.hypot((entrance.lat-destination.lat)*111000,(entrance.lon-destination.lon)*93000) > 750) return { ...base,status:'needs_clarification',reason:'The entrance could not be matched near the selected resource. Confirm the physical entrance with the provider; do not choose a different office.' };
          destination = entrance;
          base.resource.entrance_basis = 'caller_or_provider_confirmed';
        }
      } catch { return { ...base, status: 'unavailable', reason: 'The mapping service could not resolve the locations. Do not guess stops or a route. Try again with a precise address.' }; }
      if (origin.status !== 'matched' || destination.status !== 'matched') return { ...base, status: 'needs_clarification', origin, destination, reason: origin.status !== 'matched' ? origin.reason : 'The resource address needs clarification before directions can be given.' };
      const key = JSON.stringify([origin.source === phoenixStation.source ? phoenixStation.label : args.origin, args.resource_id, resource.address, origin.lat, origin.lon, destination.lat, destination.lon]);
      base.locations = { origin, destination };
      if (origin.approximate) base.resource.confirmation_required = true;
      if ((!publicReportingOffice || origin.approximate) && (!args.confirm_locations || context.confirmation?.key !== key || now() - context.confirmation.at > 300_000)) {
        context.confirmation = { key, at: now() };
        return { ...base, status: 'needs_confirmation', reason: (origin.approximate ? 'Explain that the starting point is approximate. ' : '') + 'Read both matched locations and any listed entrance/intake instructions to the caller. Ask whether these are the correct starting point and physical destination, including the assigned office when relevant. If the entrance differs from the matched address, do not give directions until the physical entrance is confirmed. Only after confirmation repeat this tool with confirm_locations=true.' };
      }
      const departAt = now();
      let updates = null, alerts = null;
      [updates, alerts] = await Promise.all([feeds.get('trips').catch(() => null), feeds.get('alerts').catch(() => null)]);
      const speed = args.walking_pace === 'slow' ? .8 : 1.2;
      const mile = 1609.344;
      const maxMeters = args.max_walk_miles == null ? Infinity : args.max_walk_miles * mile;
      // Search broadly enough to explain a longer option. The default is a
      // question threshold, never a reason to abandon the selected destination.
      const searchMinutes = args.max_walk_minutes ?? 120;
      const maxMinutes = args.max_walk_minutes ?? (Number.isFinite(maxMeters) || args.accepts_long_walk ? 120 : 20);
      async function calculate(scheduled) {
        const clock = local(departAt);
        const response = await fetchImpl(endpoint, { method: 'POST', headers: { 'Content-Type':'application/json' }, body: JSON.stringify({ query: PLAN_QUERY, variables: { from: { lat:origin.lat, lon:origin.lon }, to:{ lat:destination.lat, lon:destination.lon }, date:`${clock.year}-${clock.month}-${clock.day}`, time:`${clock.hour}:${clock.minute}:${clock.second}`, speed, distance:Math.min(maxMeters, searchMinutes*60*speed), scheduled } }), signal: AbortSignal.timeout(10_000) });
        if (!response.ok) throw new Error('Journey engine unavailable.');
        const data = await response.json();
        if (data.errors?.length || !Array.isArray(data.data?.plan?.itineraries)) throw new Error('Invalid journey engine result.');
        return data.data.plan;
      }
      let plan;
      try {
        plan = await calculate(!updates);
        // OTP may retain an older snapshot after an upstream failure. Never
        // label that snapshot live or use its times for a cutoff assessment.
        if (plan.itineraries.some((i) => i.legs?.some((l) => l.transitLeg && l.realTime && !freshTrip(l, updates, now())))) {
          plan = await calculate(true);
          if (plan.itineraries.some((i) => i.legs?.some((l) => l.transitLeg && l.realTime))) throw new Error('Unable to obtain a verified scheduled fallback.');
        }
      } catch { return { ...base, status: 'unavailable', reason: 'The journey engine could not calculate a trip. No bus number, boarding step or arrival estimate is available.' }; }
      const valid = plan.itineraries.map((raw) => normalizeItinerary(raw, { departAt, maxWalkMinutes:120, bounds:manifest.bounds, updates, alertsFresh:Boolean(alerts), cutoff:base.meeting ? null : args.intake_cutoff })).filter(Boolean);
      // OTP can return options over its search bound. Enforce total walking
      // across all legs here, after cancellation and itinerary validity checks.
      const itineraries = valid.filter(trip => trip.walk_minutes <= maxMinutes
        && (maxMeters === Infinity || (trip.walk_meters != null && trip.walk_meters <= maxMeters)))
        .sort((a,b) => Number(b.intake.recommended_for_cutoff) - Number(a.intake.recommended_for_cutoff) || Number(a.basis === 'walking_network') - Number(b.basis === 'walking_network') || new Date(a.arrival_at)-new Date(b.arrival_at)).slice(0,3);
      if (base.meeting) {
        for (const trip of itineraries) {
          const margin = (Date.parse(base.meeting.starts_at) - Date.parse(trip.arrival_at)) / 60_000;
          trip.meeting_arrival = {
            status: margin <= 0 ? 'at_or_after_start' : margin < ARRIVAL_BUFFER_MINUTES ? 'too_tight' : 'before_start',
            margin_minutes: Math.floor(margin), buffer_minutes: ARRIVAL_BUFFER_MINUTES,
          };
          delete trip.intake;
        }
      }
      const overLimit = !itineraries.length && valid.filter(trip => trip.walk_minutes > maxMinutes
        || (trip.walk_meters != null && trip.walk_meters > maxMeters))
        .sort((a,b) => a.walk_minutes - b.walk_minutes)[0];
      const retry = !args.accepts_long_walk && !itineraries.length && context.walkAsked !== key && maxMinutes > 0 && maxMeters > 0
        && (overLimit || (!plan.itineraries.length && !plan.routingErrors?.length));
      if (retry) context.walkAsked = key;
      else if (itineraries.length) delete context.walkAsked;
      const limit = [args.max_walk_minutes != null || maxMeters === Infinity ? maxMinutes + ' minutes' : '',
        maxMeters !== Infinity ? args.max_walk_miles + ' miles' : ''].filter(Boolean).join(' and ');
      const walkReason = overLimit
        ? 'One option needs about ' + overLimit.walk_minutes + ' minutes of walking'
          + (overLimit.walk_meters == null ? '' : ' (' + (overLimit.walk_meters / mile).toFixed(2) + ' miles)')
          + ' in total, beyond the limit of ' + limit + '.'
        : 'I found no trip within the current search limits. That does not rule out other service.';
      const question = 'How far are you comfortable walking in total, including transfers? You can give minutes or miles.';
      return {
        ...base, status: itineraries.length ? 'planned' : 'no_route', calculation_id: randomUUID(), itineraries,
        ...(retry ? { walking_question:question } : {}),
        reason: itineraries.length ? 'Calculated from the loaded walking network and Valley Metro schedule, with fresh matching live updates when available.' : walkReason + (retry ? ' ' + question : ''),
        live_updates: { trip_updates: updates ? 'fresh_feed' : 'unavailable', service_alerts: alerts ? 'fresh_feed' : 'unavailable', checked_at: iso(now()) },
        sources: { schedule:manifest.schedule_source, schedule_archive:manifest.schedule_archive, feed_version:manifest.feed_version, valid_through:manifest.feed_end_date, graph_sha256:manifest.graph_sha256, streets:manifest.osm_source },
        warnings: [
          base.meeting ? 'Confirm the published meeting time and entrance with the directory. Arrival times are estimates.' : 'Arrival times are estimates. Provider hours, intake, eligibility and capacity still need confirmation.',
          'The ten-minute buffer is a planning margin, not a guarantee against delays or queues.',
          'Street data does not confirm current construction, pedestrian access, heat conditions or wheelchair accessibility.',
          ...(!updates ? ['Live bus updates could not be verified. Times use the published timetable; delays and cancellations may be missing.'] : []),
          ...(!alerts ? ['Current service alerts could not be checked. Confirm disruptions before travelling.'] : []),
          ...(resource.source?.kind === 'official_public_contact' ? [mesaAverhealth
            ? 'Follow the Averhealth testing notification for individual reporting instructions.'
            : 'The caller must confirm that this physical office is the assigned destination. A route does not establish reporting compliance.'] : []),
        ],
      };
    },
  });
}
