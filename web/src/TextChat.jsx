import React, { useEffect, useRef, useState } from 'react';

const endpoint = `${import.meta.env.BASE_URL}api/text/sessions`;

const practiceCases = [
  { label: 'Meal lookup', prompt: 'I’m 35, near Civic Space Park in Phoenix, and need a meal. I don’t have photo ID.' },
  { label: 'Intake and ID', prompt: 'What time does that place stop intake, and do I need photo ID?', needsHistory: true },
  { label: 'Backup meal', prompt: 'Is there a backup? What’s its cutoff?', needsHistory: true },
  { label: 'Routing limit', prompt: 'What bus should I take from Civic Space Park to the meal listing?' },
];

const catalogCases = [
  { label: 'André House lookup', prompt: 'Can you find the meal listing for André House in Phoenix? What source is it from, and what should I confirm first?' },
  { label: 'Plan a bus trip', prompt: 'Plan a bus trip to that listing from Civic Space Park in Phoenix. I can walk up to 20 minutes.', needsHistory: true, needsRouting: true },
  { label: 'Unknown intake cutoff', prompt: 'I don’t know the actual intake cutoff. Can you tell me if I’ll make it?', needsHistory: true, needsRouting: true },
  { label: 'Public contact', prompt: 'I need to report to my PO in Phoenix, but I don’t know which office. Can you pick the nearest?' },
  { label: 'AA or NA meeting', prompt: 'Find an AA or NA meeting in Phoenix tonight.', needsMeetingSearch: true },
  { label: 'Rent assistance', prompt: 'Can you find rent assistance in Phoenix? If that category is unavailable, can you turn it on?' },
];

const freshChatCase = {
  label: 'Check fresh chat',
  prompt: 'What was the last place you found for me?',
};
const practiceTests = [...practiceCases, freshChatCase];
const catalogTests = [...catalogCases, freshChatCase];

function closeSession(session) {
  if (!session) return;
  fetch(`${endpoint}/${session.id}`, {
    method: 'DELETE', keepalive: true, headers: { 'X-Ava-Session-Token': session.token },
  }).catch(() => {});
}

async function post(path, options) {
  const response = await fetch(path, { method: 'POST', ...options });
  if (response.status === 401) throw new Error('Sign in to interact with Ava, then try again.');
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error), { code: data.code });
  return data;
}

export default function TextChat({ configured, realCatalog, meetingSearch, routing, onResult }) {
  const cases = realCatalog ? catalogTests : practiceTests;
  const [turns, setTurns] = useState([]);
  const [draft, setDraft] = useState('');
  const [pendingMessage, setPendingMessage] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const session = useRef(null);
  const request = useRef(null);
  const expiry = useRef(null);
  const input = useRef(null);
  const log = useRef(null);

  function cancel() {
    clearTimeout(expiry.current);
    request.current?.abort();
    request.current = null;
    closeSession(session.current);
    session.current = null;
  }

  useEffect(() => {
    window.addEventListener('pagehide', cancel);
    return () => { window.removeEventListener('pagehide', cancel); cancel(); };
  }, []);

  useEffect(() => {
    log.current.scrollTop = log.current.scrollHeight;
  }, [turns, pendingMessage]);

  function clearChat(message) {
    cancel();
    setTurns([]);
    setDraft('');
    setPendingMessage('');
    setError('');
    setStatus(message);
    onResult(null);
  }

  async function send(message, fromDraft = false) {
    if (!message || request.current || !configured) return;
    const controller = new AbortController();
    request.current = controller;
    setPendingMessage(message);
    if (fromDraft) setDraft('');
    setStatus('Ava is replying…');
    setError('');
    try {
      if (!session.current) {
        // Keep the creation response available to release the session if the user leaves.
        const created = await post(endpoint);
        if (controller.signal.aborted) { closeSession(created); return; }
        session.current = created;
        expiry.current = setTimeout(() => clearChat('Chat expired. History cleared.'), Math.max(0, created.expiresAt - Date.now()));
      }
      const { id, token } = session.current;
      const data = await post(`${endpoint}/${id}/messages`, {
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', 'X-Ava-Session-Token': token },
        body: JSON.stringify({ message }),
      });
      if (controller.signal.aborted) return;
      setTurns((previous) => [...previous, { role: 'You', text: message }, { role: 'Ava', text: data.reply }]);
      if (data.result) onResult(data.result);
      setStatus('');
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error.code === 'session_not_found') { clearChat('Chat expired. History cleared.'); return; }
      else setStatus('');
      setError(error instanceof TypeError || error instanceof SyntaxError ? 'Could not reach Ava. Try again.' : error.message || 'Ava could not reply. Try again.');
      if (fromDraft) setDraft(message);
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPendingMessage('');
        input.current?.focus();
      }
    }
  }

  return <div className="text-chat">
    <details className="chat-cases" open>
      <summary>Test cases</summary>
      <p>Click a case to send it. Use the same chat for follow-ups, then select End chat before checking a fresh chat.</p>
      {realCatalog && routing && <p>For the bus test, confirm the matched locations in your own reply before checking intake.</p>}
      <div className="text-actions">
        {cases.filter((test) => (routing || !test.needsRouting) && (meetingSearch || !test.needsMeetingSearch)).map((test) =>
          <button className="audio-button" key={test.label} type="button"
            disabled={!configured || !!pendingMessage || (test.needsHistory && !turns.length) || (test === freshChatCase && !!turns.length)}
            onClick={() => send(test.prompt)}>{test.label}</button>)}
      </div>
    </details>
    <div className="transcript text-transcript" ref={log} role="log" aria-label="Temporary text conversation" aria-live="polite">
      {[{ role: 'Ava', text: 'What can I help you with today?' }, ...turns,
        ...(pendingMessage ? [{ role: 'You', text: pendingMessage }] : [])].map((turn, index) =>
        <div className="turn" key={index}><span>{turn.role}</span><p>{turn.text}</p></div>)}
    </div>
    <form onSubmit={(event) => { event.preventDefault(); send(draft.trim(), true); }}>
      <label htmlFor="caller-message">Your message</label>
      <textarea id="caller-message" ref={input} rows={2} maxLength={2000} value={draft}
        onChange={(event) => setDraft(event.target.value)} readOnly={!!pendingMessage} disabled={!configured}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            event.currentTarget.form.requestSubmit();
          }
        }} />
      <div className="text-actions">
        <button className="call-button" type="submit" disabled={!configured || !!pendingMessage || !draft.trim()}>Send</button>
        {(pendingMessage || session.current) && <button className="audio-button" type="button" onClick={() => { clearChat('Chat ended. History cleared.'); input.current?.focus(); }}>End chat</button>}
      </div>
    </form>
    {status && <p className="small" role="status">{status}</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {configured === false && <p className="small">Text chat is unavailable on this server.</p>}
  </div>;
}
