export const PHASE_TRACK_INFO = {
  dawn:   { file: './assets/bgm/bgm_morning.mp3?v=1.9.0', title: '🌅 あさ露のゆず畑' },
  day:    { file: './assets/bgm/bgm_day.mp3?v=1.9.0',     title: '☀️ ぽかぽかカピバラ日和' },
  sunset: { file: './assets/bgm/bgm_sunset.mp3?v=1.9.0',  title: '🌇 夕焼け湯けむり珈琲店' },
  night:  { file: './assets/bgm/bgm_night.mp3?v=1.9.0',   title: '🌙 星降るゆず湯の子守唄' },
};

class SoundEngine {
  constructor() {
    this.enabled = true;
    this.bgmEnabled = true;
    this.ctx = null;
    this.unlocked = false;

    this.currentPhase = 'day';
    this.bgmVolume = 0.42;
    this.activeAudio = null;
    this.fadingAudio = null;
    this.fadeTimer = null;
    this.trackCache = new Map();
    this.onTrackChange = null;
  }

  setEnabled(flag) {
    this.enabled = !!flag;
  }

  setBgmEnabled(flag) {
    this.bgmEnabled = !!flag;
    if (this.bgmEnabled) {
      if (this.unlocked) this._playPhaseTrack(this.currentPhase, true);
    } else {
      this.stopBgm();
    }
  }

  getCurrentTrackTitle() {
    return (PHASE_TRACK_INFO[this.currentPhase] || PHASE_TRACK_INFO.day).title;
  }

  /**
   * 現実の時間帯 (dawn / day / sunset / night) に応じてBGMを自動クロスフェード切替
   */
  setBgmTimePhase(phase) {
    const resolved = PHASE_TRACK_INFO[phase] ? phase : 'day';
    const changed = resolved !== this.currentPhase;
    this.currentPhase = resolved;
    if (this.unlocked && this.bgmEnabled && (changed || !this.activeAudio || this.activeAudio.paused)) {
      this._playPhaseTrack(resolved, false);
    }
  }

  // 旧API互換（シーン切替でも壊れないように保持）
  setBgmScene() {}

  unlockAudio() {
    this.unlocked = true;
    this._ensureCtx(true);
    if (this.bgmEnabled && (!this.activeAudio || this.activeAudio.paused)) {
      this._playPhaseTrack(this.currentPhase, true);
    }
  }

  _getAudioEl(phase) {
    if (this.trackCache.has(phase)) return this.trackCache.get(phase);
    const info = PHASE_TRACK_INFO[phase] || PHASE_TRACK_INFO.day;
    const audio = new Audio(info.file);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = 0;
    this.trackCache.set(phase, audio);
    return audio;
  }

  _playPhaseTrack(phase, immediate = false) {
    const nextAudio = this._getAudioEl(phase);
    const info = PHASE_TRACK_INFO[phase] || PHASE_TRACK_INFO.day;

    if (this.activeAudio === nextAudio) {
      if (nextAudio.paused) {
        nextAudio.volume = this.bgmVolume;
        nextAudio.play().catch(() => {});
      }
      return;
    }

    if (this.fadeTimer) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    if (this.fadingAudio && this.fadingAudio !== nextAudio) {
      this.fadingAudio.pause();
      this.fadingAudio.volume = 0;
    }

    const prevAudio = this.activeAudio;
    this.fadingAudio = prevAudio;
    this.activeAudio = nextAudio;

    nextAudio.volume = immediate ? this.bgmVolume : 0.0;
    nextAudio.play().catch(() => {});
    this.onTrackChange?.(info.title, phase);

    if (immediate || !prevAudio) {
      if (prevAudio) {
        prevAudio.pause();
        prevAudio.volume = 0;
      }
      nextAudio.volume = this.bgmVolume;
      this.fadingAudio = null;
      return;
    }

    // 1.8秒かけてふわっとクロスフェード（さかなサン風の自然な時間帯遷移）
    const steps = 24;
    let step = 0;
    const startPrevVol = prevAudio.volume;
    this.fadeTimer = setInterval(() => {
      step++;
      const t = step / steps;
      nextAudio.volume = Math.min(this.bgmVolume, this.bgmVolume * t);
      prevAudio.volume = Math.max(0, startPrevVol * (1 - t));
      if (step >= steps) {
        clearInterval(this.fadeTimer);
        this.fadeTimer = null;
        prevAudio.pause();
        prevAudio.volume = 0;
        this.fadingAudio = null;
      }
    }, 75);
  }

  stopBgm() {
    if (this.fadeTimer) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    for (const a of this.trackCache.values()) {
      a.pause();
      a.volume = 0;
    }
    this.activeAudio = null;
    this.fadingAudio = null;
  }

  // --- 効果音（SE） ---
  _ensureCtx(force = false) {
    if (!force && !this.enabled) return null;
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

  _tone(freq, dur, type = 'sine', gainVal = 0.08, delay = 0, slideTo = null) {
    const ctx = this._ensureCtx(false);
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playPop() { this._tone(420, 0.09, 'sine', 0.075, 0, 620); }
  playPet() { this._tone(520, 0.11, 'triangle', 0.075, 0, 740); this._tone(740, 0.12, 'sine', 0.055, 0.08, 880); }
  playEat() { this._tone(300, 0.07, 'triangle', 0.075, 0, 220); this._tone(360, 0.07, 'triangle', 0.075, 0.1, 260); this._tone(480, 0.1, 'sine', 0.065, 0.2, 640); }
  playSplash() { this._tone(260, 0.14, 'sine', 0.075, 0, 520); this._tone(420, 0.18, 'sine', 0.055, 0.09, 310); }
  playToss() { this._tone(320, 0.12, 'sine', 0.075, 0, 680); }
  playCatch(combo = 1) {
    const pitch = Math.min(1150, 560 + combo * 55);
    this._tone(pitch, 0.09, 'triangle', 0.08, 0, pitch * 1.25);
    this._tone(pitch * 1.5, 0.14, 'sine', 0.065, 0.06);
  }
  playCoin() { this._tone(988, 0.08, 'sine', 0.075, 0); this._tone(1319, 0.18, 'sine', 0.075, 0.07); }
  playFanfare() {
    this._tone(523, 0.11, 'triangle', 0.08, 0);
    this._tone(659, 0.11, 'triangle', 0.08, 0.09);
    this._tone(784, 0.12, 'triangle', 0.08, 0.18);
    this._tone(1046, 0.24, 'sine', 0.09, 0.27);
  }
  playShutter() { this._tone(880, 0.04, 'square', 0.045, 0, 240); this._tone(520, 0.06, 'triangle', 0.055, 0.05, 180); }
}

// タブがバックグラウンドに回ったらBGMを一時停止し、戻ったら再開
document.addEventListener('visibilitychange', () => {
  if (!sound.activeAudio) return;
  if (document.visibilityState === 'hidden') {
    sound.activeAudio.pause();
  } else if (sound.bgmEnabled && sound.unlocked) {
    sound.activeAudio.play().catch(() => {});
  }
});

export const sound = new SoundEngine();
