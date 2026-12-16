// Fall back to the original WebRTC track on browsers without AudioWorklet.
export async function startupAudio(stream, base, ready) {
  if (!globalThis.AudioContext || !globalThis.AudioWorkletNode) return null;
  let audio;
  try {
    audio = new AudioContext();
    await audio.audioWorklet.addModule(base + 'ava-startup.js');
    if (audio.state !== 'running') await audio.resume();
    const node = new AudioWorkletNode(audio, 'ava-startup', {
      numberOfInputs:2, numberOfOutputs:1, outputChannelCount:[1], channelCount:1, channelCountMode:'explicit',
    });
    const output = audio.createMediaStreamDestination();
    audio.createMediaStreamSource(stream).connect(node, 0, 0);
    node.connect(output);
    node.port.onmessage = () => ready();
    return {
      stream: output.stream,
      remote: track => audio.createMediaStreamSource(track).connect(node, 0, 1),
      connected: () => node.port.postMessage('connected'),
      stop() {
        node.port.postMessage('stop');
        node.port.close();
        output.stream.getTracks().forEach(track => track.stop());
        void audio.close().catch(() => {});
      },
    };
  } catch {
    if (audio) void audio.close().catch(() => {});
    return null;
  }
}
