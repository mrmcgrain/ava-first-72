import { startupAudio } from './startup-audio.mjs';
const safeError = (reason) => reason?.name === 'NotAllowedError'
  ? 'Microphone permission was denied. Allow access in your browser and try again.'
  : reason?.name === 'NotFoundError'
    ? 'No microphone was found. Connect a microphone and try again.'
    : reason?.message || 'The voice test could not connect. Try again.';

export class VoiceClient {
  constructor({ onListening = () => {}, onState, onError, onTranscript, onResult, onResearch, onAudioBlocked, audioElement, fetchImpl = globalThis.fetch.bind(globalThis), mediaDevices = globalThis.navigator?.mediaDevices, PeerConnection = globalThis.RTCPeerConnection, basePath = import.meta.env?.BASE_URL || '/', closeTimeoutMs = 5000 }) {
    Object.assign(this, { onListening, onState, onError, onTranscript, onResult, onResearch, onAudioBlocked, audioElement, fetchImpl, mediaDevices, PeerConnection, basePath, closeTimeoutMs });
    this.active = null;
  }

  send(run, event) {
    if (this.active === run && !run.cancelled && run.channel?.readyState === 'open') run.channel.send(JSON.stringify(event));
  }

  async api(path, { session, signal, ...options } = {}) {
    const url = `${this.basePath}${path.replace(/^\/+/, '')}`;
    const response = await this.fetchImpl(url, { ...options, signal, credentials: 'same-origin', headers: { ...options.headers, ...(session ? { 'X-Ava-Session-Token': session.token } : {}) } });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || 'This test request could not be completed.');
    return body;
  }

  releaseMedia(run) {
    clearTimeout(run.expiryTimer);
    clearInterval(run.heartbeat);
    clearTimeout(run.connectionTimer);
    run.channel?.close();
    run.peer?.close();
    run.startup?.stop();
    run.startup = null;
    run.stream?.getTracks().forEach((track) => track.stop());
    if (this.active === run || this.active === null) {
      this.audioElement.pause?.();
      this.audioElement.srcObject = null;
    }
    run.seenTools.clear();
    run.seenTurns.clear();
    run.liveCalls.clear();
    run.captions.clear();
  }

  async endRemote(run) {
    if (!run.session || run.ending) return;
    run.ending = true;
    try {
      if (run.saving) await Promise.race([run.saving, new Promise((resolve) => {
        const timer = setTimeout(resolve, 2000);
        void run.saving.finally(() => clearTimeout(timer));
      })]);
      const result = await this.api(`/api/voice/sessions/${run.session.id}`, { method: 'DELETE', session: run.session, keepalive: true, signal: AbortSignal.timeout(6000) });
      if (!result.provider_ended && !run.finalized && !this.active) this.onError('The microphone is off. Remote shutdown was not confirmed; the voice service may take time to close.');
    } catch { if (!run.finalized && !this.active) this.onError('The microphone is off. Remote shutdown was not confirmed; the server will attempt cleanup at expiry.'); }
    run.session = null;
  }

  async stop(nextState = 'ended') {
    const run = this.active;
    if (!run) return;
    run.cancelled = true;
    this.active = null;
    run.abort.abort();
    clearTimeout(run.expiryTimer);
    clearInterval(run.heartbeat);
    clearTimeout(run.connectionTimer);
    run.startup?.stop();
    run.startup = null;
    run.stream?.getTracks().forEach((track) => track.stop());
    this.audioElement.pause?.();
    this.audioElement.srcObject = null;
    this.onState(nextState);
    this.onResearch('');
    this.onResult(null);
    if (run.session?.protocol === 'live' && run.started && run.channel?.readyState === 'open' && !run.finalized) {
      // Stop capture/playback immediately, retaining only the event transport
      // long enough to receive Live's finalization acknowledgment.
      run.closing = true;
      let timer;
      const closed = new Promise((resolve) => { run.resolveClosed = resolve; timer = setTimeout(resolve, this.closeTimeoutMs); });
      try {
        try { run.channel.send(JSON.stringify({ type: 'session.close' })); } catch { /* Server hangup still runs. */ }
        await closed;
        await this.endRemote(run);
      } finally { clearTimeout(timer); run.closing = false; this.releaseMedia(run); }
    } else {
      this.releaseMedia(run);
      await this.endRemote(run);
    }
  }

  async start() {
    if (this.active) return;
    const run = { cancelled: false, abort: new AbortController(), seenTools: new Set(), seenTurns: new Set(), responseActive: false, pendingTools: 0, continuation: false, responses: 0, liveCalls: new Map(), captions: new Map() };
    this.active = run;
    const current = () => this.active === run && !run.cancelled;
    this.onState('connecting');
    this.onError('');
    this.onResult(null);
    this.onResearch('');
    try {
      if (!this.mediaDevices?.getUserMedia || !this.PeerConnection) throw new Error('Use a browser with microphone and WebRTC support on localhost or HTTPS.');
      run.stream = await this.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (!current()) { this.releaseMedia(run); return; }
      run.startup = await startupAudio(run.stream, this.basePath, () => {
        if (current()) this.onListening(true);
      });
      if (!current()) { this.releaseMedia(run); return; }
      if (!run.startup) this.onListening(true);
      run.peer = new this.PeerConnection();
      this.audioElement.autoplay = true;
      run.peer.ontrack = (event) => {
        if (!current()) return;
        run.startup?.remote(event.streams[0]);
        this.audioElement.srcObject = event.streams[0];
        this.audioElement.play?.().catch(() => this.onAudioBlocked(true));
      };
      run.peer.onconnectionstatechange = () => {
        if (current() && ['failed', 'disconnected', 'closed'].includes(run.peer.connectionState)) {
          this.onError('The live connection ended. You can start a new practice session.');
          this.stop('error');
        }
      };
      const outgoing = run.startup?.stream || run.stream;
      outgoing.getAudioTracks().forEach((track) => run.peer.addTrack(track, outgoing));
      run.channel = run.peer.createDataChannel('oai-events');
      run.channel.addEventListener('open', () => {
        if (!current()) return;
        if (run.session?.protocol === 'live') return; // Wait for session.started.
        clearTimeout(run.connectionTimer);
        run.startup?.connected();
        this.onState('live');
        this.send(run, { type: 'response.create', response: { instructions: `Begin the Ava conversation. Say exactly: "${run.session.greeting}"` } });
      });
      run.channel.addEventListener('message', (message) => { if (current() || run.closing) this.handleMessage(run, message.data); });
      run.channel.addEventListener('close', () => { if (current()) this.stop('ended'); });
      const offer = await run.peer.createOffer();
      if (!current()) return;
      await run.peer.setLocalDescription(offer);
      if (run.peer.iceGatheringState && run.peer.iceGatheringState !== 'complete') {
        await new Promise((resolve, reject) => {
          const done = (error) => {
            clearTimeout(timer);
            run.peer.removeEventListener('icegatheringstatechange', changed);
            run.abort.signal.removeEventListener('abort', aborted);
            error ? reject(error) : resolve();
          };
          const changed = () => { if (run.peer.iceGatheringState === 'complete') done(); };
          const aborted = () => done(new Error('Connection cancelled.'));
          const timer = setTimeout(() => done(new Error('The audio connection could not gather network candidates. Try again.')), 10_000);
          run.peer.addEventListener('icegatheringstatechange', changed);
          run.abort.signal.addEventListener('abort', aborted, { once: true });
          if (run.abort.signal.aborted) aborted(); else changed();
        });
      }
      if (!current()) return;
      // Do not abort this fetch on Cancel. If setup completes late, end its remote call.
      // The server also cleans up when an aborted HTTP connection is detected.
      run.session = await this.api('/api/voice/sessions', { method: 'POST', headers: { 'Content-Type': 'application/sdp' }, body: run.peer.localDescription.sdp, signal: AbortSignal.timeout(25_000) });
      if (!current()) { await this.endRemote(run); return; }
      if (run.session.expiresAt != null) {
        run.expiryTimer = setTimeout(() => {
          if (current()) { this.onError('The practice session has ended.'); this.stop(); }
        }, Math.max(0, run.session.expiresAt - Date.now()));
      } else {
        run.heartbeat = setInterval(() => {
          void this.api(`/api/voice/sessions/${run.session.id}/heartbeat`, {
            method: 'POST', session: run.session, signal: AbortSignal.timeout(5000),
          }).catch(() => {});
        }, 25_000);
      }
      run.connectionTimer = setTimeout(() => {
        if (current()) { this.onError('The audio connection timed out. Try again.'); this.stop('error'); }
      }, 20_000);
      await run.peer.setRemoteDescription({ type: 'answer', sdp: run.session.answerSdp });
    } catch (reason) {
      if (!current()) return;
      this.onError(safeError(reason));
      await this.stop('error');
    }
  }

  transcript(run, role, text, id) {
    if (!text) return;
    const key = `${role}:${id || text}`;
    if (run.seenTurns.has(key)) return;
    run.seenTurns.add(key);
    this.saveTurn(run, role, String(text).slice(0, 4000));
    this.onTranscript({ role, text: String(text).slice(0, 4000), id: key });
  }

  saveTurn(run, role, text, kind = 'turn') {
    const session = run.session;
    if (!session?.debugHistory || !text) return;
    const payload = JSON.stringify({ speaker: role === 'You' ? 'caller' : 'ava', text, key: `${kind}:${run.seenTurns.size}` });
    run.saving = Promise.resolve(run.saving).then(() => this.api(`/api/voice/sessions/${session.id}/transcript`, {
      method: 'POST', session, headers: { 'Content-Type': 'application/json' }, body: payload,
      keepalive: true, signal: AbortSignal.timeout(5000),
    })).catch(() => this.onError('A voice transcript update could not be saved.'));
  }

  handleMessage(run, data) {
    let event;
    try { event = JSON.parse(data); } catch { return; }
    if (run.session?.protocol === 'live' || run.closing) { this.handleLiveMessage(run, event); return; }
    if (event.type === 'response.created') {
      run.responseActive = true;
      run.responses += 1;
      if (run.responses > run.session.maxResponses) { this.onError('The response limit for this practice session has been reached.'); this.stop(); }
    } else if (event.type === 'conversation.item.input_audio_transcription.completed') {
      this.transcript(run, 'You', event.transcript, event.item_id);
    } else if (event.type === 'response.output_audio_transcript.done') {
      this.transcript(run, 'Ava', event.transcript, event.item_id);
    } else if (event.type === 'response.done') {
      run.responseActive = false;
      const calls = (event.response?.output || []).filter((item) => item.type === 'function_call');
      // Wait for the containing response to finish, then execute each tool once.
      // Sending response.create at arguments.done can race an active response.
      for (const call of calls) this.handleTool(run, call);
      this.continueResponse(run);
    } else if (event.type === 'error') {
      this.onError('The voice service reported a problem. End the test and try again if Ava stops responding.');
    }
  }

  handleLiveMessage(run, event) {
    if (event.type === 'session.closed') {
      run.finalized = true;
      run.resolveClosed?.();
      if (this.active === run && !run.cancelled) this.stop();
      return;
    }
    if (run.cancelled && !['session.input_transcript.delta', 'session.output_transcript.delta'].includes(event.type)) return;
    if (event.type === 'session.started') {
      if (run.started) return;
      run.started = true;
      run.startup?.connected();
      clearTimeout(run.connectionTimer);
      this.onState('live');
    } else if (['session.input_transcript.delta', 'session.output_transcript.delta'].includes(event.type)) {
      if (typeof event.delta !== 'string' || !event.delta) return;
      const eventKey = event.event_id || `${event.type}:${event.start_ms}:${event.end_ms}:${event.delta}`;
      if (run.seenTurns.has(eventKey)) return;
      run.seenTurns.add(eventKey);
      const role = event.type === 'session.input_transcript.delta' ? 'You' : 'Ava';
      this.saveTurn(run, role, event.delta.slice(0, 4000), 'delta');
      if (run.cancelled) return;
      let caption = run.captions.get(role);
      if (!caption || event.start_ms - caption.end > 1500 || caption.text.length + event.delta.length > 4000) {
        caption = { id: `live-${role}-${run.seenTurns.size}`, text: '', end: event.end_ms };
        run.captions.set(role, caption);
      }
      caption.text += event.delta;
      caption.end = event.end_ms;
      this.onTranscript({ role, text: caption.text, id: caption.id });
    } else if (event.type === 'response.event') {
      const responseEvent = event.event;
      if (responseEvent?.type === 'response.created') {
        run.responseActive = true;
        run.responses += 1;
        if (run.responses > run.session.maxResponses) { this.onError('The response limit for this practice session has been reached.'); this.stop(); }
      } else if (responseEvent?.type === 'response.output_item.done' && responseEvent.item?.type === 'function_call') {
        run.liveCalls.set(responseEvent.item.call_id, responseEvent.item);
      } else if (responseEvent?.type === 'response.completed') {
        run.responseActive = false;
        const calls = [...run.liveCalls.values()];
        run.liveCalls.clear();
        for (const call of calls) this.handleTool(run, call);
        this.continueResponse(run);
      } else if (['response.failed', 'response.incomplete'].includes(responseEvent?.type)) {
        run.responseActive = false;
        run.liveCalls.clear();
        this.onResearch('');
        this.onError('Ava’s research response could not finish. Please repeat the request or start a new conversation.');
      }
    } else if (event.type === 'error') {
      this.onError('The voice service reported a problem. End the test and try again if Ava stops responding.');
      this.stop('error');
    }
  }

  continueResponse(run) {
    if (this.active !== run || run.cancelled || run.responseActive || run.pendingTools || !run.continuation) return;
    run.continuation = false;
    // Server guidance is already represented by the validated tool output. Keep
    // the full session instructions rather than overriding them per response.
    this.send(run, { type: 'response.create' });
  }

  async handleTool(run, call) {
    if (!call.call_id || run.seenTools.has(call.call_id)) return;
    run.seenTools.add(call.call_id);
    run.pendingTools += 1;
    this.onResearch(call.name === 'luna_plan_journey' ? 'Luna is checking the locations and bus journey.' : 'Luna is searching the resource catalog.');
    let result;
    try {
      result = await this.api(`/api/voice/sessions/${run.session.id}/tools`, {
        method: 'POST', session: run.session,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: call.name, call_id: call.call_id, arguments: call.arguments }),
        signal: AbortSignal.any([run.abort.signal, AbortSignal.timeout(call.name === 'luna_plan_journey' ? 45_000 : 10_000)]),
      });
    } catch {
      result = { output: { status: 'error', fictional: run.session?.fictional !== false, primary: null, backup: null, candidates: [], sources: [], uncertainties: ['The resource lookup could not be completed. Do not invent a recommendation.'] } };
    }
    run.pendingTools -= 1;
    if (this.active !== run || run.cancelled) return;
    this.onResult(result.output);
    this.onResearch(result.output.kind === 'transit_journey' ? result.output.status === 'planned' ? 'Luna calculated a journey. Arrival times are estimates.' : result.output.reason : result.output.status === 'error' ? 'Luna could not complete this lookup.' : result.output.status === 'no_match' ? 'No matching listing was found.' : result.output.fictional === false ? 'Luna found published listings or contacts. Call first to confirm the details.' : 'Luna returned the practice records.');
    this.send(run, { type: run.session.protocol === 'live' ? 'response.item.create' : 'conversation.item.create', item: { type: 'function_call_output', call_id: call.call_id, output: JSON.stringify(result.output) } });
    run.continuation = true;
    this.continueResponse(run);
  }
}
