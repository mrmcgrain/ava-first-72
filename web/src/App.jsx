import React, { useEffect, useRef, useState } from 'react';
import { VoiceClient } from './voice-client.mjs';
import KnowledgeScope from './KnowledgeScope.jsx';
import TransitJourney from './TransitJourney.jsx';
import TextChat from './TextChat.jsx';
import ResourceSummary from './ResourceSummary.jsx';
import { mergeShareableFindings } from './resource-summary.mjs';

function MicIcon() {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3" stroke="currentColor" strokeWidth="1.7"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg>;
}

function ResourceResult({ result }) {
  if (!result) return <div className="empty"><span aria-hidden="true">↗</span><p>When you share a need, Luna will search the enabled resource categories.</p></div>;
  if (result.kind === 'transit_journey') return <TransitJourney result={result}/>;
  if (result.kind === 'recovery_meetings') return <>
    {result.reason && <p className="notice">{result.reason}</p>}
    {result.candidates.map((record) => <article className="resource" key={record.id}>
      <div className="resource-label">{record.fellowship} · {record.format === 'hybrid' ? 'Hybrid' : 'In person'}</div>
      <h3>{record.name}</h3>
      <p>{new Date(record.starts_at).toLocaleString('en-US', { timeZone: 'America/Phoenix', weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} MST</p>
      {record.venue && <p>{record.venue}</p>}<p>{record.address}</p>
      {record.tags.length > 0 && <p>{record.tags.map((tag) => tag.replaceAll('_', ' ')).join(', ')}</p>}
      <p><a href={record.source.url} target="_blank" rel="noopener noreferrer">{record.source.name}</a> · Confirm the schedule and entrance before leaving.</p>
    </article>)}
    {!result.candidates.length && result.directories.map((source) => <p key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.name}</a></p>)}
  </>;
  if (result.fictional === false) return <>
    <p className="small">{result.catalog === '211-arizona-and-official-contacts' ? '211 Arizona and official public contacts.' : 'Resource listings with source details.'} Enabled: {result.enabled_gates?.join(', ') || 'none'}. Call first to confirm.</p>
    {result.clarifications?.map((question) => <p className="notice" key={question}>{question}</p>)}
    {result.gated_needs?.length > 0 && <p className="notice">Unavailable in the current pilot or no enabled match: {result.gated_needs.join(', ')}.</p>}
    {result.candidates?.map((record) => <article className="resource" key={record.id}>
      <div className="resource-label">Call-first listing · {record.enabled_service_scope.join(', ')}</div>
      <h3>{record.name}</h3><p>{record.address || (record.kind === 'department_contact' ? 'Department assistance; no assigned reporting address' : 'Address not supplied')}</p>
      <p>{record.description}</p>
      <dl>
        <div><dt>Listed hours</dt><dd>{record.hours_text || 'Not supplied'}</dd></div>
        <div><dt>{record.source.kind === 'official_public_contact' ? 'Jurisdiction' : 'Listed eligibility'}</dt><dd>{record.eligibility_text || 'Not supplied'}</dd></div>
        <div><dt>{record.source.kind === 'official_public_contact' ? 'Confirm first' : 'Listed intake'}</dt><dd>{record.intake_text || 'Not supplied'}</dd></div>
        <div><dt>Phone</dt><dd>{record.phones ? record.phones.map((phone) => <p key={`${phone.number}-${phone.kind}`}>{phone.number}<br/>{phone.label}</p>) : record.contact.phone || 'Not supplied'}</dd></div>
        <div><dt>Website</dt><dd>{record.contact.website || 'Not supplied'}</dd></div>
        <div><dt>Source</dt><dd>{record.source.kind === 'official_public_contact' ? record.source.references.map((source) => <p key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a><br/>Checked {source.checked_at}{source.published_year && ` · ${source.published_year} document`}</p>) : <>{record.source.provider && <p><a href={record.contact.website} target="_blank" rel="noopener noreferrer">Provider source</a> · Checked {record.source.provider.checked_at}</p>}{record.source.kind === 'official_treatment_directory' ? <a href={record.source.locator} target="_blank" rel="noopener noreferrer">{record.source.provider.directory === 'Provider' ? 'Provider publication' : `${record.source.provider.directory} directory`}</a> : <>211 Arizona · {record.id} · downloaded {record.source.downloaded_at}</>}</>}</dd></div>
      </dl>
      <p className="notice">Current hours, eligibility, availability and travel need confirmation.</p>
      {record.source.kind === 'official_public_contact' && <p className="notice">This is public directory information. Confirm the assigned provider or reporting office and follow the caller's own instructions. A mailing address is for mail only.</p>}
    </article>)}
    {!result.candidates?.length && <p>{result.status === 'error' ? 'The resource lookup could not be completed.' : 'No matching enabled listing was found. Other services remain gated.'}</p>}
    <p className="notice">Travel has not been calculated. An imported listing does not confirm admission or availability.</p>
  </>;
  if (['no_match', 'error'].includes(result.status)) return <div role="status"><h3>{result.status === 'error' ? 'Lookup unavailable' : 'No reviewed match'}</h3><p>{result.uncertainties?.at(-1)}</p><p>Ava can explain the limits and the human-help option.</p></div>;
  return <>
    <p className="small">Fictional records. Intake checks use November 20, 2026 at 11:00 AM MST.</p>
    {result.candidates.map((record) => <article className="resource" key={record.id}>
      <div className="resource-label">{result.primary?.record_id === record.id ? 'Primary record' : result.backup?.record_id === record.id ? 'Backup record' : 'Needs clarification'}</div>
      <h3>{record.name}</h3>
      <p>{record.address}</p>
      <dl>
        <div><dt>Intake</dt><dd>{record.intake.opens} to {record.intake.cutoff} MST, scenario date only</dd></div>
        <div><dt>Requirements</dt><dd>Age {record.eligibility.min_age}+; {record.eligibility.photo_id_required ? 'photo ID required' : 'no photo ID required'}; {record.appointment_required ? 'appointment required' : 'no appointment required'}</dd></div>
        <div><dt>Bring</dt><dd>{record.required_documents.length ? record.required_documents.join(', ') : 'No documents listed in this fixture'}</dd></div>
        <div><dt>Practice contact</dt><dd>{record.contact.phone}, fictional, do not call</dd></div>
        <div><dt>Source</dt><dd><code>{record.source.id}</code> / <code>{record.id}</code></dd></div>
        <div><dt>Reviewed</dt><dd>{record.review.reviewed_at}, synthetic scenario only</dd></div>
      </dl>
      {record.screening.questions.map((question) => <p className="notice" key={question}>{question}</p>)}
    </article>)}
    {!result.backup && <p>No eligible reviewed backup is available.</p>}
    <div className="notice"><strong>Travel has not been calculated.</strong><p>No destination is confirmed reachable. Meal supply and physical access are unconfirmed. Do not call or travel to these fictional sites.</p></div>
  </>;
}

export default function App() {
  const [mode, setMode] = useState('voice');
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [turns, setTurns] = useState([]);
  const [research, setResearch] = useState('');
  const [result, setResult] = useState(null);
  const [shareableFindings, setShareableFindings] = useState({});
  const [health, setHealth] = useState(null);
  const [knowledge, setKnowledge] = useState(null);
  const [view, setView] = useState(() => window.location.hash === '#knowledge' ? 'knowledge' : 'conversation');
  const [listening, setListening] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const audioRef = useRef(null);
  const clientRef = useRef(null);
  useEffect(() => { document.title = view === 'knowledge' ? 'Ava Connect · Knowledge & scope' : 'Ava Connect · Ava 72'; }, [view]);
  useEffect(() => {
    const update = () => setView(window.location.hash === '#knowledge' ? 'knowledge' : 'conversation');
    window.addEventListener('hashchange',update);
    return () => window.removeEventListener('hashchange',update);
  }, []);
  useEffect(() => {
    const abort = new AbortController();
    fetch(`${import.meta.env.BASE_URL}api/health`, { signal: abort.signal, credentials: 'same-origin' }).then((response) => response.ok ? response.json() : Promise.reject()).then(setHealth).catch(() => { if (!abort.signal.aborted) setError('The Ava server is unavailable.'); });
    const client = new VoiceClient({
      audioElement: audioRef.current,
      onListening: setListening,
      onState: (next) => { if (next === 'connecting') setListening(false); setStatus(next); if (['connecting', 'ended', 'error'].includes(next)) setTurns([]); if (next !== 'live') setAudioBlocked(false); },
      onError: setError,
      onTranscript: (turn) => setTurns((previous) => (previous.some((entry) => entry.id === turn.id)
        ? previous.map((entry) => entry.id === turn.id ? turn : entry)
        : [...previous, turn]).slice(-60)),
      onResult: (next) => {
        setResult(next);
        setShareableFindings((previous) => mergeShareableFindings(previous, next));
      },
      onResearch: setResearch,
      onAudioBlocked: setAudioBlocked,
    });
    clientRef.current = client;
    const unload = () => { client.stop(); };
    window.addEventListener('pagehide', unload);
    return () => { abort.abort(); window.removeEventListener('pagehide', unload); client.stop(); };
  }, []);
  const active = ['connecting', 'live'].includes(status);
  const realListings = health?.fictional === false;
  const meetingSearch = knowledge?.meetings.search_enabled ?? health?.capabilities?.meeting_search;
  const summary = knowledge?.catalog_summary || health?.catalog_summary;
  const enabledCount = knowledge?.enabled_listing_count === null ? 'Unknown' : knowledge?.enabled_listing_count ?? summary?.enabled_listing_count ?? summary?.enabled_resource_count ?? 0;
  const selectView = (next) => { setView(next); window.history.replaceState(null,'',`${window.location.pathname}${window.location.search}${next==='knowledge' ? '#knowledge' : '#conversation'}`); };
  const tabsKeyDown = (event) => {
    if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key==='Home' ? 'conversation' : event.key==='End' ? 'knowledge' : view==='knowledge' ? 'conversation' : 'knowledge';
    selectView(next); document.getElementById(`${next}-tab`)?.focus();
  };
  const labels = { idle: 'Ready when you are', connecting: 'Connecting your microphone', live: listening ? 'Listening now' : 'Microphone on · Ava is greeting you', ended: 'Session ended. On-screen transcript cleared.', error: 'Connection ended' };
  return <div className="page">
    <header><a className="brand" href={import.meta.env.BASE_URL} aria-label="Ava Connect home"><span className="brand-mark">a</span><span>Ava <span className="brand-light">Connect</span></span></a><span className="pilot">v0.1 · Private practice</span></header>
    <main>
      <div className={`intro ${view==='knowledge' ? 'knowledge-intro' : ''}`}><p className="eyebrow">{view==='knowledge' ? 'Connected knowledge' : 'Ava 72 · Local resources'}</p><h1>{view==='knowledge' ? <>What Ava<br/>can use.</> : <>One conversation.<br/>One next step.</>}</h1><p className="lead">{view==='knowledge' ? 'See what Luna can search now, what is stored for later, and the current limits of the pilot.' : 'Tell Ava what you need. Luna checks the resource records, and Ava talks through what she finds.'}</p></div>
      <div className="dashboard-tabs" role="tablist" aria-label="Ava dashboard" onKeyDown={tabsKeyDown}><button id="conversation-tab" role="tab" aria-selected={view==='conversation'} aria-controls="conversation-panel" tabIndex={view==='conversation' ? 0 : -1} onClick={()=>selectView('conversation')}>Conversation{status==='live' && <span className="dashboard-live" aria-label="Microphone live"/>}</button><button id="knowledge-tab" role="tab" aria-selected={view==='knowledge'} aria-controls="knowledge-panel" tabIndex={view==='knowledge' ? 0 : -1} onClick={()=>selectView('knowledge')}>Knowledge &amp; scope<span aria-hidden="true">↗</span></button></div>
      <div id="knowledge-panel" role="tabpanel" aria-labelledby="knowledge-tab" hidden={view!=='knowledge'}><KnowledgeScope visible={view==='knowledge'} onSnapshot={setKnowledge}/></div>
      <div id="conversation-panel" role="tabpanel" aria-labelledby="conversation-tab" hidden={view!=='conversation'}>
      <div className="demo-banner"><strong>{realListings ? 'Private resource pilot' : 'Fictional demonstration'}</strong><span>{realListings ? `${enabledCount} searchable resource listings and public contacts.${meetingSearch ? ' AA and NA meeting search is available.' : ''} Published details and any assigned location need confirmation. Use an invented caller for testing.` : 'Use an invented caller and needs. Every provider and contact here is fictional. No real referral or route is available yet.'}</span></div>
      <div className="workspace">
        <section className="conversation" aria-labelledby="conversation-title">
          <div className="section-top"><h2 id="conversation-title">{mode === 'text' ? 'Chat with Ava' : 'Talk with Ava'}</h2><span className="guest">Guest session</span></div>
          <div className="text-actions mode-options" role="group" aria-label="Conversation mode">
            <button className="audio-button" aria-pressed={mode === 'voice'} onClick={() => { if (mode === 'text') { setMode('voice'); setResult(null); setError(''); } }}>Voice</button>
            <button className="audio-button" aria-pressed={mode === 'text'} disabled={active} onClick={() => { if (mode === 'voice') { setMode('text'); setResult(null); } }}>Text chat</button>
          </div>
          {mode === 'text' ? <TextChat configured={health?.text_configured} realCatalog={realListings} meetingSearch={meetingSearch} routing={health?.capabilities?.routing} onResult={setResult}/> : <>
          <div className={`voice-stage ${status === 'live' ? 'is-live' : ''}`}><div className="ava-orb" aria-hidden="true">a</div><p className="voice-state" role="status"><span className="state-dot"/>{labels[status]}</p><p className="voice-description">{realListings ? `Ask for a meal${meetingSearch ? ', an AA or NA meeting,' : ''} or a public UA, probation or parole contact. Share your city or ZIP.` : <>Start with a fictional meal need near Civic Space Park.<br/>For this test, it is 11:00 AM in Phoenix on November 20.</>}</p>
            <button className={active ? 'call-button end' : 'call-button'} onClick={() => active ? clientRef.current.stop() : clientRef.current.start()} disabled={!active && !health?.voice_configured}><MicIcon/>{status === 'connecting' ? 'Cancel connection' : status === 'live' ? 'End conversation' : 'Start microphone'}</button>
            {health && !health.voice_configured && <p className="small">The server needs the authorized OpenAI credential before voice can start.</p>}
            {audioBlocked && <button className="audio-button" onClick={() => audioRef.current.play().then(() => setAudioBlocked(false)).catch(() => setError('Allow audio playback in your browser.'))}>Play Ava audio</button>}
          </div>
          {status === 'live' && <ResourceSummary findings={shareableFindings}/>}
          {error && <p className="error" role="alert">{error}</p>}
          {research && <p className="research" role="status">{research}</p>}
          <div className="transcript" role="log" aria-label="Temporary conversation transcript" aria-live="polite">{turns.length ? turns.map((turn) => <div className="turn" key={turn.id}><span>{turn.role}</span><p>{turn.text}</p></div>) : <p className="transcript-empty">Your conversation will appear here while the microphone is connected.</p>}</div>
          </>}
          {mode === 'text' && error && !health && <p className="error" role="alert">{error}</p>}
          <p className="privacy">No account needed. {health?.debug_history ? 'Transcripts are saved for private admin review.' : 'Conversations are temporary.'} {mode === 'text' ? 'Messages are' : 'Audio is'} processed by OpenAI, and API usage is billable. {mode === 'text' && ' Text chats end after five minutes.'} {health?.debug_history && <a href={`${import.meta.env.BASE_URL}admin`}>Admin dashboard</a>}{health?.capabilities?.routing && ' For route lookups, use a public landmark or intersection. Supplied locations go to OpenStreetMap geocoding. Journey calculation runs on our private server.'}</p>
          <audio ref={audioRef} autoPlay />
        </section>
        <section className="findings" aria-labelledby="findings-title"><div className="section-top"><div><p className="eyebrow">Behind the conversation</p><h2 id="findings-title">Luna's findings</h2></div><span className="record-count">{realListings ? `${enabledCount} listings enabled` : 'Reviewed fixtures'}</span></div><ResourceResult result={result}/></section>
      </div>
      <p className="scope-note">{health?.capabilities?.routing ? 'Resource lookup and bus journey estimates · Confirm both locations and the actual intake cutoff · Combined plans and saving come later' : 'Resource lookup · Journey planning is not enabled on this instance · Combined plans and saving come later'}</p>
      </div>
    </main>
    <footer><span>Ava Connect</span><span>Listen. Find. Take the next step.</span></footer>
  </div>;
}
