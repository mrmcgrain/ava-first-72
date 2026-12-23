import { useEffect, useState } from 'react';

const base = import.meta.env.BASE_URL;
const channels = { sip: 'Phone · OpenAI SIP', twilio: 'Phone · Twilio', browser_voice: 'Browser voice', text: 'Text chat' };
const date = (value) => new Date(value).toLocaleString();

export default function DebugAdmin() {
  const [page, setPage] = useState(null);
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState('');
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function load(nextOffset, id = '') {
    setPending(true);
    setError('');
    async function read(path) {
      const response = await fetch(`${base}api/admin/conversations${path}`, { credentials: 'same-origin' });
      if (response.status === 401 || response.status === 403) {
        throw new Error('Only the Hub owner can view this history. Sign in with the owner account, then refresh.');
      }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load conversation history.');
      return data;
    }
    try {
      if (id) {
        setDetail(await read('/' + encodeURIComponent(id)));
        setSelected(id);
      } else {
        setPage(await read(`?offset=${nextOffset}`));
        setOffset(nextOffset);
      }
    } catch (reason) {
      setError(reason.message || 'Could not load conversation history.');
    } finally {
      setPending(false);
    }
  }

  useEffect(() => { void load(0); }, []);

  // Join consecutive caption fragments while preserving speaker changes.
  const transcript = [];
  for (const turn of detail?.transcript || []) {
    const previous = transcript.at(-1);
    if (turn.fragment && previous?.fragment && previous.speaker === turn.speaker && turn.at - previous.lastAt < 1500) {
      previous.text += turn.text;
      previous.lastAt = turn.at;
    } else {
      transcript.push({ ...turn, lastAt: turn.at });
    }
  }

  return <main className="debug-admin">
    <a href={base}>Back to Ava</a>
    <h1>Call and transcript history</h1>
    <button disabled={pending} onClick={() => void load(offset)}>Refresh calls</button>
    {!page && pending && <p role="status">Loading history…</p>}
    {page && <>
      {page.conversations.length ? <ul>
        {page.conversations.map((item) => <li key={item.id}>
          <button disabled={pending} aria-pressed={selected === item.id} onClick={() => void load(offset, item.id)}>
            {channels[item.channel]} · {date(item.started)} · {item.status.replaceAll('_', ' ')}
          </button>
        </li>)}
      </ul> : <p>No conversations saved yet.</p>}
      {offset > 0 && <button disabled={pending} onClick={() => void load(Math.max(0, offset - 50))}>Newer</button>}
      {page.next !== null && <button disabled={pending} onClick={() => void load(page.next)}>Older</button>}
    </>}
    {error && <p role="alert">{error}</p>}
    {detail && <section aria-label="Saved transcript">
      <h2>{channels[detail.channel]} transcript</h2>
      <p>{date(detail.started)}{detail.ended && ` to ${date(detail.ended)}`}</p>
      {detail.provider_id && <p>Call ID <code>{detail.provider_id}</code></p>}
      <button disabled={pending} onClick={() => void load(offset, selected)}>Refresh transcript</button>
      {transcript.length ? <ol className="debug-transcript">
        {transcript.map((turn) => <li key={turn.sequence}><strong>{turn.speaker === 'ava' ? 'Ava' : 'Caller'}</strong><p>{turn.text}</p></li>)}
      </ol> : <p>No transcript captured for this conversation.</p>}
    </section>}
  </main>;
}
