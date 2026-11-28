/* Retro Bounce web port - core models, constants, Kotlin-compatible RNG and level JSON codec.
 * Faithful port of game/model/GameModels.kt, game/levels/WorldCatalog.kt and LevelJsonCodec.kt.
 * Runs in browsers (classic script) and in Node (for the automated solver/tests). */
(function (root) {
  'use strict';
  const RB = (root.RB = root.RB || {});

  // ---- Enums (string names identical to the Kotlin enum names used in the JSON) ----
  RB.PlatformType = ['NORMAL', 'RUBBER', 'MOVING', 'DISAPPEARING', 'ICE', 'CONVEYOR', 'BREAKABLE'];
  RB.SpikeDirection = ['UP', 'DOWN', 'LEFT', 'RIGHT'];
  RB.CrystalType = ['CHECKPOINT', 'LIFE', 'BONUS'];
  RB.SizePadType = ['INFLATOR', 'DEFLATOR'];
  RB.HazardType = ['ROTATING_SAW', 'MOVING_SPIKES', 'FIRE_TRAP', 'ELECTRIC_BARRIER', 'FALLING_ROCK',
    'CRUSHING_PLATFORM', 'WATER', 'MOVING_ENEMY', 'WIND_TUNNEL'];
  // Ordered exactly like the Kotlin enum (EndlessChunkGenerator indexes PowerUpType.entries).
  RB.PowerUpTypes = ['SPEED_BOOST', 'SUPER_BOUNCE', 'GRAVITY_REVERSAL', 'SHIELD', 'MAGNET'];
  RB.PowerUpInfo = {
    SPEED_BOOST: { label: 'SPEED', durationSec: 8 },
    SUPER_BOUNCE: { label: 'SUPER BOUNCE', durationSec: 10 },
    GRAVITY_REVERSAL: { label: 'GRAVITY', durationSec: 6 },
    SHIELD: { label: 'SHIELD', durationSec: 8 },
    MAGNET: { label: 'MAGNET', durationSec: 10 },
  };
  RB.BallSize = { SMALL: 11, NORMAL: 18, LARGE: 26 };
  RB.GameMode = {
    ADVENTURE: { id: 'ADVENTURE', title: 'Adventure Mode', subtitle: 'Progress through all 6 worlds & 60 levels' },
    TIME_TRIAL: { id: 'TIME_TRIAL', title: 'Time Trial', subtitle: 'Beat target gold times on unlocked levels' },
    ENDLESS: { id: 'ENDLESS', title: 'Endless Bounce', subtitle: 'Survive an infinite procedural gauntlet' },
    CHALLENGE: { id: 'CHALLENGE', title: 'Challenge Mode', subtitle: 'Special high-stakes rules with limited lives' },
  };
  RB.ButtonSizeOption = {
    SMALL: { label: 'Small', scale: 0.82 },
    MEDIUM: { label: 'Medium', scale: 1.0 },
    LARGE: { label: 'Large', scale: 1.22 },
  };

  // ---- Colors (ui/theme/Color.kt) ----
  RB.Colors = {
    BounceRed: '#F32626', BounceRedDark: '#B71C1C', BounceRedLight: '#FF6659',
    GoldRing: '#FFD54F', GoldRingDeep: '#FFA000', CrystalCyan: '#00E5FF', EmeraldLife: '#00E676',
    AmberWarning: '#FFAB00', ArcadeNight: '#0D1120', ArcadeSurface: '#161D35',
    ArcadeSurfaceElevated: '#1F2947', ArcadeOutline: '#33416B', ArcadeTextPrimary: '#F4F7FF',
    ArcadeTextSecondary: '#A9B7D9', World1Primary: '#4CAF50', World2Primary: '#FF9800',
    World3Primary: '#00BCD4', World4Primary: '#4FC3F7', World5Primary: '#FF5722', World6Primary: '#AB47BC',
  };

  // ---- World catalog (game/levels/WorldCatalog.kt) ----
  RB.Worlds = [
    { id: 1, name: 'Green Valley', difficulty: 'Easy', description: 'Lush rolling hills, sunny skies, and classic bouncy rubber pads.',
      skyTop: '#1A4B8C', skyBottom: '#63B4F5', hillFar: '#2E6B5E', hillNear: '#1F5239', platformColor: '#5D4037', platformTopColor: '#4CAF50', accentColor: '#66BB6A',
      mechanics: ['Movement', 'Jumping', 'Golden Rings', 'Spikes', 'Rubber Pads'] },
    { id: 2, name: 'Industrial Factory', difficulty: 'Easy - Medium', description: 'Riveted steel girders, conveyor belts, and spinning saw traps.',
      skyTop: '#1B1F2A', skyBottom: '#3E4556', hillFar: '#282E3A', hillNear: '#1E232D', platformColor: '#455A64', platformTopColor: '#FF9800', accentColor: '#FFA726',
      mechanics: ['Moving Platforms', 'Conveyor Belts', 'Breakable Tiles', 'Saws'] },
    { id: 3, name: 'Crystal Caves', difficulty: 'Medium', description: 'Glowing caverns, narrow tunnels, and buoyant underground lakes.',
      skyTop: '#0A0F24', skyBottom: '#1E2952', hillFar: '#172042', hillNear: '#101630', platformColor: '#2B355B', platformTopColor: '#00E5FF', accentColor: '#00E5FF',
      mechanics: ['Inflator & Deflator', 'Water Buoyancy', 'Narrow Tunnels', 'Hidden Gems'] },
    { id: 4, name: 'Frozen Mountains', difficulty: 'Medium - Hard', description: 'Aurora peaks, slick glacial ice, crumbling bridges, and alpine gusts.',
      skyTop: '#0E243B', skyBottom: '#386B8E', hillFar: '#2B5270', hillNear: '#1E3B54', platformColor: '#4A7396', platformTopColor: '#B3E5FC', accentColor: '#4FC3F7',
      mechanics: ['Ice Physics', 'Disappearing Bridges', 'Falling Ice', 'Wind Gusts'] },
    { id: 5, name: 'Lava Fortress', difficulty: 'Hard', description: 'Obsidian vaults, fire jets, crushing pistons, and gravity flips.',
      skyTop: '#1F0808', skyBottom: '#5A1812', hillFar: '#3C110E', hillNear: '#290A08', platformColor: '#3E2723', platformTopColor: '#FF5722', accentColor: '#FF7043',
      mechanics: ['Fire Traps', 'Crushing Pistons', 'Gravity Reversal', 'Electric Gates'] },
    { id: 6, name: 'Sky Kingdom', difficulty: 'Very Hard', description: 'Floating citadels, wind tunnels, and master obstacle courses.',
      skyTop: '#241445', skyBottom: '#6A489E', hillFar: '#483075', hillNear: '#352159', platformColor: '#45376D', platformTopColor: '#FFD54F', accentColor: '#CE93D8',
      mechanics: ['Sky Islands', 'Wind Tunnels', 'All Power-Ups', 'Master Finale'] },
  ];
  RB.getWorld = (id) => RB.Worlds.find((w) => w.id === id) || RB.Worlds[0];

  RB.Challenges = [
    { id: 'one_life_valley', title: 'One-Life Valley Dash', description: 'Clear Green Valley Stage 8 with only 1 life and no mistakes.', levelId: 8, startingLives: 1, forceSmall: false, forceGravityReverse: false, speedMultiplier: 1.0, targetTimeSec: 42 },
    { id: 'factory_turbo', title: 'Factory Turbo Run', description: 'Race through Industrial Factory Stage 16 at 1.25x movement speed.', levelId: 16, startingLives: 2, forceSmall: false, forceGravityReverse: false, speedMultiplier: 1.25, targetTimeSec: 45 },
    { id: 'tiny_caverns', title: 'Micro Bounce Cavern', description: 'Navigate Crystal Caves Stage 25 locked in small ball size.', levelId: 25, startingLives: 2, forceSmall: true, forceGravityReverse: false, speedMultiplier: 1.0, targetTimeSec: 55 },
    { id: 'glacial_precision', title: 'Glacial Precision', description: 'Conquer Frozen Mountains Stage 37 on 1 life across slick ice.', levelId: 37, startingLives: 1, forceSmall: false, forceGravityReverse: false, speedMultiplier: 1.0, targetTimeSec: 55 },
    { id: 'lava_gauntlet', title: 'Obsidian Gauntlet', description: 'Survive Lava Fortress Stage 49 with 2 lives and beat the clock.', levelId: 49, startingLives: 2, forceSmall: false, forceGravityReverse: false, speedMultiplier: 1.0, targetTimeSec: 65 },
    { id: 'sky_citadel_master', title: 'Sky Citadel Master', description: 'Complete the final Sky Kingdom Stage 60 with 2 lives.', levelId: 60, startingLives: 2, forceSmall: false, forceGravityReverse: false, speedMultiplier: 1.0, targetTimeSec: 80 },
  ];

  // ---- Kotlin kotlin.random.Random(seed) (XorWowRandom) so procedural Endless layouts match Android ----
  class KtRandom {
    constructor(seed) {
      const s1 = seed | 0, s2 = seed >> 31;
      this.x = s1; this.y = s2; this.z = 0; this.w = 0; this.v = ~s1;
      this.addend = ((s1 << 10) ^ (s2 >>> 4)) | 0;
      for (let i = 0; i < 64; i++) this.nextInt();
    }
    nextInt() {
      let t = this.x;
      t = t ^ (t >>> 2);
      this.x = this.y; this.y = this.z; this.z = this.w;
      const v0 = this.v;
      this.w = v0;
      t = (t ^ (t << 1)) ^ v0 ^ (v0 << 4);
      this.v = t | 0;
      this.addend = (this.addend + 362437) | 0;
      return (t + this.addend) | 0;
    }
    nextBits(bitCount) {
      return (this.nextInt() >>> (32 - bitCount)) & ((-bitCount) >> 31);
    }
    nextIntRange(from, until) {
      const n = (until - from) | 0;
      if (n <= 0) throw new Error('bad range');
      let rnd;
      if ((n & -n) === n) {
        rnd = this.nextBits(31 - Math.clz32(n));
      } else {
        let bits, v;
        do {
          bits = this.nextInt() >>> 1;
          v = bits % n;
        } while (((bits - v + (n - 1)) | 0) < 0);
        rnd = v;
      }
      return from + rnd;
    }
    nextBoolean() { return this.nextBits(1) !== 0; }
    nextFloat() { return this.nextBits(24) / 16777216; }
  }
  RB.KtRandom = KtRandom;

  // ---- Level JSON codec (LevelJsonCodec.kt) ----
  const num = (m, k, d = 0) => (typeof m[k] === 'number' ? m[k] : d);
  const int = (m, k, d = 0) => (typeof m[k] === 'number' ? Math.trunc(m[k]) : d);
  const bool = (m, k, d = false) => (typeof m[k] === 'boolean' ? m[k] : d);
  const str = (m, k, d = '') => (typeof m[k] === 'string' ? m[k] : d);
  const en = (list, v, d) => (list.includes(v) ? v : d);
  const arr = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object' && !Array.isArray(x)) : []);

  function levelFromObject(obj) {
    const platforms = arr(obj.platforms).map((p) => ({
      x: num(p, 'x'), y: num(p, 'y'), w: num(p, 'w'), h: num(p, 'h'),
      type: en(RB.PlatformType, str(p, 'type', 'NORMAL'), 'NORMAL'),
      moveDx: num(p, 'moveDx'), moveDy: num(p, 'moveDy'), moveSpeed: num(p, 'moveSpeed', 1.4),
      conveyorDir: int(p, 'conveyorDir', 1),
    }));
    const rings = arr(obj.rings).map((r, i) => ({
      id: int(r, 'id', i + 1), x: num(r, 'x'), y: num(r, 'y'), radius: num(r, 'radius', 26), required: bool(r, 'required', true),
    }));
    const spikes = arr(obj.spikes).map((s) => ({
      x: num(s, 'x'), y: num(s, 'y'), w: num(s, 'w'), h: num(s, 'h'),
      direction: en(RB.SpikeDirection, str(s, 'direction', 'UP'), 'UP'),
      moving: bool(s, 'moving', false), moveDx: num(s, 'moveDx'), moveDy: num(s, 'moveDy'), moveSpeed: num(s, 'moveSpeed', 1.5),
    }));
    const crystals = arr(obj.crystals).map((c, i) => ({
      id: int(c, 'id', i + 1), x: num(c, 'x'), y: num(c, 'y'), type: en(RB.CrystalType, str(c, 'type', 'BONUS'), 'BONUS'),
    }));
    const sizePads = arr(obj.sizePads).map((p, i) => ({
      id: int(p, 'id', i + 1), x: num(p, 'x'), y: num(p, 'y'), type: en(RB.SizePadType, str(p, 'type', 'DEFLATOR'), 'DEFLATOR'),
    }));
    const powerUps = arr(obj.powerUps).map((p, i) => ({
      id: int(p, 'id', i + 1), x: num(p, 'x'), y: num(p, 'y'), type: en(RB.PowerUpTypes, str(p, 'type', 'SHIELD'), 'SHIELD'),
    }));
    const hazards = arr(obj.hazards).map((h, i) => ({
      id: int(h, 'id', i + 1), x: num(h, 'x'), y: num(h, 'y'), w: num(h, 'w'), h: num(h, 'h'),
      type: en(RB.HazardType, str(h, 'type', 'ROTATING_SAW'), 'ROTATING_SAW'),
      moveDx: num(h, 'moveDx'), moveDy: num(h, 'moveDy'), moveSpeed: num(h, 'moveSpeed', 1.6),
      period: num(h, 'period', 3.0), forceX: num(h, 'forceX'), forceY: num(h, 'forceY'),
    }));
    return {
      id: int(obj, 'id'), worldId: int(obj, 'worldId'), levelInWorld: int(obj, 'levelInWorld'), name: str(obj, 'name'),
      width: num(obj, 'width'), height: num(obj, 'height'), targetTimeSec: int(obj, 'targetTimeSec', 60),
      spawnX: num(obj, 'spawnX'), spawnY: num(obj, 'spawnY'), exitX: num(obj, 'exitX'), exitY: num(obj, 'exitY'),
      platforms, rings, spikes, crystals, sizePads, powerUps, hazards, isCustom: bool(obj, 'isCustom', false),
    };
  }

  function levelToObject(l) {
    return {
      id: l.id, worldId: l.worldId, levelInWorld: l.levelInWorld, name: l.name, width: l.width, height: l.height,
      targetTimeSec: l.targetTimeSec, spawnX: l.spawnX, spawnY: l.spawnY, exitX: l.exitX, exitY: l.exitY, isCustom: l.isCustom,
      platforms: l.platforms.map((p) => ({ x: p.x, y: p.y, w: p.w, h: p.h, type: p.type, moveDx: p.moveDx, moveDy: p.moveDy, moveSpeed: p.moveSpeed, conveyorDir: p.conveyorDir })),
      rings: l.rings.map((r) => ({ id: r.id, x: r.x, y: r.y, radius: r.radius, required: r.required })),
      spikes: l.spikes.map((s) => ({ x: s.x, y: s.y, w: s.w, h: s.h, direction: s.direction, moving: s.moving, moveDx: s.moveDx, moveDy: s.moveDy, moveSpeed: s.moveSpeed })),
      crystals: l.crystals.map((c) => ({ id: c.id, x: c.x, y: c.y, type: c.type })),
      sizePads: l.sizePads.map((p) => ({ id: p.id, x: p.x, y: p.y, type: p.type })),
      powerUps: l.powerUps.map((p) => ({ id: p.id, x: p.x, y: p.y, type: p.type })),
      hazards: l.hazards.map((h) => ({ id: h.id, x: h.x, y: h.y, w: h.w, h: h.h, type: h.type, moveDx: h.moveDx, moveDy: h.moveDy, moveSpeed: h.moveSpeed, period: h.period, forceX: h.forceX, forceY: h.forceY })),
    };
  }

  RB.LevelCodec = {
    decodeLevelList(text) {
      const parsed = typeof text === 'string' ? JSON.parse(text) : text;
      if (!Array.isArray(parsed)) throw new Error('Expected JSON array of levels');
      return parsed.filter((o) => o && typeof o === 'object').map(levelFromObject);
    },
    encodeLevelList(levels) { return JSON.stringify(levels.map(levelToObject)); },
    decodeLevel(text) { return levelFromObject(typeof text === 'string' ? JSON.parse(text) : text); },
    encodeLevel(level) { return JSON.stringify(levelToObject(level)); },
    fromObject: levelFromObject,
    toObject: levelToObject,
  };

  // Helpers
  RB.clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
})(typeof window !== 'undefined' ? window : globalThis);
