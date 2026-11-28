/* Retro Bounce web port - app controller (ports AppViewModel.kt + MainActivity navigation + GameplayScreen loop). */
(function (root) {
  'use strict';
  const RB = root.RB;
  RB.VERSION = '1.0.0-web';
  const C = RB.Colors;
  const U = RB.UI;
  const params = new URLSearchParams(root.location ? root.location.search : '');
  const TEST_MODE = params.get('test') === '1';
  const AD_MIN_INTERVAL_MS = 60000;

  const $ = (id) => document.getElementById(id);

  class App {
    constructor() {
      this.physics = new RB.BallPhysicsEngine();
      this.audio = new RB.RetroAudio();
      this.platform = RB.Platform.create();
      this.input = new RB.InputManager(this);
      this.save = null;
      this.levels = [];
      this.levelsById = {};
      this.screen = { name: 'loading' };
      this.world = null;
      this.isPaused = false;
      this.levelCompleteSummary = null;
      this.gameOverInfo = null;
      this.returnScreenAfterGameplay = { name: 'menu' };
      this.isTestingCustomLevel = false;
      this.settingsFromPause = false;
      this.timeTrialToggle = false;
      this.editorState = null;
      this.accumulator = 0;
      this.measuredFps = 60; this.fpsFrames = 0; this.fpsTimer = 0;
      this.lastFrame = 0;
      this.adActive = false;
      this.lastAdAt = -Infinity;
      this.revivedThisRun = false;
      this.hidden = false;
      this.manualStepping = TEST_MODE && params.get('manual') === '1';
      this.stats = { frames: 0, steps: 0, renders: 0, hudUpdates: 0, adsShown: 0, rewardedShown: 0, errors: 0 };
      this.menuAnimT = 0;
      this.hudKey = '';
    }

    // ------------------------------------------------------------------ boot
    async boot() {
      const fill = $('loading-fill');
      const setProgress = (p) => { fill.style.width = Math.round(p * 100) + '%'; };
      this.canvas = $('game');
      this.ctx = this.canvas.getContext('2d', { alpha: false });
      this.resize();
      root.addEventListener('resize', () => this.resize());
      root.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 120));
      this.input.attach();
      this.bindGlobalUi();
      this.bindLifecycle();
      requestAnimationFrame(() => requestAnimationFrame(() => { this.platform.firstFrameReady(); }));
      setProgress(0.1);

      const hooks = {
        onPause: () => this.onHostPause(),
        onResume: () => this.onHostResume(),
        onSystemMute: (m) => { this.audio.setSystemMuted(!!m); this.refreshMuteButtons(); },
        onAdStarted: () => this.setAdState(true),
      };
      try { await this.platform.init(hooks); } catch (e) { /* run without SDK */ }
      this.platform.loadingStart();
      setProgress(0.3);

      const backend = this.platform.saveBackend() || RB.Save.localBackend();
      this.save = new RB.Save.SaveManager(backend);
      await this.save.init();
      this.audio.setSettings(this.save.data.audioSettings);
      this.save.onChange((d) => { this.audio.setSettings(d.audioSettings); this.refreshMuteButtons(); });
      setProgress(0.5);

      await this.loadLevels((p) => setProgress(0.5 + p * 0.45));
      setProgress(1);
      this.platform.loadingFinished();
      $('loading').classList.add('hidden');
      this.navigate({ name: 'splash' }, true);
      this.platform.gameReady();
      this.lastFrame = performance.now();
      requestAnimationFrame((t) => this.frame(t));
    }

    async loadLevels(progress) {
      const all = [];
      let ok = root.location.protocol !== 'file:'; // file:// cannot fetch(); go straight to the bundled copy
      for (let w = 1; ok && w <= 6; w++) {
        try {
          const res = await fetch(`assets/levels/world_${w}.json`);
          if (!res.ok) throw new Error('HTTP ' + res.status);
          all.push(...RB.LevelCodec.decodeLevelList(await res.text()));
        } catch (e) { ok = false; break; }
        progress(w / 6);
      }
      if (!ok) {
        // file:// or blocked fetch: fall back to the bundled copy of the same JSON
        all.length = 0;
        if (!RB.LEVELS_BUNDLE) await new Promise((resolve) => { const s = document.createElement('script'); s.src = 'js/levels-bundle.js'; s.onload = resolve; s.onerror = resolve; document.head.appendChild(s); });
        if (RB.LEVELS_BUNDLE) for (const w of RB.LEVELS_BUNDLE) all.push(...RB.LevelCodec.decodeLevelList(w));
      }
      all.sort((a, b) => a.id - b.id);
      this.levels = all;
      this.levelsById = {};
      for (const l of all) this.levelsById[l.id] = l;
    }
    levelsForWorld(w) { return this.levels.filter((l) => l.worldId === w).sort((a, b) => a.levelInWorld - b.levelInWorld); }

    // ------------------------------------------------------------------ lifecycle / platform
    bindLifecycle() {
      document.addEventListener('visibilitychange', () => {
        this.hidden = document.hidden;
        if (document.hidden) this.onHostPause(); else this.onHostResume();
      });
      root.addEventListener('blur', () => this.onHostPause());
      root.addEventListener('focus', () => this.onHostResume());
      root.addEventListener('pagehide', () => this.onHostPause());
    }
    onHostPause() {
      this.audio.setPaused(true);
      this.input.clear();
      if (this.screen.name === 'gameplay' && !this.levelCompleteSummary && !this.gameOverInfo && !this.isPaused) {
        this.isPaused = true;
        this.renderOverlay();
      }
      this.syncGameplayState();
    }
    onHostResume() {
      if (document.hidden) return;
      this.audio.setPaused(false);
      this.lastFrame = performance.now();
      this.syncGameplayState();
    }
    syncGameplayState() {
      const active = this.screen.name === 'gameplay' && !!this.world && !this.isPaused && !this.levelCompleteSummary && !this.gameOverInfo && !this.adActive && !this.hidden;
      if (active) this.platform.gameplayStart(); else this.platform.gameplayStop();
      this.input.enabled = active;
    }
    setAdState(on) {
      if (this.adActive === on) return;
      this.adActive = on;
      this.audio.setAdMuted(on);
      this.input.clear();
      $('ad-block').classList.toggle('hidden', !on);
      this.syncGameplayState();
    }
    /** Offer a natural-break interstitial (if the platform has ads) and then continue. */
    async breakThen(fn) {
      const now = performance.now();
      if (this.platform.name === 'none' || this.adActive || now - this.lastAdAt < AD_MIN_INTERVAL_MS) { fn(); return; }
      this.lastAdAt = now;
      this.setAdState(true);
      this.platform.gameplayStop();
      try { const shown = await this.platform.commercialBreak(); if (shown) this.stats.adsShown++; } catch (e) {}
      this.setAdState(false);
      fn();
    }
    canOfferRevive() {
      return !!(this.platform.supportsRewarded && this.world && this.world.mode.id !== 'CHALLENGE' && !this.isTestingCustomLevel && !this.revivedThisRun);
    }
    async revive() {
      if (!this.canOfferRevive() || this.adActive) return;
      this.setAdState(true);
      let ok = false;
      try { ok = await this.platform.rewardedBreak(); } catch (e) { ok = false; }
      this.setAdState(false);
      if (ok && this.world && this.world.gameOver) {
        this.stats.rewardedShown++;
        this.revivedThisRun = true;
        const w = this.world;
        w.gameOver = false; w.lives = 1;
        this.physics.respawn(w);
        this.physics.showToast(w, 'EXTRA LIFE!');
        this.gameOverInfo = null;
        this.accumulator = 0;
        this.renderOverlay();
        this.syncHud(true);
        this.syncGameplayState();
      } else {
        this.toast('No reward this time');
        this.renderOverlay();
      }
    }

    // ------------------------------------------------------------------ navigation
    navigate(target, silent) {
      if (!silent) this.audio.playClick();
      const prev = this.screen.name;
      this.screen = target;
      if (target.name !== 'gameplay' && target.name !== 'settings') { /* leave world in memory only while paused-settings */ }
      if (prev === 'gameplay' && target.name !== 'gameplay' && !(target.name === 'settings' && this.settingsFromPause)) this.input.clear();
      this.render();
    }
    navigateBack() {
      const cur = this.screen;
      switch (cur.name) {
        case 'splash': this.navigate({ name: 'menu' }); break;
        case 'menu': break;
        case 'worlds': this.navigate({ name: 'menu' }); break;
        case 'levels': this.navigate({ name: 'worlds' }); break;
        case 'modes': this.navigate({ name: 'menu' }); break;
        case 'settings':
          if (this.settingsFromPause && this.world) { this.settingsFromPause = false; this.navigate({ name: 'gameplay' }); }
          else this.navigate({ name: 'menu' });
          break;
        case 'credits': this.navigate({ name: 'menu' }); break;
        case 'editor': this.navigate({ name: 'modes' }); break;
        case 'gameplay': this.exitGameplay(); break;
      }
    }
    exitGameplay() {
      this.audio.playClick();
      const target = this.isTestingCustomLevel ? { name: 'editor' } : this.returnScreenAfterGameplay;
      this.world = null; this.levelCompleteSummary = null; this.gameOverInfo = null; this.isPaused = false;
      this.navigate(target, true);
    }

    // ------------------------------------------------------------------ game start
    startCampaignLevel(levelId, mode, returnTo) {
      const level = this.levelsById[levelId];
      if (!level) return;
      mode = mode || RB.GameMode.ADVENTURE;
      this.isTestingCustomLevel = false;
      this.returnScreenAfterGameplay = returnTo || { name: 'levels', arg: Math.floor((levelId - 1) / 10) + 1 };
      this.launchWorld(level, mode, null);
      this.save.update((d) => { d.lastPlayedLevelId = levelId; return d; });
    }
    startEndlessMode() {
      this.isTestingCustomLevel = false;
      this.returnScreenAfterGameplay = { name: 'modes' };
      this.launchWorld(RB.Endless.createInitialEndlessLevel(), RB.GameMode.ENDLESS, null);
    }
    startChallenge(ch) {
      const level = this.levelsById[ch.levelId];
      if (!level) return;
      this.isTestingCustomLevel = false;
      this.returnScreenAfterGameplay = { name: 'modes' };
      this.launchWorld(level, RB.GameMode.CHALLENGE, ch);
    }
    testCustomLevel(level) {
      this.isTestingCustomLevel = true;
      this.returnScreenAfterGameplay = { name: 'editor' };
      this.launchWorld(level, RB.GameMode.ADVENTURE, null);
    }
    playCustomLevel(level) {
      this.isTestingCustomLevel = false;
      this.returnScreenAfterGameplay = { name: 'modes' };
      this.launchWorld(level, RB.GameMode.ADVENTURE, null);
    }
    launchWorld(level, mode, challenge) {
      this.audio.unlock();
      this.audio.playClick();
      this.input.clear();
      this.isPaused = false;
      this.levelCompleteSummary = null;
      this.gameOverInfo = null;
      this.accumulator = 0;
      this.revivedThisRun = false;
      this.settingsFromPause = false;
      this.world = this.physics.createWorld(level, mode, challenge);
      this.screen = { name: 'gameplay' };
      this.render();
      this.syncHud(true);
    }
    restartCurrentLevel() {
      const w = this.world;
      if (!w) return;
      this.audio.playClick();
      this.input.clear();
      this.isPaused = false;
      this.levelCompleteSummary = null;
      this.gameOverInfo = null;
      this.accumulator = 0;
      this.revivedThisRun = false;
      const fresh = w.mode.id === 'ENDLESS' ? RB.Endless.createInitialEndlessLevel() : w.level;
      this.world = this.physics.createWorld(fresh, w.mode, w.challenge);
      this.renderOverlay();
      this.syncHud(true);
      this.syncGameplayState();
    }
    nextLevel() {
      const w = this.world;
      if (!w) return;
      const nextId = w.level.id + 1;
      if (nextId <= 60) this.startCampaignLevel(nextId, w.mode, { name: 'levels', arg: Math.floor((nextId - 1) / 10) + 1 });
      else { this.world = null; this.navigate({ name: 'worlds' }, true); }
    }
    togglePause() {
      if (this.screen.name !== 'gameplay' || this.levelCompleteSummary || this.gameOverInfo || this.adActive) return;
      this.audio.playClick();
      this.isPaused = !this.isPaused;
      this.input.clear();
      this.lastFrame = performance.now();
      this.renderOverlay();
      this.syncGameplayState();
    }

    // ------------------------------------------------------------------ simulation
    tick(rawDt) {
      const w = this.world;
      if (!w || this.isPaused || this.levelCompleteSummary || this.gameOverInfo || this.adActive) return false;
      const dt = RB.clamp(rawDt, 0, 0.05);
      this.fpsFrames++; this.fpsTimer += dt;
      if (this.fpsTimer >= 0.5) { this.measuredFps = RB.clamp(Math.trunc(this.fpsFrames / this.fpsTimer), 1, 144); this.fpsFrames = 0; this.fpsTimer = 0; }
      this.accumulator += dt;
      let stepped = false;
      const FDT = RB.Physics.FIXED_DT;
      while (this.accumulator >= FDT) {
        this.stepOnce(this.input.consume());
        this.accumulator -= FDT;
        stepped = true;
        if (this.levelCompleteSummary || this.gameOverInfo) { this.accumulator = 0; break; }
      }
      if (stepped) this.syncHud();
      return stepped;
    }
    stepOnce(input) {
      const w = this.world;
      this.stats.steps++;
      this.physics.step(w, input, RB.Physics.FIXED_DT, (ev, data) => this.handleGameEvent(w, ev, data));
    }
    handleGameEvent(world, ev, data) {
      const a = this.audio;
      switch (ev) {
        case 'Jump': a.playJump(); break;
        case 'Bounce': a.playBounce(); break;
        case 'RubberBounce': a.playRubberBounce(); break;
        case 'RingCollected': a.playRing(); break;
        case 'CrystalCollected': a.playCrystal(); break;
        case 'CheckpointActivated': a.playCheckpoint(); break;
        case 'PowerUpActivated': case 'SizeChanged': a.playPowerUp(); break;
        case 'ExitUnlocked': a.playDoorUnlock(); break;
        case 'WaterSplash': a.playBounce(); break;
        case 'PlayerDied': a.playDeath(); break;
        case 'LevelCompleted':
          a.playLevelComplete();
          this.levelCompleteSummary = data;
          if (!this.isTestingCustomLevel) this.saveLevelCompletion(world, data);
          this.platform.happyTime();
          if (!this.isTestingCustomLevel && !world.level.isCustom) this.platform.sendScore(data.score);
          this.afterStateChange();
          break;
        case 'GameOver':
          a.playDeath();
          this.gameOverInfo = data;
          if (world.mode.id === 'ENDLESS') {
            if (data.finalScore > this.save.data.endlessHighScore) this.save.update((d) => { d.endlessHighScore = data.finalScore; return d; });
            this.platform.sendScore(data.finalScore);
          }
          this.afterStateChange();
          break;
      }
    }
    afterStateChange() {
      this.input.clear();
      this.renderOverlay();
      this.syncGameplayState();
    }
    saveLevelCompletion(world, s) {
      this.save.update((d) => {
        if (world.mode.id === 'CHALLENGE' && world.challenge) {
          if (!d.completedChallenges.includes(world.challenge.id)) d.completedChallenges = d.completedChallenges.concat(world.challenge.id);
        } else if (!world.level.isCustom) {
          const prev = d.levelRecords[s.levelId];
          d.levelRecords[s.levelId] = {
            levelId: s.levelId, completed: true,
            stars: Math.max(prev ? prev.stars : 0, s.stars),
            bestScore: Math.max(prev ? prev.bestScore : 0, s.score),
            bestTimeMs: Math.min(prev ? prev.bestTimeMs : RB.Save.NO_TIME, s.timeTakenMs),
          };
          const nextUnlock = Math.min(s.levelId + 1, 60);
          d.highestUnlockedLevel = Math.max(d.highestUnlockedLevel, nextUnlock);
          d.lastPlayedLevelId = nextUnlock;
        }
        return d;
      });
    }

    // ------------------------------------------------------------------ frame loop
    frame(t) {
      requestAnimationFrame((tt) => this.frame(tt));
      const dt = Math.max(0, (t - this.lastFrame) / 1000);
      this.lastFrame = t;
      this.stats.frames++;
      try {
        if (this.screen.name === 'gameplay' && this.world) {
          if (!this.manualStepping) this.tick(dt);
          this.renderGame();
        } else if (this.screen.name === 'menu') {
          this.menuAnimT += RB.clamp(dt, 0, 0.05);
          this.renderMenuCanvas();
        }
      } catch (e) {
        this.stats.errors++;
        if (this.stats.errors < 5) console.error(e);
      }
    }
    resize() {
      const dpr = Math.min(root.devicePixelRatio || 1, 2);
      this.dpr = dpr;
      const w = root.innerWidth, h = root.innerHeight;
      this.cssW = w; this.cssH = h;
      if (this.canvas) { this.canvas.width = Math.max(1, Math.round(w * dpr)); this.canvas.height = Math.max(1, Math.round(h * dpr)); }
      const portrait = h > w;
      $('rotate-hint').classList.toggle('hidden', !(portrait && this.screen.name === 'gameplay'));
      if (this.onResizeExtra && this.screen.name === 'editor') this.onResizeExtra();
      if (this.screen.name === 'menu') this.sizeMenuCanvas();
    }
    renderGame() {
      const ctx = this.ctx, w = this.world;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      RB.Renderer.renderWorld(ctx, this.canvas.width, this.canvas.height, w, this.save.data.screenShakeEnabled, this.dpr);
      this.stats.renders++;
    }
    /** Screen (CSS px) -> world coordinates, matching the renderer's letterbox transform. */
    screenToWorld(x, y) {
      const P = RB.Physics, w = this.world;
      const W = this.cssW, H = this.cssH;
      const scale = Math.min(W / P.VIEW_WIDTH, H / P.VIEW_HEIGHT);
      const ox = (W - P.VIEW_WIDTH * scale) / 2, oy = (H - P.VIEW_HEIGHT * scale) / 2;
      return { x: (x - ox) / scale + w.cameraX, y: (y - oy) / scale + w.cameraY };
    }
    sizeMenuCanvas() {
      const c = $('menu-canvas');
      if (!c) return;
      c.width = Math.round(c.clientWidth * this.dpr); c.height = Math.round(c.clientHeight * this.dpr);
    }
    renderMenuCanvas() {
      const c = this.menuCanvas;
      if (!c || !c.isConnected) return;
      if (c.width !== Math.round(c.clientWidth * this.dpr)) this.sizeMenuCanvas();
      const ctx = c.getContext('2d');
      const d = this.dpr;
      const W = c.width / d, H = c.height / d;
      ctx.setTransform(d, 0, 0, d, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const t = this.menuAnimT;
      const portrait = H > W || W < 620;
      const groundY = H * 0.84;
      const baseX = portrait ? W * 0.5 : W * 0.25;
      const ballX = baseX + Math.sin(t * 0.9) * (W * 0.08);
      const arc = Math.abs(Math.sin(t * 2.8));
      const ballY = groundY - 28 - arc * (H * 0.26);
      const squash = arc < 0.08 ? 1.22 : 1;
      const ringY = groundY - H * 0.2;
      ctx.globalAlpha = portrait ? 0.35 : 1;
      ctx.fillStyle = RB.rgba(C.GoldRing, 0.22); ctx.beginPath(); ctx.arc(baseX, ringY, 44, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = C.GoldRing; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(baseX, ringY, 32, 0, Math.PI * 2); ctx.stroke();
      const sw = 32 * (1 - arc * 0.4);
      ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(ballX, groundY, sw, 5, 0, 0, Math.PI * 2); ctx.fill();
      const rx = 24 * squash, ry = 24 / squash;
      const g = ctx.createRadialGradient(ballX - 7, ballY - 7, 0, ballX - 7, ballY - 7, 34);
      g.addColorStop(0, '#FF7272'); g.addColorStop(0.5, C.BounceRed); g.addColorStop(1, C.BounceRedDark);
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(ballX, ballY, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.78)'; ctx.beginPath(); ctx.ellipse(ballX - rx * 0.55 + rx * 0.225, ballY - ry * 0.6 + ry * 0.13, rx * 0.225, ry * 0.13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }

    // ------------------------------------------------------------------ DOM rendering
    muteButtonHtml(cls) {
      const muted = this.audio.effectiveMuted();
      return `<button class="icon-btn mute-btn ${cls || ''}" data-action="toggle-mute" aria-label="${muted ? 'Unmute' : 'Mute'}" aria-pressed="${muted}" title="Mute (M)">${U.icon(muted ? 'volOff' : 'vol')}</button>`;
    }
    refreshMuteButtons() {
      const muted = this.audio.effectiveMuted();
      document.querySelectorAll('.mute-btn').forEach((b) => { b.innerHTML = U.icon(muted ? 'volOff' : 'vol'); b.setAttribute('aria-label', muted ? 'Unmute' : 'Mute'); b.setAttribute('aria-pressed', String(muted)); });
      const sw = $('settings_mute_switch');
      if (sw) sw.checked = this.save.data.audioSettings.muted;
    }
    toggleMute() {
      this.audio.unlock();
      if (this.audio.systemMuted && !this.save.data.audioSettings.muted) { this.toast('Audio is muted by the host'); return; }
      this.save.update((d) => { d.audioSettings = Object.assign({}, d.audioSettings, { muted: !d.audioSettings.muted }); return d; });
      this.audio.playClick();
    }
    toast(msg) {
      const el = $('toast');
      el.textContent = msg; el.classList.remove('hidden');
      this._manualToastUntil = performance.now() + 1800;
      clearTimeout(this._toastT);
      this._toastT = setTimeout(() => { if (!(this.world && this.world.toastMessage)) el.classList.add('hidden'); }, 1800);
    }

    render() {
      const s = this.screen;
      const screens = $('screens');
      const gameplay = s.name === 'gameplay';
      $('hud').classList.toggle('hidden', !gameplay);
      $('controls').classList.toggle('hidden', !gameplay);
      this.canvas.classList.toggle('hidden', !gameplay);
      if (!gameplay) { $('toast').classList.add('hidden'); }
      this.menuCanvas = null;
      this.onResizeExtra = null;
      if (gameplay) {
        screens.innerHTML = '';
        const scale = RB.ButtonSizeOption[this.save.data.buttonSize].scale;
        $('controls').style.setProperty('--dir', 64 * scale + 'px');
        $('controls').style.setProperty('--jump', 78 * scale + 'px');
        this.hudKey = '';
        this.syncHud(true);
      } else {
        let html = '';
        switch (s.name) {
          case 'splash': html = RB.Screens.splash(this); break;
          case 'menu': html = RB.Screens.menu(this); break;
          case 'worlds': html = RB.Screens.worlds(this); break;
          case 'levels': html = RB.Screens.levels(this, s.arg || 1); break;
          case 'modes': html = RB.Screens.modes(this); break;
          case 'settings': html = RB.Screens.settings(this); break;
          case 'credits': html = RB.Screens.credits(this); break;
          case 'editor': if (!this.editorState) this.editorState = RB.Editor.newState(); html = RB.Editor.html(this, this.editorState); break;
        }
        screens.innerHTML = html;
        if (s.name === 'splash') { clearTimeout(this._splashT); this._splashT = setTimeout(() => { if (this.screen.name === 'splash') this.navigate({ name: 'menu' }, true); }, 1200); }
        if (s.name === 'menu') { this.menuCanvas = $('menu-canvas'); this.sizeMenuCanvas(); }
        if (s.name === 'settings') this.bindSettings(screens);
        if (s.name === 'editor') RB.Editor.bind(this, screens, this.editorState);
        const first = screens.querySelector('.btn, .icon-btn');
        if (first && document.activeElement && document.activeElement !== document.body && !screens.contains(document.activeElement)) document.activeElement.blur();
      }
      this.renderOverlay();
      this.resize();
      this.syncGameplayState();
    }
    renderOverlay() {
      const ov = $('overlay');
      let html = '';
      if (this.screen.name === 'gameplay' && this.world) {
        if (this.levelCompleteSummary) html = RB.Overlays.complete(this, this.levelCompleteSummary);
        else if (this.gameOverInfo) html = RB.Overlays.gameover(this, this.gameOverInfo);
        else if (this.isPaused) html = RB.Overlays.pause(this);
      }
      if (this._ovHtml !== html) { ov.innerHTML = html; this._ovHtml = html; }
      ov.classList.toggle('hidden', !html);
      ov.style.background = this.levelCompleteSummary ? 'rgba(0,0,0,0.7)' : this.gameOverInfo ? 'rgba(0,0,0,0.75)' : 'rgba(0,0,0,0.6)';
      $('controls').style.visibility = html ? 'hidden' : '';
    }
    syncHud(force) {
      const w = this.world;
      if (!w || this.screen.name !== 'gameplay') return;
      const info = RB.getWorld(w.level.worldId);
      const powers = Object.entries(w.activePowerUps).filter(([, v]) => v < 5000).map(([k, v]) => `${RB.PowerUpInfo[k].label} ${Math.ceil(v)}s`);
      const elapsedSec = Math.trunc(w.elapsedMs / 1000);
      const target = w.challenge ? w.challenge.targetTimeSec : w.level.targetTimeSec;
      const showFps = this.save.data.showFps;
      const title = w.mode.id === 'ENDLESS' ? 'ENDLESS BOUNCE' : this.isTestingCustomLevel ? `CUSTOM TEST • ${w.level.name.toUpperCase()}` : `W${w.level.worldId}-L${w.level.levelInWorld} • ${info.name.toUpperCase()}`;
      const rc = this.physics.requiredRingsCollected(w), rt = this.physics.requiredRingsTotal(w);
      const muted = this.audio.effectiveMuted();
      const key = [title, w.ball.size, powers.join(','), rc, rt, w.exitUnlocked, elapsedSec, target, showFps ? this.measuredFps : '', w.lives, w.score, muted, w.mode.id].join('|');
      if (key !== this.hudKey || force) {
        this.hudKey = key;
        this.stats.hudUpdates++;
        $('hud').innerHTML = `<div class="hud-left"><div class="hud-box"><div class="label-m cyan">${U.esc(title)}</div>${w.ball.size !== 'NORMAL' ? `<div class="label-s gold">${w.ball.size === 'LARGE' ? 'SIZE: LARGE (FLOAT)' : 'SIZE: TINY'}</div>` : ''}</div>
          ${powers.length ? `<div class="hud-pu label-s">${powers.map((p) => `<span>${U.esc(p)}</span>`).join('')}</div>` : ''}</div>
          <div class="hud-center" style="border:1.5px solid ${w.exitUnlocked ? C.EmeraldLife : RB.rgba(C.GoldRing, 0.7)}">
            ${w.mode.id !== 'ENDLESS' ? `<span class="label-l" style="color:${w.exitUnlocked ? C.EmeraldLife : C.GoldRing}" id="hud-rings"><span class="ring-ico"></span>${rc}/${rt}</span>` : ''}
            <span class="label-m" id="hud-time">${w.mode.id === 'TIME_TRIAL' ? `${elapsedSec}s / ${target}s` : `${elapsedSec}s`}</span>
            ${showFps ? `<span class="label-s emerald" id="hud-fps">${this.measuredFps}fps</span>` : ''}</div>
          <div class="hud-right"><div class="hud-box"><span class="label-l"><span class="ball-emblem" style="width:16px;height:16px;margin-right:4px"></span><span id="hud-lives">x${w.lives}</span></span><span class="label-l gold" id="hud-score">${w.score}</span></div>
            <button class="hud-btn mute-btn" data-action="toggle-mute" aria-label="${muted ? 'Unmute' : 'Mute'}">${U.icon(muted ? 'volOff' : 'vol')}</button>
            <button class="hud-btn" data-action="pause" id="hud_pause_button" aria-label="Pause">${U.icon('pause')}</button></div>`;
      }
      const t = $('toast');
      if (w.toastMessage) { if (t.textContent !== w.toastMessage) t.textContent = w.toastMessage; t.classList.remove('hidden'); }
      else if (performance.now() > (this._manualToastUntil || 0)) t.classList.add('hidden');
    }

    bindSettings(el) {
      const upAudio = (patch) => this.save.update((d) => { d.audioSettings = Object.assign({}, d.audioSettings, patch); return d; });
      el.querySelector('#settings_mute_switch').addEventListener('change', (e) => { this.audio.unlock(); upAudio({ muted: e.target.checked }); this.audio.playClick(); });
      for (const [id, key] of [['vol-master', 'masterVolume'], ['vol-music', 'musicVolume'], ['vol-sfx', 'sfxVolume']]) {
        const inp = el.querySelector('#' + id);
        inp.addEventListener('input', () => { this.audio.unlock(); upAudio({ [key]: inp.value / 100 }); el.querySelector('#' + id + '-val').textContent = inp.value + '%'; });
        inp.addEventListener('change', () => { if (key === 'sfxVolume') this.audio.playRing(); });
      }
      el.querySelector('#set-swipe').addEventListener('change', (e) => this.save.update((d) => { d.swipeControlsEnabled = e.target.checked; return d; }));
      el.querySelector('#set-shake').addEventListener('change', (e) => this.save.update((d) => { d.screenShakeEnabled = e.target.checked; return d; }));
      el.querySelector('#set-fps').addEventListener('change', (e) => this.save.update((d) => { d.showFps = e.target.checked; return d; }));
    }

    bindGlobalUi() {
      const handler = (e) => {
        const t = e.target.closest('[data-action]');
        if (!t || t.disabled) return;
        const action = t.dataset.action;
        if (!action) return;
        this.audio.unlock();
        // Don't leave HUD buttons focused: Space (jump) would otherwise also "click" the focused button.
        if (t.closest('#hud')) t.blur();
        this.onAction(action, t.dataset.arg, e);
      };
      $('screens').addEventListener('click', handler);
      $('overlay').addEventListener('click', handler);
      $('hud').addEventListener('click', handler);
      $('hud').addEventListener('pointerdown', (e) => e.stopPropagation());
      document.addEventListener('pointerdown', () => this.audio.unlock(), { capture: true });
      document.addEventListener('keydown', () => this.audio.unlock(), { capture: true });
    }

    onAction(action, arg) {
      const d = this.save.data;
      switch (action) {
        case 'back': this.navigateBack(); break;
        case 'toggle-mute': this.toggleMute(); break;
        case 'splash-continue': clearTimeout(this._splashT); this.navigate({ name: 'menu' }); break;
        // main menu (MainActivity wiring)
        case 'menu-play': this.startCampaignLevel(1, RB.GameMode.ADVENTURE, { name: 'menu' }); break;
        case 'menu-continue': this.startCampaignLevel(RB.clamp(d.lastPlayedLevelId, 1, d.highestUnlockedLevel), RB.GameMode.ADVENTURE, { name: 'menu' }); break;
        case 'menu-worlds': this.navigate({ name: 'worlds' }); break;
        case 'menu-levels': this.timeTrialToggle = false; this.navigate({ name: 'levels', arg: RB.clamp(Math.floor((d.lastPlayedLevelId - 1) / 10) + 1, 1, 6) }); break;
        case 'menu-modes': this.navigate({ name: 'modes' }); break;
        case 'menu-settings': this.settingsFromPause = false; this.navigate({ name: 'settings' }); break;
        case 'menu-credits': this.navigate({ name: 'credits' }); break;
        case 'open-world': this.timeTrialToggle = false; this.navigate({ name: 'levels', arg: +arg }); break;
        case 'toggle-tt': this.timeTrialToggle = !this.timeTrialToggle; this.audio.playClick(); this.render(); break;
        case 'start-level': this.startCampaignLevel(+arg, this.timeTrialToggle ? RB.GameMode.TIME_TRIAL : RB.GameMode.ADVENTURE, { name: 'levels', arg: this.screen.arg || 1 }); break;
        // modes
        case 'mode-adventure': this.navigate({ name: 'worlds' }); break;
        case 'mode-timetrial': this.timeTrialToggle = true; this.navigate({ name: 'levels', arg: 1 }); break;
        case 'mode-endless': this.startEndlessMode(); break;
        case 'mode-editor': this.navigate({ name: 'editor' }); break;
        case 'start-challenge': { const ch = RB.Challenges.find((c) => c.id === arg); if (ch) this.startChallenge(ch); break; }
        case 'play-custom': { const l = d.customLevels.find((c) => c.id === +arg); if (l) this.playCustomLevel(l); break; }
        case 'edit-custom': { const l = d.customLevels.find((c) => c.id === +arg); if (l) { this.editorState = RB.Editor.stateFromLevel(l); this.navigate({ name: 'editor' }); } break; }
        case 'delete-custom': this.audio.playClick(); this.save.update((s) => { s.customLevels = s.customLevels.filter((c) => c.id !== +arg); return s; }); this.render(); break;
        // settings
        case 'btn-size': this.save.update((s) => { s.buttonSize = arg; return s; }); this.audio.playClick(); this.render(); break;
        case 'reset-ask': this.audio.playClick(); $('screens').insertAdjacentHTML('beforeend', RB.Overlays.resetConfirm()); break;
        case 'reset-cancel': { const dl = $('reset-dialog'); if (dl) dl.remove(); break; }
        case 'reset-confirm': this.save.resetProgress(); { const dl = $('reset-dialog'); if (dl) dl.remove(); } this.toast('Progress reset'); break;
        // editor
        case 'editor-tool': this.editorState.tool = arg; document.querySelectorAll('.palette .chip').forEach((c) => c.classList.toggle('sel', c.dataset.arg === arg)); break;
        case 'editor-pan': { const s = this.editorState; s.panX = RB.clamp(s.panX + 200 * +arg, 0, 1400); RB.Editor.draw($('editor-canvas'), s); break; }
        case 'editor-save': {
          const s = this.editorState;
          const lvl = RB.Editor.buildLevelData(s);
          this.save.update((sv) => { sv.customLevels = sv.customLevels.filter((c) => c.id !== lvl.id).concat([Object.assign({}, lvl, { isCustom: true })]); return sv; });
          s.status = `Saved '${s.levelName}'!`;
          const sub = $('topbar-sub'); if (sub) sub.textContent = s.status;
          this.audio.playCheckpoint();
          break;
        }
        case 'editor-test': this.testCustomLevel(RB.Editor.buildLevelData(this.editorState)); break;
        // gameplay
        case 'pause': this.togglePause(); break;
        case 'resume': this.togglePause(); break;
        case 'restart': this.restartCurrentLevel(); break;
        case 'pause-settings': this.settingsFromPause = true; this.navigate({ name: 'settings' }); break;
        case 'pause-exit': this.exitGameplay(); break;
        case 'replay': this.breakThen(() => this.restartCurrentLevel()); break;
        case 'next-level': this.breakThen(() => this.nextLevel()); break;
        case 'complete-done': this.exitGameplay(); break;
        case 'retry': this.breakThen(() => this.restartCurrentLevel()); break;
        case 'gameover-menu': this.exitGameplay(); break;
        case 'revive': this.revive(); break;
      }
    }

    // ------------------------------------------------------------------ test hooks (used by the Playwright suite)
    testApi() {
      const app = this;
      return {
        setManual(on) { app.manualStepping = !!on; },
        step(n, input) {
          for (let i = 0; i < n; i++) {
            if (!app.world || app.levelCompleteSummary || app.gameOverInfo || app.isPaused || app.adActive) break;
            const inp = typeof input === 'function' ? input(i) : input || { left: false, right: false, jumpHeld: false, jumpJustPressed: false };
            app.stepOnce(inp);
          }
          app.syncHud();
          app.renderGame();
          return app.state();
        },
        /** Step using the live merged input (keyboard / mouse / touch), for input-driven tests. */
        stepLive(n) {
          for (let i = 0; i < n; i++) {
            if (!app.world || app.levelCompleteSummary || app.gameOverInfo || app.isPaused || app.adActive) break;
            app.stepOnce(app.input.consume());
          }
          app.syncHud(); app.renderGame();
          return app.state();
        },
        worldToScreen(x, y) {
          const P = RB.Physics, w = app.world, W = app.cssW, H = app.cssH;
          const scale = Math.min(W / P.VIEW_WIDTH, H / P.VIEW_HEIGHT);
          const ox = (W - P.VIEW_WIDTH * scale) / 2, oy = (H - P.VIEW_HEIGHT * scale) / 2;
          return { x: (x - w.cameraX) * scale + ox, y: (y - w.cameraY) * scale + oy, scale };
        },
        replayFrames(frames) {
          for (const f of frames) {
            if (!app.world || app.levelCompleteSummary || app.gameOverInfo) break;
            app.stepOnce({ left: !!f[0], right: !!f[1], jumpHeld: !!f[2], jumpJustPressed: !!f[3] });
          }
          app.syncHud(); app.renderGame();
          return app.state();
        },
      };
    }
    state() {
      const w = this.world;
      return {
        screen: this.screen.name, screenArg: this.screen.arg, paused: this.isPaused, adActive: this.adActive,
        complete: this.levelCompleteSummary, gameOver: this.gameOverInfo, platform: this.platform.name, inGameplay: this.platform.inGameplay,
        muted: this.audio.effectiveMuted(), audioSilenced: this.audio.isSilenced(), audioCtx: this.audio.ctx ? this.audio.ctx.state : null,
        world: w ? { levelId: w.level.id, mode: w.mode.id, x: w.ball.x, y: w.ball.y, vx: w.ball.vx, vy: w.ball.vy, lives: w.lives, score: w.score, elapsedMs: w.elapsedMs,
          rings: this.physics.requiredRingsCollected(w), particles: w.particles.length, platforms: w.platforms.length, objects: w.platforms.length + w.rings.length + w.spikes.length + w.crystals.length + w.powerUps.length + w.hazards.length, maxDistance: w.maxDistance || 0 } : null,
        save: this.save ? JSON.parse(RB.Save.encode(this.save.data)) : null,
        stats: Object.assign({}, this.stats), input: Object.assign({}, this.input.stats), audioStats: Object.assign({}, this.audio.stats), fps: this.measuredFps,
      };
    }
  }

  RB.App = App;
  const start = () => {
    const app = new App();
    root.RBApp = app;
    if (TEST_MODE) root.RBTest = app.testApi();
    app.boot().catch((e) => { console.error('Boot failed', e); });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})(window);
