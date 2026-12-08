// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, with the home side
// driven by a simple autopilot (chase the ball, dribble at the goal, shoot in
// range, pass when pressed), so the frame is what a real match looks like and the
// same seed always gives the same frame.
import { FIELD, GOAL, PITCH, SHOOT, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_TIME = 1.5;
const PLAY_SECONDS = 26;
const END_LIMIT_SECONDS = 600;
const GOAL_LIMIT_SECONDS = 150;

let holdTime = 0;

function dist(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * The home side's controlled player, driven as a hurried but competent player:
 * chase a loose ball, dribble at the goal, shoot in range, pass when pressed.
 * Returns the same control shape the keyboard produces.
 */
function autopilot(state) {
  const me = state.players[state.controlled];
  const ball = state.ball;
  const goalX = PITCH.x + PITCH.width;
  const goalY = PITCH.y + PITCH.height / 2;
  const control = { x: 0, y: 0, shootHeld: false, shootRelease: false, pass: false, sprint: false, aimX: null, aimY: null };

  if (ball.owner === me) {
    const dGoal = dist(me.x, me.y, goalX, goalY);
    if (dGoal < 300 && Math.abs(me.y - goalY) < 160) {
      // Charge, then release.
      holdTime += STEP;
      if (holdTime > 0.45) {
        control.shootRelease = true;
        holdTime = 0;
      } else {
        control.shootHeld = true;
      }
      return control;
    }
    holdTime = 0;
    // Pressed? Pass, but only once the carrier has had a moment to think.
    let nearestOpp = Infinity;
    for (const o of state.players) {
      if (o.team === 0) continue;
      nearestOpp = Math.min(nearestOpp, dist(me.x, me.y, o.x, o.y));
    }
    if (nearestOpp < 55 && state.time >= state.passAt) {
      control.pass = true;
      return control;
    }
    // Dribble at the goal with a little weave.
    const weave = Math.sin(state.time * 2.2 + me.idx) * 40;
    const tx = goalX - 30;
    const ty = goalY + weave;
    const d = Math.max(1, dist(me.x, me.y, tx, ty));
    control.x = (tx - me.x) / d;
    control.y = (ty - me.y) / d;
    control.sprint = dGoal > 200;
    return control;
  }

  // No ball: chase it (or hold shape when a teammate has it).
  holdTime = 0;
  if (ball.owner !== null && ball.owner.team === 0) {
    const tx = me.anchorX + 40;
    const ty = me.anchorY;
    const d = Math.max(1, dist(me.x, me.y, tx, ty));
    if (d > 12) {
      control.x = (tx - me.x) / d;
      control.y = (ty - me.y) / d;
    }
    return control;
  }
  const d = Math.max(1, dist(me.x, me.y, ball.x, ball.y));
  control.x = (ball.x - me.x) / d;
  control.y = (ball.y - me.y) / d;
  control.sprint = d > 160;
  return control;
}

function simulate(state, world, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    world.step(STEP, autopilot(state));
    if (state.phase === 'over') break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the
 * best result to show.
 */
export function stageShot(name, world) {
  const state = world.state;
  holdTime = 0;
  world.reset();
  if (name === 'goal') {
    world.setSkill(1.1, 0.85);
    const limit = Math.floor(GOAL_LIMIT_SECONDS / STEP);
    for (let i = 0; i < limit; i += 1) {
      world.step(STEP, autopilot(state));
      if (state.phase === 'goal' && state.lastGoalTeam === 0) break;
      if (state.phase === 'over') break;
    }
    if (state.phase === 'goal' && state.lastGoalTeam === 0) {
      // Let the celebration run to its middle.
      for (let i = 0; i < Math.floor(1.2 / STEP); i += 1) world.step(STEP, autopilot(state));
      return { screen: SCREEN_PLAY, best: 'W 3–1' };
    }
    // No home goal came: fall back to a lively mid-match frame.
    world.reset();
    simulate(state, world, PLAY_SECONDS);
    return { screen: SCREEN_PLAY, best: 'W 3–1' };
  }
  if (name === 'play') {
    simulate(state, world, PLAY_SECONDS);
    return { screen: state.phase === 'over' ? SCREEN_OVER : SCREEN_PLAY, best: 'W 3–1' };
  }
  if (name === 'end') {
    world.setSkill(1.05, 0.9);
    const limit = Math.floor(END_LIMIT_SECONDS / STEP);
    for (let i = 0; i < limit; i += 1) {
      world.step(STEP, autopilot(state));
      if (state.phase === 'over') break;
    }
    return { screen: SCREEN_OVER, best: state.result || 'D 1–1' };
  }
  // Start: the kickoff line-up under the title panel.
  state.time = START_TIME;
  return { screen: SCREEN_TITLE, best: 'W 3–1' };
}
