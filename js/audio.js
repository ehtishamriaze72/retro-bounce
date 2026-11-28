/* Retro Bounce web port - WebAudio recreation of game/audio/RetroAudioEngine.kt.
 * Chiptune loop: 16-step square melody + triangle bass, 0.22 s per step, gain master*music*0.14.
 * SFX: square/sine frequency sweeps (gain master*sfx*0.28) and square arpeggios (master*sfx*0.26).
 * The AudioContext is created lazily on the first user gesture (browser autoplay policy). */
(function (root) {
  'use strict';
  const RB = root.RB;
  const MELODY = [329.63, 392.0, 440.0, 523.25, 493.88, 440.0, 392.0, 329.63, 293.66, 349.23, 440.0, 392.0, 329.63, 293.66, 261.63, 329.63];
  const BASS = [130.81, 130.81, 164.81, 164.81, 146.83, 146.83, 196.0, 196.0, 110.0, 110.0, 130.81, 130.81, 98.0, 130.81, 146.83, 164.81];
  const STEP = 0.22;

  class RetroAudio {
    constructor() {
      this.settings = { masterVolume: 0.8, musicVolume: 0.65, sfxVolume: 0.85, muted: false };
      this.ctx = null;
      this.paused = false;      // app backgrounded / game blurred
      this.adMuted = false;     // an ad is playing
      this.systemMuted = false; // platform says audio must be off (YouTube isAudioEnabled=false, CrazyGames muteAudio)
      this.musicWanted = true;
      this.stepIdx = 0;
      this.nextStepTime = 0;
      this.timer = null;
      this.stats = { sfxPlayed: 0, musicSteps: 0 };
    }
    /** Must be called from a user gesture handler. */
    unlock() {
      if (!this.ctx) {
        const AC = root.AudioContext || root.webkitAudioContext;
        if (!AC) return;
        try { this.ctx = new AC(); } catch (e) { this.ctx = null; return; }
        this.master = this.ctx.createGain();
        this.master.connect(this.ctx.destination);
        this.musicBus = this.ctx.createGain();
        this.musicBus.connect(this.master);
        this.sfxBus = this.ctx.createGain();
        this.sfxBus.connect(this.master);
        this.applyGains();
        this.startMusic();
      }
      if (this.ctx.state === 'suspended' && !this.isSilenced()) this.ctx.resume().catch(() => {});
    }
    isSilenced() { return this.settings.muted || this.paused || this.adMuted || this.systemMuted; }
    effectiveMuted() { return this.settings.muted || this.adMuted || this.systemMuted; }
    applyGains() {
      if (!this.ctx) return;
      const s = this.settings;
      const now = this.ctx.currentTime;
      const silent = this.isSilenced();
      this.master.gain.setTargetAtTime(silent ? 0 : 1, now, 0.015);
      this.musicBus.gain.setValueAtTime(s.masterVolume * s.musicVolume * 0.14, now);
      if (silent && this.ctx.state === 'running') {
        // Suspend shortly after fading out so no audio thread work happens while muted/paused.
        clearTimeout(this._suspendT);
        this._suspendT = setTimeout(() => { if (this.isSilenced() && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); }, 120);
      } else if (!silent && this.ctx.state === 'suspended') {
        clearTimeout(this._suspendT);
        this.ctx.resume().catch(() => {});
      }
    }
    setSettings(s) { this.settings = Object.assign({}, this.settings, s); this.applyGains(); }
    setPaused(p) { this.paused = p; this.applyGains(); }
    setAdMuted(m) { this.adMuted = m; this.applyGains(); }
    setSystemMuted(m) { this.systemMuted = m; this.applyGains(); }

    startMusic() {
      if (!this.ctx || this.timer) return;
      this.nextStepTime = this.ctx.currentTime + 0.05;
      const tick = () => {
        if (!this.ctx) return;
        if (this.ctx.state !== 'running') { this.nextStepTime = this.ctx.currentTime + 0.05; return; }
        const horizon = this.ctx.currentTime + 0.3;
        if (this.nextStepTime < this.ctx.currentTime - 1) this.nextStepTime = this.ctx.currentTime + 0.02;
        while (this.nextStepTime < horizon) { this.scheduleStep(this.stepIdx, this.nextStepTime); this.stepIdx++; this.nextStepTime += STEP; }
      };
      this.timer = setInterval(tick, 60);
      tick();
    }
    scheduleStep(i, t) {
      const ctx = this.ctx;
      const env = ctx.createGain();
      env.gain.setValueAtTime(1, t);
      env.gain.linearRampToValueAtTime(0.55, t + STEP);
      env.connect(this.musicBus);
      const sq = ctx.createOscillator(); sq.type = 'square'; sq.frequency.setValueAtTime(MELODY[i % 16], t);
      const sqG = ctx.createGain(); sqG.gain.value = 0.55;
      const tri = ctx.createOscillator(); tri.type = 'triangle'; tri.frequency.setValueAtTime(BASS[i % 16], t);
      const triG = ctx.createGain(); triG.gain.value = 0.45;
      sq.connect(sqG).connect(env); tri.connect(triG).connect(env);
      sq.start(t); tri.start(t); sq.stop(t + STEP); tri.stop(t + STEP);
      sq.onended = () => { try { env.disconnect(); } catch (e) {} };
      this.stats.musicSteps++;
    }
    sweep(f0, f1, dur, square) {
      if (!this.ctx || this.effectiveMuted()) return;
      const s = this.settings; const vol = s.masterVolume * s.sfxVolume * 0.28;
      if (vol <= 0.001) return;
      const ctx = this.ctx, t = ctx.currentTime + 0.005;
      dur = Math.max(dur, 128 / 22050);
      const o = ctx.createOscillator(); o.type = square ? 'square' : 'sine';
      o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f1, t + dur);
      const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.linearRampToValueAtTime(0, t + dur);
      o.connect(g).connect(this.sfxBus); o.start(t); o.stop(t + dur + 0.02);
      o.onended = () => { try { g.disconnect(); } catch (e) {} };
      this.stats.sfxPlayed++;
    }
    arp(freqs, noteSec) {
      if (!this.ctx || this.effectiveMuted()) return;
      const s = this.settings; const vol = s.masterVolume * s.sfxVolume * 0.26;
      if (vol <= 0.001) return;
      const ctx = this.ctx; let t = ctx.currentTime + 0.005;
      const last = [];
      for (const f of freqs) {
        const o = ctx.createOscillator(); o.type = 'square'; o.frequency.setValueAtTime(f, t);
        const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.linearRampToValueAtTime(vol * 0.5, t + noteSec);
        o.connect(g).connect(this.sfxBus); o.start(t); o.stop(t + noteSec);
        o.onended = () => { try { g.disconnect(); } catch (e) {} };
        t += noteSec; last.push(o);
      }
      this.stats.sfxPlayed++;
    }
    playJump() { this.sweep(260, 540, 0.09, true); }
    playBounce() { this.sweep(180, 340, 0.07, false); }
    playRubberBounce() { this.sweep(220, 760, 0.14, true); }
    playRing() { this.arp([587.33, 880, 1174.66], 0.055); }
    playCrystal() { this.arp([659.25, 987.77, 1318.51], 0.06); }
    playCheckpoint() { this.arp([440, 554.37, 659.25, 880], 0.065); }
    playPowerUp() { this.arp([392, 523.25, 659.25, 783.99, 1046.5], 0.05); }
    playDoorUnlock() { this.arp([523.25, 659.25, 783.99, 1046.5], 0.08); }
    playLevelComplete() { this.arp([523.25, 659.25, 783.99, 1046.5, 1318.51], 0.09); }
    playDeath() { this.sweep(420, 95, 0.24, true); }
    playClick() { this.sweep(620, 780, 0.035, true); }
  }
  RB.RetroAudio = RetroAudio;
})(typeof window !== 'undefined' ? window : globalThis);
