const NOTE_FREQ = {
  C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.00, A3: 220.00, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.00, A4: 440.00, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.00, B5: 987.77,
  C6: 1046.50,
};

// シーン別の癒やし系コード＆メロディ譜面
const BGM_TRACKS = {
  home: {
    tempoMs: 560,
    wave: 'triangle',
    padWave: 'sine',
    volume: 0.055,
    chords: [
      ['F3', 'A3', 'C4', 'E4'],
      ['G3', 'B3', 'D4', 'F4'],
      ['E3', 'G3', 'B3', 'D4'],
      ['A3', 'C4', 'E4', 'G4'],
    ],
    melody: [
      'A4', null, 'C5', 'E5', 'D5', null, 'C5', null,
      'B4', null, 'D5', 'G4', 'A4', null, null, null,
      'G4', 'A4', 'C5', null, 'E5', 'D5', 'C5', 'A4',
      'G4', null, 'E4', null, 'F4', null, null, null,
    ],
  },
  cafe: {
    tempoMs: 490,
    wave: 'sine',
    padWave: 'triangle',
    volume: 0.05,
    chords: [
      ['C3', 'E3', 'G3', 'B3'],
      ['A3', 'C4', 'E4', 'G4'],
      ['D3', 'F3', 'A3', 'C4'],
      ['G3', 'B3', 'D4', 'F4'],
    ],
    melody: [
      'E5', null, 'G5', null, 'E5', 'D5', 'C5', null,
      'C5', null, 'E5', 'G4', 'A4', null, null, null,
      'F4', 'A4', 'C5', null, 'D5', 'C5', 'A4', null,
      'B4', null, 'D5', 'G4', 'C5', null, null, null,
    ],
  },
  park: {
    tempoMs: 430,
    wave: 'sine',
    padWave: 'sine',
    volume: 0.058,
    chords: [
      ['G3', 'B3', 'D4', 'G4'],
      ['D3', 'G3', 'A3', 'D4'],
      ['E3', 'G3', 'B3', 'D4'],
      ['C3', 'E3', 'G3', 'B3'],
    ],
    melody: [
      'D5', 'G5', 'A5', null, 'B5', 'A5', 'G5', 'D5',
      'E5', null, 'G5', 'D5', 'B4', null, null, null,
      'B4', 'D5', 'G5', 'E5', 'D5', 'B4', 'A4', 'G4',
      'A4', 'B4', 'D5', null, 'G5', null, null, null,
    ],
  },
};

class SoundEngine {
  constructor() {
    this.enabled = true;
    this.bgmEnabled = true;
    this.ctx = null;
    this.bgmMaster = null;
    this.bgmFilter = null;
    this.bgmScene = 'home';
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.unlocked = false;
  }

  setEnabled(flag) {
    this.enabled = !!flag;
  }

  setBgmEnabled(flag) {
    this.bgmEnabled = !!flag;
    if (this.bgmEnabled) {
      this.startBgm(this.bgmScene);
    } else {
      this.stopBgm();
    }
  }

  setBgmScene(sceneKey) {
    const next = BGM_TRACKS[sceneKey] ? sceneKey : 'home';
    if (this.bgmScene === next && this.bgmTimer) return;
    this.bgmScene = next;
    if (this.bgmEnabled && this.unlocked) {
      this.stopBgm();
      this.startBgm(next);
    }
  }

  unlockAudio() {
    this.unlocked = true;
    const ctx = this._ensureCtx(true);
    if (ctx && this.bgmEnabled && !this.bgmTimer) {
      this.startBgm(this.bgmScene);
    }
  }

  _ensureCtx(force = false) {
    if (!force && !this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      // BGM用のまろやかなローパスフィルタ＆マスターゲイン
      this.bgmFilter = this.ctx.createBiquadFilter();
      this.bgmFilter.type = 'lowpass';
      this.bgmFilter.frequency.value = 1850;

      this.bgmMaster = this.ctx.createGain();
      this.bgmMaster.gain.value = 0.85;

      this.bgmFilter.connect(this.bgmMaster);
      this.bgmMaster.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  startBgm(sceneKey = 'home') {
    this.bgmScene = BGM_TRACKS[sceneKey] ? sceneKey : 'home';
    if (!this.bgmEnabled || !this.unlocked) return;
    const ctx = this._ensureCtx(true);
    if (!ctx) return;

    this.stopBgm();
    const track = BGM_TRACKS[this.bgmScene];
    this.bgmStep = 0;

    const tick = () => {
      if (!this.bgmEnabled || !this.ctx || document.visibilityState === 'hidden') return;
      const now = this.ctx.currentTime;
      const step = this.bgmStep;

      // 8拍ごとに温かいパッドコードを鳴らす
      if (step % 8 === 0) {
        const chordIdx = Math.floor(step / 8) % track.chords.length;
        const chord = track.chords[chordIdx];
        chord.forEach((n, idx) => {
          const f = NOTE_FREQ[n];
          if (f) {
            this._bgmNote(
              f,
              (track.tempoMs / 1000) * 7.4,
              track.padWave,
              track.volume * 0.24,
              now + idx * 0.045
            );
          }
        });
      }

      // 優しいオルゴール／ハープ単音メロディ
      const melNote = track.melody[step % track.melody.length];
      if (melNote && NOTE_FREQ[melNote]) {
        const f = NOTE_FREQ[melNote];
        this._bgmNote(f, 0.72, track.wave, track.volume, now);
        // ほのかなオクターブ倍音のきらめき
        this._bgmNote(f * 2, 0.32, 'sine', track.volume * 0.16, now + 0.02);
      }

      this.bgmStep = (this.bgmStep + 1) % track.melody.length;
    };

    tick();
    this.bgmTimer = setInterval(tick, track.tempoMs);
  }

  stopBgm() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  _bgmNote(freq, dur, type, peakGain, startTime) {
    if (!this.ctx || !this.bgmFilter) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.045);
    gain.gain.exponentialRampToValueAtTime(0.0004, startTime + dur);

    osc.connect(gain);
    gain.connect(this.bgmFilter);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.04);
  }

  // --- 効果音（SE） ---

  _tone(freq, dur, type = 'sine', gainVal = 0.09, delay = 0, slideTo = null) {
    const ctx = this._ensureCtx(false);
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

  playToss() {
    this._tone(320, 0.12, 'sine', 0.08, 0, 680);
  }

  playCatch(combo = 1) {
    const pitch = Math.min(1150, 560 + combo * 55);
    this._tone(pitch, 0.09, 'triangle', 0.09, 0, pitch * 1.25);
    this._tone(pitch * 1.5, 0.14, 'sine', 0.07, 0.06);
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
