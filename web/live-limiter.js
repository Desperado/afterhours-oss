'use strict';
// Linked stereo peak control for iPad live playing. Read the current samples directly.
class LiveLimiter extends AudioWorkletProcessor {
  constructor({processorOptions: {threshold, knee, ratio, release = 0.25}}) {
    super();
    this.disposed = false;
    this.port.onmessage = ({data}) => {
      if (data === 'dispose') this.disposed = true;
    };
    this.threshold = 10 ** (threshold / 20);
    const reduction = level => {
      const above = Math.max(0, 20 * Math.log10(level) - threshold);
      const db = above < knee ? (above * above) / (2 * knee) : above - knee / 2;
      return 10 ** (((1 / ratio - 1) * db) / 20);
    };
    this.makeup = reduction(1) ** -0.6;
    this.gain = 1;
    this.release = 1 - Math.exp(-1 / (sampleRate * release));
    // Cover peaks up to +12 dB without logarithms or allocations on the audio thread.
    this.curve = Float32Array.from({length: 1025}, (_, i) => reduction(i / 256));
  }
  process([input], [output]) {
    if (this.disposed) return false;
    // WebKit can pull the new synth graph before its first oscillator is connected.
    if (!input.length) return true;
    const [left, right = left] = input;
    for (let i = 0; i < left.length; i++) {
      const peak = Math.max(Math.abs(left[i]), Math.abs(right[i]));
      let target = 1;
      if (peak > this.threshold) {
        const pos = Math.min(peak * 256, 1024);
        const lo = Math.min(Math.floor(pos), 1023);
        const curveGain = this.curve[lo] + (pos - lo) * (this.curve[lo + 1] - this.curve[lo]);
        target = Math.min(curveGain, 1 / (peak * this.makeup));
      }
      this.gain = target < this.gain ? target : this.gain + (target - this.gain) * this.release;
      const gain = this.gain * this.makeup;
      output[0][i] = left[i] * gain;
      output[1][i] = right[i] * gain;
    }
    return true;
  }
}
registerProcessor('afterhours-live-limiter', LiveLimiter);
