import React, { useEffect, useState } from 'react';

const sourceDate = (value) => new Intl.DateTimeFormat('en-US', { timeZone: 'America/Phoenix', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value));

export default function PublicContacts({ inventory, refreshId }) {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [page, setPage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q: query, group });
        const response = await fetch(`${import.meta.env.BASE_URL}api/knowledge/contacts?${params}`, {
          credentials: 'same-origin', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
        });
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (!controller.signal.aborted) setPage(result);
      } catch {
        if (!controller.signal.aborted) { setPage(null); setError('Public contacts could not be loaded. Refresh the knowledge view to retry.'); }
      } finally { if (!controller.signal.aborted) setLoading(false); }
    }, query ? 250 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, group, refreshId]);

  const labels = new Map(inventory.groups.map((g) => [g.key,g.label]));
  return <section className="knowledge-card public-contacts" aria-labelledby="public-contacts-title">
    <div className="knowledge-card-heading">
      <div><p className="eyebrow">Official public contacts</p><h2 id="public-contacts-title">UA, probation &amp; parole</h2></div>
      <span className={`knowledge-status ${inventory.available ? 'is-enabled' : 'is-gated'}`}><span aria-hidden="true"/>{inventory.available ?? 'Unknown'} available</span>
    </div>
    <p className="knowledge-description">Phoenix and Maricopa County public contacts. <strong>{inventory.available ?? 'Unknown'} available to Ava</strong> of {inventory.stored ?? 'an unknown number of'} stored contacts. Entries with unresolved source conflicts stay on review hold.</p>
    <ul className="contact-group-counts" aria-label="Public contact categories">
      {inventory.groups.map((g) => <li key={g.key}><span>{g.label}</span><strong>{g.available ?? '?'} / {g.stored ?? '?'}</strong></li>)}
    </ul>
    <div className="contact-filters">
      <label htmlFor="contact-search">Search public contacts<input id="contact-search" type="search" maxLength={160} value={query} placeholder="Office, city, address or phone" onChange={(event) => setQuery(event.target.value)}/></label>
      <label htmlFor="contact-group">Contact type<select id="contact-group" value={group} onChange={(event) => setGroup(event.target.value)}><option value="">All contact types</option>{inventory.groups.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}</select></label>
    </div>
    <p className="knowledge-results-count" role="status" aria-live="polite">{loading ? 'Loading public contacts…' : error ? 'Contact inventory unavailable' : `${page?.total ?? 0} matching public contacts`}</p>
    {error && <p className="knowledge-error" role="alert">{error}</p>}
    {page && <div className="knowledge-resource-list" aria-busy={loading}>
      {page.items.map((record) => <details className="knowledge-resource" key={record.id}>
        <summary><span className="knowledge-resource-heading"><span className="knowledge-resource-name">{record.name}</span><span className="knowledge-resource-address">{record.address || 'Department assistance; no reporting address'}<span className={record.luna_enabled ? 'contact-enabled-flag' : 'contact-review-flag'}>{record.luna_enabled ? 'Available to Ava' : record.review_status === 'review_required' ? 'Review hold · Unavailable to Ava' : 'Gated · Unavailable to Ava'}</span></span></span><span className="knowledge-expand" aria-hidden="true">+</span></summary>
        <div className="knowledge-resource-details">
          <p className="knowledge-record-scope">{labels.get(record.group)} · {record.luna_enabled ? 'Enabled' : 'Unavailable to Ava'} · Public source checked, no phone confirmation</p>
          {record.review_note && <p className="knowledge-warning" role="note">{record.review_note}</p>}
          <p>{record.first_contact_note}</p>
          <dl>
            <div><dt>Jurisdiction</dt><dd>{record.jurisdiction}</dd></div>
            <div><dt>Phone contacts</dt><dd>{record.phones.map((phone) => <p className="contact-phone" key={`${phone.number}-${phone.kind}`}><strong>{phone.number}</strong><br/>{phone.label}</p>)}</dd></div>
            <div><dt>Physical address</dt><dd>{record.address || 'No reporting location supplied for this assistance contact.'}</dd></div>
            {record.mailing_address && <div><dt>Mail only</dt><dd>{record.mailing_address}</dd></div>}
            <div><dt>Published hours</dt><dd>{record.published_hours || 'Not confirmed. Contact the office.'}</dd></div>
            <div><dt>Official sources</dt><dd><ul className="contact-sources">{record.sources.map((source) => <li key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a><br/>Checked {sourceDate(source.checked_at)}{source.published_year && ` · ${source.published_year} document`}{source.access === 'search_index' && ' · Search index copy'}{source.note && <p>{source.note}</p>}</li>)}</ul></dd></div>
          </dl>
          <ul className="knowledge-record-caution">{record.cautions.map((note) => <li key={note}>{note}</li>)}</ul>
        </div>
      </details>)}
      {!page.total && <div className="knowledge-empty"><p>No public contact found.</p><span>Try another office, city or contact type.</span></div>}
    </div>}
    <p className="knowledge-footnote">Public directories do not identify a caller's assigned office, testing schedule or reporting instructions. Category counts show available contacts / stored contacts. This review list also includes held records.</p>
  </section>;
}
