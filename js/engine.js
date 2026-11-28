/* Retro Bounce web port - BallPhysicsEngine (faithful port of game/engine/BallPhysics.kt)
 * and EndlessChunkGenerator (game/engine/EndlessChunkGenerator.kt).
 * Fixed 60 Hz step; all constants and ordering mirror the Kotlin source. */
(function (root) {
  'use strict';
  const RB = root.RB;
  const { clamp } = RB;
  const F = Math.fround; // emulate Kotlin Float (32-bit) arithmetic on the ball state
  const hypot = Math.hypot, abs = Math.abs, sin = Math.sin, min = Math.min, max = Math.max;

  const C = {
    FIXED_DT: Math.fround(1 / 60), GRAVITY: 1100, HORIZONTAL_ACCEL: 1400, MAX_SPEED: 300, GROUND_FRICTION: 0.82,
    ICE_FRICTION: 0.975, AIR_CONTROL: 0.65, JUMP_VELOCITY: -470, BOUNCE_VELOCITY: -350,
    RUBBER_BOUNCE_VELOCITY: -675, VIEW_WIDTH: 960, VIEW_HEIGHT: 540,
  };
  RB.Physics = C;

  const mkPlatform = (def) => ({ def, x: def.x, y: def.y, dx: 0, dy: 0, phase: 0, broken: false, breakTimer: -1, disappearTimer: -1, respawnTimer: -1 });
  const isSolid = (p) => !p.broken && p.respawnTimer <= 0;
  const mkRing = (def) => ({ def, collected: false, animPhase: def.id * 0.7 });
  const mkCrystal = (def) => ({ def, collected: false, activated: false });
  const mkPowerUp = (def) => ({ def, collected: false });
  const mkHazard = (def) => ({ def, x: def.x, y: def.y, phase: def.id * 0.5, active: true, fallTriggered: false, fallVy: 0, resetTimer: 0 });
  const mkSpike = (def) => ({ def, x: def.x, y: def.y, phase: 0 });
  RB.isSolid = isSolid;

  function circleIntersectsRect(cx, cy, r, rx, ry, rw, rh) {
    const closestX = clamp(cx, rx, rx + rw);
    const closestY = clamp(cy, ry, ry + rh);
    const dx = cx - closestX, dy = cy - closestY;
    return dx * dx + dy * dy < r * r;
  }

  class BallPhysicsEngine {
    constructor() { this.rng = new RB.KtRandom(42); }

    createWorld(level, mode, challenge = null, initialLives = null) {
      const startSize = challenge && challenge.forceSmall ? 'SMALL' : 'NORMAL';
      const ball = {
        x: level.spawnX, y: level.spawnY, vx: 0, vy: 0, size: startSize, visualRadius: RB.BallSize[startSize],
        rotationDeg: 0, scaleX: 1, scaleY: 1, onGround: false, onIce: false, inWater: false, waterSubmergedSec: 0,
        coyoteTimer: 0, jumpBufferTimer: 0, invulnerableTimer: 0, squashTimer: 0,
      };
      const world = {
        level, mode, challenge, ball,
        platforms: level.platforms.map(mkPlatform),
        rings: level.rings.map(mkRing),
        spikes: level.spikes.map(mkSpike),
        crystals: level.crystals.map(mkCrystal),
        sizePads: level.sizePads,
        powerUps: level.powerUps.map(mkPowerUp),
        hazards: level.hazards.map(mkHazard),
        particles: [],
        respawnX: level.spawnX, respawnY: level.spawnY,
        lives: initialLives != null ? initialLives : challenge ? challenge.startingLives : 3,
        score: 0, elapsedMs: 0, activePowerUps: {}, exitUnlocked: false, levelCompleted: false, gameOver: false,
        cameraX: 0, cameraY: 0, screenShake: 0, endlessNextX: level.width - 180, endlessChunkCount: 0,
        toastMessage: null, toastTimer: 0, noParticles: false,
      };
      if (challenge && challenge.forceGravityReverse) world.activePowerUps.GRAVITY_REVERSAL = 9999;
      // Web fix: Android starts Endless chunk generation at level.width - 180 (x=1020), but the hand-placed start
      // platforms end at x=840, so the first gap is 280px - wider than any possible jump (~225px). Every Android
      // Endless run therefore ends at ~46 m. Start generating from the real end of the start platforms instead.
      if (mode.id === 'ENDLESS' && RB.ENDLESS_REACHABLE_STEPS !== false) {
        let endX = 0, endY = null;
        for (const p of level.platforms) if (p.h < 200 && p.x + p.w > endX) { endX = p.x + p.w; endY = p.y; }
        if (endX > 0) { world.endlessNextX = endX; world.endlessPrevY = endY; world.endlessPrevType = 'NORMAL'; }
      }
      world.cameraX = max(ball.x - C.VIEW_WIDTH * 0.35, 0);
      world.cameraY = max(ball.y - C.VIEW_HEIGHT * 0.55, 0);
      return world;
    }

    requiredRingsTotal(w) { let n = 0; for (const r of w.rings) if (r.def.required) n++; return max(n, 1); }
    requiredRingsCollected(w) { let n = 0; for (const r of w.rings) if (r.def.required && r.collected) n++; return n; }

    step(world, input, dt, emit) {
      dt = dt || C.FIXED_DT;
      if (world.levelCompleted || world.gameOver) return;

      world.elapsedMs += Math.trunc(dt * 1000); // Kotlin: (dt * 1000f).toLong() == 16 per step
      if (world.toastTimer > 0) {
        world.toastTimer -= dt;
        if (world.toastTimer <= 0) world.toastMessage = null;
      }
      if (world.screenShake > 0) world.screenShake = max(world.screenShake - dt * 28, 0);

      // Power-up timers
      for (const type of Object.keys(world.activePowerUps)) {
        const next = F(world.activePowerUps[type] - dt);
        if (next <= 0) delete world.activePowerUps[type]; else world.activePowerUps[type] = next;
      }

      const ball = world.ball;
      if (ball.invulnerableTimer > 0) ball.invulnerableTimer = max(F(ball.invulnerableTimer - dt), 0);

      const targetR = RB.BallSize[ball.size];
      ball.visualRadius += (targetR - ball.visualRadius) * min(dt * 12, 1);
      const radius = RB.BallSize[ball.size];
      ball.scaleX += (1 - ball.scaleX) * min(dt * 14, 1);
      ball.scaleY += (1 - ball.scaleY) * min(dt * 14, 1);

      this.updatePlatforms(world, dt);
      this.updateSpikes(world, dt);
      this.updateHazards(world, dt);
      this.updateParticles(world, dt);

      const pu = world.activePowerUps;
      const gravitySign = 'GRAVITY_REVERSAL' in pu ? -1 : 1;
      const speedMult = ('SPEED_BOOST' in pu ? 1.45 : 1.0) * (world.challenge ? world.challenge.speedMultiplier : 1.0);
      const jumpMult = 'SUPER_BOUNCE' in pu ? 1.24 : 1.0;

      const accel = C.HORIZONTAL_ACCEL * speedMult * (ball.onGround ? 1 : C.AIR_CONTROL);
      if (input.left && !input.right) ball.vx = F(ball.vx - F(accel * dt));
      else if (input.right && !input.left) ball.vx = F(ball.vx + F(accel * dt));
      else if (ball.onGround) {
        const friction = ball.onIce ? C.ICE_FRICTION : C.GROUND_FRICTION;
        ball.vx = F(ball.vx * F(Math.pow(friction, F(dt * 60))));
        if (abs(ball.vx) < 4) ball.vx = 0;
      } else ball.vx = F(ball.vx * F(0.985));

      const maxVx = C.MAX_SPEED * speedMult;
      ball.vx = clamp(ball.vx, -maxVx, maxVx);

      if (ball.onGround) ball.coyoteTimer = F(0.10); else ball.coyoteTimer = max(F(ball.coyoteTimer - dt), 0);
      if (input.jumpJustPressed) ball.jumpBufferTimer = F(0.12); else ball.jumpBufferTimer = max(F(ball.jumpBufferTimer - dt), 0);

      // Web fix: in the "Micro Bounce Cavern" challenge the ball is locked SMALL, but Stage 25 has a 360px water pool
      // that only a LARGE (buoyant) ball can cross, so the challenge was impossible on Android. A forced-small ball
      // now floats and can jump from the water like a large one (RB.FORCED_SMALL_FLOATS = false restores Android).
      const floats = ball.size === 'LARGE' || (RB.FORCED_SMALL_FLOATS !== false && !!(world.challenge && world.challenge.forceSmall));
      if (ball.jumpBufferTimer > 0 && (ball.coyoteTimer > 0 || (ball.inWater && floats))) {
        ball.vy = F(F(C.JUMP_VELOCITY * F(jumpMult)) * gravitySign);
        ball.onGround = false;
        ball.coyoteTimer = 0;
        ball.jumpBufferTimer = 0;
        ball.scaleX = 0.80; ball.scaleY = 1.24;
        this.spawnBurst(world, ball.x, ball.y + radius * gravitySign, '#E3F2FD', 6, 90);
        emit('Jump');
      }

      if (!input.jumpHeld) {
        if (gravitySign > 0 && ball.vy < -140) ball.vy = F(ball.vy * F(0.56));
        else if (gravitySign < 0 && ball.vy > 140) ball.vy = F(ball.vy * F(0.56));
      }

      ball.vy = F(ball.vy + F(F(C.GRAVITY * gravitySign) * dt));

      // Wind tunnels & water
      let currentlyInWater = false;
      for (const h of world.hazards) {
        if (h.def.type === 'WIND_TUNNEL') {
          if (circleIntersectsRect(ball.x, ball.y, radius, h.x, h.y, h.def.w, h.def.h)) {
            ball.vx = F(ball.vx + F(F(h.def.forceX * dt) * F(2.2)));
            ball.vy = F(ball.vy + F(h.def.forceY * dt));
            ball.vy = clamp(ball.vy, -680, 700);
          }
        } else if (h.def.type === 'WATER') {
          if (circleIntersectsRect(ball.x, ball.y, radius, h.x, h.y, h.def.w, h.def.h)) {
            currentlyInWater = true;
            if (!ball.inWater) {
              this.spawnBurst(world, ball.x, h.y + 4, '#4FC3F7', 10, 140);
              emit('WaterSplash');
            }
            ball.vx = F(ball.vx * F(0.94));
            ball.vy = F(ball.vy * F(0.95));
            if (ball.size === 'LARGE' || (RB.FORCED_SMALL_FLOATS !== false && !!(world.challenge && world.challenge.forceSmall))) {
              const surfaceDepth = (ball.y + radius) - h.y;
              if (surfaceDepth > 18) ball.vy = F(ball.vy - F(1750 * dt));
              else if (surfaceDepth > 6) ball.vy = F(ball.vy - F(1150 * dt));
            } else {
              ball.vy = F(ball.vy - F(420 * dt));
              ball.waterSubmergedSec = F(ball.waterSubmergedSec + dt);
              if (ball.waterSubmergedSec > 1.9) {
                this.handleHazardHit(world, emit, 'Sank in deep water! Inflate to float!');
                return;
              }
            }
          }
        }
      }
      if (!currentlyInWater) ball.waterSubmergedSec = 0;
      ball.inWater = currentlyInWater;

      ball.vy = clamp(ball.vy, -860, 860);

      // Sub-stepped movement & collision resolution
      const totalDx = F(ball.vx * dt), totalDy = F(ball.vy * dt);
      const steps = clamp(Math.ceil(max(abs(totalDx), abs(totalDy)) / 7), 1, 5);
      const subDx = F(totalDx / steps), subDy = F(totalDy / steps);

      let landedThisStep = false, landedOnIce = false, landedOnRubber = false, conveyorPush = 0;
      ball.onGround = false;
      const levelW = world.level.width;
      for (let stepIdx = 0; stepIdx < steps; stepIdx++) {
        ball.x = F(ball.x + subDx);
        ball.y = F(ball.y + subDy);
        if (ball.x - radius < 0) { ball.x = radius; ball.vx = max(0, ball.vx); }
        if (world.mode.id !== 'ENDLESS' && ball.x + radius > levelW) { ball.x = levelW - radius; ball.vx = min(0, ball.vx); }

        for (const p of world.platforms) {
          if (!isSolid(p)) continue;
          const pw = p.def.w, ph = p.def.h;
          const closestX = clamp(ball.x, p.x, p.x + pw);
          const closestY = clamp(ball.y, p.y, p.y + ph);
          const distX = ball.x - closestX, distY = ball.y - closestY;
          const distSq = distX * distX + distY * distY;
          if (distSq < radius * radius) {
            const dist = Math.sqrt(distSq);
            let nx, ny, overlap;
            if (dist > 0.0001) {
              nx = distX / dist; ny = distY / dist; overlap = radius - dist;
            } else {
              const leftPen = ball.x - p.x, rightPen = p.x + pw - ball.x;
              const topPen = ball.y - p.y, bottomPen = p.y + ph - ball.y;
              const minPen = min(leftPen, rightPen, topPen, bottomPen);
              if (minPen === topPen) { nx = 0; ny = -1; overlap = topPen + radius; }
              else if (minPen === bottomPen) { nx = 0; ny = 1; overlap = bottomPen + radius; }
              else if (minPen === leftPen) { nx = -1; ny = 0; overlap = leftPen + radius; }
              else { nx = 1; ny = 0; overlap = rightPen + radius; }
            }
            ball.x = F(ball.x + F(nx * overlap));
            ball.y = F(ball.y + F(ny * overlap));

            const impactSpeed = F(-F(F(ball.vx * nx) + F(ball.vy * ny)));
            if (impactSpeed > 0) {
              const isGroundNormal = gravitySign > 0 ? ny < -0.55 : ny > 0.55;
              if (isGroundNormal) {
                ball.onGround = true;
                if (stepIdx === 0) { ball.x = F(ball.x + p.dx); ball.y = F(ball.y + p.dy); }
                switch (p.def.type) {
                  case 'ICE': landedOnIce = true; break;
                  case 'CONVEYOR': conveyorPush = p.def.conveyorDir * 140; break;
                  case 'DISAPPEARING': if (p.disappearTimer < 0) p.disappearTimer = 0.65; break;
                  case 'BREAKABLE': if (p.breakTimer < 0) p.breakTimer = 0.16; break;
                }
                if (p.def.type === 'RUBBER') {
                  ball.vy = F(F(C.RUBBER_BOUNCE_VELOCITY * F(jumpMult)) * gravitySign);
                  ball.onGround = false;
                  ball.scaleX = 1.28; ball.scaleY = 0.72;
                  landedOnRubber = true;
                  world.screenShake = max(world.screenShake, 4);
                  this.spawnBurst(world, ball.x, ball.y + radius * gravitySign, '#FF6E40', 8, 120);
                } else if (impactSpeed > 230 && !input.jumpHeld) {
                  ball.vy = F(F(-impactSpeed * F(0.36)) * gravitySign);
                  if (abs(ball.vy) > 95) {
                    ball.onGround = false;
                    ball.scaleX = 1.22; ball.scaleY = 0.78;
                    landedThisStep = true;
                  } else ball.vy = 0;
                } else ball.vy = 0;
              } else {
                ball.vx = F(ball.vx + F(F(nx * impactSpeed) * F(1.15)));
                if (abs(ny) > 0.5) ball.vy = 0;
              }
            }
          }
        }
      }

      if (conveyorPush !== 0) ball.x = F(ball.x + F(conveyorPush * dt));
      ball.onIce = landedOnIce;
      if (landedOnRubber) emit('RubberBounce');
      else if (landedThisStep) emit('Bounce');

      ball.rotationDeg = (ball.rotationDeg + (ball.vx * dt / radius) * (180 / Math.PI)) % 360;

      // Magnet
      if ('MAGNET' in pu) {
        for (const r of world.rings) {
          if (r.collected) continue;
          const d = hypot(ball.x - r.def.x, ball.y - r.def.y);
          if (d >= 1 && d <= 220 && d < 130) this.collectRing(world, r, emit);
        }
        for (const c of world.crystals) {
          if (c.collected || c.def.type === 'CHECKPOINT') continue;
          if (hypot(ball.x - c.def.x, ball.y - c.def.y) < 140) this.collectCrystal(world, c, emit);
        }
      }

      // Rings
      for (const r of world.rings) {
        r.animPhase += dt * 3.2;
        if (!r.collected && hypot(ball.x - r.def.x, ball.y - r.def.y) < radius + r.def.radius * 0.78) this.collectRing(world, r, emit);
      }
      // Crystals
      for (const c of world.crystals) {
        if (!c.collected && hypot(ball.x - c.def.x, ball.y - c.def.y) < radius + 22) this.collectCrystal(world, c, emit);
      }
      // Size pads
      const forceSmall = !!(world.challenge && world.challenge.forceSmall);
      for (const pad of world.sizePads) {
        if (hypot(ball.x - pad.x, ball.y - pad.y) < radius + 20) {
          const targetSize = pad.type === 'INFLATOR' ? 'LARGE' : 'SMALL';
          if (ball.size !== targetSize && !forceSmall) {
            const oldR = RB.BallSize[ball.size];
            ball.size = targetSize;
            if (RB.BallSize[targetSize] > oldR) ball.y = F(ball.y - (RB.BallSize[targetSize] - oldR + 2) * gravitySign);
            ball.scaleX = 1.3; ball.scaleY = 1.3;
            this.spawnBurst(world, pad.x, pad.y, '#00E5FF', 12, 140);
            this.showToast(world, targetSize === 'LARGE' ? 'INFLATED! Float on water' : 'SHRUNK! Fit narrow tunnels');
            emit('SizeChanged');
          }
        }
      }
      // Power-ups
      for (const p of world.powerUps) {
        if (!p.collected && hypot(ball.x - p.def.x, ball.y - p.def.y) < radius + 22) {
          p.collected = true;
          world.activePowerUps[p.def.type] = F(RB.PowerUpInfo[p.def.type].durationSec);
          this.spawnBurst(world, p.def.x, p.def.y, '#FFD54F', 14, 150);
          this.showToast(world, RB.PowerUpInfo[p.def.type].label + ' ACTIVE!');
          emit('PowerUpActivated');
        }
      }

      // Deadly spikes & hazards
      if (ball.invulnerableTimer <= 0) {
        let hitHazard = false;
        for (const s of world.spikes) {
          if (circleIntersectsRect(ball.x, ball.y, radius * 0.85, s.x + 4, s.y + 4, s.def.w - 8, s.def.h - 4)) { hitHazard = true; break; }
        }
        if (!hitHazard) {
          for (const h of world.hazards) {
            const t = h.def.type;
            if (t === 'WATER' || t === 'WIND_TUNNEL') continue;
            if (!h.active) continue;
            let hit;
            if (t === 'ROTATING_SAW') {
              const cx = h.x + h.def.w * 0.5, cy = h.y + h.def.h * 0.5;
              hit = hypot(ball.x - cx, ball.y - cy) < radius + h.def.w * 0.42;
            } else {
              hit = circleIntersectsRect(ball.x, ball.y, radius * 0.84, h.x + 3, h.y + 3, h.def.w - 6, h.def.h - 6);
            }
            if (hit) { hitHazard = true; break; }
          }
        }
        if (hitHazard) {
          this.handleHazardHit(world, emit, 'Ouch! Watch out for hazards');
          return;
        }
      }

      // Void
      const voidLimit = world.level.height + 160;
      if (ball.y > voidLimit || ball.y < -420) {
        this.handleHazardHit(world, emit, 'Fell out of bounds!', true);
        return;
      }

      // Exit gate
      if (world.mode.id !== 'ENDLESS' && world.exitUnlocked) {
        if (hypot(ball.x - world.level.exitX, ball.y - world.level.exitY) < radius + 34) {
          this.completeLevel(world, emit);
          return;
        }
      }

      if (world.mode.id === 'ENDLESS') {
        // Web fix: remember the last safe platform so an Endless respawn never drops into pruned void.
        if (ball.onGround && RB.ENDLESS_SAFE_RESPAWN !== false) {
          for (const p of world.platforms) {
            if (!isSolid(p) || p.def.h > 200) continue;
            if (ball.x >= p.x && ball.x <= p.x + p.def.w && abs(ball.y + radius - p.y) < 6) {
              world.respawnX = p.def.x + Math.min(60, p.def.w * 0.3);
              world.respawnY = p.def.y - 40;
              break;
            }
          }
        }
        RB.Endless.ensureChunksAhead(world);
      }

      // Camera
      const targetCamX = clamp(ball.x - C.VIEW_WIDTH * 0.36 + ball.vx * 0.22, 0,
        max(0, world.mode.id === 'ENDLESS' ? Number.MAX_VALUE : world.level.width - C.VIEW_WIDTH));
      const targetCamY = clamp(ball.y - C.VIEW_HEIGHT * 0.54, -160, max(0, world.level.height - C.VIEW_HEIGHT + 40));
      world.cameraX += (targetCamX - world.cameraX) * min(dt * 7.5, 1);
      world.cameraY += (targetCamY - world.cameraY) * min(dt * 6.0, 1);
    }

    collectRing(world, r, emit) {
      r.collected = true;
      world.score += 100;
      this.spawnBurst(world, r.def.x, r.def.y, '#FFD54F', 16, 170);
      emit('RingCollected');
      if (!world.exitUnlocked && this.requiredRingsCollected(world) >= this.requiredRingsTotal(world)) {
        world.exitUnlocked = true;
        this.showToast(world, 'EXIT GATE UNLOCKED!');
        emit('ExitUnlocked');
      }
    }

    collectCrystal(world, c, emit) {
      switch (c.def.type) {
        case 'CHECKPOINT':
          if (!c.activated) {
            c.activated = true; c.collected = true;
            world.respawnX = c.def.x; world.respawnY = c.def.y - 12;
            world.score += 200;
            this.spawnBurst(world, c.def.x, c.def.y, '#00E5FF', 18, 160);
            this.showToast(world, 'CHECKPOINT SAVED +200');
            emit('CheckpointActivated');
          }
          break;
        case 'LIFE':
          c.collected = true; world.lives += 1; world.score += 100;
          this.spawnBurst(world, c.def.x, c.def.y, '#00E676', 18, 160);
          this.showToast(world, '+1 EXTRA LIFE!');
          emit('CrystalCollected');
          break;
        case 'BONUS':
          c.collected = true; world.score += 50;
          this.spawnBurst(world, c.def.x, c.def.y, '#E040FB', 12, 130);
          emit('CrystalCollected');
          break;
      }
    }

    handleHazardHit(world, emit, reason, ignoreShield = false) {
      const ball = world.ball;
      if (!ignoreShield && 'SHIELD' in world.activePowerUps) {
        delete world.activePowerUps.SHIELD;
        ball.invulnerableTimer = 1.6;
        ball.vy = -340;
        world.screenShake = 8;
        this.spawnBurst(world, ball.x, ball.y, '#40C4FF', 18, 180);
        this.showToast(world, 'SHIELD ABSORBED HIT!');
        emit('Bounce');
        return;
      }
      world.lives -= 1;
      world.screenShake = 14;
      this.spawnBurst(world, ball.x, ball.y, '#F32626', 24, 220);
      emit('PlayerDied');
      if (world.lives <= 0) {
        world.gameOver = true;
        const dist = max(Math.trunc((ball.x - world.level.spawnX) / 24), 0);
        world.maxDistance = max(world.maxDistance || 0, dist);
        emit('GameOver', { finalScore: world.score, distanceMeters: world.mode.id === 'ENDLESS' ? world.maxDistance : dist });
      } else {
        if (world.mode.id === 'ENDLESS') world.maxDistance = max(world.maxDistance || 0, max(Math.trunc((ball.x - world.level.spawnX) / 24), 0));
        this.respawn(world);
        this.showToast(world, reason);
      }
    }

    respawn(world) {
      const ball = world.ball;
      ball.x = world.respawnX; ball.y = world.respawnY; ball.vx = 0; ball.vy = 0;
      ball.waterSubmergedSec = 0; ball.invulnerableTimer = 1.5;
      ball.size = world.challenge && world.challenge.forceSmall ? 'SMALL' : 'NORMAL';
      ball.visualRadius = RB.BallSize[ball.size];
      for (const p of world.platforms) {
        if (p.def.type === 'BREAKABLE' || p.def.type === 'DISAPPEARING') {
          p.broken = false; p.breakTimer = -1; p.disappearTimer = -1; p.respawnTimer = -1;
        }
      }
    }

    completeLevel(world, emit) {
      world.levelCompleted = true;
      const elapsedSec = world.elapsedMs / 1000;
      const target = world.challenge ? world.challenge.targetTimeSec : world.level.targetTimeSec;
      const timeBonus = max(Math.trunc((target - elapsedSec) * 15), 0);
      const totalScore = world.score + 500 + timeBonus;
      world.score = totalScore;
      let totalCrystals = 0, collectedCrystals = 0;
      for (const c of world.crystals) if (c.def.type !== 'CHECKPOINT') { totalCrystals++; if (c.collected) collectedCrystals++; }
      const stars = elapsedSec <= target ? 3 : (totalCrystals === 0 || collectedCrystals >= totalCrystals) ? 2 : 1;
      emit('LevelCompleted', {
        levelId: world.level.id, worldId: world.level.worldId, levelName: world.level.name, timeTakenMs: world.elapsedMs,
        targetTimeSec: target, ringsCollected: world.rings.filter((r) => r.collected).length, totalRings: world.rings.length,
        crystalsCollected: collectedCrystals, totalCrystals, score: totalScore, timeBonus, stars,
      });
    }

    updatePlatforms(world, dt) {
      for (const p of world.platforms) {
        if (p.def.type === 'MOVING') {
          const oldX = p.x, oldY = p.y;
          p.phase = F(p.phase + F(dt * F(p.def.moveSpeed)));
          const wave = F(F(F(sin(p.phase)) + 1) * 0.5);
          p.x = F(F(p.def.x) + F(F(p.def.moveDx) * wave));
          p.y = F(F(p.def.y) + F(F(p.def.moveDy) * wave));
          p.dx = F(p.x - oldX); p.dy = F(p.y - oldY);
        } else { p.dx = 0; p.dy = 0; }
        if (p.breakTimer > 0) {
          p.breakTimer = F(p.breakTimer - dt);
          if (p.breakTimer <= 0) {
            p.broken = true; p.breakTimer = -1;
            this.spawnBurst(world, p.x + p.def.w * 0.5, p.y + p.def.h * 0.5, '#BCAAA4', 12, 150);
          }
        }
        if (p.disappearTimer > 0) {
          p.disappearTimer = F(p.disappearTimer - dt);
          if (p.disappearTimer <= 0) { p.disappearTimer = -1; p.respawnTimer = 2.6; }
        } else if (p.respawnTimer > 0) p.respawnTimer = F(p.respawnTimer - dt);
      }
    }

    updateSpikes(world, dt) {
      for (const s of world.spikes) {
        if (s.def.moving) {
          s.phase = F(s.phase + F(dt * F(s.def.moveSpeed)));
          const wave = F(F(F(sin(s.phase)) + 1) * 0.5);
          s.x = s.def.x + s.def.moveDx * wave;
          s.y = s.def.y + s.def.moveDy * wave;
        }
      }
    }

    updateHazards(world, dt) {
      const ball = world.ball;
      for (const h of world.hazards) {
        h.phase = F(h.phase + F(dt * F(h.def.moveSpeed)));
        switch (h.def.type) {
          case 'ROTATING_SAW': case 'MOVING_ENEMY': case 'MOVING_SPIKES': {
            const wave = F(sin(h.phase));
            h.x = F(F(h.def.x) + F(F(h.def.moveDx) * wave)); h.y = F(F(h.def.y) + F(F(h.def.moveDy) * wave));
            break;
          }
          case 'CRUSHING_PLATFORM': {
            const wave = F(F(F(sin(h.phase)) + 1) * 0.5);
            h.x = F(F(h.def.x) + F(F(h.def.moveDx) * wave)); h.y = F(F(h.def.y) + F(F(h.def.moveDy) * wave));
            break;
          }
          case 'FIRE_TRAP': case 'ELECTRIC_BARRIER': {
            const cycle = (world.elapsedMs / 1000) % h.def.period;
            h.active = cycle < h.def.period * 0.52;
            break;
          }
          case 'FALLING_ROCK': {
            if (!h.fallTriggered && abs(ball.x - (h.x + h.def.w * 0.5)) < 95 && ball.y > h.y) { h.fallTriggered = true; h.fallVy = 0; }
            if (h.fallTriggered) {
              h.fallVy = F(h.fallVy + F(920 * dt));
              h.y = F(h.y + F(h.fallVy * dt));
              if (h.y > world.level.height + 80) {
                h.resetTimer = F(h.resetTimer + dt);
                if (h.resetTimer > 1.2) { h.y = h.def.y; h.fallTriggered = false; h.fallVy = 0; h.resetTimer = 0; }
              }
            }
            break;
          }
        }
      }
    }

    updateParticles(world, dt) {
      const ps = world.particles;
      let j = 0;
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i];
        p.life -= dt;
        if (p.life > 0) {
          p.vy += C.GRAVITY * p.gravityScale * dt;
          p.x += p.vx * dt; p.y += p.vy * dt;
          ps[j++] = p;
        }
      }
      ps.length = j;
    }

    spawnBurst(world, x, y, color, count, speed) {
      if (world.noParticles || world.particles.length > 160) return;
      const rng = this.rng;
      for (let i = 0; i < count; i++) {
        const angle = rng.nextFloat() * 2 * Math.PI;
        const spd = speed * (0.35 + rng.nextFloat() * 0.75);
        world.particles.push({
          x, y, vx: Math.cos(angle) * spd, vy: sin(angle) * spd - 40, radius: 2.5 + rng.nextFloat() * 3.5,
          color, life: 0.35 + rng.nextFloat() * 0.3, maxLife: 0.65, gravityScale: 0.4,
        });
      }
    }

    showToast(world, message) { world.toastMessage = message; world.toastTimer = 2.0; }
  }
  RB.BallPhysicsEngine = BallPhysicsEngine;
  RB.factories = { mkPlatform, mkRing, mkCrystal, mkPowerUp, mkHazard, mkSpike };

  // ---- EndlessChunkGenerator ----
  RB.Endless = {
    createInitialEndlessLevel() {
      return RB.LevelCodec.fromObject({
        id: 9000, worldId: 6, levelInWorld: 1, name: 'Endless Bounce', width: 1200, height: 840, targetTimeSec: 999,
        spawnX: 90, spawnY: 540, exitX: -500, exitY: -500,
        platforms: [
          { x: -32, y: -200, w: 32, h: 1400, type: 'NORMAL' },
          { x: 0, y: 580, w: 440, h: 40, type: 'NORMAL' },
          { x: 520, y: 540, w: 320, h: 36, type: 'NORMAL' },
        ],
        rings: [
          { id: 1, x: 260, y: 530, required: false },
          { id: 2, x: 680, y: 490, required: false },
        ],
      });
    },
    ensureChunksAhead(world) {
      const ballX = world.ball.x;
      while (world.endlessNextX < ballX + 1400) this.appendChunk(world);
      const pruneX = ballX - 950;
      if (pruneX > 300) {
        const keep = (list, pred) => { let j = 0; for (let i = 0; i < list.length; i++) if (!pred(list[i])) list[j++] = list[i]; list.length = j; };
        keep(world.platforms, (it) => it.def.x + it.def.w < pruneX && it.def.x >= 0);
        keep(world.rings, (it) => it.def.x < pruneX);
        keep(world.spikes, (it) => it.def.x + it.def.w < pruneX);
        keep(world.crystals, (it) => it.def.x < pruneX);
        keep(world.powerUps, (it) => it.def.x < pruneX);
        keep(world.hazards, (it) => it.def.x + it.def.w < pruneX);
      }
    },
    appendChunk(world) {
      const F = RB.factories;
      const idx = ++world.endlessChunkCount;
      const rng = new RB.KtRandom(Math.imul(idx, 7919) + 13);
      const startX = world.endlessNextX + rng.nextIntRange(80, 145);
      let baseY = clamp(500 + rng.nextIntRange(-80, 90), 380, 620);
      // Web fix: Android could place the next platform up to ~170px higher than the previous one, which is
      // taller than a full jump (~100px) unless the previous chunk was rubber, forcing an unavoidable death.
      if (RB.ENDLESS_REACHABLE_STEPS !== false && world.endlessPrevY != null) {
        const maxRise = world.endlessPrevType === 'RUBBER' ? 170 : 70;
        if (world.endlessPrevY - baseY > maxRise) baseY = world.endlessPrevY - maxRise;
      }
      const width = rng.nextIntRange(250, 380);
      const m = idx % 6;
      const pType = m === 2 ? 'RUBBER' : m === 3 ? 'MOVING' : m === 4 ? 'ICE' : m === 5 ? 'CONVEYOR' : 'NORMAL';
      const platDef = { x: startX, y: baseY, w: width, h: 36, type: pType, moveDx: pType === 'MOVING' ? 60 : 0, moveDy: 0, moveSpeed: 1.4, conveyorDir: rng.nextBoolean() ? 1 : -1 };
      world.platforms.push(F.mkPlatform(platDef));
      world.rings.push(F.mkRing({ id: idx * 10 + 1, x: startX + width * 0.5, y: baseY - (pType === 'RUBBER' ? 115 : 52), radius: 26, required: false }));
      if (idx > 1 && idx % 2 === 0) {
        if (idx % 4 === 0) {
          world.hazards.push(F.mkHazard({ id: idx, x: startX + width * 0.5 - 20, y: baseY - 34, w: 40, h: 40, type: 'ROTATING_SAW', moveDx: 70, moveDy: 0, moveSpeed: 1.6 + min(idx * 0.04, 1.5), period: 3, forceX: 0, forceY: 0 }));
        } else {
          world.spikes.push(F.mkSpike({ x: startX + width * 0.55 - 22, y: baseY - 20, w: 44, h: 20, direction: 'UP', moving: false, moveDx: 0, moveDy: 0, moveSpeed: 1.5 }));
        }
      }
      if (idx % 5 === 0) {
        world.powerUps.push(F.mkPowerUp({ id: idx, x: startX + 60, y: baseY - 36, type: RB.PowerUpTypes[idx % RB.PowerUpTypes.length] }));
      } else if (idx % 7 === 0) {
        world.crystals.push(F.mkCrystal({ id: idx, x: startX + 70, y: baseY - 32, type: idx % 14 === 0 ? 'LIFE' : 'BONUS' }));
      }
      world.endlessNextX = startX + width;
      world.endlessPrevY = baseY;
      world.endlessPrevType = pType;
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
