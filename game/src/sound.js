// All sound is synthesised with WebAudio: no audio files are shipped. The context
// is created on the first user gesture (browsers block audio before one), every
// call is guarded, and M toggles mute, remembered between visits.
import { MUTE_KEY } from './config.js';

export function createSound() {
  let context = null;
  let master = null;
  let noiseBuffer = null;
  let muted = false;
  try {
    muted = window.localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    muted = false;
  }

  function ensure() {
    if (context !== null) {
      if (context.state === 'suspended') context.resume().catch(() => {});
      return true;
    }
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return false;
      context = new Ctor();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(context.destination);
      noiseBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      return true;
    } catch {
      return false;
    }
  }

  function tone(type, from, to, duration, gainValue, when) {
    const t0 = context.currentTime + (when || 0);
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + duration);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(gainValue, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  function noise(duration, filterFreq, gainValue, when) {
    const t0 = context.currentTime + (when || 0);
    const source = context.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.8;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(gainValue, t0 + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t0);
    source.stop(t0 + duration + 0.05);
  }

  return {
    /** Call from a user gesture so the context is allowed to start. */
    unlock() {
      ensure();
    },
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      try {
        window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
      } catch {
        // Storage can be off: the mute then lasts this visit only.
      }
      if (master !== null) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    kick(power) {
      if (!ensure() || muted) return;
      try {
        tone('sine', 150, 55, 0.1, 0.25 + 0.45 * power);
        noise(0.06, 900, 0.2 + 0.3 * power);
      } catch {
        // Sound is decoration: never let it break the game.
      }
    },
    whistle(kind) {
      if (!ensure() || muted) return;
      try {
        if (kind === 'long') {
          tone('square', 2350, 2350, 0.85, 0.12);
        } else if (kind === 'goal') {
          tone('square', 2350, 2350, 0.22, 0.12, 0);
          tone('square', 2350, 2350, 0.22, 0.12, 0.3);
          tone('square', 2350, 2350, 0.4, 0.12, 0.6);
        } else {
          tone('square', 2350, 2350, 0.32, 0.12);
        }
      } catch {
        // Sound is decoration: never let it break the game.
      }
    },
    cheer() {
      if (!ensure() || muted) return;
      try {
        noise(1.4, 750, 0.5);
        noise(1.1, 1400, 0.25, 0.1);
      } catch {
        // Sound is decoration: never let it break the game.
      }
    },
    save() {
      if (!ensure() || muted) return;
      try {
        noise(0.12, 500, 0.35);
        tone('sine', 320, 140, 0.12, 0.25);
      } catch {
        // Sound is decoration: never let it break the game.
      }
    },
    blip() {
      if (!ensure() || muted) return;
      try {
        tone('sine', 660, 880, 0.07, 0.15);
      } catch {
        // Sound is decoration: never let it break the game.
      }
    },
  };
}
