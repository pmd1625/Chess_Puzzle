class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  public setEnabled(value: boolean) {
    this.enabled = value;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.08,
    delaySec = 0,
    endFreq?: number
  ) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playClick() {
    this.playTone(520, 0.06, 'sine', 0.05, 0, 420);
  }

  public playSelect() {
    this.playTone(440, 0.07, 'triangle', 0.06, 0, 560);
  }

  public playMove() {
    this.playTone(230, 0.09, 'triangle', 0.09, 0, 165);
  }

  public playCapture() {
    this.playTone(320, 0.12, 'sawtooth', 0.07, 0, 140);
    this.playTone(180, 0.09, 'triangle', 0.08, 0.03, 95);
  }

  public playCheck() {
    this.playTone(620, 0.14, 'triangle', 0.09, 0, 780);
    this.playTone(780, 0.18, 'sine', 0.07, 0.09, 680);
  }

  public playCheckmate() {
    this.playTone(523.25, 0.18, 'triangle', 0.09, 0);
    this.playTone(659.25, 0.18, 'triangle', 0.09, 0.11);
    this.playTone(783.99, 0.22, 'triangle', 0.1, 0.22);
    this.playTone(1046.5, 0.42, 'sine', 0.11, 0.34);
  }

  public playVictory() {
    this.playTone(587.33, 0.15, 'triangle', 0.08, 0);
    this.playTone(739.99, 0.15, 'triangle', 0.08, 0.1);
    this.playTone(880, 0.2, 'triangle', 0.09, 0.2);
    this.playTone(1174.66, 0.45, 'sine', 0.1, 0.32);
  }

  public playDefeat() {
    this.playTone(330, 0.18, 'triangle', 0.08, 0, 290);
    this.playTone(261.63, 0.28, 'sine', 0.08, 0.16, 196);
  }

  public playWrongMove() {
    this.playTone(215, 0.13, 'sawtooth', 0.075, 0, 145);
    this.playTone(165, 0.16, 'triangle', 0.08, 0.09, 115);
  }

  public playBossHit() {
    this.playTone(380, 0.16, 'triangle', 0.09, 0, 740);
    this.playTone(145, 0.22, 'sawtooth', 0.08, 0.08, 72);
  }

  public playBossDefeat() {
    this.playTone(320, 0.18, 'sawtooth', 0.08, 0, 110);
    this.playTone(523.25, 0.18, 'triangle', 0.09, 0.14);
    this.playTone(659.25, 0.18, 'triangle', 0.09, 0.26);
    this.playTone(783.99, 0.22, 'triangle', 0.1, 0.38);
    this.playTone(1046.5, 0.5, 'sine', 0.11, 0.5);
  }
}

export const soundEngine = new SoundEngine();
