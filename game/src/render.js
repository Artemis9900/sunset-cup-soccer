// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the
// backdrop colour. A stadium surrounds the pitch: stands with a waving crowd, ad
// boards, floodlights and a sunset glow; the pitch has mowed stripes, full
// markings and netted goals; the players are numbered kits with shadows, the ball
// leaves a trail. Cosmetic motion (crowd wave, marker bounce) reads state.time,
// so a staged screenshot is the same frame every time.
import { BALL, FIELD, FONT, GOAL, PALETTE, PITCH, PLAYER, TEAM } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, line: 32 };
const CROWD_COLORS = [PALETTE.crowdA, PALETTE.crowdB, PALETTE.crowdC, PALETTE.crowdD, PALETTE.crowdE];
const BOARD_TOP = ['MAKE.FUN  ★  SUNSET CUP  ★  NEON STRIKERS  ★  AZURE FC  ★  CRIMSON ROVERS'];
const BOARD_BOTTOM = ['SOLANA  •  USDC  •  MAKE.FUN  •  SUNSET CUP  •  PLAY IT LOUD'];

function mulberry(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  let ballAngle = 0;

  // The crowd is fixed at boot from a seeded generator: same dots every visit.
  const crowd = [];
  {
    const rnd = mulberry(99);
    const bands = [
      { x0: 6, y0: 6, x1: 1274, y1: 78 },
      { x0: 6, y0: 644, x1: 1274, y1: 714 },
      { x0: 4, y0: 96, x1: 60, y1: 624 },
      { x0: 1220, y0: 96, x1: 1276, y1: 624 },
    ];
    for (const b of bands) {
      const count = Math.floor(((b.x1 - b.x0) * (b.y1 - b.y0)) / 260);
      for (let i = 0; i < count; i += 1) {
        crowd.push({
          x: b.x0 + rnd() * (b.x1 - b.x0),
          y: b.y0 + rnd() * (b.y1 - b.y0),
          color: CROWD_COLORS[Math.floor(rnd() * CROWD_COLORS.length)],
          phase: rnd() * Math.PI * 2,
          amp: 1 + rnd() * 2,
        });
      }
    }
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function goalCenterY() {
    return PITCH.y + PITCH.height / 2;
  }

  function drawStands(state) {
    context.fillStyle = PALETTE.stand;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Sunset glow behind the top stand.
    const glow = context.createRadialGradient(FIELD.width / 2, -40, 10, FIELD.width / 2, -40, 420);
    glow.addColorStop(0, 'rgba(255,166,77,0.5)');
    glow.addColorStop(0.5, 'rgba(255,120,90,0.18)');
    glow.addColorStop(1, 'rgba(255,120,90,0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, FIELD.width, 300);
    // Floodlight glows in the corners.
    for (const [fx, fy] of [[40, 30], [1240, 30], [40, 690], [1240, 690]]) {
      const g = context.createRadialGradient(fx, fy, 4, fx, fy, 130);
      g.addColorStop(0, 'rgba(255,244,200,0.28)');
      g.addColorStop(1, 'rgba(255,244,200,0)');
      context.fillStyle = g;
      context.fillRect(fx - 130, fy - 130, 260, 260);
    }
    // The crowd waves; goals make it jump.
    const wave = 1 + state.crowdHeat * 3.5;
    for (let i = 0; i < crowd.length; i += 1) {
      const dot = crowd[i];
      const yo = Math.sin(state.time * 2.2 + dot.phase) * dot.amp * wave;
      context.fillStyle = dot.color;
      context.fillRect(dot.x, dot.y + yo, 3, 3);
    }
    // Ad boards between the stands and the pitch.
    context.fillStyle = PALETTE.board;
    context.fillRect(PITCH.x, 82, PITCH.width, 10);
    context.fillRect(PITCH.x, PITCH.y + PITCH.height, PITCH.width, 10);
    context.fillRect(60, PITCH.y, 10, PITCH.height);
    context.fillRect(PITCH.x + PITCH.width, PITCH.y, 10, PITCH.height);
    text(BOARD_TOP[0], FIELD.width / 2, 90, 8, PALETTE.boardText, 'center');
    text(BOARD_BOTTOM[0], FIELD.width / 2, PITCH.y + PITCH.height + 8, 8, PALETTE.boardText2, 'center');
  }

  function drawPitch() {
    // Mowed stripes.
    const stripes = 10;
    for (let i = 0; i < stripes; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.pitchA : PALETTE.pitchB;
      context.fillRect(PITCH.x + (i * PITCH.width) / stripes, PITCH.y, PITCH.width / stripes, PITCH.height);
    }
    // Markings.
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    context.beginPath();
    context.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    context.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    context.stroke();
    context.beginPath();
    context.arc(PITCH.x + PITCH.width / 2, goalCenterY(), 80, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc(PITCH.x + PITCH.width / 2, goalCenterY(), 4, 0, Math.PI * 2);
    context.fill();
    // Penalty and goal boxes, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? 1 : -1;
      context.strokeRect(Math.min(x0, x0 + dir * 150), goalCenterY() - 150, 150, 300);
      context.strokeRect(Math.min(x0, x0 + dir * 62), goalCenterY() - 95, 62, 190);
      context.beginPath();
      context.arc(x0 + dir * 105, goalCenterY(), 4, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.arc(x0 + dir * 105, goalCenterY(), 92, side === 0 ? -Math.PI / 3 : Math.PI - Math.PI / 3, side === 0 ? Math.PI / 3 : Math.PI + Math.PI / 3);
      context.stroke();
    }
    // Corner arcs.
    for (const [cx, cy, a0, a1] of [
      [PITCH.x, PITCH.y, 0, Math.PI / 2],
      [PITCH.x + PITCH.width, PITCH.y, Math.PI / 2, Math.PI],
      [PITCH.x + PITCH.width, PITCH.y + PITCH.height, Math.PI, (Math.PI * 3) / 2],
      [PITCH.x, PITCH.y + PITCH.height, (Math.PI * 3) / 2, Math.PI * 2],
    ]) {
      context.beginPath();
      context.arc(cx, cy, 12, a0, a1);
      context.stroke();
    }
    // Goals with nets, outside the pitch lines.
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x - GOAL.depth : PITCH.x + PITCH.width;
      const gy = goalCenterY() - GOAL.mouth / 2;
      context.fillStyle = 'rgba(255,255,255,0.10)';
      context.fillRect(gx, gy, GOAL.depth, GOAL.mouth);
      context.strokeStyle = 'rgba(255,255,255,0.65)';
      context.lineWidth = 1;
      for (let i = 1; i < 4; i += 1) {
        context.beginPath();
        context.moveTo(gx + (i * GOAL.depth) / 4, gy);
        context.lineTo(gx + (i * GOAL.depth) / 4, gy + GOAL.mouth);
        context.stroke();
      }
      for (let i = 1; i < 6; i += 1) {
        context.beginPath();
        context.moveTo(gx, gy + (i * GOAL.mouth) / 6);
        context.lineTo(gx + GOAL.depth, gy + (i * GOAL.mouth) / 6);
        context.stroke();
      }
      context.strokeStyle = '#ffffff';
      context.lineWidth = 4;
      context.strokeRect(gx, gy, GOAL.depth, GOAL.mouth);
    }
  }

  function drawShadow(x, y, r) {
    context.fillStyle = 'rgba(0,0,0,0.28)';
    context.beginPath();
    context.ellipse(x + 3, y + r * 0.75, r, r * 0.45, 0, 0, Math.PI * 2);
    context.fill();
  }

  function kitColor(p) {
    if (p.role === 'gk') return p.team === 0 ? '#ffd166' : '#f2f5f8';
    const kit = p.team === 0 ? TEAM.home : TEAM.away;
    return kit.shirt;
  }

  function kitDark(p) {
    if (p.role === 'gk') return p.team === 0 ? '#c9930a' : '#9aa5b1';
    const kit = p.team === 0 ? TEAM.home : TEAM.away;
    return kit.shirtDark;
  }

  function drawPlayers(state, controlled) {
    const list = state.players;
    for (let i = 0; i < list.length; i += 1) {
      const p = list[i];
      const bob = Math.sin(state.time * 2 + i * 1.3) * 1.2;
      drawShadow(p.x, p.y, PLAYER.radius);
      context.fillStyle = kitColor(p);
      context.beginPath();
      context.arc(p.x, p.y + bob * 0.3, PLAYER.radius, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = kitDark(p);
      context.lineWidth = 2.5;
      context.beginPath();
      context.arc(p.x, p.y + bob * 0.3, PLAYER.radius, 0, Math.PI * 2);
      context.stroke();
      // Facing tick.
      context.strokeStyle = 'rgba(255,255,255,0.75)';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(p.x, p.y + bob * 0.3);
      context.lineTo(p.x + p.faceX * (PLAYER.radius + 4), p.y + bob * 0.3 + p.faceY * (PLAYER.radius + 4));
      context.stroke();
      text(String(p.num), p.x, p.y + bob * 0.3 + 4, 11, '#ffffff', 'center', '700');
      if (i === controlled) {
        const pulse = 2.5 + Math.sin(state.time * 5) * 1;
        context.strokeStyle = PALETTE.gold;
        context.lineWidth = pulse;
        context.beginPath();
        context.arc(p.x, p.y + bob * 0.3, PLAYER.radius + 5, 0, Math.PI * 2);
        context.stroke();
        // Marker triangle above the controlled player.
        const ty = p.y - PLAYER.radius - 12 + Math.sin(state.time * 5) * 2;
        context.fillStyle = PALETTE.gold;
        context.beginPath();
        context.moveTo(p.x, ty + 8);
        context.lineTo(p.x - 6, ty);
        context.lineTo(p.x + 6, ty);
        context.closePath();
        context.fill();
      }
    }
  }

  function drawBall(state) {
    const b = state.ball;
    const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
    if (speed > 30) ballAngle += (speed * 0.016) / BALL.radius;
    // Trail.
    for (let i = b.trail.length - 1; i >= 1; i -= 1) {
      const t = b.trail[i];
      const alpha = 0.16 * (1 - i / b.trail.length);
      context.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
      context.beginPath();
      context.arc(t.x, t.y, BALL.radius * (1 - i / (b.trail.length * 1.4)), 0, Math.PI * 2);
      context.fill();
    }
    drawShadow(b.x, b.y, BALL.radius);
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(b.x, b.y, BALL.radius, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#94a3b8';
    context.lineWidth = 1;
    context.beginPath();
    context.arc(b.x, b.y, BALL.radius, 0, Math.PI * 2);
    context.stroke();
    // Pentagon spots, rolling with the ball.
    context.fillStyle = '#1e293b';
    for (let i = 0; i < 5; i += 1) {
      const a = ballAngle + (i * Math.PI * 2) / 5;
      context.beginPath();
      context.arc(b.x + Math.cos(a) * 4.6, b.y + Math.sin(a) * 4.6, 1.8, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawParticles(state) {
    for (const pt of state.particles) {
      if (!pt.active) continue;
      const alpha = Math.max(0, pt.life / pt.maxLife);
      context.globalAlpha = alpha;
      context.fillStyle = pt.color;
      if (pt.kind === 1) context.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size * 0.6);
      else {
        context.beginPath();
        context.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        context.fill();
      }
    }
    context.globalAlpha = 1;
  }

  function clockText(clock) {
    const total = Math.max(0, Math.ceil(clock));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function drawHud(state) {
    const cx = FIELD.width / 2;
    roundRect(cx - 250, 8, 500, 58, 12);
    context.fillStyle = 'rgba(13,16,32,0.88)';
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1.5;
    context.stroke();
    text('AZURE', cx - 158, 32, 22, TEAM.home.shirt, 'center', '800');
    text(String(state.scoreHome), cx - 62, 34, 30, '#ffffff', 'center', '800');
    text(':', cx, 34, 30, PALETTE.muted, 'center', '800');
    text(String(state.scoreAway), cx + 62, 34, 30, '#ffffff', 'center', '800');
    text('CRIMSON', cx + 158, 32, 22, TEAM.away.shirt, 'center', '800');
    text(clockText(state.clock), cx, 58, 15, PALETTE.gold, 'center', '700');
    // Charge bar above the controlled player while shooting.
    if (state.charge > 0) {
      const p = state.players[state.controlled];
      const w = 46;
      const x = p.x - w / 2;
      const y = p.y - PLAYER.radius - 26;
      context.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(x - 1, y - 1, w + 2, 8, 3);
      context.fill();
      context.fillStyle = PALETTE.gold;
      roundRect(x, y, w * state.charge, 6, 3);
      context.fill();
    }
    // Goal banner.
    if (state.phase === 'goal') {
      const pop = Math.min(1, state.phaseT * 4);
      const size = 76 * (0.7 + 0.3 * pop);
      context.fillStyle = 'rgba(13,16,32,0.55)';
      context.fillRect(0, FIELD.height / 2 - 92, FIELD.width, 150);
      text(state.goalText, cx, FIELD.height / 2 - 6, size, PALETTE.gold, 'center', '900');
      text(`${state.scorer}  •  ${state.scoreHome} – ${state.scoreAway}`, cx, FIELD.height / 2 + 38, 22, '#ffffff', 'center', '700');
    }
  }

  function drawHints(alpha) {
    if (alpha <= 0.01) return;
    context.globalAlpha = alpha;
    text('WASD / Arrows — move     SPACE — shoot (hold to charge)     X — pass     SHIFT — sprint     Click — shoot there     P — pause     M — mute',
      FIELD.width / 2, FIELD.height - 12, 14, PALETTE.muted, 'center');
    context.globalAlpha = 1;
  }

  function drawPanel(title, lines, prompt, accent) {
    const height = 150 + lines.length * PANEL.line + 64;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, PANEL.width, height, 16);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1.5;
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 74, 46, accent || PALETTE.text, 'center', '900');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + 128 + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 34, 22, PALETTE.gold, 'center', '700');
  }

  /** Paint one frame: the stadium, the pitch, the players, the HUD or a panel. */
  function draw(state, screen, info) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const shx = state.shake > 0 ? Math.sin(state.time * 47) * state.shake : 0;
    const shy = state.shake > 0 ? Math.cos(state.time * 39) * state.shake : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shx * view.scale, view.y + shy * view.scale);
    drawStands(state);
    drawPitch();
    drawPlayers(state, screen === SCREEN_PLAY || screen === SCREEN_PAUSED ? state.controlled : -1);
    drawBall(state);
    drawParticles(state);
    if (screen === SCREEN_TITLE) {
      drawPanel('SUNSET CUP', [
        'Azure FC vs Crimson Rovers — five-a-side arcade football.',
        'Two minutes on the clock. Most goals when the whistle blows wins.',
        'Move with WASD or arrows. SPACE shoots, X passes, SHIFT sprints.',
        info.best ? `Best result: ${info.best}` : 'No result yet — make this your first win.',
      ], 'Press Space or click to start', PALETTE.gold);
      return;
    }
    drawHud(state);
    if (info.hint > 0.01) drawHints(info.hint);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The match will wait for you.', info.muted ? 'Sound is off (M to turn it on).' : 'Sound is on (M to mute).'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const h = state.scoreHome;
      const a = state.scoreAway;
      const word = h > a ? 'YOU WIN!' : h < a ? 'DEFEAT' : 'DRAW';
      const accent = h > a ? PALETTE.gold : h < a ? TEAM.away.shirt : PALETTE.text;
      const lines = [`Azure FC  ${h} – ${a}  Crimson Rovers`];
      for (const g of state.scorers.slice(0, 4)) {
        lines.push(`${g.team === 0 ? 'AZU' : 'CRI'}  ${g.name}  ${g.minute}'`);
      }
      if (state.scorers.length === 0) lines.push('No goals — a goalless sunset.');
      if (info.best) lines.push(`Best result: ${info.best}`);
      drawPanel(word, lines, 'Press Space or click to play again', accent);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
