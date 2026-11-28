/* Retro Bounce web port - Canvas2D renderer (faithful port of game/engine/GameRenderer.kt). */
(function (root) {
  'use strict';
  const RB = root.RB;
  const { clamp } = RB;
  const sin = Math.sin, cos = Math.cos, abs = Math.abs, min = Math.min;
  const TAU = Math.PI * 2;

  function rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }
  RB.rgba = rgba;

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function line(ctx, color, x1, y1, x2, y2, width, cap) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = cap || 'butt';
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }
  function circle(ctx, color, x, y, r) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, TAU); ctx.fill(); }
  function ring(ctx, color, x, y, r, width) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, TAU); ctx.stroke(); }
  function oval(ctx, x, y, w, h) { ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, Math.max(0, w / 2), Math.max(0, h / 2), 0, 0, TAU); }

  const Renderer = {
    /** Render the world into ctx sized (W,H) device pixels. dpr scales stroke-free backdrop details. */
    renderWorld(ctx, W, H, world, screenShakeEnabled, dpr) {
      dpr = dpr || 1;
      const info = RB.getWorld(world.level.worldId);
      const t = world.elapsedMs / 1000;
      const C = RB.Physics;

      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, info.skyTop); g.addColorStop(1, info.skyBottom);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

      const scale = min(W / C.VIEW_WIDTH, H / C.VIEW_HEIGHT);
      const offsetX = (W - C.VIEW_WIDTH * scale) * 0.5;
      const offsetY = (H - C.VIEW_HEIGHT * scale) * 0.5;

      this.drawParallaxBackdrop(ctx, W, H, info, world.cameraX, t, dpr);

      let shakeX = 0, shakeY = 0;
      if (screenShakeEnabled && world.screenShake > 0.2) {
        shakeX = (Math.random() - 0.5) * 2 * world.screenShake;
        shakeY = (Math.random() - 0.5) * 2 * world.screenShake;
      }

      ctx.save();
      ctx.translate(offsetX + shakeX * scale, offsetY + shakeY * scale);
      ctx.scale(scale, scale);
      ctx.translate(-world.cameraX, -world.cameraY);
      // Web: cull against the real visible area (Android culled to the 960-wide window only).
      const visLeft = world.cameraX - offsetX / scale - 120;
      const visRight = world.cameraX + (W - offsetX) / scale + 160;

      for (const h of world.hazards) if (h.def.type === 'WIND_TUNNEL' && h.x + h.def.w > visLeft && h.x < visRight) this.drawWindTunnel(ctx, h, t);
      for (const p of world.platforms) {
        if (!RB.isSolid(p)) continue;
        if (p.x + p.def.w < visLeft || p.x > visRight) continue;
        this.drawPlatform(ctx, p, info, t);
      }
      if (world.mode.id !== 'ENDLESS' && world.level.exitX > visLeft - 100 && world.level.exitX < visRight + 100) this.drawExitGate(ctx, world.level.exitX, world.level.exitY, world.exitUnlocked, t);
      for (const pad of world.sizePads) { if (pad.x < visLeft || pad.x > visRight) continue; this.drawSizePad(ctx, pad, t); }
      for (const s of world.spikes) { if (s.x + s.def.w < visLeft || s.x > visRight) continue; this.drawSpikes(ctx, s); }
      for (const h of world.hazards) {
        if (h.def.type === 'WIND_TUNNEL' || h.def.type === 'WATER') continue;
        if (h.x + h.def.w < visLeft || h.x > visRight) continue;
        this.drawHazard(ctx, h, t);
      }
      for (const c of world.crystals) {
        if (c.collected && c.def.type !== 'CHECKPOINT') continue;
        if (c.def.x < visLeft || c.def.x > visRight) continue;
        this.drawCrystal(ctx, c, t);
      }
      for (const p of world.powerUps) { if (p.collected || p.def.x < visLeft || p.def.x > visRight) continue; this.drawPowerUp(ctx, p.def, t); }
      for (const r of world.rings) { if (r.collected || r.def.x < visLeft || r.def.x > visRight) continue; this.drawRing(ctx, r, t); }
      this.drawBallShadow(ctx, world);
      this.drawBounceBall(ctx, world, t);
      for (const h of world.hazards) if (h.def.type === 'WATER' && h.x + h.def.w > visLeft && h.x < visRight) this.drawWaterPool(ctx, h, t);
      for (const pt of world.particles) circle(ctx, rgba(pt.color, clamp(pt.life / pt.maxLife, 0, 1)), pt.x, pt.y, pt.radius);
      ctx.restore();
    },

    drawParallaxBackdrop(ctx, w, h, info, camX, t, dpr) {
      const dotColor = info.id === 4 ? 'rgba(255,255,255,0.55)' : info.id === 5 ? rgba('#FF7043', 0.5) : info.id === 3 ? rgba('#00E5FF', 0.45) : 'rgba(255,255,255,0.35)';
      for (let i = 0; i < 22; i++) {
        const sx = (((i * 173 - camX * 0.08) % w) + w) % w;
        const drift = info.id === 4 ? t * 18 : info.id === 5 ? -t * 22 : 0;
        const sy = ((((i * 89 + drift) % (h * 0.65)) + h * 0.65) % (h * 0.65));
        circle(ctx, dotColor, sx, sy, ((i % 3) + 1.5) * dpr);
      }
      const farShift = -(camX * 0.14) % (w * 0.5);
      ctx.beginPath(); ctx.moveTo(-w, h);
      let x = farShift - w * 0.5, step = 0;
      while (x < w * 1.5) {
        const peakH = info.id === 2 ? h * (0.48 + (step % 3) * 0.07) : h * (0.52 + sin(step * 1.1) * 0.09);
        if (info.id === 2) { ctx.lineTo(x, peakH); ctx.lineTo(x + w * 0.25, peakH); } else ctx.lineTo(x + w * 0.14, peakH);
        x += w * 0.28; step++;
      }
      ctx.lineTo(w * 2, h); ctx.closePath(); ctx.fillStyle = info.hillFar; ctx.fill();

      const nearShift = -(camX * 0.28) % (w * 0.5);
      ctx.beginPath(); ctx.moveTo(-w, h);
      x = nearShift - w * 0.5; step = 0;
      while (x < w * 1.5) { ctx.lineTo(x + w * 0.12, h * (0.68 + cos(step * 1.3) * 0.07)); x += w * 0.24; step++; }
      ctx.lineTo(w * 2, h); ctx.closePath(); ctx.fillStyle = info.hillNear; ctx.fill();
    },

    drawPlatform(ctx, p, info, t) {
      const type = p.def.type, w = p.def.w, h = p.def.h;
      const alpha = type === 'DISAPPEARING' && p.disappearTimer > 0 ? clamp(0.35 + 0.65 * abs(sin(t * 24)), 0.25, 1) : 1;
      let body, top;
      switch (type) {
        case 'RUBBER': body = '#BF360C'; top = '#FF6E40'; break;
        case 'MOVING': body = '#37474F'; top = '#FFB300'; break;
        case 'DISAPPEARING': body = rgba('#546E7A', alpha); top = rgba('#E0F7FA', alpha); break;
        case 'ICE': body = '#4FC3F7'; top = '#E1F5FE'; break;
        case 'CONVEYOR': body = '#263238'; top = '#FF9800'; break;
        case 'BREAKABLE': body = '#795548'; top = '#D7CCC8'; break;
        default: body = info.platformColor; top = info.platformTopColor;
      }
      ctx.fillStyle = body; roundRect(ctx, p.x, p.y, w, h, 6); ctx.fill();
      ctx.fillStyle = top; roundRect(ctx, p.x, p.y, w, min(10, h * 0.35), 6); ctx.fill();
      if (type === 'CONVEYOR') {
        const dir = p.def.conveyorDir;
        const scroll = (((t * 60 * dir) % 24) + 24) % 24;
        let cx = p.x + 12 + scroll;
        const midY = p.y + h * 0.6;
        while (cx < p.x + w - 10) {
          line(ctx, '#FFD54F', cx - 5 * dir, midY - 5, cx + 4 * dir, midY, 2.5);
          line(ctx, '#FFD54F', cx - 5 * dir, midY + 5, cx + 4 * dir, midY, 2.5);
          cx += 24;
        }
      } else if (type === 'RUBBER') {
        const midX = p.x + w * 0.5, midY = p.y + h * 0.65;
        line(ctx, '#FFFFFF', midX - 12, midY + 3, midX, midY - 5, 3);
        line(ctx, '#FFFFFF', midX + 12, midY + 3, midX, midY - 5, 3);
      } else if (type === 'BREAKABLE') {
        const cx = p.x + w * 0.4;
        line(ctx, '#3E2723', cx, p.y + 4, cx + 8, p.y + 18, 2);
        line(ctx, '#3E2723', cx + 8, p.y + 18, cx - 4, p.y + h - 2, 2);
      } else if (type === 'ICE' && w > 40) {
        line(ctx, 'rgba(255,255,255,0.6)', p.x + 16, p.y + 4, p.x + 30, p.y + h - 4, 3);
      }
      ctx.strokeStyle = `rgba(0,0,0,${0.28 * alpha})`; ctx.lineWidth = 2; roundRect(ctx, p.x, p.y, w, h, 6); ctx.stroke();
    },

    drawRing(ctx, r, t) {
      const spinWidth = Math.max(0.35 + 0.65 * abs(cos(r.animPhase)), 0.28);
      const rx = r.def.radius * spinWidth, ry = r.def.radius;
      circle(ctx, rgba('#FFD54F', 0.22 + 0.08 * sin(t * 4)), r.def.x, r.def.y, ry + 8);
      ctx.strokeStyle = '#FFA000'; ctx.lineWidth = 7; oval(ctx, r.def.x - rx, r.def.y - ry, rx * 2, ry * 2); ctx.stroke();
      ctx.strokeStyle = '#FFEE58'; ctx.lineWidth = 3.5; oval(ctx, r.def.x - rx, r.def.y - ry, rx * 2, ry * 2); ctx.stroke();
    },

    drawSpikes(ctx, s) {
      const teeth = Math.max(Math.trunc(s.def.w / 14), 2);
      const toothW = s.def.w / teeth;
      ctx.beginPath();
      for (let i = 0; i < teeth; i++) {
        const x0 = s.x + i * toothW, x1 = x0 + toothW, xm = (x0 + x1) * 0.5;
        if (s.def.direction === 'DOWN') { ctx.moveTo(x0, s.y); ctx.lineTo(x1, s.y); ctx.lineTo(xm, s.y + s.def.h); }
        else { ctx.moveTo(x0, s.y + s.def.h); ctx.lineTo(xm, s.y); ctx.lineTo(x1, s.y + s.def.h); }
        ctx.closePath();
      }
      ctx.fillStyle = '#B0BEC5'; ctx.fill();
      ctx.strokeStyle = '#37474F'; ctx.lineWidth = 1.8; ctx.stroke();
    },

    drawCrystal(ctx, c, t) {
      const bob = sin(t * 3.5 + c.def.id) * 4;
      const cx = c.def.x, cy = c.def.y + bob;
      const color = c.def.type === 'CHECKPOINT' ? (c.activated ? '#00E676' : '#00E5FF') : c.def.type === 'LIFE' ? '#FF4081' : '#E040FB';
      const sizeR = c.def.type === 'CHECKPOINT' ? 18 : 14;
      circle(ctx, rgba(color, 0.25), cx, cy, sizeR + 8);
      ctx.beginPath(); ctx.moveTo(cx, cy - sizeR); ctx.lineTo(cx + sizeR * 0.75, cy); ctx.lineTo(cx, cy + sizeR); ctx.lineTo(cx - sizeR * 0.75, cy); ctx.closePath();
      ctx.fillStyle = color; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2; ctx.stroke();
    },

    drawSizePad(ctx, pad, t) {
      const inflator = pad.type === 'INFLATOR';
      const base = inflator ? '#00E5FF' : '#FFAB00';
      const pulse = 1 + 0.1 * sin(t * 5);
      circle(ctx, rgba(base, 0.25), pad.x, pad.y, 22 * pulse);
      ring(ctx, base, pad.x, pad.y, 15, 3);
      if (inflator) {
        line(ctx, '#FFFFFF', pad.x - 7, pad.y, pad.x + 7, pad.y, 2.5);
        line(ctx, '#FFFFFF', pad.x, pad.y - 7, pad.x, pad.y + 7, 2.5);
      } else line(ctx, '#FFFFFF', pad.x - 7, pad.y, pad.x + 7, pad.y, 3);
    },

    drawPowerUp(ctx, p, t) {
      const bob = sin(t * 4 + p.id) * 4;
      const cx = p.x, cy = p.y + bob;
      const color = { SPEED_BOOST: '#FFAB00', SUPER_BOUNCE: '#FF5252', GRAVITY_REVERSAL: '#AB47BC', SHIELD: '#40C4FF', MAGNET: '#FFD54F' }[p.type];
      circle(ctx, rgba(color, 0.28), cx, cy, 24);
      circle(ctx, color, cx, cy, 16);
      ring(ctx, '#FFFFFF', cx, cy, 16, 2.2);
      switch (p.type) {
        case 'SPEED_BOOST': line(ctx, '#FFFFFF', cx - 5, cy - 5, cx + 3, cy, 2.5); line(ctx, '#FFFFFF', cx + 3, cy, cx - 5, cy + 5, 2.5); break;
        case 'SUPER_BOUNCE':
          line(ctx, '#FFFFFF', cx, cy - 7, cx, cy + 7, 2.5); line(ctx, '#FFFFFF', cx - 5, cy - 2, cx, cy - 7, 2.5); line(ctx, '#FFFFFF', cx + 5, cy - 2, cx, cy - 7, 2.5); break;
        case 'GRAVITY_REVERSAL': ring(ctx, '#FFFFFF', cx, cy, 5, 2.5); break;
        case 'SHIELD': ring(ctx, '#FFFFFF', cx, cy, 7, 2.5); break;
        case 'MAGNET': ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(cx, cy + 1, 6, Math.PI, TAU); ctx.stroke(); break;
      }
    },

    drawHazard(ctx, h, t) {
      const d = h.def;
      switch (d.type) {
        case 'ROTATING_SAW': {
          const cx = h.x + d.w * 0.5, cy = h.y + d.h * 0.5, r = d.w * 0.48;
          ctx.save(); ctx.translate(cx, cy); ctx.rotate(((t * 360) % 360) * Math.PI / 180);
          ctx.fillStyle = '#CFD8DC';
          for (let i = 0; i < 8; i++) { ctx.save(); ctx.rotate(i * Math.PI / 4); ctx.fillRect(-4, -r - 4, 8, 10); ctx.restore(); }
          circle(ctx, '#90A4AE', 0, 0, r * 0.85);
          circle(ctx, '#F32626', 0, 0, r * 0.35);
          ctx.restore();
          break;
        }
        case 'FIRE_TRAP': {
          ctx.fillStyle = '#424242'; ctx.fillRect(h.x, h.y + d.h - 10, d.w, 10);
          if (h.active) {
            const flicker = 0.85 + 0.15 * sin(t * 22);
            const top = h.y + d.h * (1 - flicker), hh = d.h * flicker;
            const gr = ctx.createLinearGradient(0, top, 0, top + hh);
            gr.addColorStop(0, '#FFEE58'); gr.addColorStop(1, '#FF5722');
            ctx.fillStyle = gr; oval(ctx, h.x + 2, top, d.w - 4, hh); ctx.fill();
          }
          break;
        }
        case 'ELECTRIC_BARRIER': {
          const cx = h.x + d.w * 0.5;
          if (h.active) {
            line(ctx, '#00E5FF', cx + sin(t * 40) * 3, h.y, cx - sin(t * 40) * 3, h.y + d.h, 6);
            line(ctx, '#FFFFFF', cx, h.y, cx, h.y + d.h, 2);
          } else {
            circle(ctx, rgba('#00E5FF', 0.35), cx, h.y + 4, 4);
            circle(ctx, rgba('#00E5FF', 0.35), cx, h.y + d.h - 4, 4);
          }
          break;
        }
        case 'FALLING_ROCK':
          ctx.fillStyle = '#78909C'; roundRect(ctx, h.x, h.y, d.w, d.h, 8); ctx.fill();
          ctx.fillStyle = '#B0BEC5'; roundRect(ctx, h.x + 4, h.y + 4, d.w - 8, 8, 4); ctx.fill();
          break;
        case 'CRUSHING_PLATFORM':
          ctx.fillStyle = '#5D4037'; roundRect(ctx, h.x, h.y, d.w, d.h, 6); ctx.fill();
          ctx.fillStyle = '#FF5722'; ctx.fillRect(h.x + 4, h.y + d.h - 6, d.w - 8, 6);
          break;
        case 'MOVING_ENEMY': {
          const cx = h.x + d.w * 0.5, cy = h.y + d.h * 0.5;
          circle(ctx, '#8E24AA', cx, cy, d.w * 0.45);
          circle(ctx, '#FF5252', cx - 5, cy - 2, 4.5);
          circle(ctx, '#FF5252', cx + 5, cy - 2, 4.5);
          break;
        }
        default:
          ctx.fillStyle = '#FF5252'; ctx.fillRect(h.x, h.y, d.w, d.h);
      }
    },

    drawWaterPool(ctx, h, t) {
      const gr = ctx.createLinearGradient(0, h.y, 0, h.y + h.def.h);
      gr.addColorStop(0, rgba('#00B0FF', 0.45)); gr.addColorStop(1, rgba('#01579B', 0.72));
      ctx.fillStyle = gr; ctx.fillRect(h.x, h.y, h.def.w, h.def.h);
      const wave = sin(t * 4) * 3;
      line(ctx, rgba('#80D8FF', 0.8), h.x, h.y + wave * 0.4, h.x + h.def.w, h.y - wave * 0.4, 3);
    },

    drawWindTunnel(ctx, h, t) {
      ctx.fillStyle = rgba('#80DEEA', 0.14); ctx.fillRect(h.x, h.y, h.def.w, h.def.h);
      for (let i = 0; i < 5; i++) {
        const frac = (t * 1.4 + i * 0.2) % 1;
        const sx = h.x + h.def.w * (0.2 + (i % 3) * 0.3);
        const sy = h.y + h.def.h * (1 - frac);
        line(ctx, 'rgba(255,255,255,0.45)', sx, sy, sx + h.def.forceX * 0.06, sy - 24, 2.5, 'round');
      }
    },

    drawExitGate(ctx, x, y, unlocked, t) {
      const gateW = 54, gateH = 74, left = x - gateW * 0.5, top = y - gateH * 0.5;
      ctx.fillStyle = '#37474F'; roundRect(ctx, left, top, gateW, gateH, 12); ctx.fill();
      ctx.fillStyle = unlocked ? rgba('#00E676', 0.55 + 0.2 * sin(t * 6)) : rgba('#263238', 0.9);
      roundRect(ctx, left + 7, top + 14, gateW - 14, gateH - 18, 8); ctx.fill();
      const beacon = unlocked ? '#00E676' : '#FF1744';
      circle(ctx, rgba(beacon, 0.35), x, top + 7, 10);
      circle(ctx, beacon, x, top + 7, 5.5);
    },

    drawBallShadow(ctx, world) {
      const ball = world.ball;
      let nearestY = Infinity;
      for (const p of world.platforms) {
        if (!RB.isSolid(p)) continue;
        if (ball.x >= p.x && ball.x <= p.x + p.def.w && p.y >= ball.y && p.y < nearestY) nearestY = p.y;
      }
      if (nearestY < Infinity) {
        const dist = clamp(nearestY - ball.y, 0, 180);
        const alpha = (1 - dist / 180) * 0.38;
        const shadowW = ball.visualRadius * (1.25 - dist / 400);
        ctx.fillStyle = `rgba(0,0,0,${alpha})`; oval(ctx, ball.x - shadowW, nearestY - 4, shadowW * 2, 8); ctx.fill();
      }
    },

    drawBounceBall(ctx, world, t) {
      const ball = world.ball, r = ball.visualRadius;
      if (ball.invulnerableTimer > 0 && Math.trunc(t * 16) % 2 === 0) return;
      if ('SHIELD' in world.activePowerUps) {
        circle(ctx, rgba('#40C4FF', 0.25), ball.x, ball.y, r + 10);
        ring(ctx, '#80D8FF', ball.x, ball.y, r + 9, 2.5);
      }
      if ('MAGNET' in world.activePowerUps) ring(ctx, rgba('#FFD54F', 0.22), ball.x, ball.y, r + 16 + sin(t * 8) * 4, 2);
      ctx.save();
      ctx.translate(ball.x, ball.y);
      ctx.scale(ball.scaleX, ball.scaleY);
      const gr = ctx.createRadialGradient(-r * 0.28, -r * 0.28, 0, -r * 0.28, -r * 0.28, r * 1.35);
      gr.addColorStop(0, '#FF6E6E'); gr.addColorStop(0.5, '#F32626'); gr.addColorStop(1, '#9B0000');
      circle(ctx, gr, 0, 0, r);
      ctx.save();
      ctx.rotate(ball.rotationDeg * Math.PI / 180);
      ctx.strokeStyle = rgba('#7A0000', 0.28); ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.72, 20 * Math.PI / 180, 160 * Math.PI / 180); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; oval(ctx, -r * 0.56, -r * 0.62, r * 0.48, r * 0.28); ctx.fill();
      ring(ctx, '#4A0000', 0, 0, r, 2);
      ctx.restore();
      if (ball.inWater && ball.size !== 'LARGE' && ball.waterSubmergedSec > 0.1) {
        const frac = clamp(1 - ball.waterSubmergedSec / 1.9, 0, 1);
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; roundRect(ctx, ball.x - 20, ball.y - r - 14, 40, 6, 3); ctx.fill();
        if (frac > 0) { ctx.fillStyle = '#00E5FF'; roundRect(ctx, ball.x - 19, ball.y - r - 13, 38 * frac, 4, 2); ctx.fill(); }
      }
    },
  };
  RB.Renderer = Renderer;
  RB.draw = { roundRect, line, circle, ring, oval };
})(typeof window !== 'undefined' ? window : globalThis);
