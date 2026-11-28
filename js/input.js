/* Retro Bounce web port - input (keyboard, mouse, touch, pen).
 * Mirrors AppViewModel's merged input flags (touch + keyboard + swipe) and adds a mouse/touch "steer" scheme
 * so the game is fully playable with a mouse alone: hold the button on the playfield and the ball rolls toward
 * the pointer; hold the pointer above the ball (below it while gravity is reversed) to jump (hold = higher).
 * Right mouse button also jumps. */
(function (root) {
  'use strict';
  const RB = root.RB;
  const GAME_KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'jump', KeyW: 'jump', Space: 'jump' };

  class InputManager {
    constructor(app) {
      this.app = app;
      this.keyLeft = false; this.keyRight = false; this.keyJumpHeld = false;
      this.touchLeft = false; this.touchRight = false; this.touchJumpHeld = false;
      this.steerLeft = false; this.steerRight = false; this.steerJumpHeld = false;
      this.rightMouseJump = false;
      this.jumpJustPressedPending = false;
      this.swipeVxBoost = 0;
      this.pointers = new Map(); // id -> {x,y,type,steer:boolean,lastX,lastY}
      this.enabled = false;
      this.lastDevice = 'keyboard';
      this.stats = { keyEvents: 0, pointerEvents: 0, touchPointers: 0, mousePointers: 0 };
    }
    attach() {
      const w = root;
      w.addEventListener('keydown', (e) => this.onKey(e, true), { passive: false });
      w.addEventListener('keyup', (e) => this.onKey(e, false), { passive: false });
      w.addEventListener('pointerdown', (e) => this.onPointerDown(e), { passive: false });
      w.addEventListener('pointermove', (e) => this.onPointerMove(e), { passive: false });
      w.addEventListener('pointerup', (e) => this.onPointerUp(e));
      w.addEventListener('pointercancel', (e) => this.onPointerUp(e));
      w.addEventListener('blur', () => this.clear());
      w.addEventListener('contextmenu', (e) => { if (!e.target.closest || !e.target.closest('input,textarea')) e.preventDefault(); });
      // Stop page scroll/zoom inside portal iframes (Poki "prevent page jump")
      w.addEventListener('wheel', (e) => { if (!e.target.closest || !e.target.closest('.scroll,.palette')) e.preventDefault(); }, { passive: false });
      w.addEventListener('touchmove', (e) => { if (!e.target.closest || !e.target.closest('.scroll,.palette,input[type=range]')) e.preventDefault(); }, { passive: false });
      w.addEventListener('gesturestart', (e) => e.preventDefault());
      this.btns = { left: document.getElementById('btn-left'), right: document.getElementById('btn-right'), jump: document.getElementById('btn-jump') };
    }
    clear() {
      this.keyLeft = this.keyRight = this.keyJumpHeld = false;
      this.touchLeft = this.touchRight = this.touchJumpHeld = false;
      this.steerLeft = this.steerRight = this.steerJumpHeld = false;
      this.rightMouseJump = false;
      this.jumpJustPressedPending = false;
      this.swipeVxBoost = 0;
      this.pointers.clear();
      this.updateButtonUi(false, false, false);
    }
    onKey(e, pressed) {
      const tgt = e.target;
      if (tgt && tgt.tagName && /INPUT|TEXTAREA|SELECT/.test(tgt.tagName)) return;
      const app = this.app;
      const action = GAME_KEYS[e.code];
      if (action || e.code === 'Escape' || e.code === 'KeyP' || e.code === 'KeyR' || e.code === 'KeyM') {
        // Stop page scrolling (portal iframes); during gameplay also stop Space from activating a focused button.
        if (e.code.startsWith('Arrow') || (e.code === 'Space' && (this.app.screen.name === 'gameplay' || !(tgt && tgt.closest && tgt.closest('button'))))) e.preventDefault();
      }
      if (app.adActive) return; // input disabled during ads
      this.stats.keyEvents++;
      this.lastDevice = 'keyboard';
      if (pressed && !e.repeat) {
        if (e.code === 'KeyM') { app.toggleMute(); return; }
        if (app.screen.name === 'gameplay') {
          if (e.code === 'Escape' || e.code === 'KeyP') { app.togglePause(); return; }
          if (e.code === 'KeyR') { app.restartCurrentLevel(); return; }
        } else if (e.code === 'Escape') { app.navigateBack(); return; }
      }
      if (!this.enabled) return;
      if (action === 'left') this.keyLeft = pressed;
      else if (action === 'right') this.keyRight = pressed;
      else if (action === 'jump') {
        if (pressed && !this.keyJumpHeld) this.jumpJustPressedPending = true;
        this.keyJumpHeld = pressed;
      }
    }
    isUiTarget(t) {
      return !!(t && t.closest && t.closest('#hud .hud-right, #overlay, #ad-block, button, input, .screen'));
    }
    onPointerDown(e) {
      if (this.app.audio) this.app.audio.unlock();
      if (!this.enabled || this.app.adActive) return;
      if (this.isUiTarget(e.target) && !(e.target.closest && e.target.closest('.vbtn'))) return;
      this.stats.pointerEvents++;
      if (e.pointerType === 'touch') this.stats.touchPointers++; else this.stats.mousePointers++;
      this.lastDevice = e.pointerType;
      e.preventDefault();
      if (e.pointerType === 'mouse' && e.button === 2) {
        if (!this.rightMouseJump && !this.anyJumpHeld()) this.jumpJustPressedPending = true;
        this.rightMouseJump = true;
        this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType, steer: false, rmb: true, lastX: e.clientX, lastY: e.clientY });
        return;
      }
      const inButton = this.buttonAt(e.clientX, e.clientY);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType, steer: !inButton, lastX: e.clientX, lastY: e.clientY });
      this.recompute();
    }
    onPointerMove(e) {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.lastX, dy = e.clientY - p.lastY;
      p.x = e.clientX; p.y = e.clientY;
      if (this.app.save.data.swipeControlsEnabled && p.type === 'touch' && !this.buttonAt(p.x, p.y)) {
        if (dx < -18) this.swipeVxBoost = -1; else if (dx > 18) this.swipeVxBoost = 1;
        if (dy < -28) this.jumpJustPressedPending = true;
      }
      p.lastX = e.clientX; p.lastY = e.clientY;
      this.recompute();
    }
    onPointerUp(e) {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      if (p.rmb) this.rightMouseJump = false;
      this.pointers.delete(e.pointerId);
      this.recompute();
    }
    buttonAt(x, y) {
      for (const k of ['left', 'right', 'jump']) {
        const el = this.btns[k];
        if (!el || el.offsetParent === null) continue;
        const r = el.getBoundingClientRect();
        if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return k;
      }
      return null;
    }
    anyJumpHeld() { return this.keyJumpHeld || this.touchJumpHeld || this.steerJumpHeld || this.rightMouseJump; }
    recompute() {
      let l = false, r = false, j = false;
      for (const p of this.pointers.values()) {
        const b = this.buttonAt(p.x, p.y);
        if (b === 'left') l = true; else if (b === 'right') r = true; else if (b === 'jump') j = true;
      }
      if (j && !this.touchJumpHeld) this.jumpJustPressedPending = true;
      this.touchLeft = l; this.touchRight = r; this.touchJumpHeld = j;
      this.updateButtonUi(l, r, j);
    }
    updateButtonUi(l, r, j) {
      if (!this.btns) return;
      this.btns.left.classList.toggle('active', l);
      this.btns.right.classList.toggle('active', r);
      this.btns.jump.classList.toggle('active', j);
    }
    /** Pointer-steer evaluated against the live ball position each physics step. */
    updateSteer() {
      let l = false, r = false, j = false;
      const world = this.app.world;
      if (world) {
        const swipe = this.app.save.data.swipeControlsEnabled;
        for (const p of this.pointers.values()) {
          if (!p.steer || (swipe && p.type === 'touch')) continue;
          if (this.buttonAt(p.x, p.y)) continue;
          const wp = this.app.screenToWorld(p.x, p.y);
          const ball = world.ball;
          const radius = RB.BallSize[ball.size];
          const dx = wp.x - ball.x;
          if (dx > 14) r = true; else if (dx < -14) l = true;
          const g = 'GRAVITY_REVERSAL' in world.activePowerUps ? -1 : 1;
          if ((ball.y - wp.y) * g > radius + 30) j = true;
        }
      }
      if (j && !this.steerJumpHeld) this.jumpJustPressedPending = true;
      this.steerLeft = l; this.steerRight = r; this.steerJumpHeld = j;
    }
    /** Build the InputState for one fixed physics step (AppViewModel.tickFrame). */
    consume() {
      this.updateSteer();
      const input = {
        left: this.touchLeft || this.keyLeft || this.steerLeft || this.swipeVxBoost < -0.5,
        right: this.touchRight || this.keyRight || this.steerRight || this.swipeVxBoost > 0.5,
        jumpHeld: this.anyJumpHeld(),
        jumpJustPressed: this.jumpJustPressedPending,
      };
      this.jumpJustPressedPending = false;
      this.swipeVxBoost *= 0.8;
      if (Math.abs(this.swipeVxBoost) < 0.2) this.swipeVxBoost = 0;
      return input;
    }
  }
  RB.InputManager = InputManager;
})(typeof window !== 'undefined' ? window : globalThis);
