const safeError = (reason) => reason?.name === 'NotAllowedError'
  ? 'Microphone permission was denied. Allow access in your browser and try again.'
  : reason?.name === 'NotFoundError'
    ? 'No microphone was found. Connect a microphone and try again.'
    : reason?.message || 'The voice test could not connect. Try again.';

export class VoiceClient {
  constructor({ onState, onError, onTranscript, onResult, onResearch, onAudioBlocked, audioElement, fetchImpl = globalThis.fetch.bind(globalThis), mediaDevices = globalThis.navigator?.mediaDevices, PeerConnection = globalThis.RTCPeerConnection, basePath = import.meta.env?.BASE_URL || '/' }) {
    Object.assign(this, { onState, onError, onTranscript, onResult, onResearch, onAudioBlocked, audioElement, fetchImpl, mediaDevices, PeerConnection, basePath });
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
    clearTimeout(run.connectionTimer);
    run.channel?.close();
    run.peer?.close();
    run.stream?.getTracks().forEach((track) => track.stop());
    if (this.active === run || this.active === null) {
      this.audioElement.pause?.();
      this.audioElement.srcObject = null;
    }
    run.seenTools.clear();
    run.seenTurns.clear();
  }

  async endRemote(run) {
    if (!run.session || run.ending) return;
    run.ending = true;
    try {
      const result = await this.api(`/api/voice/sessions/${run.session.id}`, { method: 'DELETE', session: run.session, keepalive: true, signal: AbortSignal.timeout(6000) });
      if (!result.provider_ended && !this.active) this.onError('The microphone is off. Remote shutdown was not confirmed; the voice service may take time to close.');
    } catch { if (!this.active) this.onError('The microphone is off. Remote shutdown was not confirmed; the server will attempt cleanup at expiry.'); }
    run.session = null;
  }

  async stop(nextState = 'ended') {
    const run = this.active;
    if (!run) return;
    run.cancelled = true;
    this.active = null;
    run.abort.abort();
    this.releaseMedia(run);
    this.onState(nextState);
    this.onResearch('');
    this.onResult(null);
    await this.endRemote(run);
  }

  async start() {
    if (this.active) return;
    const run = { cancelled: false, abort: new AbortController(), seenTools: new Set(), seenTurns: new Set(), responseActive: false, pendingTools: 0, continuation: false, responses: 0 };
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
      run.peer = new this.PeerConnection();
      this.audioElement.autoplay = true;
      run.peer.ontrack = (event) => {
        if (!current()) return;
        this.audioElement.srcObject = event.streams[0];
        this.audioElement.play?.().catch(() => this.onAudioBlocked(true));
      };
      run.peer.onconnectionstatechange = () => {
        if (current() && ['failed', 'disconnected', 'closed'].includes(run.peer.connectionState)) {
          this.onError('The live connection ended. You can start a new practice session.');
          this.stop('error');
        }
      };
      run.stream.getAudioTracks().forEach((track) => run.peer.addTrack(track, run.stream));
      run.channel = run.peer.createDataChannel('oai-events');
      run.channel.addEventListener('open', () => {
        if (!current()) return;
        clearTimeout(run.connectionTimer);
        this.onState('live');
        this.send(run, { type: 'response.create', response: { instructions: `Begin the Ava conversation. Say exactly: "${run.session.greeting}"` } });
      });
      run.channel.addEventListener('message', (message) => { if (current()) this.handleMessage(run, message.data); });
      run.channel.addEventListener('close', () => { if (current()) this.stop('ended'); });
      const offer = await run.peer.createOffer();
      if (!current()) return;
      await run.peer.setLocalDescription(offer);
      if (!current()) return;
      // Do not abort this fetch on Cancel. If setup completes late, end its remote call.
      // The server also cleans up when an aborted HTTP connection is detected.
      run.session = await this.api('/api/voice/sessions', { method: 'POST', headers: { 'Content-Type': 'application/sdp' }, body: run.peer.localDescription.sdp, signal: AbortSignal.timeout(25_000) });
      if (!current()) { await this.endRemote(run); return; }
      run.expiryTimer = setTimeout(() => {
        if (current()) { this.onError('The five-minute practice session has ended.'); this.stop(); }
      }, Math.max(0, run.session.expiresAt - Date.now()));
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
    this.onTranscript({ role, text: String(text).slice(0, 4000), id: key });
  }

  handleMessage(run, data) {
    let event;
    try { event = JSON.parse(data); } catch { return; }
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
      result = { output: { status: 'error', fictional: true, primary: null, backup: null, candidates: [], sources: [], uncertainties: ['The resource lookup could not be completed. Do not invent a recommendation.'] } };
    }
    run.pendingTools -= 1;
    if (this.active !== run || run.cancelled) return;
    this.onResult(result.output);
    this.onResearch(result.output.kind === 'transit_journey' ? result.output.status === 'planned' ? 'Luna calculated a journey. Arrival times are estimates.' : result.output.reason : result.output.status === 'error' ? 'Luna could not complete this lookup.' : result.output.status === 'no_match' ? 'No matching listing was found.' : result.output.fictional === false ? 'Luna found published listings or contacts. Call first to confirm the details.' : 'Luna returned the practice records.');
    this.send(run, { type: 'conversation.item.create', item: { type: 'function_call_output', call_id: call.call_id, output: JSON.stringify(result.output) } });
    run.continuation = true;
    this.continueResponse(run);
  }
}
