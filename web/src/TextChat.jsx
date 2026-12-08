import React, { useEffect, useRef, useState } from 'react';

const endpoint = `${import.meta.env.BASE_URL}api/text/sessions`;

function closeSession(session) {
  if (!session) return;
  fetch(`${endpoint}/${session.id}`, {
    method: 'DELETE', keepalive: true, headers: { 'X-Ava-Session-Token': session.token },
  }).catch(() => {});
}

async function post(path, options) {
  const response = await fetch(path, { method: 'POST', ...options });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error), { code: data.code });
  return data;
}

export default function TextChat({ configured, onResult }) {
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

  async function send(event) {
    event.preventDefault();
    const message = draft.trim();
    if (!message || request.current || !configured) return;
    const controller = new AbortController();
    request.current = controller;
    setPendingMessage(message);
    setDraft('');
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
      setDraft(message);
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPendingMessage('');
        input.current?.focus();
      }
    }
  }

  return <div className="text-chat">
    <div className="transcript text-transcript" ref={log} role="log" aria-label="Temporary text conversation" aria-live="polite">
      {[{ role: 'Ava', text: 'What can I help you with today?' }, ...turns,
        ...(pendingMessage ? [{ role: 'You', text: pendingMessage }] : [])].map((turn, index) =>
        <div className="turn" key={index}><span>{turn.role}</span><p>{turn.text}</p></div>)}
    </div>
    <form onSubmit={send}>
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
