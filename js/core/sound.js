class SoundEngine {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }

  setEnabled(flag) {
    this.enabled = !!flag;
  }

  _ensureCtx() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _tone(freq, dur, type = 'sine', gainVal = 0.09, delay = 0, slideTo = null) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playPop() {
    this._tone(420, 0.09, 'sine', 0.08, 0, 620);
  }

  playPet() {
    this._tone(520, 0.11, 'triangle', 0.08, 0, 740);
    this._tone(740, 0.12, 'sine', 0.06, 0.08, 880);
  }

  playEat() {
    this._tone(300, 0.07, 'triangle', 0.08, 0, 220);
    this._tone(360, 0.07, 'triangle', 0.08, 0.1, 260);
    this._tone(480, 0.1, 'sine', 0.07, 0.2, 640);
  }

  playSplash() {
    this._tone(260, 0.14, 'sine', 0.08, 0, 520);
    this._tone(420, 0.18, 'sine', 0.06, 0.09, 310);
  }

  playCoin() {
    this._tone(988, 0.08, 'sine', 0.08, 0);
    this._tone(1319, 0.18, 'sine', 0.08, 0.07);
  }

  playFanfare() {
    this._tone(523, 0.11, 'triangle', 0.09, 0);
    this._tone(659, 0.11, 'triangle', 0.09, 0.09);
    this._tone(784, 0.12, 'triangle', 0.09, 0.18);
    this._tone(1046, 0.24, 'sine', 0.1, 0.27);
  }

  playShutter() {
    this._tone(880, 0.04, 'square', 0.05, 0, 240);
    this._tone(520, 0.06, 'triangle', 0.06, 0.05, 180);
  }
}

export const sound = new SoundEngine();
