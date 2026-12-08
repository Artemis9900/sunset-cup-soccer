// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot.
import { BEST_KEY, FIELD, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_GOAL_AWAY, EVENT_GOAL_HOME, EVENT_KICK, EVENT_OVER, EVENT_SAVE, EVENT_TACKLE, EVENT_WHISTLE } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PASS, ACTION_PAUSE, createInput } from './input.js';
import { createSound } from './sound.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sound = createSound();

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) || '';
  } catch {
    return '';
  }
}

function bestDiff(text) {
  const m = /^([WDL]) (\d+)–(\d+)$/.exec(text || '');
  if (m === null) return -Infinity;
  const sign = m[1] === 'W' ? 1 : m[1] === 'L' ? -1 : 0;
  return sign * 100 + (Number(m[2]) - Number(m[3]));
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, { best: scene.best, charge: 0, muted: sound.isMuted(), hint: 0 });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    sound.unlock();
    sound.blip();
    world.reset();
    input.clearShoot();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Azure versus Crimson, two minutes on the clock.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (bestDiff(world.state.result) > bestDiff(best)) {
      best = world.state.result;
      saveBest(best);
    }
    const h = world.state.scoreHome;
    const a = world.state.scoreAway;
    announce(`Full time. Azure ${h}, Crimson ${a}. ${h > a ? 'Azure win.' : h < a ? 'Crimson win.' : 'Draw.'}`);
  }

  /** Convert a click's viewport position to logical field coordinates. */
  function toField(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const ox = (rect.width - FIELD.width * scale) / 2;
    const oy = (rect.height - FIELD.height * scale) / 2;
    return { x: (clientX - rect.left - ox) / scale, y: (clientY - rect.top - oy) / scale };
  }

  function handleActions(actions) {
    if (actions & ACTION_MUTE) {
      const muted = sound.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) return;
    const move = input.move();
    const click = input.takeClick();
    const control = {
      x: move.x,
      y: move.y,
      shootHeld: input.shootHeld(),
      shootRelease: input.takeShootRelease(),
      pass: false,
      sprint: input.sprint(),
      aimX: null,
      aimY: null,
    };
    if (actions & ACTION_PASS) control.pass = true;
    if (click !== null && world.state.ball.owner === world.state.players[world.state.controlled]) {
      const point = toField(click.clientX, click.clientY);
      control.shootRelease = true;
      control.aimX = point.x;
      control.aimY = point.y;
    }
    const events = world.step(STEP, control);
    if (events & EVENT_KICK) sound.kick(0.6);
    if (events & EVENT_TACKLE) sound.kick(0.25);
    if (events & EVENT_SAVE) sound.save();
    if (events & (EVENT_GOAL_HOME | EVENT_GOAL_AWAY)) {
      sound.whistle('goal');
      sound.cheer();
      announce(`${world.state.goalText} ${world.state.scorer}. ${world.state.scoreHome} – ${world.state.scoreAway}.`);
    } else if (events & EVENT_WHISTLE) sound.whistle('short');
    if (events & EVENT_OVER) {
      sound.whistle('long');
      endGame();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    // The frame's one-shot presses are taken once and shared: handleActions reads
    // them for menus, and only the first simulated step reads them for a pass.
    const actions = input.takeActions();
    handleActions(actions);
    let firstStep = true;
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(firstStep ? actions : 0);
        firstStep = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const t = world.state.time;
    const hint = screen === SCREEN_PLAY ? (t < 6 ? 1 : t < 8 ? (8 - t) / 2 : 0) : 0;
    renderer.draw(world.state, screen, { best, charge: world.state.charge, muted: sound.isMuted(), hint });
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sunset Cup. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
