import React, { useEffect, useState } from 'react';
import PublicContacts from './PublicContacts.jsx';

const number = (value) => value === null || value === undefined ? '—' : new Intl.NumberFormat('en-US').format(value);
const date = (value, time = false) => {
  if (!value || !Number.isFinite(new Date(value).getTime())) return 'Not available';
  return new Intl.DateTimeFormat('en-US', { timeZone: 'America/Phoenix', month: 'short', day: 'numeric', year: 'numeric', ...(time ? { hour: 'numeric', minute: '2-digit' } : {}) }).format(new Date(value));
};
const webUrl = (value) => { try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) ? url.href : null; } catch { return null; } };

function Status({ enabled, children }) {
  return <span className={`knowledge-status ${enabled ? 'is-enabled' : 'is-gated'}`}><span aria-hidden="true"/>{children || (enabled ? 'Enabled' : 'Gated')}</span>;
}

function AccessStatus({ available, blocked = 'Gated' }) {
  return <Status enabled={available === true}>{available === null ? 'Unknown' : available ? 'Enabled' : blocked}</Status>;
}

function ChannelAccess({ snapshot, onGateChange }) {
  const [adminKey, setAdminKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  async function change(channel, key, enabled) {
    setSaving(true);
    setMessage('');
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}api/knowledge/channel-gates`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-Ava-Admin-Key': adminKey },
        body: JSON.stringify({ channel, key, enabled }),
      });
      if (!response.ok) throw new Error(response.status === 403 ? 'The administrator key was rejected.' : 'The change could not be saved.');
      onGateChange();
      setMessage('Saved. Refreshing access status.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSaving(false);
    }
  }
  function channelCell(channel, configured, row) {
    const policy = snapshot.overrides?.[channel]?.[row.key] ?? row[channel === 'sip' ? 'sipPolicy' : 'webPolicy'];
    const available = channel === 'sip' && 'sipAvailable' in row ? row.sipAvailable : row.available;
    const count = channel === 'web' ? row.webCount : row.sipCount;
    return <td>
      <AccessStatus available={configured && policy !== false && available} blocked={!configured ? 'Unconfigured' : policy === false ? 'Gated' : row.blocked || (available === undefined ? 'Not offered' : row.key === 'sms' ? 'Off' : 'Gated')}/>
      {configured && available && count != null && <small> {number(count)} searchable</small>}
      {snapshot.channel_controls && row.editable && <label className="channel-toggle">
        <input type="checkbox" role="switch" aria-label={`${channel === 'web' ? 'Private web' : '480 phone'} ${row.label}`} checked={policy === true} disabled={!adminKey || saving} onChange={(event) => change(channel, row.key, event.target.checked)}/>
        {policy === true ? 'On' : 'Off'}
      </label>}
    </td>;
  }
  const { channels, fictional, gates, meetings, scope } = snapshot;
  const web = channels.web_configured;
  const sip = channels.sip_configured;
  const route = scope.features.find((feature) => feature.key === 'routing').enabled;
  const meetingRows = ['AA', 'NA'].map((program) => {
    const source = meetings.pilot_sources.find((entry) => entry.program === program);
    return {
      key: program, editable: true, webPolicy: true, sipPolicy: true, label: `${program} meetings`, detail: `${number(source?.available ?? 0)} searchable schedules`,
      available: Boolean(source?.available), blocked: source?.status === 'stale' ? 'Refresh overdue' : 'Unavailable',
      instructions: 'On the hosted VPS, use the real 211 catalog and private Projects origin. Remove AVA_PHOENIX_MEETINGS=0 from /etc/ava-first-72/runtime.env if present and restart ava-first-72. For an overdue or missing snapshot, run “Refresh private Phoenix meetings” in GitHub Actions and wait for deployment.',
    };
  });
  const groups = [
    { label: 'Conversation and tools', rows: [
      { key: 'conversation', label: 'Conversation', available: true, instructions: 'Web: configure provider access on the VPS. Phone: point the Twilio 480 number at Ava’s secure SIP trunk and configure the signed OpenAI Live webhook. Verify with a handset call.' },
      ...meetingRows,
      { key: 'sms', label: 'One-time resource SMS', sipAvailable: channels.sip_sms === true, instructions: 'Phone only. Verify the Twilio campaign and sender pool, then activate summary SMS on the VPS. Test with a caller who confirms their mobile number and explicitly agrees to one text.' },
      { key: 'routing', label: 'Walking and bus directions', available: route, blocked: 'Off', instructions: 'Configure the private OpenTripPlanner service and graph, set AVA_TRANSIT_ENABLED=1 in /etc/ava-first-72/runtime.env, and restart ava-first-72.' },
    ] },
    { label: 'Resource and contact gates', rows: gates.map((gate) => ({
      key: gate.key, label: gate.label, editable: true, available: gate.enabled,
      webPolicy: gate.enabled, sipPolicy: gate.sip_enabled ?? gate.enabled,
      sipAvailable: 'sip_enabled' in gate ? gate.sip_enabled : gate.enabled,
      detail: gate.stored === null ? '' : snapshot.channel_controls
        ? `${number(gate.stored)} stored`
        : `${number(gate.available)} searchable · ${number(gate.stored)} stored`,
      webCount: snapshot.channel_controls ? gate.available : undefined,
      sipCount: gate.sip_available,
      command: !fictional && `npm run catalog:${gate.kind === 'contact' ? 'contact-gate' : 'gate'} -- ${gate.key} on`,
      instructions: fictional ? 'This instance uses practice data.' : gate.kind === 'contact'
        ? 'Use the Ava catalog administrator connection. Records on review hold stay excluded.'
        : 'Review this category, then run with the Ava catalog administrator connection. Catalog defaults apply where an administrator has not set a channel override.',
    })) },
    { label: 'Outside the current release', rows: [
      { key: 'broader-meetings', label: 'Other meeting directories', instructions: 'Stored meeting imports outside the metro Phoenix AA and NA pilot need source review and a code rollout.' },
      { key: 'transfers', label: 'Outbound calls and transfers', instructions: 'Requires a feature rollout.' },
      { key: 'plans', label: 'Combined itineraries and saved history', instructions: 'Requires a feature rollout.' },
      { key: 'location', label: 'Automatic device location', instructions: 'Requires a feature rollout. Ava currently uses a city, ZIP or landmark supplied by the caller.' },
    ] },
  ];
  return <section className="knowledge-card channel-access" aria-labelledby="channel-access-title">
    <div className="knowledge-card-heading"><h2 id="channel-access-title">Access by channel</h2></div>
    <p className="knowledge-description">{fictional ? 'This instance uses fictional practice data. Check the hosted dashboard for live access.' : 'The private web app and 480 line inherit the catalog defaults until an administrator sets a channel override. Phone status reflects the server’s SIP configuration.'}</p>
    {snapshot.channel_controls ? <div className="channel-admin">
      <label htmlFor="channel-admin-key">Administrator key</label>
      <input id="channel-admin-key" type="password" value={adminKey} onChange={(event) => setAdminKey(event.target.value)} autoComplete="off"/>
      {message && <p role="status">{message}</p>}
    </div> : !fictional && <p className="knowledge-description">Dashboard switches require administrator setup on the VPS.</p>}
    <div className="channel-access-table">
      <table>
        <thead><tr><th scope="col">Access</th><th scope="col">Private web <small>Voice and text</small></th><th scope="col">Phone <small>(480) 418-7739</small></th><th scope="col">How to enable</th></tr></thead>
        {groups.map((group) => <tbody key={group.label}>
          <tr className="channel-access-group"><th scope="rowgroup" colSpan={4}>{group.label}</th></tr>
          {group.rows.map((row) => <tr key={row.key}>
            <th scope="row">{row.label}{row.detail && <small>{row.detail}</small>}</th>
            {channelCell('web', web, row)}
            {channelCell('sip', sip, row)}
            <td><details><summary>{row.command ? 'Catalog admin' : 'Setup'}</summary><p>{row.instructions}</p>{row.command && <code>{row.command}</code>}</details></td>
          </tr>)}
        </tbody>)}
      </table>
    </div>
    {!fictional && <p className="knowledge-footnote">Run catalog commands from <code>/srv/ava-first-72/current</code> on the VPS with the catalog administrator’s <code>DATABASE_URL</code>. After changing a gate, refresh this view and start a new conversation or call to test it.</p>}
  </section>;
}

function EnabledListings({ snapshot, refreshId }) {
  const [query, setQuery] = useState('');
  const [offset, setOffset] = useState(0);
  const [page, setPage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q: query, offset: String(offset), limit: '10' });
        const response = await fetch(`${import.meta.env.BASE_URL}api/knowledge/resources?${params}`, { credentials: 'same-origin', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]) });
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (!controller.signal.aborted) setPage(result);
      } catch { if (!controller.signal.aborted) { setPage(null); setError('The enabled listings could not be loaded. Try refreshing the knowledge view.'); } }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }, query ? 250 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, offset, refreshId]);
  return <section className="knowledge-card knowledge-listings" aria-labelledby="enabled-listings-title">
    <div className="knowledge-card-heading"><div><p className="eyebrow">Available to Ava</p><h2 id="enabled-listings-title">Browse resources and public contacts</h2></div><Status enabled>{number(snapshot.enabled_listing_count)} available</Status></div>
    <p className="knowledge-description">Browse the source facts Luna can return. Open a listing to see its published hours, eligibility and intake.</p>
    <label className="knowledge-search-label" htmlFor="knowledge-search">Search listings and contacts</label>
    <div className="knowledge-search"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" strokeWidth="1.7"/><path d="m16 16 4 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg><input id="knowledge-search" type="search" value={query} maxLength={160} placeholder="Provider, city, ZIP or topic" onChange={(event) => { setQuery(event.target.value); setOffset(0); }}/></div>
    <p className="knowledge-results-count" role="status" aria-live="polite">{loading ? 'Searching enabled listings…' : error ? 'Listings unavailable' : page?.total ? `${number(offset+1)} to ${number(Math.min(offset+page.items.length,page.total))} of ${number(page.total)} matching listings` : 'No enabled listings match this search.'}</p>
    {error && <p className="knowledge-error" role="alert">{error}</p>}
    {page && <div className="knowledge-resource-list" aria-busy={loading}>
      {page.items.map((record) => <details className="knowledge-resource" key={record.id}>
        <summary><span className="knowledge-resource-heading"><span className="knowledge-resource-name">{record.name}</span><span className="knowledge-resource-address">{record.address || 'Address not supplied'}</span></span><span className="knowledge-expand" aria-hidden="true">+</span></summary>
        <div className="knowledge-resource-details">
          <p className="knowledge-record-scope">{record.services.join(', ')} · {record.fictional ? 'Fictional practice record' : 'Call-first listing'}</p>
          <p>{record.description || 'No description supplied.'}</p>
          <dl>
            <div><dt>Published hours</dt><dd>{record.hours || 'Not supplied'}</dd></div>
            <div><dt>Eligibility</dt><dd>{record.eligibility || 'Not supplied'}</dd></div>
            <div><dt>Intake</dt><dd>{record.intake || 'Not supplied'}</dd></div>
            <div><dt>Phone</dt><dd>{record.phone || 'Not supplied'}</dd></div>
            {webUrl(record.website) && <div><dt>Website</dt><dd><a href={webUrl(record.website)} target="_blank" rel="noopener noreferrer">{record.website}</a></dd></div>}
            <div><dt>Source</dt><dd>{record.source.name} · {date(record.source.date)}<br/>{record.source.groups.join(', ')}{record.source.provider && <><br/><a href={record.source.provider.url} target="_blank" rel="noopener noreferrer">Provider source</a> · Checked {record.source.provider.checked_at}</>}</dd></div>
          </dl>
          <p className="knowledge-record-caution">{record.fictional ? 'Do not call or travel to fictional sites.' : 'Published details need confirmation. This listing does not confirm current opening, eligibility or availability.'}</p>
        </div>
      </details>)}
      {!page.total && <div className="knowledge-empty"><p>No enabled listing found.</p><span>Try another provider or location. Stored categories behind inactive gates are excluded from this list.</span></div>}
    </div>}
    {page && page.total > 10 && <div className="knowledge-pagination"><button type="button" onClick={() => setOffset(Math.max(0,offset-10))} disabled={loading || offset===0}>Previous listings</button><span>Page {Math.floor(offset/10)+1} of {Math.ceil(page.total/10)}</span><button type="button" onClick={() => setOffset(offset+10)} disabled={loading || offset+10>=page.total}>Next listings</button></div>}
  </section>;
}

export default function KnowledgeScope({ visible, onSnapshot }) {
  const [snapshot, setSnapshot] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!visible) return;
    const controller = new AbortController();
    let pending = false;
    async function refresh() {
      if (pending) return;
      pending = true; setLoading(true); setError('');
      try {
        const response = await fetch(`${import.meta.env.BASE_URL}api/knowledge`, { credentials: 'same-origin', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]) });
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (!controller.signal.aborted) { setSnapshot(result); onSnapshot?.(result); }
      } catch { if (!controller.signal.aborted) setError('Knowledge status could not be refreshed. Any information below is from the last successful check.'); }
      finally { pending = false; if (!controller.signal.aborted) setLoading(false); }
    }
    refresh();
    const timer = setInterval(refresh,30000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [visible,revision,onSnapshot]);
  return <div className="knowledge-view">
    <div className="knowledge-toolbar"><div><span className="knowledge-live-dot" aria-hidden="true"/><span>{snapshot ? `${snapshot.instance === 'local' ? 'Local' : 'Hosted'} instance · Checked ${date(snapshot.checked_at,true)} MST` : 'Checking connected knowledge'}</span></div><button type="button" className="knowledge-refresh" disabled={loading} onClick={() => setRevision((n)=>n+1)}><svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5M19 12a7 7 0 0 0-12-5L4 10m16 4-3 3A7 7 0 0 1 5 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>{loading ? 'Checking…' : 'Refresh status'}</button></div>
    {error && <p className="knowledge-error" role="alert">{error}</p>}
    {!snapshot && loading && <div className="knowledge-loading" role="status">Reading the catalog and current service gates…</div>}
    {!snapshot && !loading && <div className="knowledge-loading">The catalog status is unavailable. Refresh to try again.</div>}
    {snapshot && <>
      <ChannelAccess snapshot={snapshot} onGateChange={() => setRevision((n) => n + 1)}/>
      <div className="knowledge-metrics">
        <div className="knowledge-metric is-primary"><span>Available to Ava</span><strong>{number(snapshot.enabled_listing_count)}</strong><p>Listings in enabled services</p></div>
        <div className="knowledge-metric"><span>211 catalog stored</span><strong>{number(snapshot.catalog_summary.resource_count)}</strong><p>{snapshot.fictional ? 'Synthetic practice records' : 'Distinct downloaded listings'}</p></div>
        <div className="knowledge-metric"><span>Searchable meeting schedules</span><strong>{number(snapshot.meetings.available)}</strong><p>{snapshot.meetings.search_enabled ? 'AA and NA in the Phoenix-area pilot' : 'Meeting search is unavailable'}</p></div>
      </div>
      <div className="knowledge-pilot"><div><p className="eyebrow">Current pilot scope</p><h2>{snapshot.scope.service_labels.length ? snapshot.scope.service_labels.join(' · ') : 'No resource services enabled'}</h2><p>{snapshot.scope.verification_note}</p></div><div className="knowledge-pilot-meta"><span>{snapshot.scope.limits.session_seconds/60} minute sessions · {snapshot.scope.limits.lookups} lookups per session</span></div></div>
      <div className="knowledge-layout">
        <div className="knowledge-main">
          <section className="knowledge-card" aria-labelledby="meeting-inventory-title">
            <div className="knowledge-card-heading">
              <h2 id="meeting-inventory-title">AA and NA meeting search</h2>
              <Status enabled={snapshot.meetings.search_enabled}>{snapshot.meetings.search_enabled ? 'Available in conversation' : 'Search unavailable'}</Status>
            </div>
            <p className="knowledge-description">Ask Ava for a meeting by city or ZIP. These counts are weekly schedules.</p>
            {snapshot.meetings.pilot_sources?.map((source) => <div className="knowledge-meeting-source" key={source.key}>
              <div><h3>{source.program}</h3><p>{source.label} · Updated {date(source.fetched_at)}</p></div>
              <Status enabled={source.available > 0}>{source.status === 'stale' ? 'Refresh overdue' : `${number(source.available)} searchable`}</Status>
            </div>)}
            {snapshot.meetings.status === 'available' && snapshot.meetings.sources.length > 0 && <details className="knowledge-source-note">
              <summary>View imported meeting inventory</summary>
              <p>These are counts from the earlier catalog import. Search uses the refreshed listings above.</p>
              <ul>{snapshot.meetings.sources.map((source) => <li key={source.key}><span>{source.label}</span><span>{number(source.stored)} imported</span></li>)}</ul>
            </details>}
          </section>
          <EnabledListings snapshot={snapshot} refreshId={snapshot.checked_at}/>
          {snapshot.public_contacts && <PublicContacts inventory={snapshot.public_contacts} refreshId={snapshot.checked_at}/>}
          <section className="knowledge-card" aria-labelledby="knowledge-context-title"><div className="knowledge-card-heading"><div><p className="eyebrow">During a conversation</p><h2 id="knowledge-context-title">What Ava receives</h2></div></div><p className="knowledge-description">{snapshot.scope.knowledge_note}</p><div className="knowledge-context">{snapshot.scope.context.map((item,index)=><div key={item.label}><span className="knowledge-step" aria-hidden="true">{index+1}</span><div><h3>{item.label}</h3><p>{item.detail}</p></div></div>)}</div><p className="knowledge-footnote">Conversation context is temporary. The app has no saved personal history or plans.</p></section>
        </div>
        <aside className="knowledge-sidebar" aria-label="Catalog sources">
          <section className="knowledge-card knowledge-source-note" aria-labelledby="source-coverage-title"><p className="eyebrow">Source and freshness</p><h2 id="source-coverage-title">Downloaded knowledge</h2><p>{snapshot.scope.coverage_note}</p>{snapshot.catalog_summary.downloaded_at && <p className="knowledge-source-date">211 snapshot · {date(snapshot.catalog_summary.downloaded_at)}</p>}<details><summary>View downloaded source groups</summary><ul>{snapshot.sources.map((source)=><li key={source.id}><span>{source.label}</span><span>{number(source.source_rows)} source rows</span></li>)}</ul></details><p className="knowledge-footnote">Status is read from this instance and refreshes every 30 seconds. Local and hosted databases are separate copies.</p></section>
        </aside>
      </div>
    </>}
  </div>;
}
