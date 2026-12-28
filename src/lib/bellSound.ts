/** A temple bell made of sine waves: no file to load. Only ever created after a click. */
const PARTIALS: [ratio: number, level: number, decay: number][] = [[1, 1, 1], [2.02, 0.5, 0.7], [2.76, 0.32, 0.45], [4.1, 0.18, 0.28], [5.43, 0.1, 0.16]];

export class BellSound {
  private context = new AudioContext();

  strike(last = false) {
    const { context } = this;
    void context.resume();
    const start = context.currentTime + 0.01;
    const length = last ? 9 : 2.4;
    const out = context.createGain();
    out.gain.value = last ? 0.16 : 0.07;
    out.connect(context.destination);
    PARTIALS.forEach(([ratio, level, decay], index) => {
      const wave = context.createOscillator();
      const fade = context.createGain();
      wave.frequency.value = 98 * ratio + (index % 2 ? 0.7 : 0);
      fade.gain.setValueAtTime(0, start);
      fade.gain.linearRampToValueAtTime(level, start + 0.012);
      fade.gain.exponentialRampToValueAtTime(0.0008, start + length * decay);
      wave.connect(fade).connect(out);
      wave.start(start); wave.stop(start + length * decay + 0.05);
      if (index === 0) wave.onended = () => out.disconnect();
    });
  }

  close() { void this.context.close(); }
}
