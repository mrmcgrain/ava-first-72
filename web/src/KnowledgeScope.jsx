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
            <p className="knowledge-description">Ask Ava for a meeting by city or ZIP in text chat or voice. These counts are weekly schedules.</p>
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
        <aside className="knowledge-sidebar" aria-label="Service gates and feature scope">
          <section className="knowledge-card" aria-labelledby="service-gates-title"><div className="knowledge-card-heading"><div><p className="eyebrow">Knowledge access</p><h2 id="service-gates-title">Resource services and public contacts</h2></div></div><p className="knowledge-description">This table shows which Resource services and public contacts Ava can search.</p><ul className="knowledge-gates">{snapshot.gates.map((gate)=><li key={gate.key}><div><h3>{gate.key === 'substance-use' ? 'Substance-use listings' : gate.label}</h3><span>{number(gate.stored)} stored</span></div><Status enabled={gate.enabled}>{gate.enabled === null ? 'Status unavailable' : gate.enabled ? `${number(gate.available)} searchable` : 'Not searchable'}</Status></li>)}</ul><p className="knowledge-footnote">{snapshot.scope.gates_note}</p></section>
          <section className="knowledge-card" aria-labelledby="feature-scope-title"><div className="knowledge-card-heading"><div><p className="eyebrow">What works now</p><h2 id="feature-scope-title">Feature scope</h2></div></div><ul className="knowledge-features">{snapshot.scope.features.map((feature)=><li key={feature.key}><div className="knowledge-feature-heading"><h3>{feature.label}</h3><span className={feature.enabled ? 'is-available' : ''}>{feature.enabled ? feature.key==='voice' ? 'Configured' : 'Enabled' : 'Not enabled'}</span></div><p>{feature.detail}</p></li>)}</ul></section>
          <section className="knowledge-card knowledge-source-note" aria-labelledby="source-coverage-title"><p className="eyebrow">Source and freshness</p><h2 id="source-coverage-title">Downloaded knowledge</h2><p>{snapshot.scope.coverage_note}</p>{snapshot.catalog_summary.downloaded_at && <p className="knowledge-source-date">211 snapshot · {date(snapshot.catalog_summary.downloaded_at)}</p>}<details><summary>View downloaded source groups</summary><ul>{snapshot.sources.map((source)=><li key={source.id}><span>{source.label}</span><span>{number(source.source_rows)} source rows</span></li>)}</ul></details><p className="knowledge-footnote">Status is read from this instance and refreshes every 30 seconds. Local and hosted databases are separate copies.</p></section>
        </aside>
      </div>
    </>}
  </div>;
}
