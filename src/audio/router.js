import { jawAt } from '../sim/profile.js';
import { CFG } from '../config.js';

function setTargetAtTime(param, value, now, constant) {
  try {
    param.setTargetAtTime(value, now, constant);
  } catch (_) {
  }
}

function stopVoice(voice) {
  if (!voice) return;
  if (typeof voice.stop === 'function') {
    try { voice.stop(); } catch (_) {}
    return;
  }
  for (const key of ['source', 'osc']) {
    if (voice[key]) {
      try { voice[key].stop(); } catch (_) {}
    }
  }
  for (const key of ['gain', 'filter']) {
    if (voice[key]) {
      try { voice[key].disconnect(); } catch (_) {}
    }
  }
}

export function createAudioRouter(synth) {
  const sustained = { furnace: null, breath: null, sing: null, squeeze: null };
  let jawWas = false;
  let nextHeartbeatAt = 0;

  function stopSustained() {
    for (const key of Object.keys(sustained)) {
      stopVoice(sustained[key]);
      sustained[key] = null;
    }
  }

  function ensureSustained(state, paused) {
    if (!synth.ready() || paused || state.mode === 'BREAK' || state.mode === 'RESULTS') {
      stopSustained();
      return;
    }
    if (!sustained.furnace) sustained.furnace = synth.startFurnace();

    const holding = state.simLevel;
    const forming = state.mode === 'FORM';
    const jaw = forming && jawAt(state.piece, state.glass.s);

    if (forming && holding && !jaw && !sustained.breath) sustained.breath = synth.startBreath();
    if ((!forming || !holding || jaw) && sustained.breath) {
      stopVoice(sustained.breath);
      sustained.breath = null;
    }
    if (sustained.breath) {
      const now = synth.now();
      const targetGain = holding ? 0.09 : 0;
      setTargetAtTime(sustained.breath.gain.gain, targetGain, now, holding ? 0.03 : 0.08);
      setTargetAtTime(sustained.breath.filter.frequency, 500 + 1500 * Math.max(0, Math.min(1, state.glass.v / 250)), now, 0.04);
    }

    if (forming && !sustained.sing) sustained.sing = synth.startOscillator('sine', 196, 0.025);
    if (!forming && sustained.sing) {
      stopVoice(sustained.sing);
      sustained.sing = null;
    }
    if (sustained.sing) {
      const now = synth.now();
      setTargetAtTime(sustained.sing.osc.frequency, 196 * 2 ** ((200 - state.glass.r) / 160), now, 0.05);
    }

    if (forming && jaw && holding && !sustained.squeeze) sustained.squeeze = synth.startOscillator('sawtooth', 110, 0.04, 600);
    if ((!forming || !jaw || !holding) && sustained.squeeze) {
      stopVoice(sustained.squeeze);
      sustained.squeeze = null;
    }

    if (jaw && !jawWas) synth.jacksClamp();
    jawWas = jaw;

    if (forming && state.glass.strain > 0) {
      const ratio = Math.max(0, Math.min(1, state.glass.strain / CFG.STRAIN_MAX));
      const interval = 0.5 - ratio * 0.34;
      if (state.time >= nextHeartbeatAt) {
        synth.heartbeat(ratio);
        nextHeartbeatAt = state.time + interval;
      }
    } else {
      nextHeartbeatAt = state.time;
    }
  }

  return {
    stopSustained,
    handleEvents(events, state) {
      try {
        for (const event of events) {
          if (event.type === 'ring' && event.band === 'perfect' && event.streak > 0 && event.streak % 4 === 0) {
            synth.ring(event.streak);
          } else if (event.type === 'bead') {
            synth.bead(event.perfect, state.streak);
          } else if (event.type === 'crackoff') {
            synth.crackoff();
          } else if (event.type === 'masterwork') {
            synth.masterwork();
          } else if (event.type === 'break') {
            if (event.kind === 'shatter') synth.shatter();
            else synth.slump();
            stopSustained();
          } else if (event.type === 'act') {
            synth.actChange();
            sustained.furnace?.swell?.();
          } else if (event.type === 'gameover') {
            stopSustained();
          }
        }
      } catch (_) {
        stopSustained();
      }
    },
    update(state, paused) {
      try {
        ensureSustained(state, paused);
      } catch (_) {
        stopSustained();
      }
    },
  };
}
