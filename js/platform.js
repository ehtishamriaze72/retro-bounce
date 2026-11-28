/* Retro Bounce web port - portal platform adapters.
 * Select with ?platform=<name> (runtime) or a build flag (window.RB_BUILD_PLATFORM set by tools/build-variants.mjs).
 * Supported: none (default, loads no SDK), youtube (YouTube Playables ytgame), crazygames (CrazyGames SDK v3),
 * poki (Poki SDK v2), gamedistribution (GameDistribution HTML5 SDK).
 * Every adapter exposes the same interface; the game never talks to an SDK directly. */
(function (root) {
  'use strict';
  const RB = root.RB;
  const SDK_URLS = {
    youtube: 'https://www.youtube.com/game_api/v1',
    crazygames: 'https://sdk.crazygames.com/crazygames-sdk-v3.js',
    poki: 'https://game-cdn.poki.com/scripts/v2/poki-sdk.js',
    gamedistribution: 'https://html5.api.gamedistribution.com/main.min.js',
  };
  RB.SDK_URLS = SDK_URLS;

  function loadScript(src, timeoutMs) {
    return new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = src; s.async = true;
      let done = false;
      const finish = (ok) => { if (!done) { done = true; resolve(ok); } };
      s.onload = () => finish(true);
      s.onerror = () => finish(false);
      setTimeout(() => finish(false), timeoutMs || 8000);
      document.head.appendChild(s);
    });
  }
  const withTimeout = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r('__timeout'), ms))]);
  const log = (...a) => { if (RB.DEBUG) console.log('[platform]', ...a); };

  // ---------------------------------------------------------------- base ("none")
  class NoneAdapter {
    constructor() { this.name = 'none'; this.supportsRewarded = false; this.inGameplay = false; this.hooks = {}; this.sdkLoaded = false; }
    async init(hooks) { this.hooks = hooks || {}; return true; }
    loadingStart() {}
    loadingFinished() {}
    firstFrameReady() {}
    gameReady() {}
    gameplayStart() { if (this.inGameplay) return; this.inGameplay = true; this._gameplayStart(); }
    gameplayStop() { if (!this.inGameplay) return; this.inGameplay = false; this._gameplayStop(); }
    _gameplayStart() {}
    _gameplayStop() {}
    /** Natural-break interstitial. Resolves when the game may continue. */
    async commercialBreak() { return false; }
    /** Rewarded ad. Resolves true only if the reward should be granted. */
    async rewardedBreak() { return false; }
    saveBackend() { return null; }
    sendScore() {}
    happyTime() {}
  }

  // ---------------------------------------------------------------- YouTube Playables
  class YouTubeAdapter extends NoneAdapter {
    constructor() { super(); this.name = 'youtube'; this.supportsRewarded = false; this._saveTimer = null; }
    get yt() { return typeof root.ytgame !== 'undefined' ? root.ytgame : null; }
    async init(hooks) {
      this.hooks = hooks || {};
      if (!this.yt) this.sdkLoaded = await loadScript(SDK_URLS.youtube, 8000); else this.sdkLoaded = true;
      const yt = this.yt;
      if (!yt) return false;
      try {
        yt.system.onPause(() => this.hooks.onPause && this.hooks.onPause('youtube'));
        yt.system.onResume(() => this.hooks.onResume && this.hooks.onResume('youtube'));
        if (yt.system.onAudioEnabledChange) yt.system.onAudioEnabledChange((enabled) => this.hooks.onSystemMute && this.hooks.onSystemMute(!enabled));
        if (yt.system.isAudioEnabled && this.hooks.onSystemMute) this.hooks.onSystemMute(!yt.system.isAudioEnabled());
      } catch (e) { log('yt init error', e); }
      return true;
    }
    firstFrameReady() { try { this.yt && this.yt.game.firstFrameReady(); } catch (e) {} }
    gameReady() { try { this.yt && this.yt.game.gameReady(); } catch (e) {} }
    async commercialBreak() {
      // Ads on Playables come only from YouTube; the game just offers natural breaks.
      const yt = this.yt;
      if (!yt || !yt.ads || !yt.ads.requestInterstitialAd) return false;
      try { await yt.ads.requestInterstitialAd(); return true; } catch (e) { return false; }
    }
    saveBackend() {
      const yt = this.yt;
      if (!yt || !yt.game || !yt.game.loadData) return null;
      const self = this;
      return {
        name: 'ytgame',
        async load() { try { const s = await withTimeout(yt.game.loadData(), 5000); return typeof s === 'string' && s ? s : null; } catch (e) { return null; } },
        async save(str) {
          clearTimeout(self._saveTimer);
          self._saveTimer = setTimeout(() => { try { const p = yt.game.saveData(str); if (p && p.catch) p.catch(() => {}); } catch (e) {} }, 500);
        },
      };
    }
    sendScore(v) { try { const p = this.yt && this.yt.engagement.sendScore({ value: Math.max(0, Math.floor(v)) }); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
  }

  // ---------------------------------------------------------------- CrazyGames SDK v3
  class CrazyGamesAdapter extends NoneAdapter {
    constructor() { super(); this.name = 'crazygames'; this.supportsRewarded = true; }
    get sdk() { return root.CrazyGames && root.CrazyGames.SDK ? root.CrazyGames.SDK : null; }
    async init(hooks) {
      this.hooks = hooks || {};
      if (!this.sdk) this.sdkLoaded = await loadScript(SDK_URLS.crazygames, 8000); else this.sdkLoaded = true;
      if (!this.sdk) return false;
      try {
        const r = await withTimeout(this.sdk.init(), 8000);
        if (r === '__timeout') return false;
        const applySettings = (s) => { if (s && this.hooks.onSystemMute) this.hooks.onSystemMute(!!s.muteAudio); };
        applySettings(this.sdk.game.settings);
        if (this.sdk.game.addSettingsChangeListener) this.sdk.game.addSettingsChangeListener(applySettings);
        this.ready = true;
      } catch (e) { log('cg init failed', e); return false; }
      return true;
    }
    loadingStart() { try { this.ready && this.sdk.game.loadingStart(); } catch (e) {} }
    loadingFinished() { try { this.ready && this.sdk.game.loadingStop(); } catch (e) {} }
    _gameplayStart() { try { this.ready && this.sdk.game.gameplayStart(); } catch (e) {} }
    _gameplayStop() { try { this.ready && this.sdk.game.gameplayStop(); } catch (e) {} }
    _ad(type) {
      return new Promise((resolve) => {
        if (!this.ready) return resolve(false);
        let settled = false;
        const end = (ok) => { if (!settled) { settled = true; resolve(ok); } };
        try {
          this.sdk.ad.requestAd(type, {
            adStarted: () => this.hooks.onAdStarted && this.hooks.onAdStarted(),
            adFinished: () => end(true),
            adError: () => end(false),
          });
        } catch (e) { end(false); }
      });
    }
    async commercialBreak() { return this._ad('midgame'); }
    async rewardedBreak() { return this._ad('rewarded'); }
    saveBackend() {
      if (!this.ready || !this.sdk.data) return null;
      const data = this.sdk.data, key = RB.Save.KEY;
      return {
        name: 'crazygames-data',
        async load() {
          try {
            let v = data.getItem(key);
            if (v == null) { try { const ls = root.localStorage.getItem(key); if (ls) { data.setItem(key, ls); v = ls; } } catch (e) {} }
            return v;
          } catch (e) { return null; }
        },
        async save(str) { try { data.setItem(key, str); } catch (e) {} },
      };
    }
    happyTime() { try { this.ready && this.sdk.game.happytime && this.sdk.game.happytime(); } catch (e) {} }
  }

  // ---------------------------------------------------------------- Poki SDK
  class PokiAdapter extends NoneAdapter {
    constructor() { super(); this.name = 'poki'; this.supportsRewarded = true; }
    get sdk() { return root.PokiSDK || null; }
    async init(hooks) {
      this.hooks = hooks || {};
      if (!this.sdk) this.sdkLoaded = await loadScript(SDK_URLS.poki, 8000); else this.sdkLoaded = true;
      if (!this.sdk) return false;
      try { await withTimeout(this.sdk.init(), 8000); } catch (e) { /* Poki: load the game anyway */ }
      this.ready = true;
      return true;
    }
    loadingFinished() { try { this.ready && this.sdk.gameLoadingFinished(); } catch (e) {} }
    _gameplayStart() { try { this.ready && this.sdk.gameplayStart(); } catch (e) {} }
    _gameplayStop() { try { this.ready && this.sdk.gameplayStop(); } catch (e) {} }
    async commercialBreak() {
      if (!this.ready) return false;
      try { await this.sdk.commercialBreak(() => this.hooks.onAdStarted && this.hooks.onAdStarted()); return true; } catch (e) { return false; }
    }
    async rewardedBreak() {
      if (!this.ready) return false;
      try { return !!(await this.sdk.rewardedBreak(() => this.hooks.onAdStarted && this.hooks.onAdStarted())); } catch (e) { return false; }
    }
  }

  // ---------------------------------------------------------------- GameDistribution
  class GameDistributionAdapter extends NoneAdapter {
    constructor() { super(); this.name = 'gamedistribution'; this.supportsRewarded = true; }
    get sdk() { return root.gdsdk || null; }
    async init(hooks) {
      this.hooks = hooks || {};
      const gameId = root.RB_GD_GAME_ID || 'REPLACE_WITH_GAMEDISTRIBUTION_GAME_ID';
      root.GD_OPTIONS = {
        gameId,
        onEvent: (event) => {
          if (!event) return;
          if (event.name === 'SDK_GAME_PAUSE') this.hooks.onAdStarted && this.hooks.onAdStarted();
          if (event.name === 'SDK_READY') this.ready = true;
        },
      };
      if (!this.sdk) this.sdkLoaded = await loadScript(SDK_URLS.gamedistribution, 8000); else this.sdkLoaded = true;
      this.ready = !!this.sdk;
      return this.ready;
    }
    async commercialBreak() { if (!this.sdk) return false; try { await this.sdk.showAd(); return true; } catch (e) { return false; } }
    async rewardedBreak() {
      if (!this.sdk) return false;
      try { if (this.sdk.preloadAd) await this.sdk.preloadAd('rewarded'); await this.sdk.showAd('rewarded'); return true; } catch (e) { return false; }
    }
  }

  const REGISTRY = { none: NoneAdapter, youtube: YouTubeAdapter, crazygames: CrazyGamesAdapter, poki: PokiAdapter, gamedistribution: GameDistributionAdapter };
  RB.Platform = {
    REGISTRY,
    detectName() {
      let name = (root.RB_BUILD_PLATFORM || 'none').toLowerCase();
      try {
        const q = new URLSearchParams(root.location.search).get('platform');
        if (q) name = q.toLowerCase();
      } catch (e) {}
      if (name === 'yt' || name === 'playables') name = 'youtube';
      if (name === 'gd') name = 'gamedistribution';
      return REGISTRY[name] ? name : 'none';
    },
    create(name) { return new REGISTRY[name || this.detectName()](); },
  };
})(typeof window !== 'undefined' ? window : globalThis);
