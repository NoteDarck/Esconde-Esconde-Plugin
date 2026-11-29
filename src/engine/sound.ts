class SoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(freq: number, duration: number, type: OscillatorType = 'sine', gainVal = 0.08, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playTick() {
    this.tone(660, 0.06, 'triangle', 0.05);
  }

  playRouletteSpin(isHunter: boolean) {
    this.tone(isHunter ? 440 : 587, 0.05, 'square', 0.03);
  }

  playRouletteReveal(isHunter: boolean) {
    if (isHunter) {
      this.tone(293.66, 0.14, 'sawtooth', 0.07, 0);
      this.tone(220, 0.24, 'sawtooth', 0.07, 0.12);
    } else {
      this.tone(523.25, 0.12, 'triangle', 0.08, 0);
      this.tone(659.25, 0.22, 'triangle', 0.08, 0.1);
    }
  }

  playRelease() {
    this.tone(392, 0.1, 'sawtooth', 0.08, 0);
    this.tone(523.25, 0.12, 'sawtooth', 0.08, 0.1);
    this.tone(783.99, 0.28, 'sawtooth', 0.08, 0.22);
  }

  playHit() {
    this.tone(180, 0.09, 'square', 0.09, 0);
    this.tone(120, 0.12, 'triangle', 0.08, 0.04);
  }

  playKnockback() {
    this.tone(420, 0.08, 'sine', 0.08, 0);
    this.tone(680, 0.12, 'triangle', 0.07, 0.05);
  }

  playCatch() {
    this.tone(587.33, 0.1, 'square', 0.08, 0);
    this.tone(440, 0.12, 'square', 0.08, 0.1);
    this.tone(349.23, 0.25, 'sawtooth', 0.08, 0.2);
  }

  playTranslocate() {
    this.tone(880, 0.08, 'sine', 0.07, 0);
    this.tone(1174.66, 0.15, 'sine', 0.06, 0.06);
  }

  playFirework() {
    this.tone(520, 0.12, 'triangle', 0.07, 0);
    this.tone(1040, 0.18, 'sine', 0.06, 0.09);
  }

  playRoundEnd(hidersWon: boolean) {
    if (hidersWon) {
      this.tone(523.25, 0.12, 'triangle', 0.08, 0);
      this.tone(659.25, 0.12, 'triangle', 0.08, 0.12);
      this.tone(783.99, 0.28, 'triangle', 0.09, 0.24);
    } else {
      this.tone(440, 0.14, 'sawtooth', 0.06, 0);
      this.tone(392, 0.14, 'sawtooth', 0.06, 0.14);
      this.tone(329.63, 0.3, 'sawtooth', 0.07, 0.28);
    }
  }
}

export const soundEngine = new SoundEngine();
