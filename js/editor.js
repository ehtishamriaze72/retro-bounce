/* Retro Bounce web port - Level Editor (ui/screens/LevelEditorScreen.kt).
 * Same 18 tools, 40px grid, scale = max(h/580, 0.4), pan 0..1400 in 200 steps, same saved LevelData layout.
 * Web fix: the editor state lives on the app (Android's Compose `remember` state was lost after TEST). */
(function (root) {
  'use strict';
  const RB = root.RB;
  const C = RB.Colors;
  const TOOLS = [
    ['PLAT_NORMAL', 'Ground'], ['PLAT_RUBBER', 'Rubber'], ['PLAT_MOVING', 'Moving'], ['PLAT_ICE', 'Ice'], ['PLAT_CONVEYOR', 'Conveyor'],
    ['PLAT_BREAKABLE', 'Breakable'], ['PLAT_DISAPPEAR', 'Disappear'], ['RING', 'Ring'], ['SPIKE', 'Spike'], ['CHECKPOINT', 'Checkpoint'],
    ['BONUS', 'Bonus Gem'], ['INFLATOR', 'Inflator'], ['DEFLATOR', 'Deflator'], ['POWERUP', 'Shield'], ['SAW', 'Saw'], ['SPAWN', 'Spawn'],
    ['EXIT', 'Exit'], ['ERASE', 'Eraser'],
  ];
  const plat = (x, y, w, h, type, extra) => Object.assign({ x, y, w, h, type, moveDx: 0, moveDy: 0, moveSpeed: 1.4, conveyorDir: 1 }, extra || {});

  function newState() {
    return {
      levelName: 'My Custom Stage', tool: 'PLAT_NORMAL', panX: 0, status: null,
      platforms: [plat(0, 520, 360, 36, 'NORMAL'), plat(440, 480, 240, 36, 'RUBBER'), plat(760, 400, 320, 36, 'NORMAL')],
      rings: [{ id: 1, x: 240, y: 470, radius: 26, required: true }, { id: 2, x: 560, y: 390, radius: 26, required: true }],
      spikes: [], crystals: [], sizePads: [], powerUps: [], hazards: [],
      spawnX: 80, spawnY: 490, exitX: 1020, exitY: 356,
      customId: (Date.now() % 100000) + 1000,
    };
  }

  function stateFromLevel(l) {
    const s = newState();
    s.levelName = l.name.slice(0, 24);
    s.customId = l.id;
    s.platforms = l.platforms.filter((p) => !((p.x === -32 || p.x === 2200) && p.y === -200 && p.w === 32 && p.h === 1200)).map((p) => Object.assign({}, p));
    s.rings = l.rings.map((r) => Object.assign({}, r));
    s.spikes = l.spikes.map((x) => Object.assign({}, x));
    s.crystals = l.crystals.map((x) => Object.assign({}, x));
    s.sizePads = l.sizePads.map((x) => Object.assign({}, x));
    s.powerUps = l.powerUps.map((x) => Object.assign({}, x));
    s.hazards = l.hazards.map((x) => Object.assign({}, x));
    s.spawnX = l.spawnX; s.spawnY = l.spawnY; s.exitX = l.exitX; s.exitY = l.exitY;
    return s;
  }

  function buildLevelData(s) {
    const safeRings = s.rings.length ? s.rings.map((r) => Object.assign({}, r)) : [{ id: 1, x: s.spawnX + 120, y: s.spawnY - 20, radius: 26, required: true }];
    const bounds = [plat(-32, -200, 32, 1200, 'NORMAL'), plat(2200, -200, 32, 1200, 'NORMAL')];
    return RB.LevelCodec.fromObject({
      id: s.customId, worldId: 1, levelInWorld: 1, name: s.levelName.trim() ? s.levelName : 'Custom Stage',
      width: 2200, height: 760, targetTimeSec: 60, spawnX: s.spawnX, spawnY: s.spawnY, exitX: s.exitX, exitY: s.exitY,
      platforms: bounds.concat(s.platforms), rings: safeRings, spikes: s.spikes, crystals: s.crystals, sizePads: s.sizePads,
      powerUps: s.powerUps, hazards: s.hazards, isCustom: true,
    });
  }

  function applyTap(s, ox, oy, canvasH) {
    const scale = Math.max(canvasH / 580, 0.4);
    const wx = Math.round((ox / scale + s.panX) / 40) * 40;
    const wy = Math.round((oy / scale) / 40) * 40;
    switch (s.tool) {
      case 'PLAT_NORMAL': s.platforms.push(plat(wx, wy, 160, 36, 'NORMAL')); break;
      case 'PLAT_RUBBER': s.platforms.push(plat(wx, wy, 120, 32, 'RUBBER')); break;
      case 'PLAT_MOVING': s.platforms.push(plat(wx, wy, 160, 32, 'MOVING', { moveDx: 80 })); break;
      case 'PLAT_ICE': s.platforms.push(plat(wx, wy, 160, 36, 'ICE')); break;
      case 'PLAT_CONVEYOR': s.platforms.push(plat(wx, wy, 160, 36, 'CONVEYOR', { conveyorDir: 1 })); break;
      case 'PLAT_BREAKABLE': s.platforms.push(plat(wx, wy, 120, 32, 'BREAKABLE')); break;
      case 'PLAT_DISAPPEAR': s.platforms.push(plat(wx, wy, 120, 32, 'DISAPPEARING')); break;
      case 'RING': s.rings.push({ id: s.rings.length + 1, x: wx, y: wy, radius: 26, required: true }); break;
      case 'SPIKE': s.spikes.push({ x: wx - 24, y: wy - 20, w: 48, h: 20, direction: 'UP', moving: false, moveDx: 0, moveDy: 0, moveSpeed: 1.5 }); break;
      case 'CHECKPOINT': s.crystals.push({ id: s.crystals.length + 1, x: wx, y: wy, type: 'CHECKPOINT' }); break;
      case 'BONUS': s.crystals.push({ id: s.crystals.length + 1, x: wx, y: wy, type: 'BONUS' }); break;
      case 'INFLATOR': s.sizePads.push({ id: s.sizePads.length + 1, x: wx, y: wy, type: 'INFLATOR' }); break;
      case 'DEFLATOR': s.sizePads.push({ id: s.sizePads.length + 1, x: wx, y: wy, type: 'DEFLATOR' }); break;
      case 'POWERUP': s.powerUps.push({ id: s.powerUps.length + 1, x: wx, y: wy, type: 'SHIELD' }); break;
      case 'SAW': s.hazards.push({ id: s.hazards.length + 1, x: wx - 22, y: wy - 22, w: 44, h: 44, type: 'ROTATING_SAW', moveDx: 60, moveDy: 0, moveSpeed: 1.6, period: 3, forceX: 0, forceY: 0 }); break;
      case 'SPAWN': s.spawnX = wx; s.spawnY = wy; break;
      case 'EXIT': s.exitX = wx; s.exitY = wy; break;
      case 'ERASE': {
        const tx = ox / scale + s.panX, ty = oy / scale;
        const inR = (it, extraH = 0) => tx >= it.x && tx <= it.x + it.w && ty >= it.y && ty <= it.y + it.h + extraH;
        const near = (it, d) => Math.hypot(tx - it.x, ty - it.y) < d;
        s.platforms = s.platforms.filter((it) => !inR(it));
        s.rings = s.rings.filter((it) => !near(it, 35));
        s.spikes = s.spikes.filter((it) => !inR(it, 15));
        s.crystals = s.crystals.filter((it) => !near(it, 30));
        s.sizePads = s.sizePads.filter((it) => !near(it, 30));
        s.powerUps = s.powerUps.filter((it) => !near(it, 30));
        s.hazards = s.hazards.filter((it) => !inR(it));
        break;
      }
    }
  }

  const PLAT_COLORS = { RUBBER: '#FF6E40', ICE: '#4FC3F7', MOVING: '#FFB300', CONVEYOR: '#FF9800', BREAKABLE: '#8D6E63', DISAPPEARING: '#90A4AE', NORMAL: C.World1Primary };

  function draw(canvas, s) {
    const dpr = Math.min(root.devicePixelRatio || 1, 2);
    const cw = canvas.clientWidth, ch = canvas.clientHeight;
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) { canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr); }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#10172E'; ctx.fillRect(0, 0, cw, ch);
    const scale = Math.max(ch / 580, 0.4);
    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(-s.panX, 0);
    ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 1;
    let gx = Math.trunc(s.panX / 40) * 40;
    const maxGx = s.panX + cw / scale + 40;
    ctx.beginPath();
    while (gx < maxGx) { ctx.moveTo(gx, 0); ctx.lineTo(gx, 600); gx += 40; }
    for (let gy = 0; gy <= 600; gy += 40) { ctx.moveTo(s.panX, gy); ctx.lineTo(maxGx, gy); }
    ctx.stroke();
    for (const p of s.platforms) { ctx.fillStyle = PLAT_COLORS[p.type] || C.World1Primary; ctx.fillRect(p.x, p.y, p.w, p.h); }
    ctx.strokeStyle = C.GoldRing; ctx.lineWidth = 5;
    for (const r of s.rings) { ctx.beginPath(); ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2); ctx.stroke(); }
    ctx.fillStyle = '#CFD8DC';
    for (const sp of s.spikes) ctx.fillRect(sp.x, sp.y, sp.w, sp.h);
    for (const c of s.crystals) { ctx.fillStyle = c.type === 'CHECKPOINT' ? C.CrystalCyan : '#E040FB'; ctx.beginPath(); ctx.arc(c.x, c.y, 14, 0, Math.PI * 2); ctx.fill(); }
    ctx.lineWidth = 3;
    for (const sp of s.sizePads) { ctx.strokeStyle = sp.type === 'INFLATOR' ? C.CrystalCyan : C.GoldRing; ctx.beginPath(); ctx.arc(sp.x, sp.y, 15, 0, Math.PI * 2); ctx.stroke(); }
    ctx.fillStyle = '#40C4FF';
    for (const pu of s.powerUps) { ctx.beginPath(); ctx.arc(pu.x, pu.y, 15, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = C.BounceRed;
    for (const h of s.hazards) { ctx.beginPath(); ctx.arc(h.x + h.w * 0.5, h.y + h.h * 0.5, h.w * 0.45, 0, Math.PI * 2); ctx.fill(); }
    ctx.beginPath(); ctx.arc(s.spawnX, s.spawnY, 18, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = C.EmeraldLife; ctx.lineWidth = 4; ctx.strokeRect(s.exitX - 24, s.exitY - 34, 48, 68);
    ctx.restore();
  }

  RB.Editor = {
    TOOLS, newState, stateFromLevel, buildLevelData, applyTap, draw,
    html(app, s) {
      const U = RB.UI;
      const trailing = `<input class="name-input" id="editor-name" maxlength="24" value="${U.esc(s.levelName)}" aria-label="Stage Name" placeholder="Stage Name">
        ${U.btn('SAVE', 'editor-save', { icon: 'save', bg: C.World1Primary, id: 'editor_save_button' })}
        ${U.btn('TEST', 'editor-test', { icon: 'play', bg: C.BounceRed, id: 'editor_test_button' })}${app.muteButtonHtml()}`;
      return `<section class="screen" id="scr-editor">
        ${U.topbar('LEVEL EDITOR', s.status || 'Tap grid to place or erase • Pan left/right', trailing)}
        <div class="palette">${TOOLS.map(([k, label]) => `<button class="chip${s.tool === k ? ' sel' : ''}" data-action="editor-tool" data-arg="${k}" id="editor_tool_${k.toLowerCase()}">${label}</button>`).join('')}</div>
        <div class="editor-wrap"><canvas id="editor-canvas" aria-label="Level editor grid"></canvas>
          <div class="editor-pan"><button class="icon-btn" data-action="editor-pan" data-arg="-1" aria-label="Pan left">${U.icon('left')}</button><button class="icon-btn" data-action="editor-pan" data-arg="1" aria-label="Pan right">${U.icon('right')}</button></div>
        </div></section>`;
    },
    bind(app, el, s) {
      const canvas = el.querySelector('#editor-canvas');
      const name = el.querySelector('#editor-name');
      name.addEventListener('input', () => { s.levelName = name.value.slice(0, 24); });
      name.addEventListener('keydown', (e) => { if (e.key === 'Enter') name.blur(); e.stopPropagation(); });
      let down = null;
      canvas.addEventListener('pointerdown', (e) => { down = { id: e.pointerId, x: e.offsetX, y: e.offsetY, t: performance.now() }; });
      canvas.addEventListener('pointerup', (e) => {
        if (!down || down.id !== e.pointerId) return;
        const moved = Math.hypot(e.offsetX - down.x, e.offsetY - down.y);
        down = null;
        if (moved > 12) return; // tap only (detectTapGestures)
        applyTap(s, e.offsetX, e.offsetY, canvas.clientHeight);
        draw(canvas, s);
      });
      canvas.addEventListener('pointercancel', () => { down = null; });
      const redraw = () => { if (canvas.isConnected) draw(canvas, s); };
      requestAnimationFrame(redraw);
      app.onResizeExtra = redraw;
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
