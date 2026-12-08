// Sunset Cup — the game's rules and state, with no drawing and no browser in it:
// two teams of five, the ball, goals, the match clock and the crowd's mood.
// step() advances one fixed step and returns what happened as bit flags, so the
// caller can react (sounds, announcements) without the world knowing about
// screens or sound. Nothing here allocates after createWorld returns, and every
// random choice comes from the seeded generator, so one seed replays one match.
import { BALL, FIELD, FORMATION, GOAL, MATCH_SECONDS, PASS, PITCH, PLAYER, SHOOT, TEAM } from './config.js';

export const EVENT_GOAL_HOME = 1;
export const EVENT_GOAL_AWAY = 2;
export const EVENT_KICK = 4;
export const EVENT_SAVE = 8;
export const EVENT_OVER = 16;
export const EVENT_WHISTLE = 32;
export const EVENT_TACKLE = 64;
export const EVENT_PASS = 128;

const KICKOFF_HOLD = 1.0;
const GOAL_HOLD = 2.6;
const GK_HOLD = 0.7;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}

export function createWorld(random) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    const kit = team === 0 ? TEAM.home : TEAM.away;
    for (let idx = 0; idx < 5; idx += 1) {
      const anchor = FORMATION[idx];
      players.push({
        team,
        idx,
        role: anchor.role,
        num: kit.numbers[idx],
        name: kit.names[idx],
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        faceX: team === 0 ? 1 : -1,
        faceY: 0,
        tackleCd: 0,
        anchorX: 0,
        anchorY: 0,
        home: team === 0,
      });
    }
  }

  const particles = [];
  for (let i = 0; i < 160; i += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, color: '#fff', size: 3, kind: 0 });
  }

  const ball = {
    x: 0, y: 0, vx: 0, vy: 0,
    owner: null, ownerTime: 0, lastTouch: 0,
    passTarget: null, passT: 0,
    trail: [],
  };
  for (let i = 0; i < 12; i += 1) ball.trail.push({ x: 0, y: 0 });

  const state = {
    time: 0,
    clock: MATCH_SECONDS,
    scoreHome: 0,
    scoreAway: 0,
    phase: 'kickoff',
    phaseT: 0,
    players,
    ball,
    controlled: 3,
    charge: 0,
    particles,
    shake: 0,
    crowdHeat: 0,
    goalText: '',
    scorer: '',
    lastShooter: null,
    lastGoalTeam: 0,
    /** Earliest time the ball carrier may choose to pass (stops pass ping-pong). */
    passAt: 0,
    /** The defending keeper's read error on the shot in flight (pixels). */
    gkErr: 0,
    gkErrTeam: -1,
    scorers: [],
    result: '',
    kickoffTeam: 0,
    skillHome: 1,
    skillAway: 1,
  };

  function anchorFor(p) {
    const f = FORMATION[p.idx];
    const fx = p.team === 0 ? f.x : 1 - f.x;
    return { x: PITCH.x + fx * PITCH.width, y: PITCH.y + f.y * PITCH.height };
  }

  function placeFormation() {
    for (const p of players) {
      const a = anchorFor(p);
      p.x = a.x;
      p.y = a.y;
      p.vx = 0;
      p.vy = 0;
      p.anchorX = a.x;
      p.anchorY = a.y;
      p.faceX = p.team === 0 ? 1 : -1;
      p.faceY = 0;
      p.tackleCd = 0;
    }
  }

  function resetKickoff(team) {
    placeFormation();
    state.kickoffTeam = team;
    state.phase = 'kickoff';
    state.phaseT = 0;
    state.charge = 0;
    ball.x = PITCH.x + PITCH.width / 2;
    ball.y = PITCH.y + PITCH.height / 2;
    ball.vx = 0;
    ball.vy = 0;
    ball.owner = players[team === 0 ? 3 : 8];
    ball.ownerTime = 0;
    ball.lastTouch = team;
    ball.passTarget = null;
    ball.passT = 0;
    state.passAt = state.time + 1.0;
    for (const t of ball.trail) {
      t.x = ball.x;
      t.y = ball.y;
    }
    state.controlled = 3;
  }

  function reset() {
    state.time = 0;
    state.clock = MATCH_SECONDS;
    state.scoreHome = 0;
    state.scoreAway = 0;
    state.scorers = [];
    state.result = '';
    state.goalText = '';
    state.scorer = '';
    state.shake = 0;
    state.crowdHeat = 0;
    state.skillHome = 1;
    state.skillAway = 1;
    for (const pt of particles) pt.active = false;
    resetKickoff(0);
  }

  function setSkill(home, away) {
    state.skillHome = home;
    state.skillAway = away;
  }

  function freeParticle() {
    for (let i = 0; i < particles.length; i += 1) if (!particles[i].active) return particles[i];
    return null;
  }

  function burst(x, y, kind, count, colors, speed) {
    for (let i = 0; i < count; i += 1) {
      const pt = freeParticle();
      if (pt === null) return;
      const angle = random() * Math.PI * 2;
      const sp = speed * (0.4 + random() * 0.8);
      pt.active = true;
      pt.kind = kind;
      pt.x = x;
      pt.y = y;
      pt.vx = Math.cos(angle) * sp;
      pt.vy = Math.sin(angle) * sp - (kind === 1 ? 120 : 0);
      pt.maxLife = kind === 1 ? 1.6 + random() * 0.8 : 0.4 + random() * 0.3;
      pt.life = pt.maxLife;
      pt.color = colors[Math.floor(random() * colors.length)];
      pt.size = kind === 1 ? 3 + random() * 4 : 2 + random() * 2;
    }
  }

  function minute() {
    return 1 + Math.floor((state.time * 90) / MATCH_SECONDS);
  }

  function goalLineY() {
    return PITCH.y + PITCH.height / 2;
  }

  function inMouth(y) {
    const cy = goalLineY();
    return y > cy - GOAL.mouth / 2 && y < cy + GOAL.mouth / 2;
  }

  function goalAt(x, y) {
    if (x < PITCH.x && inMouth(y)) return 1;
    if (x > PITCH.x + PITCH.width && inMouth(y)) return 0;
    return -1;
  }

  function scoreGoal(team) {
    if (team === 0) state.scoreHome += 1;
    else state.scoreAway += 1;
    const shooter = state.lastShooter;
    const name = shooter && shooter.team === team ? shooter.name : (team === 0 ? TEAM.home.names[3] : TEAM.away.names[3]);
    state.lastGoalTeam = team;
    state.scorer = `${name} ${minute()}'`;
    state.scorers.push({ team, name, minute: minute() });
    state.gkErrTeam = -1;
    state.goalText = team === 0 ? 'GOAL! AZURE' : 'GOAL! CRIMSON';
    state.phase = 'goal';
    state.phaseT = 0;
    state.crowdHeat = 1;
    state.shake = 7;
    const gx = team === 0 ? PITCH.x + PITCH.width : PITCH.x;
    burst(gx, goalLineY(), 1, 90, ['#ffd166', '#2f7fe0', '#e5484d', '#f2f5f8', '#4fc3f7'], 260);
    ball.owner = null;
    ball.vx = 0;
    ball.vy = 0;
    return team === 0 ? EVENT_GOAL_HOME : EVENT_GOAL_AWAY;
  }

  function finishMatch() {
    state.phase = 'over';
    state.phaseT = 0;
    const h = state.scoreHome;
    const a = state.scoreAway;
    state.result = h > a ? `W ${h}–${a}` : h < a ? `L ${h}–${a}` : `D ${h}–${a}`;
    return EVENT_OVER | EVENT_WHISTLE;
  }

  function bestReceiver(from) {
    let best = null;
    let bestScore = -Infinity;
    const goalX = from.team === 0 ? PITCH.x + PITCH.width : PITCH.x;
    for (const p of players) {
      if (p.team !== from.team || p === from || p.role === 'gk') continue;
      const forward = from.team === 0 ? p.x - from.x : from.x - p.x;
      let nearestOpp = Infinity;
      for (const o of players) {
        if (o.team === from.team) continue;
        nearestOpp = Math.min(nearestOpp, dist(p.x, p.y, o.x, o.y));
      }
      const d = dist(from.x, from.y, p.x, p.y);
      const score = forward * 1.4 + Math.min(nearestOpp, 200) - d * 0.55;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best;
  }

  function passBall(from) {
    const target = bestReceiver(from);
    if (target === null) return 0;
    const px = target.x + target.vx * 0.25;
    const py = target.y + target.vy * 0.25;
    const d = Math.max(1, dist(from.x, from.y, px, py));
    ball.owner = null;
    ball.ownerTime = 0;
    ball.passTarget = target;
    ball.passT = PASS.receiveWindow;
    ball.vx = ((px - ball.x) / d) * PASS.speed;
    ball.vy = ((py - ball.y) / d) * PASS.speed;
    ball.lastTouch = from.team;
    return EVENT_PASS;
  }

  function shootBall(from, charge, aimX, aimY) {
    const goalX = from.team === 0 ? PITCH.x + PITCH.width : PITCH.x;
    const cy = goalLineY();
    const gk = players[from.team === 0 ? 5 : 0];
    // Aim at the corner furthest from the goalkeeper, with a little error when rushed.
    const farCorner = gk.y < cy ? cy + GOAL.mouth / 2 - 14 : cy - GOAL.mouth / 2 + 14;
    let tx = aimX !== null && aimX !== undefined ? aimX : goalX;
    let ty = aimY !== null && aimY !== undefined ? aimY : farCorner;
    if (aimX === null || aimX === undefined) {
      tx = goalX;
      ty = farCorner + (random() - 0.5) * 46 * (1 - charge * 0.6);
    }
    const d = Math.max(1, dist(ball.x, ball.y, tx, ty));
    const power = BALL.shotMin + (BALL.shotMax - BALL.shotMin) * charge;
    ball.owner = null;
    ball.ownerTime = 0;
    ball.passTarget = null;
    ball.vx = ((tx - ball.x) / d) * power;
    ball.vy = ((ty - ball.y) / d) * power;
    ball.lastTouch = from.team;
    state.lastShooter = from;
    // The defending keeper reads the shot with a little error.
    state.gkErr = (random() - 0.5) * 90;
    state.gkErrTeam = 1 - from.team;
    state.shake = Math.max(state.shake, 3 + charge * 3);
    burst(ball.x, ball.y, 0, 6, ['#d8e2ea', '#ffffff'], 120);
    return EVENT_KICK;
  }

  function movePlayer(p, tx, ty, speed, dt) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 2) {
      p.vx = 0;
      p.vy = 0;
      return;
    }
    const sp = Math.min(speed, d / Math.max(dt, 0.001));
    p.vx = (dx / d) * sp;
    p.vy = (dy / d) * sp;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.faceX = dx / d;
    p.faceY = dy / d;
  }

  function clampPitch(p) {
    p.x = clamp(p.x, PITCH.x + PLAYER.radius, PITCH.x + PITCH.width - PLAYER.radius);
    p.y = clamp(p.y, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);
  }

  function aiCarrier(p, dt) {
    const goalX = p.team === 0 ? PITCH.x + PITCH.width : PITCH.x;
    const gy = goalLineY();
    const dGoal = dist(p.x, p.y, goalX, gy);
    let nearestOpp = Infinity;
    for (const o of players) {
      if (o.team === p.team) continue;
      nearestOpp = Math.min(nearestOpp, dist(p.x, p.y, o.x, o.y));
    }
    // Shoot when close and roughly central.
    if (dGoal < SHOOT.range * (p.team === 0 ? state.skillHome : state.skillAway) && Math.abs(p.y - gy) < 190) {
      return { shoot: true, charge: 0.55 + random() * 0.3 };
    }
    // Pass when pressed, but only once the carrier has had a moment to think.
    if (nearestOpp < 42 && state.time >= state.passAt) return { pass: true };
    // Dribble at the goal with a little weave.
    const weave = Math.sin(state.time * 2.2 + p.idx * 1.7) * 46;
    const tx = goalX + (p.team === 0 ? -30 : 30);
    const ty = clamp(gy + weave, PITCH.y + 40, PITCH.y + PITCH.height - 40);
    return { tx, ty };
  }

  function aiMove(p, dt) {
    const b = ball;
    const skill = p.team === 0 ? state.skillHome : state.skillAway;
    const speed = (p.role === 'gk' ? PLAYER.gkSpeed : PLAYER.aiSpeed) * skill;
    if (p.role === 'gk') {
      const ownX = p.team === 0 ? PITCH.x + 24 : PITCH.x + PITCH.width - 24;
      const cy = goalLineY();
      // A fast ball heading for my goal gets a dive toward its line, read with
      // error; otherwise shade a little toward the ball from the middle. The dive
      // only starts once the ball is close: a keeper cannot be everywhere at once.
      const incoming = p.team === 0 ? b.vx < -320 : b.vx > 320;
      const nearGoal = p.team === 0 ? b.x < PITCH.x + 170 : b.x > PITCH.x + PITCH.width - 170;
      if (b.owner === null && incoming && nearGoal && inMouth(b.y)) {
        const t = clamp((ownX - b.x) / (b.vx || 1), 0, 0.6);
        const err = state.gkErrTeam === p.team ? state.gkErr : 0;
        movePlayer(p, ownX, clamp(b.y + b.vy * t + err, cy - GOAL.mouth / 2 - 6, cy + GOAL.mouth / 2 + 6), 300, dt);
      } else {
        movePlayer(p, ownX, clamp(cy + (b.y - cy) * 0.3, cy - GOAL.mouth / 2 + 6, cy + GOAL.mouth / 2 - 6), 250, dt);
      }
      return;
    }
    const hasBall = b.owner !== null && b.owner.team === p.team;
    const oppHasBall = b.owner !== null && b.owner.team !== p.team;
    if (b.owner === p) return; // the carrier is driven by its controller
    if (oppHasBall) {
      // Nearest outfield player presses the carrier; the rest fall back.
      let presser = null;
      let best = Infinity;
      for (const q of players) {
        if (q.team !== p.team || q.role === 'gk' || q === b.owner) continue;
        const d = dist(q.x, q.y, b.owner.x, b.owner.y);
        if (d < best) {
          best = d;
          presser = q;
        }
      }
      if (presser === p) {
        movePlayer(p, b.owner.x, b.owner.y, speed * 0.98, dt);
        return;
      }
    }
    if (b.owner === null) {
      // Loose ball: nearest outfield player goes for it.
      let chaser = null;
      let best = Infinity;
      for (const q of players) {
        if (q.team !== p.team || q.role === 'gk') continue;
        const d = dist(q.x, q.y, b.x, b.y);
        if (d < best) {
          best = d;
          chaser = q;
        }
      }
      if (chaser === p) {
        movePlayer(p, b.x, b.y, speed * 1.05, dt);
        return;
      }
    }
    // Hold shape: anchor shifted toward the ball, plus a forward run when we attack.
    const shift = clamp((b.x - (PITCH.x + PITCH.width / 2)) * 0.16, -110, 110);
    let ax = p.anchorX + shift;
    let ay = p.anchorY + (b.y - (PITCH.y + PITCH.height / 2)) * 0.1;
    if (hasBall && p.role === 'fw') {
      ax += p.team === 0 ? 70 : -70;
      ay = clamp(ay, PITCH.y + 60, PITCH.y + PITCH.height - 60);
    }
    movePlayer(p, clamp(ax, PITCH.x + 20, PITCH.x + PITCH.width - 20), clamp(ay, PITCH.y + 20, PITCH.y + PITCH.height - 20), speed * 0.85, dt);
  }

  function updateControlled() {
    if (ball.owner !== null && ball.owner.team === 0) {
      state.controlled = players.indexOf(ball.owner);
      return;
    }
    if (ball.passTarget !== null && ball.passTarget.team === 0) {
      state.controlled = players.indexOf(ball.passTarget);
      return;
    }
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < 5; i += 1) {
      const p = players[i];
      if (p.role === 'gk') continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    state.controlled = best === null ? 3 : best;
  }

  function takeBall(p) {
    ball.owner = p;
    ball.ownerTime = 0;
    ball.passTarget = null;
    ball.vx = 0;
    ball.vy = 0;
    ball.lastTouch = p.team;
    state.gkErrTeam = -1;
    // The new carrier holds the ball a moment before choosing a pass.
    state.passAt = state.time + 0.9 + random() * 1.2;
  }

  function stepBall(dt) {
    if (ball.owner !== null) {
      const o = ball.owner;
      ball.x = o.x + o.faceX * (PLAYER.radius + BALL.radius + 2);
      ball.y = o.y + o.faceY * (PLAYER.radius + BALL.radius + 2);
      ball.vx = 0;
      ball.vy = 0;
      ball.ownerTime += dt;
      // The goalkeeper distributes after a short hold.
      if (o.role === 'gk' && ball.ownerTime > GK_HOLD) passBall(o);
      return 0;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const damp = Math.exp(-BALL.friction * dt);
    ball.vx *= damp;
    ball.vy *= damp;
    if (Math.abs(ball.vx) < 4) ball.vx = 0;
    if (Math.abs(ball.vy) < 4) ball.vy = 0;

    // Goal or bounce off the goal lines.
    const g = goalAt(ball.x, ball.y);
    if (g >= 0) return scoreGoal(g);
    if (ball.x - BALL.radius < PITCH.x) {
      ball.x = PITCH.x + BALL.radius;
      ball.vx = Math.abs(ball.vx) * BALL.wallBounce;
    } else if (ball.x + BALL.radius > PITCH.x + PITCH.width) {
      ball.x = PITCH.x + PITCH.width - BALL.radius;
      ball.vx = -Math.abs(ball.vx) * BALL.wallBounce;
    }
    if (ball.y - BALL.radius < PITCH.y) {
      ball.y = PITCH.y + BALL.radius;
      ball.vy = Math.abs(ball.vy) * BALL.wallBounce;
    } else if (ball.y + BALL.radius > PITCH.y + PITCH.height) {
      ball.y = PITCH.y + PITCH.height - BALL.radius;
      ball.vy = -Math.abs(ball.vy) * BALL.wallBounce;
    }

    if (ball.passT > 0) ball.passT -= dt;
    else ball.passTarget = null;

    // Who collects it?
    const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    for (const p of players) {
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d > PLAYER.radius + BALL.radius + 4) continue;
      const isTarget = ball.passTarget === p;
      if (p.role === 'gk') {
        if (speed > 650) {
          // A rocket at the keeper is parried hard upfield, not dropped at his feet.
          const away = p.team === 0 ? 1 : -1;
          const side = ball.y < goalLineY() ? -1 : 1;
          ball.vx = away * (520 + random() * 120);
          ball.vy = side * (220 + random() * 180);
          ball.lastTouch = p.team;
          state.gkErrTeam = -1;
          state.shake = Math.max(state.shake, 3);
          burst(ball.x, ball.y, 0, 5, ['#d8e2ea'], 100);
          return EVENT_SAVE;
        }
        // Anything slower is caught: the keeper holds it, then distributes.
        takeBall(p);
        return 0;
      }
      if (isTarget || speed < BALL.collectSpeed) {
        takeBall(p);
        return 0;
      }
    }
    return 0;
  }

  function stepTackles() {
    if (ball.owner === null) return 0;
    const carrier = ball.owner;
    let events = 0;
    for (const p of players) {
      if (p.team === carrier.team || p.tackleCd > 0) continue;
      if (dist(p.x, p.y, ball.x, ball.y) > PLAYER.tackleRange) continue;
      p.tackleCd = PLAYER.tackleCooldown;
      const angle = Math.atan2(ball.y - p.y, ball.x - p.x) + (random() - 0.5) * 1.2;
      ball.owner = null;
      ball.ownerTime = 0;
      ball.vx = Math.cos(angle) * 300;
      ball.vy = Math.sin(angle) * 300;
      ball.lastTouch = p.team;
      burst(ball.x, ball.y, 0, 4, ['#d8e2ea'], 90);
      events |= EVENT_TACKLE;
      break;
    }
    return events;
  }

  function stepParticles(dt) {
    for (const pt of particles) {
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.kind === 1) {
        pt.vy += 260 * dt;
        pt.vx *= 0.99;
        pt.x += Math.sin(state.time * 9 + pt.size * 7) * 22 * dt;
      }
    }
    // Trail follows the ball.
    const tr = ball.trail;
    for (let i = tr.length - 1; i > 0; i -= 1) {
      tr[i].x = tr[i - 1].x;
      tr[i].y = tr[i - 1].y;
    }
    tr[0].x = ball.x;
    tr[0].y = ball.y;
  }

  function separatePlayers() {
    for (let i = 0; i < players.length; i += 1) {
      for (let j = i + 1; j < players.length; j += 1) {
        const a = players[i];
        const b = players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        const min = PLAYER.radius * 2 - 2;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
  }

  /**
   * One fixed step. `control` drives the home side's controlled player:
   * { x, y } a -1..1 move vector, shootHeld, shootRelease, pass, sprint,
   * and aimX/aimY for a mouse shot. Every other player is AI. Returns events.
   */
  function step(dt, control) {
    let events = 0;
    state.time += dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 14);
    if (state.crowdHeat > 0) state.crowdHeat = Math.max(0, state.crowdHeat - dt * 0.25);
    for (const p of players) if (p.tackleCd > 0) p.tackleCd -= dt;

    if (state.phase === 'over') {
      stepParticles(dt);
      return 0;
    }
    if (state.phase === 'kickoff') {
      state.phaseT += dt;
      stepParticles(dt);
      if (state.phaseT >= KICKOFF_HOLD) {
        state.phase = 'play';
        state.phaseT = 0;
        events |= EVENT_WHISTLE;
      }
      return events;
    }
    if (state.phase === 'goal') {
      state.phaseT += dt;
      stepParticles(dt);
      // The conceding team kicks off.
      if (state.phaseT >= GOAL_HOLD) resetKickoff(1 - state.lastGoalTeam);
      return events;
    }

    // Play.
    state.clock -= dt;
    if (state.clock <= 0) {
      state.clock = 0;
      stepParticles(dt);
      return finishMatch();
    }

    updateControlled();
    const me = players[state.controlled];

    // The controlled player's movement.
    if (ball.owner === me) {
      const sp = (control.sprint ? PLAYER.sprint : PLAYER.speed) * PLAYER.dribbleFactor;
      me.x += control.x * sp * dt;
      me.y += control.y * sp * dt;
      if (control.x !== 0 || control.y !== 0) {
        const len = Math.sqrt(control.x * control.x + control.y * control.y);
        me.faceX = control.x / len;
        me.faceY = control.y / len;
      }
    } else if (ball.owner === null || ball.owner.team !== 0) {
      const sp = control.sprint ? PLAYER.sprint : PLAYER.speed;
      me.x += control.x * sp * dt;
      me.y += control.y * sp * dt;
      if (control.x !== 0 || control.y !== 0) {
        const len = Math.sqrt(control.x * control.x + control.y * control.y);
        me.faceX = control.x / len;
        me.faceY = control.y / len;
      }
    }
    clampPitch(me);

    // The controlled player's actions.
    if (ball.owner === me) {
      if (control.shootHeld) state.charge = Math.min(1, state.charge + dt / SHOOT.chargeTime);
      else if (!control.shootRelease) state.charge = 0;
      if (control.shootRelease) {
        events |= shootBall(me, Math.max(state.charge, 0.25), control.aimX ?? null, control.aimY ?? null);
        state.charge = 0;
      } else if (control.pass) {
        events |= passBall(me);
      }
    } else {
      state.charge = 0;
    }

    // Everyone else: AI. The away carrier thinks for itself.
    for (const p of players) {
      if (p === me) continue;
      if (ball.owner === p) {
        const plan = aiCarrier(p, dt);
        if (plan.shoot) {
          events |= shootBall(p, plan.charge ?? 0.6, null, null);
        } else if (plan.pass) {
          events |= passBall(p);
        } else {
          const sp = PLAYER.aiSpeed * 1.02 * (p.team === 0 ? state.skillHome : state.skillAway);
          movePlayer(p, plan.tx, plan.ty, sp, dt);
          clampPitch(p);
        }
      } else {
        aiMove(p, dt);
        clampPitch(p);
      }
    }

    separatePlayers();
    events |= stepTackles();
    events |= stepBall(dt);
    stepParticles(dt);
    return events;
  }

  reset();
  return { state, reset, resetKickoff, step, setSkill };
}
