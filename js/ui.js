/* Retro Bounce web port - menu screens and overlays (ports of ui/screens/*.kt). */
(function (root) {
  'use strict';
  const RB = root.RB;
  const P = {
    back: 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z',
    play: 'M8 5v14l11-7z',
    ff: 'M4 18l8.5-6L4 6v12zm9-12v12l8.5-6L13 6z',
    globe: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z',
    grid: 'M3 3v8h8V3H3zm6 6H5V5h4v4zm-6 4v8h8v-8H3zm6 6H5v-4h4v4zm4-16v8h8V3h-8zm6 6h-4V5h4v4zm-6 4v8h8v-8h-8zm6 6h-4v-4h4v4z',
    pad: 'M21 6H3c-1.1 0-2 .9-2 2v8c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-10 7H8v3H6v-3H3v-2h3V8h2v3h3v2zm4.5 2c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm4-3c-.83 0-1.5-.67-1.5-1.5S18.67 9 19.5 9s1.5.67 1.5 1.5-.67 1.5-1.5 1.5z',
    gear: 'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z',
    info: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z',
    lock: 'M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zM9 6c0-1.66 1.34-3 3-3s3 1.34 3 3v2H9V6zm9 14H6V10h12v10zm-6-3c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2z',
    star: 'M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z',
    starO: 'M22 9.24l-7.19-.62L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21 12 17.27 18.18 21l-1.63-7.03L22 9.24zM12 15.4l-3.76 2.27 1-4.28-3.32-2.88 4.38-.38L12 6.1l1.71 4.04 4.38.38-3.32 2.88 1 4.28L12 15.4z',
    timer: 'M15 1H9v2h6V1zm-4 13h2V8h-2v6zm8.03-6.61l1.42-1.42c-.43-.51-.9-.99-1.41-1.41l-1.42 1.42A8.962 8.962 0 0 0 12 4c-4.97 0-9 4.03-9 9s4.02 9 9 9 9-4.03 9-9c0-2.12-.74-4.07-1.97-5.61zM12 20c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7z',
    pause: 'M6 19h4V5H6v14zm8-14v14h4V5h-4z',
    refresh: 'M17.65 6.35A7.958 7.958 0 0 0 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0 1 12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z',
    home: 'M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z',
    next: 'M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z',
    check: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
    flash: 'M7 2v11h3v9l7-12h-4l4-8z',
    del: 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
    save: 'M17 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2V7l-4-4zm-5 16c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3zm3-10H5V5h10v4z',
    checkCircle: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z',
    vol: 'M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 7.97v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z',
    volOff: 'M16.5 12A4.5 4.5 0 0 0 14 7.97v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51A8.796 8.796 0 0 0 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3 3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06a8.99 8.99 0 0 0 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4 9.91 6.09 12 8.18V4z',
    edit: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
    left: 'M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z',
    right: 'M8.59 16.59 10 18l6-6-6-6-1.41 1.41L13.17 12z',
    movie: 'M18 4l2 4h-3l-2-4h-2l2 4h-3l-2-4H8l2 4H7L5 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V4h-4z',
  };
  const icon = (name, size) => `<svg viewBox="0 0 24 24"${size ? ` style="width:${size}px;height:${size}px"` : ''}><path d="${P[name]}"/></svg>`;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const stars = (n, size = 18) => `<span class="stars" aria-label="${n} of 3 stars">${[1, 2, 3].map((i) => `<svg viewBox="0 0 24 24" class="${i <= n ? 'on' : ''}" style="width:${size}px;height:${size}px"><path d="${i <= n ? P.star : P.starO}"/></svg>`).join('')}</span>`;
  const btn = (label, action, opts = {}) => `<button class="btn${opts.full ? ' full' : ''}" data-action="${action}"${opts.arg != null ? ` data-arg="${esc(opts.arg)}"` : ''} style="background:${opts.bg || 'var(--red)'};color:${opts.fg || '#fff'}${opts.style ? ';' + opts.style : ''}"${opts.id ? ` id="${opts.id}"` : ''}${opts.disabled ? ' disabled' : ''}>${opts.icon ? icon(opts.icon) : ''}<span>${esc(label)}</span></button>`;
  const topbar = (title, subtitle, trailing = '') => `<div class="topbar"><div class="left"><button class="icon-btn" data-action="back" aria-label="Go back">${icon('back')}</button><div class="titles"><div class="headline-m">${esc(title)}</div>${subtitle ? `<div class="body-m muted" id="topbar-sub">${esc(subtitle)}</div>` : ''}</div></div><div class="right">${trailing}</div></div>`;
  const fmt1 = (ms) => (ms / 1000).toFixed(1) + 's';
  RB.UI = { icon, esc, stars, btn, topbar, P };

  const C = RB.Colors;

  RB.Screens = {
    splash(app) {
      return `<section class="screen" id="scr-splash" data-action="splash-continue">
        <img class="splash-logo" src="assets/img/logo.jpg" alt="Retro Bounce logo">
        <div class="label-m muted">6 WORLDS • 60 LEVELS • PHYSICS ADVENTURE</div>
        <div class="credit">Created by Ehtisham Riaz, built with Ash</div>
      </section>`;
    },

    menu(app) {
      const d = app.save.data;
      const recs = Object.values(d.levelRecords);
      const totalStars = recs.reduce((a, r) => a + (r.stars || 0), 0);
      const completed = recs.filter((r) => r.completed).length;
      return `<section class="screen" id="scr-menu">
        <div class="backdrop"></div><div class="shade"></div><canvas id="menu-canvas"></canvas>
        ${app.muteButtonHtml('float-mute')}
        <div class="menu-row">
          <div class="menu-left">
            <div class="brand"><img src="assets/img/logo.jpg" alt="Retro Bounce logo"><div><div class="headline-l">RETRO</div><div class="display-l gold">BOUNCE</div></div></div>
            <div class="progress-card">
              <div class="label-l cyan">ADVENTURE PROGRESS</div>
              <div class="stats">
                <div><div class="title-l" id="stat-cleared">${completed} / 60</div><div class="label-s muted">Levels Cleared</div></div>
                <div><div class="title-l gold" id="stat-stars">${totalStars} / 180</div><div class="label-s muted">Stars Earned</div></div>
                <div><div class="title-l emerald" id="stat-endless">${d.endlessHighScore}</div><div class="label-s muted">Endless Best</div></div>
              </div>
            </div>
          </div>
          <div class="menu-right">
            <div class="row2">${btn('PLAY', 'menu-play', { icon: 'play', bg: C.BounceRed, id: 'menu_play_button' })}${btn('CONTINUE', 'menu-continue', { icon: 'ff', bg: C.World1Primary, id: 'menu_continue_button' })}</div>
            <div class="row2">${btn('WORLD SELECT', 'menu-worlds', { icon: 'globe', bg: C.ArcadeSurfaceElevated })}${btn('LEVEL SELECT', 'menu-levels', { icon: 'grid', bg: C.ArcadeSurfaceElevated })}</div>
            ${btn('GAME MODES', 'menu-modes', { icon: 'pad', bg: '#3949AB', full: true, id: 'menu_game_modes_button' })}
            <div class="row2">${btn('SETTINGS', 'menu-settings', { icon: 'gear', bg: C.ArcadeSurfaceElevated })}${btn('CREDITS', 'menu-credits', { icon: 'info', bg: C.ArcadeSurfaceElevated })}</div>
          </div>
        </div>
        <div class="menu-credit credit">Created by Ehtisham Riaz, built with Ash</div>
      </section>`;
    },

    worlds(app) {
      const d = app.save.data;
      const cards = RB.Worlds.map((w) => {
        const unlocked = d.highestUnlockedLevel >= (w.id - 1) * 10 + 1;
        return `<div class="card world-card${unlocked ? '' : ' locked'}" data-action="${unlocked ? 'open-world' : ''}" data-arg="${w.id}" id="world_card_${w.id}"
          style="border:1.5px solid ${unlocked ? RB.rgba(w.accentColor, 0.7) : RB.rgba(C.ArcadeOutline, 0.3)};${unlocked ? '' : 'background:rgba(22,29,53,.55)'}">
          <div class="between"><span class="tag label-m" style="background:${RB.rgba(w.accentColor, 0.2)};color:${w.accentColor}">WORLD ${w.id}</span>
          ${unlocked ? `<span class="label-m gold">${icon('star', 16).replace('<svg', '<svg style="fill:var(--gold);width:16px;height:16px;vertical-align:-3px"')} ${app.save.starsForWorld(w.id)}/30</span>` : `<svg class="lock-ico" viewBox="0 0 24 24" aria-label="Locked world"><path d="${P.lock}"/></svg>`}</div>
          <div class="title-l">${esc(w.name)}</div>
          <div class="body-m muted">${esc(w.description)}</div>
          <div class="between"><span class="label-s" style="color:${w.accentColor}">Difficulty: ${esc(w.difficulty)}</span><span class="label-s muted">${app.save.completedCountForWorld(w.id)} / 10 Cleared</span></div>
        </div>`;
      }).join('');
      return `<section class="screen" style="background:linear-gradient(${C.ArcadeNight}, #141C36)">
        ${topbar('WORLD SELECT', 'Choose from 6 themed worlds • 60 levels', app.muteButtonHtml())}
        <div class="scroll"><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(250px,1fr))">${cards}</div></div></section>`;
    },

    levels(app, worldId) {
      const d = app.save.data;
      const w = RB.getWorld(worldId);
      const tt = app.timeTrialToggle;
      const cards = app.levelsForWorld(worldId).map((l) => {
        const unlocked = l.id <= d.highestUnlockedLevel;
        const rec = d.levelRecords[l.id];
        const done = rec && rec.completed;
        const info = done && rec.bestTimeMs < RB.Save.NO_TIME ? `Best: ${rec.bestScore} • ${fmt1(rec.bestTimeMs)}` : unlocked ? `Target: ${l.targetTimeSec}s • ${l.rings.length} Rings` : `Clear Stage ${l.levelInWorld - 1}`;
        return `<div class="card level-card${unlocked ? '' : ' locked'}" data-action="${unlocked ? 'start-level' : ''}" data-arg="${l.id}" id="level_card_${l.id}"
          style="border:1.5px solid ${done ? RB.rgba(C.GoldRing, 0.65) : unlocked ? RB.rgba(w.accentColor, 0.55) : RB.rgba(C.ArcadeOutline, 0.3)};${unlocked ? '' : 'background:rgba(22,29,53,.5)'}">
          <div class="between"><span class="label-l" style="color:${unlocked ? w.accentColor : C.ArcadeTextSecondary}">STAGE ${l.levelInWorld}</span>
          ${unlocked ? stars(rec ? rec.stars : 0, 15) : `<svg class="lock-ico" viewBox="0 0 24 24" aria-label="Locked"><path d="${P.lock}"/></svg>`}</div>
          <div class="title-m" style="color:${unlocked ? C.ArcadeTextPrimary : C.ArcadeTextSecondary};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(l.name)}</div>
          <div class="label-s muted">${info}</div></div>`;
      }).join('');
      const chip = `<button class="chip${tt ? ' sel' : ''}" data-action="toggle-tt" id="time_trial_toggle">${icon('timer')}TIME TRIAL</button>`;
      return `<section class="screen" style="background:linear-gradient(${C.ArcadeNight}, ${RB.rgba(w.skyTop, 0.6)})">
        ${topbar(`W${w.id}: ${w.name.toUpperCase()}`, `Difficulty: ${w.difficulty} • Mechanics: ${w.mechanics.join(', ')}`, chip + app.muteButtonHtml())}
        <div class="scroll"><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(165px,1fr));gap:10px">${cards}</div></div></section>`;
    },

    modes(app) {
      const d = app.save.data;
      const modeCard = (title, sub, accent, label, action, id) => `<div class="card mode-card" style="border:1.5px solid ${RB.rgba(accent, 0.7)}" id="${id}">
        <div class="label-l" style="color:${accent}">${title}</div><div class="body-m muted">${esc(sub)}</div>
        ${btn(label, action, { bg: accent, fg: accent === C.GoldRing || accent === C.CrystalCyan ? C.ArcadeNight : '#fff', full: true })}</div>`;
      const challenges = RB.Challenges.map((ch) => {
        const done = d.completedChallenges.includes(ch.id);
        return `<div class="card challenge" style="border-color:${done ? C.EmeraldLife : C.ArcadeOutline}">
          <div style="flex:1;min-width:0"><div class="title-m">${esc(ch.title)} ${done ? `<svg viewBox="0 0 24 24" style="width:18px;height:18px;fill:var(--emerald);vertical-align:-3px" aria-label="Completed"><path d="${P.checkCircle}"/></svg>` : ''}</div>
          <div class="body-m muted">${esc(ch.description)}</div></div>
          ${btn('START', 'start-challenge', { icon: 'flash', bg: C.BounceRed, arg: ch.id, id: `challenge_${ch.id}_button` })}</div>`;
      }).join('');
      const customs = d.customLevels.length ? `<div class="headline-m cyan" style="margin-top:6px">CUSTOM LEVELS</div>` + d.customLevels.map((c) => `<div class="card challenge" style="border-color:${RB.rgba(C.CrystalCyan, 0.6)};padding:12px">
          <div style="min-width:0"><div class="title-m">${esc(c.name)}</div><div class="label-s muted">${c.platforms.length} platforms • ${c.rings.length} rings</div></div>
          <div style="display:flex;gap:8px;align-items:center">
            <button class="icon-btn" style="background:transparent;color:${C.BounceRedLight}" data-action="delete-custom" data-arg="${c.id}" aria-label="Delete custom level">${icon('del')}</button>
            <button class="icon-btn" style="background:transparent;color:${C.CrystalCyan}" data-action="edit-custom" data-arg="${c.id}" aria-label="Edit custom level">${icon('edit')}</button>
            ${btn('PLAY', 'play-custom', { icon: 'play', bg: C.World1Primary, arg: c.id })}</div></div>`).join('') : '';
      return `<section class="screen" style="background:linear-gradient(${C.ArcadeNight}, #192140)">
        ${topbar('GAME MODES', 'Adventure, Time Trial, Endless, Challenges & Level Editor', app.muteButtonHtml())}
        <div class="scroll"><div style="display:flex;flex-direction:column;gap:12px;padding:6px 16px 20px">
          <div class="row2" style="gap:12px;flex-wrap:wrap">${modeCard('ADVENTURE MODE', '6 Worlds • 60 Handcrafted Stages', C.World1Primary, 'PLAY CAMPAIGN', 'mode-adventure', 'mode_adventure')}${modeCard('TIME TRIAL', 'Beat target gold times on any unlocked level', C.GoldRing, 'SELECT STAGE', 'mode-timetrial', 'mode_timetrial')}</div>
          <div class="row2" style="gap:12px;flex-wrap:wrap">${modeCard('ENDLESS BOUNCE', `Infinite procedural gauntlet • Best: ${d.endlessHighScore}`, C.CrystalCyan, 'RUN ENDLESS', 'mode-endless', 'mode_endless')}${modeCard('LEVEL EDITOR', 'Build custom JSON stages & test instantly', C.World6Primary, 'OPEN EDITOR', 'mode-editor', 'mode_editor')}</div>
          <div class="headline-m gold" style="margin-top:6px">CHALLENGE MODE</div>${challenges}${customs}
        </div></div></section>`;
    },

    settings(app) {
      const d = app.save.data, a = d.audioSettings;
      const sw = (id, checked, label) => `<div class="between"><span class="body-l">${label}</span><label class="switch"><input type="checkbox" id="${id}" ${checked ? 'checked' : ''} aria-label="${label}"><span class="track"></span></label></div>`;
      const slider = (id, label, v) => `<div><div class="between"><span class="body-m muted">${label}</span><span class="label-m" id="${id}-val">${Math.trunc(v * 100)}%</span></div><input type="range" min="0" max="100" step="1" value="${Math.round(v * 100)}" id="${id}" aria-label="${label}"></div>`;
      const sysNote = app.audio.systemMuted ? `<div class="label-s" style="color:var(--amber)">Audio is muted by the host platform.</div>` : '';
      return `<section class="screen" style="background:linear-gradient(${C.ArcadeNight}, #192140)">
        ${topbar('SETTINGS', 'Audio, controls & display')}
        <div class="scroll"><div class="settings-cols">
          <div class="card"><div class="headline-m gold">AUDIO</div>${sw('settings_mute_switch', a.muted, 'Mute All Audio')}${sysNote}
            ${slider('vol-master', 'Master Volume', a.masterVolume)}${slider('vol-music', 'Music Volume', a.musicVolume)}${slider('vol-sfx', 'SFX Volume', a.sfxVolume)}</div>
          <div class="card"><div class="headline-m cyan">CONTROLS &amp; DISPLAY</div>
            <div class="title-m">Touch Button Size</div>
            <div style="display:flex;gap:8px">${Object.keys(RB.ButtonSizeOption).map((k) => `<button class="chip${d.buttonSize === k ? ' sel' : ''}" data-action="btn-size" data-arg="${k}">${RB.ButtonSizeOption[k].label}</button>`).join('')}</div>
            ${sw('set-swipe', d.swipeControlsEnabled, 'Swipe Gestures')}${sw('set-shake', d.screenShakeEnabled, 'Screen Shake')}${sw('set-fps', d.showFps, 'Show FPS Counter')}
            ${btn('RESET SAVE PROGRESS', 'reset-ask', { bg: C.BounceRedDark, full: true })}</div>
        </div></div></section>`;
    },

    credits(app) {
      return `<section class="screen" style="background:linear-gradient(${C.ArcadeNight}, #192140)">
        ${topbar('CREDITS', 'Retro Bounce', app.muteButtonHtml())}
        <div class="scroll"><div class="settings-cols">
          <div class="card" style="gap:8px">
            <img src="assets/img/logo.jpg" alt="Retro Bounce logo" style="width:120px;border-radius:14px">
            <div class="headline-m gold">ABOUT RETRO BOUNCE</div>
            <div class="title-m" id="credit-line">Created by Ehtisham Riaz, built with Ash</div>
            <div class="body-l">An original 2D physics platformer inspired by classic mobile bouncing-ball adventures. Featuring 60 handcrafted levels across 6 themed worlds, custom chiptune synthesis, size-shifting puzzles, and an interactive level editor.</div>
            <div class="title-m cyan">CONTROLS</div>
            <div class="body-m muted">• Mouse: hold the button on the play area to roll toward the pointer; hold it above the ball to jump (right button also jumps). On-screen buttons work with mouse or touch.<br>• Touch: bottom-left directional buttons, bottom-right Jump (multi-touch supported), or touch-and-hold the play area like the mouse.<br>• Keyboard: A/D or Left/Right Arrows to roll, W / Up / Space to jump, P or Esc to pause, R to restart, M to mute.</div>
          </div>
          <div class="card" style="gap:8px">
            <div class="headline-m emerald">GAMEPLAY TIPS</div>
            <div class="body-m muted">• Collect all Golden Rings in a stage to turn the Exit Gate beacon green.<br>• Touch Cyan Checkpoint Crystals to save your respawn point (+200 pts).<br>• Use Inflators to grow large and float on water; use Deflators to shrink through tight crystal tunnels.<br>• Hold Jump for higher arcs or tap lightly for short hops.<br>• Beat the Target Time for a 3-Star rating!</div>
            <div class="label-s muted">Version ${RB.VERSION} • Platform: ${esc(app.platform.name)}</div>
          </div>
        </div></div></section>`;
    },
  };

  RB.Overlays = {
    pause(app) {
      return `<div class="ov-card" style="border:2px solid ${C.ArcadeOutline};max-width:360px;width:75%">
        <div class="headline-l gold">PAUSED</div>
        ${btn('RESUME', 'resume', { icon: 'play', bg: C.World1Primary, full: true, id: 'pause_resume_button' })}
        ${btn('RESTART LEVEL', 'restart', { icon: 'refresh', bg: C.ArcadeSurfaceElevated, full: true })}
        ${btn('SETTINGS', 'pause-settings', { icon: 'gear', bg: C.ArcadeSurfaceElevated, full: true })}
        ${btn(app.isTestingCustomLevel ? 'BACK TO EDITOR' : 'MAIN MENU', 'pause-exit', { icon: 'home', bg: C.BounceRedDark, full: true })}
      </div>`;
    },
    complete(app, s) {
      const hasNext = s.levelId < 60 && app.world.mode.id !== 'CHALLENGE' && !app.isTestingCustomLevel && !app.world.level.isCustom;
      return `<div class="ov-card" style="border:2px solid ${C.GoldRing}" id="level-complete">
        <div class="headline-m emerald">LEVEL COMPLETED!</div>
        <div class="title-l">${esc(s.levelName)}</div>
        ${stars(s.stars, 32)}
        <div class="metrics">
          <div class="metric"><span class="label-s muted">TIME</span><span class="title-m gold">${fmt1(s.timeTakenMs)}</span></div>
          <div class="metric"><span class="label-s muted">RINGS</span><span class="title-m gold">${s.ringsCollected}/${s.totalRings}</span></div>
          <div class="metric"><span class="label-s muted">CRYSTALS</span><span class="title-m gold">${s.crystalsCollected}/${s.totalCrystals}</span></div>
          <div class="metric"><span class="label-s muted">SCORE</span><span class="title-m gold">${s.score}</span></div>
        </div>
        <div class="row2" style="width:100%">${btn('REPLAY', 'replay', { icon: 'refresh', bg: C.ArcadeSurfaceElevated })}
        ${hasNext ? btn('NEXT LEVEL', 'next-level', { icon: 'next', bg: C.World1Primary, id: 'complete_next_button' }) : btn(app.isTestingCustomLevel ? 'EDITOR' : 'DONE', 'complete-done', { icon: 'check', bg: C.World1Primary, id: 'complete_done_button' })}</div>
      </div>`;
    },
    gameover(app, info) {
      const canRevive = app.canOfferRevive();
      return `<div class="ov-card" style="border:2px solid ${C.BounceRed};max-width:380px;width:78%" id="game-over">
        <div class="headline-l red">GAME OVER</div>
        <div class="title-l gold">FINAL SCORE: ${info.finalScore}</div>
        ${app.world.mode.id === 'ENDLESS' ? `<div class="body-l cyan">Distance: ${info.distanceMeters}m</div>` : ''}
        ${canRevive ? btn('WATCH AD: +1 LIFE', 'revive', { icon: 'movie', bg: C.AmberWarning, fg: C.ArcadeNight, full: true, id: 'revive_button' }) : ''}
        <div class="row2" style="width:100%">${btn('RETRY', 'retry', { icon: 'refresh', bg: C.BounceRed, id: 'gameover_retry_button' })}${btn('MAIN MENU', 'gameover-menu', { icon: 'home', bg: C.ArcadeSurfaceElevated })}</div>
      </div>`;
    },
    resetConfirm() {
      return `<div class="dialog-back" id="reset-dialog"><div class="dialog"><div class="title-l">Reset Progress?</div><div class="body-m muted">This clears unlocked levels, star ratings, and high scores.</div>
        <div style="display:flex;justify-content:flex-end;gap:8px"><button class="chip" data-action="reset-cancel">CANCEL</button><button class="chip" style="color:var(--red);border-color:var(--red)" data-action="reset-confirm">RESET</button></div></div></div>`;
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
