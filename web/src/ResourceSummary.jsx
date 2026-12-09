import React, { useRef, useState } from 'react';
import { journeySummary, listingSummary, smsRecipient } from './resource-summary.mjs';

export default function ResourceSummary({ findings }) {
  const [selected, setSelected] = useState({});
  const [phone, setPhone] = useState('');
  const [feedback, setFeedback] = useState('');
  const preview = useRef(null);
  const entries = Object.values(findings);
  const included = entries.filter((entry) => selected[entry.id]);
  const message = included.length ? [
    included.some((entry) => entry.fictional) ? 'Practice only. Fictional listings. Do not call or travel.' : 'Here are the resources we discussed.',
    ...included.map((entry) => entry.trip ? journeySummary(entry) : listingSummary(entry)),
  ].join('\n\n') : '';
  const recipient = smsRecipient(phone);

  async function copySummary() {
    try {
      await navigator.clipboard.writeText(message);
      setFeedback('Copied. Paste into your texting app.');
    } catch {
      preview.current?.focus();
      preview.current?.select();
      setFeedback('Automatic copy is unavailable. Copy the selected text.');
    }
  }

  if (!entries.length) return null;

  return <section className="resource-summary" aria-labelledby="resource-summary-title">
    <h3 id="resource-summary-title">Share a resource summary</h3>
    <p className="small">Choose what to share. Review and copy it before ending the conversation.</p>
    <div className="summary-options" role="group" aria-label="Findings to include">
      {entries.map((entry) => <label key={entry.id}>
        <input type="checkbox" checked={Boolean(selected[entry.id])} onChange={(event) => {
          setSelected({ ...selected, [entry.id]: event.target.checked });
          setFeedback('');
        }}/>
        {entry.name}
      </label>)}
    </div>
    {message && <>
      <label htmlFor="resource-summary-preview">Message preview</label>
      <textarea id="resource-summary-preview" ref={preview} readOnly value={message} rows={6}/>
      <button className="audio-button" type="button" onClick={copySummary}>Copy resource summary</button>
      <p className="small" role="status">{feedback}</p>
      {!included.some((entry) => entry.fictional) && <>
        <label htmlFor="resource-summary-phone">Client mobile number</label>
        <input id="resource-summary-phone" type="tel" autoComplete="off" value={phone} onChange={(event) => setPhone(event.target.value)} aria-describedby="resource-summary-sms-help"/>
        <p className="small" id="resource-summary-sms-help">With the client's permission, confirm their number, open a text message, paste the summary and press Send. On a desktop without a texting app, paste it into your team's texting service.</p>
        {recipient && <a className="audio-button" href={`sms:${recipient}`}>Open text message</a>}
      </>}
    </>}
  </section>;
}
