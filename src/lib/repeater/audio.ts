import type { Tone } from './snails';

// Resonance peaks measured in the two single-strike recordings in public/.
// The original attack and room sound sit above a quieter modal decay.
const modes = {
  low: [[3886, 1, .28], [3842, .42, .25], [5751, .56, .105], [7900, .29, .084], [10409, .31, .07]],
  high: [[4811, 1, .21], [4796, .19, .22], [7063, .49, .12], [9690, .53, .093], [12728, .22, .064]],
};
export class Gongs {
  private context?: AudioContext;
  private output?: GainNode;
  private samples: Partial<Record<Tone, AudioBuffer>> = {};
  private recordings: Partial<Record<Tone, Promise<ArrayBuffer | undefined>>> = {};
  private muted = false;
  private lastTime = -1;

  constructor() {
    for (const tone of ['low', 'high'] as const) {
      const url = '/minute-repeater-online/' + (tone === 'low' ? 'hour' : 'minute') + '.aac';
      this.recordings[tone] = fetch(url).then(r => r.arrayBuffer()).catch(() => undefined);
    }
  }

  unlock() {
    if (!window.AudioContext) return;
    if (!this.context) {
      const ctx = this.context = new AudioContext();
      this.output = ctx.createGain();
      this.output.gain.value = this.muted ? 0 : .85;
      this.output.connect(ctx.destination);
      for (const tone of ['low', 'high'] as const) {
        this.recordings[tone]?.then(async bytes => {
          if (bytes) this.samples[tone] = await ctx.decodeAudioData(bytes);
        }).catch(() => { /* Browsers without ADTS support use just the modal response. */ });
      }
    }
    if (this.context.state === 'suspended') void this.context.resume();
  }

  mute(value: boolean) {
    this.muted = value;
    if (this.output && this.context) {
      this.output.gain.setTargetAtTime(value ? 0 : .85, this.context.currentTime, .01);
    }
  }

  hit(tone: Tone) {
    const ctx = this.context, bus = this.output;
    if (!ctx || !bus || this.muted) return;
    const time = this.lastTime = Math.max(ctx.currentTime, this.lastTime + .09);
    const sample = this.samples[tone];
    if (sample) {
      const source = ctx.createBufferSource();
      source.buffer = sample;
      const fade = ctx.createGain();
      fade.gain.setValueAtTime(1.8, time);
      fade.gain.setTargetAtTime(0, time + sample.duration - .17, .036);
      source.connect(fade).connect(bus);
      source.start(time, tone === 'low' ? .063 : .044);
    }
    for (const [frequency, weight, decay] of modes[tone]) {
      const gain = ctx.createGain(), oscillator = ctx.createOscillator();
      oscillator.frequency.value = frequency;
      const level = weight * (sample ? .012 : .074);
      gain.gain.setValueAtTime(0, time);
      gain.gain.linearRampToValueAtTime(level, time + .0015);
      gain.gain.exponentialRampToValueAtTime(level * .002, time + 6.2 * decay);
      oscillator.connect(gain).connect(bus);
      oscillator.start(time);
      oscillator.stop(time + 6.3 * decay);
    }
  }

  dispose() { void this.context?.close(); }
}
