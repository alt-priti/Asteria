// A quiet, slowly drifting chord generated on demand. No autoplay or network.
export class Soundscape {
  private context: AudioContext | null = null;
  private bus: GainNode | null = null;
  enabled = false;

  async toggle() {
    if (!this.context) {
      const ctx = new AudioContext();
      this.context = ctx;
      const bus = ctx.createGain(); this.bus = bus;
      bus.gain.value = 0; bus.connect(ctx.destination);
      [110, 164.81, 220.18, 293.66, 329.63, 440].forEach((freq, i) => {
        const tone = ctx.createOscillator(), vol = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain();
        tone.frequency.value = freq; lfo.frequency.value = .033 + .019 * i;
        vol.gain.value = .026 / (i + 1) ** .59; depth.gain.value = vol.gain.value * .8;
        lfo.connect(depth).connect(vol.gain); tone.connect(vol).connect(bus);
        tone.start(); lfo.start();
      });
    }
    await this.context.resume();
    this.enabled = !this.enabled;
    this.bus!.gain.setTargetAtTime(this.enabled ? 1 : 0, this.context.currentTime, this.enabled ? .36 : .08);
    if (this.enabled) this.play(2);
    return this.enabled;
  }

  play(id: number, fly = false) {
    const ctx = this.context;
    if (!ctx || !this.enabled || !this.bus) return;
    const tones = [329.63, 440, 493.88, 587.33, 659.26, 880];
    const count = fly ? 5 : 2;
    for (let i = 0; i < count; i++) {
      const note = ctx.createOscillator(), amp = ctx.createGain();
      const start = ctx.currentTime + i * (fly ? .14 : .08);
      note.frequency.value = tones[(id + i * 2) % tones.length];
      amp.gain.value = .0001;
      amp.gain.setValueAtTime(.0001, start);
      amp.gain.exponentialRampToValueAtTime(.034 / (i + 1), start + .04);
      amp.gain.exponentialRampToValueAtTime(.0001, start + 2.8);
      note.connect(amp).connect(this.bus); note.start(start); note.stop(start + 3);
    }
  }
  destroy() {
    this.enabled = false;
    void this.context?.close();
    this.context = null; this.bus = null;
  }
}
