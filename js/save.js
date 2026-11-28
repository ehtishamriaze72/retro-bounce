/* Retro Bounce web port - SaveManager (data/SaveManager.kt) using the same JSON layout as Android's
 * "save_json_v1" DataStore key. Storage backend is pluggable so platform adapters can route saves
 * to YouTube Playables cloud saves or the CrazyGames data module; default is localStorage. */
(function (root) {
  'use strict';
  const RB = root.RB;
  const KEY = 'retro_bounce_save_json_v1';
  const NO_TIME = 9223372036854775807; // Long.MAX_VALUE (JS number approximation)

  function defaultSave() {
    return {
      highestUnlockedLevel: 1, lastPlayedLevelId: 1, levelRecords: {}, completedChallenges: [], endlessHighScore: 0,
      customLevels: [], audioSettings: { masterVolume: 0.8, musicVolume: 0.65, sfxVolume: 0.85, muted: false },
      buttonSize: 'MEDIUM', swipeControlsEnabled: false, screenShakeEnabled: true, showFps: false,
    };
  }

  function encode(d) {
    return JSON.stringify({
      highestUnlockedLevel: d.highestUnlockedLevel, lastPlayedLevelId: d.lastPlayedLevelId, endlessHighScore: d.endlessHighScore,
      levelRecords: Object.values(d.levelRecords).map((r) => ({ levelId: r.levelId, completed: r.completed, stars: r.stars, bestScore: r.bestScore, bestTimeMs: r.bestTimeMs >= NO_TIME ? NO_TIME : r.bestTimeMs })),
      completedChallenges: d.completedChallenges.slice(),
      customLevels: d.customLevels.map(RB.LevelCodec.toObject),
      settings: {
        masterVolume: d.audioSettings.masterVolume, musicVolume: d.audioSettings.musicVolume, sfxVolume: d.audioSettings.sfxVolume,
        muted: d.audioSettings.muted, buttonSize: d.buttonSize, swipeControlsEnabled: d.swipeControlsEnabled,
        screenShakeEnabled: d.screenShakeEnabled, showFps: d.showFps,
      },
    });
  }

  function decode(raw) {
    try {
      const o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return defaultSave();
      const d = defaultSave();
      const recs = Array.isArray(o.levelRecords) ? o.levelRecords : [];
      for (const r of recs) {
        if (!r || typeof r.levelId !== 'number') continue;
        d.levelRecords[r.levelId] = { levelId: r.levelId, completed: !!r.completed, stars: r.stars | 0, bestScore: r.bestScore | 0, bestTimeMs: typeof r.bestTimeMs === 'number' ? r.bestTimeMs : NO_TIME };
      }
      d.completedChallenges = Array.isArray(o.completedChallenges) ? o.completedChallenges.filter((x) => typeof x === 'string') : [];
      try { d.customLevels = Array.isArray(o.customLevels) ? RB.LevelCodec.decodeLevelList(o.customLevels) : []; } catch (e) { d.customLevels = []; }
      const s = o.settings || {};
      const n = (v, def) => (typeof v === 'number' && isFinite(v) ? Math.min(1, Math.max(0, v)) : def);
      d.audioSettings = { masterVolume: n(s.masterVolume, 0.8), musicVolume: n(s.musicVolume, 0.65), sfxVolume: n(s.sfxVolume, 0.85), muted: s.muted === true };
      d.buttonSize = RB.ButtonSizeOption[s.buttonSize] ? s.buttonSize : 'MEDIUM';
      d.swipeControlsEnabled = s.swipeControlsEnabled === true;
      d.screenShakeEnabled = s.screenShakeEnabled !== false;
      d.showFps = s.showFps === true;
      const ci = (v) => Math.min(60, Math.max(1, typeof v === 'number' ? v | 0 : 1));
      d.highestUnlockedLevel = ci(o.highestUnlockedLevel);
      d.lastPlayedLevelId = ci(o.lastPlayedLevelId);
      d.endlessHighScore = typeof o.endlessHighScore === 'number' ? o.endlessHighScore | 0 : 0;
      return d;
    } catch (e) {
      return defaultSave();
    }
  }

  // Storage backends ------------------------------------------------------------------
  function localBackend() {
    let ls = null, mem = null;
    try { ls = root.localStorage; const t = '__rb_t'; ls.setItem(t, '1'); ls.removeItem(t); } catch (e) { ls = null; mem = {}; }
    return {
      name: ls ? 'localStorage' : 'memory',
      async load() { return ls ? ls.getItem(KEY) : mem[KEY] || null; },
      async save(str) { if (ls) { try { ls.setItem(KEY, str); } catch (e) { mem = mem || {}; mem[KEY] = str; } } else mem[KEY] = str; },
    };
  }

  class SaveManager {
    constructor(backend) {
      this.backend = backend || localBackend();
      this.data = defaultSave();
      this.listeners = [];
      this._pending = null;
    }
    async init() {
      try {
        const raw = await this.backend.load();
        this.data = raw ? decode(raw) : defaultSave();
      } catch (e) { this.data = defaultSave(); }
      return this.data;
    }
    onChange(fn) { this.listeners.push(fn); }
    update(transform) {
      const next = transform(this.data) || this.data;
      this.data = next;
      const str = encode(next);
      // Persist immediately (localStorage is sync); cloud backends debounce internally.
      Promise.resolve(this.backend.save(str)).catch(() => {});
      for (const l of this.listeners) l(next);
      return next;
    }
    resetProgress() {
      const cur = this.data;
      const reset = defaultSave();
      Object.assign(reset, { audioSettings: cur.audioSettings, buttonSize: cur.buttonSize, swipeControlsEnabled: cur.swipeControlsEnabled, screenShakeEnabled: cur.screenShakeEnabled, showFps: cur.showFps, customLevels: cur.customLevels });
      return this.update(() => reset);
    }
    starsForWorld(worldId) { let s = 0; for (let id = (worldId - 1) * 10 + 1; id <= worldId * 10; id++) s += (this.data.levelRecords[id] || {}).stars || 0; return s; }
    completedCountForWorld(worldId) { let c = 0; for (let id = (worldId - 1) * 10 + 1; id <= worldId * 10; id++) if ((this.data.levelRecords[id] || {}).completed) c++; return c; }
  }

  RB.Save = { SaveManager, encode, decode, defaultSave, localBackend, KEY, NO_TIME };
})(typeof window !== 'undefined' ? window : globalThis);
