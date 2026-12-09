import React from 'react';

const clock = (value) => new Date(value).toLocaleTimeString('en-US', { timeZone:'America/Phoenix', hour:'numeric', minute:'2-digit' });
const meetingLabels = { before_start: 'Estimated before meeting starts', too_tight: 'Less than ten minutes before meeting starts', at_or_after_start: 'Estimated at or after meeting starts' };
const labels = { estimated_before_cutoff:'Estimated before intake cutoff', estimated_after_cutoff:'Estimated at or after intake cutoff', too_tight:'Too tight before intake', unknown:'Intake cutoff needs confirmation' };

export default function TransitJourney({ result }) {
  return <div className="transit-journey">
    <p className="resource-label">Walking and Valley Metro bus journey</p>
    <h3>{result.resource?.name || 'Journey lookup'}</h3>
    <p role="status">{result.reason}</p>
    {result.checked_at && <p className="small">Checked {clock(result.checked_at)} MST. Recheck before travelling if time has passed.</p>}
    {result.locations && <dl>
      <div><dt>Start</dt><dd>{result.locations.origin.label}</dd></div>
      <div><dt>Destination</dt><dd>{result.locations.destination.label}</dd></div>
    </dl>}
    {result.status === 'needs_confirmation' && <p className="notice">Confirm both locations with Ava before getting directions.</p>}
    {result.status === 'needs_clarification' && [result.origin,result.destination].flatMap((place) => place?.matches || []).map((place) => <p key={place.label}>{place.label}</p>)}
    {result.itineraries?.map((trip,index) => <article className="resource" key={`${trip.departure_at}-${index}`}>
      <div className="resource-label">Option {index+1} · {trip.basis.replaceAll('_',' ')}</div>
      <h3>Arrive about {clock(trip.arrival_at)} MST</h3>
      <p>{trip.duration_minutes} minutes including waiting · {trip.walk_minutes} minutes walking · {trip.transfers} {trip.transfers===1 ? 'transfer' : 'transfers'}</p>
      {trip.meeting_arrival ? <div className="notice"><strong>{meetingLabels[trip.meeting_arrival.status]}</strong><p>Published start {clock(result.meeting.starts_at)} MST. Confirm the schedule before leaving.</p></div> : <div className="notice"><strong>{labels[trip.intake.status]}</strong><p>{trip.intake.reason}</p>
        {trip.intake.cutoff_at && <p>Caller-confirmed cutoff {clock(trip.intake.cutoff_at)} MST. Estimated margin {trip.intake.margin_minutes} minutes. Planning buffer {trip.intake.buffer_minutes} minutes.</p>}
      </div>}
      <ol className="journey-legs">{trip.legs.map((leg,i) => <li key={i}>
        {leg.mode==='bus' ? <><strong>Bus {leg.route}{leg.headsign ? ` toward ${leg.headsign}` : ''}</strong><p>Board at {leg.from.name}{leg.from.stop_code ? `, stop ${leg.from.stop_code}` : ''}, about {clock(leg.start_at)}. Exit at {leg.to.name}{leg.to.stop_code ? `, stop ${leg.to.stop_code}` : ''}, about {clock(leg.end_at)}.</p><p className="small">{leg.basis==='live' ? 'Live estimate' : 'Published timetable'}</p></> : <><strong>Walk about {leg.duration_minutes} minutes</strong><p>From {leg.from.name} to {leg.to.name}.{leg.distance_meters!==null && ` About ${leg.distance_meters} metres.`}</p>{leg.steps.length>0 && <details><summary>Walking steps</summary><ul>{leg.steps.map((step,j)=><li key={j}>{step.direction?.replaceAll('_',' ').toLowerCase()} on {step.street}, about {step.distance_meters} metres</li>)}</ul></details>}</>}
        {leg.alerts.map((alert,j)=><p className="notice" key={j}>{alert.title || 'Service alert'}: {alert.description}</p>)}
      </li>)}</ol>
    </article>)}
    {result.warnings?.map((warning)=><p className="notice" key={warning}>{warning}</p>)}
    {result.sources && <p className="small">Schedule {result.sources.feed_version}, valid through {result.sources.valid_through}. <a href={result.sources.schedule} target="_blank" rel="noopener noreferrer">Valley Metro source</a>.</p>}
    {result.attribution?.map((text)=><p className="small" key={text}>{text}</p>)}
  </div>;
}
