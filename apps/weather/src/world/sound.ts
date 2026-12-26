/**
 * What the weather sounds like, made on the spot from noise: rain is hiss, wind is a low murmur that
 * wavers, thunder a rumble that arrives late by how far off it struck. Silent until it is asked for.
 */

interface Voices {
  context: AudioContext;
  master: GainNode;
  rain: GainNode;
  wind: GainNode;
  tone: BiquadFilterNode;
  noise: AudioBuffer;
}

let voices: Voices | undefined;
let want = { rain: 0, wind: 0 };

function noiseOf(context: AudioContext): AudioBuffer {
  const buffer = context.createBuffer(1, context.sampleRate * 4, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
  return buffer;
}

function open(): Voices {
  const context = new AudioContext();
  const noise = noiseOf(context);
  const master = context.createGain();
  master.gain.value = 0;
  master.connect(context.destination);
  const voice = (type: BiquadFilterType, frequency: number, q: number): [GainNode, BiquadFilterNode] => {
    const source = new AudioBufferSourceNode(context, { buffer: noise, loop: true });
    const filter = new BiquadFilterNode(context, { type, frequency, Q: q });
    const gain = new GainNode(context, { gain: 0 });
    source.connect(filter).connect(gain).connect(master);
    source.start();
    return [gain, filter];
  };
  const [rain] = voice("highpass", 1800, 0.3);
  const [wind, tone] = voice("bandpass", 320, 0.8);
  return { context, master, rain, wind, tone, noise };
}

/** How hard it rains, nought to one, and how it blows, in kilometres an hour. */
export function setAir(rain: number, wind: number): void {
  want = { rain, wind };
  if (voices === undefined) return;
  const { context, rain: hiss, wind: murmur, tone } = voices;
  hiss.gain.setTargetAtTime(rain * 0.12, context.currentTime, 0.8);
  murmur.gain.setTargetAtTime(0.03 + Math.min(1, wind / 70) * 0.32, context.currentTime, 1.2);
  tone.frequency.setTargetAtTime(220 + wind * 6, context.currentTime, 1.5);
}

export function setSound(on: boolean): void {
  if (voices === undefined && !on) return;
  voices ??= open();
  void voices.context.resume();
  voices.master.gain.setTargetAtTime(on ? 0.8 : 0, voices.context.currentTime, 0.3);
  setAir(want.rain, want.wind);
}

export function thunder(km: number): void {
  if (voices === undefined) return;
  const { context, noise, master } = voices;
  // Not the true three seconds a kilometre: long enough to be waited for.
  const at = context.currentTime + 0.25 + km * 0.022;
  const source = new AudioBufferSourceNode(context, { buffer: noise, playbackRate: 0.45 });
  const filter = new BiquadFilterNode(context, { type: "lowpass", frequency: 260 - km });
  const gain = new GainNode(context, { gain: 0 });
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(1.5 - km * 0.01, at + 0.06);
  gain.gain.exponentialRampToValueAtTime(0.3, at + 0.7);
  gain.gain.exponentialRampToValueAtTime(0.5, at + 1.1);
  gain.gain.exponentialRampToValueAtTime(0.001, at + 4.5);
  source.connect(filter).connect(gain).connect(master);
  source.start(at, Math.random() * 2);
  source.stop(at + 4.6);
}
