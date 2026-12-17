// Browser-only startup buffer. The remote input is a timing reference only.
// Keep early speech in RAM until the server greeting finishes, then pass through.
class AvaStartup extends AudioWorkletProcessor {
  constructor() {
    super();
    this.queue = new Float32Array(sampleRate * 24);
    this.read = this.write = this.lastSpeech = 0;
    this.connected = this.lastRemote = -1;
    this.port.onmessage = ({data}) => {
      if (data === 'connected') this.connected = this.write;
      if (data === 'stop') { this.queue = null; this.stopped = true; }
    };
  }

  // Keep a continuous low room tone across digital silence at startup.
  // Leave every nonzero microphone sample intact.
  roomTone() { return (Math.random() - .5) * .003; }

  process(inputs, outputs) {
    if (this.stopped) return false;
    const mic = inputs[0][0], remote = inputs[1][0], out = outputs[0][0];
    if (!this.queue) {
      if (mic) out.set(mic);
      return true;
    }
    const q = this.queue;
    for (let i = 0; i < out.length; i++) {
      const sample = mic?.[i] || 0;
      q[this.write++ % q.length] = sample;
      if (Math.abs(sample) > .003) this.lastSpeech = this.write;
      if (Math.abs(remote?.[i] || 0) > .008) this.lastRemote = this.write;
    }
    this.read = Math.max(this.read, this.write - q.length);
    if (!this.open) {
      // Retain a lead-in even when the first consonant is quiet.
      if (!this.lastSpeech) this.read = Math.max(0, this.write - Math.floor(.45 * sampleRate));
      // Give the voice service time to resume listening after playback.
      const finished = this.lastRemote >= 0 && this.write - this.lastRemote > 1.25 * sampleRate;
      // The seven-second fallback applies only if no greeting arrived.
      // Bound even a continuously active remote stream below the ring capacity.
      const elapsed = this.write - this.connected;
      const timeout = this.lastRemote < 0 ? 7 : 21;
      if (this.connected < 0 || (!finished && elapsed < timeout * sampleRate)) {
        // Digital silence can leave the Live audio clock waiting for its first packet.
        for (let i = 0; i < out.length; i++) out[i] = this.roomTone();
        return true;
      }
      this.open = true;
      this.port.postMessage('ready');
    }
    for (let i = 0; i < out.length; i++) out[i] = q[this.read++ % q.length] || this.roomTone();
    // Once queued speech has played, discard only the remaining quiet tail.
    if (this.read >= this.write || this.read - this.lastSpeech > .35 * sampleRate) {
      this.queue = null;
    }
    return true;
  }
}
registerProcessor('ava-startup', AvaStartup);
