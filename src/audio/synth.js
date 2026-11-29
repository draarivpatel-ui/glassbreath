const SCALE = [440.00, 523.25, 587.33, 659.26, 783.99, 880.00, 1046.50, 1174.66, 1318.51];

function noiseBuffer(ctx, seconds = 2, brown = false) {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    if (brown) {
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    } else {
      data[i] = white * 0.7;
    }
  }
  return buffer;
}

export function streakNote(streak) {
  return SCALE[Math.min(8, Math.max(0, Math.floor(streak / 4)))];
}

export function createSynth(audio) {
  let bus = null;
  let noise = null;
  let brown = null;

  function context() {
    return audio.getContext?.() ?? null;
  }

  function ready() {
    const ctx = context();
    return Boolean(ctx && ctx.state === 'running' && audio.getMasterGain?.());
  }

  function output() {
    const ctx = context();
    if (!ctx || !ready()) return null;
    if (!bus) {
      try {
        bus = ctx.createGain();
        bus.gain.value = 0.9;
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -18;
        compressor.ratio.value = 4;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.120;
        bus.connect(compressor);
        compressor.connect(audio.getMasterGain());
      } catch (_) {
        bus = null;
        return null;
      }
    }
    return bus;
  }

  function noiseData(brownNoise = false) {
    const ctx = context();
    if (!ctx) return null;
    if (brownNoise) {
      if (!brown) brown = noiseBuffer(ctx, 2, true);
      return brown;
    }
    if (!noise) noise = noiseBuffer(ctx, 2, false);
    return noise;
  }

  function connectSource(node, when, stopAt) {
    try {
      node.start(when);
      if (stopAt) node.stop(stopAt);
    } catch (_) {
    }
    return node;
  }

  function glassBell(frequency, options = {}) {
    if (!ready()) return false;
    const ctx = context();
    const out = output();
    if (!out) return false;
    const when = Math.max(ctx.currentTime, options.when ?? ctx.currentTime);
    const peak = options.gain ?? 0.12;
    const decay = options.decay ?? 1.2;
    for (const [ratio, gainValue] of [[1, 1], [2.76, 0.35], [5.40, 0.12]]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = frequency * ratio;
      gain.gain.setValueAtTime(0, when);
      gain.gain.linearRampToValueAtTime(peak * gainValue, when + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + decay);
      osc.connect(gain);
      gain.connect(out);
      connectSource(osc, when, when + decay + 0.03);
    }
    return true;
  }

  function noiseHit(options = {}) {
    if (!ready()) return false;
    const ctx = context();
    const out = output();
    const buffer = noiseData(false);
    if (!out || !buffer) return false;
    const when = Math.max(ctx.currentTime, options.when ?? ctx.currentTime);
    const duration = options.duration ?? 0.08;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = options.rate ?? 1;
    const filter = ctx.createBiquadFilter();
    filter.type = options.type ?? 'bandpass';
    filter.frequency.value = options.frequency ?? 3000;
    filter.Q.value = options.q ?? 1;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(options.gain ?? 0.08, when + (options.attack ?? 0.004));
    gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    connectSource(source, when, when + duration + 0.02);
    return true;
  }

  function toneHit(options = {}) {
    if (!ready()) return false;
    const ctx = context();
    const out = output();
    if (!out) return false;
    const when = Math.max(ctx.currentTime, options.when ?? ctx.currentTime);
    const duration = options.duration ?? 0.12;
    const osc = ctx.createOscillator();
    osc.type = options.type ?? 'sine';
    osc.frequency.setValueAtTime(options.frequency ?? 440, when);
    if (options.endFrequency) osc.frequency.exponentialRampToValueAtTime(options.endFrequency, when + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(options.gain ?? 0.08, when + (options.attack ?? 0.004));
    gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    osc.connect(gain);
    gain.connect(out);
    connectSource(osc, when, when + duration + 0.03);
    return true;
  }

  function makeNoiseLoop(filterType, frequency, q, gainValue, brownNoise = false) {
    if (!ready()) return null;
    const ctx = context();
    const out = output();
    const buffer = noiseData(brownNoise);
    if (!out || !buffer) return null;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = gainValue;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    source.start();
    return { source, filter, gain };
  }

  function startFurnace() {
    if (!ready()) return null;
    const ctx = context();
    const low = makeNoiseLoop('lowpass', 220, 0.8, 0.11, true);
    const high = makeNoiseLoop('bandpass', 900, 1.4, 0.018, false);
    if (!low || !high) return null;
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.3;
    lfoGain.gain.value = 0.009;
    lfo.connect(lfoGain);
    lfoGain.connect(high.gain.gain);
    lfo.start();
    return {
      low,
      high,
      lfo,
      stop() {
        for (const node of [low.source, high.source, lfo]) {
          try { node.stop(); } catch (_) {}
        }
        for (const part of [low.gain, high.gain]) {
          try { part.disconnect(); } catch (_) {}
        }
      },
      swell() {
        const now = ctx.currentTime;
        low.gain.gain.cancelScheduledValues(now);
        low.gain.gain.setValueAtTime(low.gain.gain.value, now);
        low.gain.gain.linearRampToValueAtTime(0.22, now + 0.25);
        low.gain.gain.linearRampToValueAtTime(0.11, now + 1.0);
      },
    };
  }

  function startBreath() {
    const voice = makeNoiseLoop('bandpass', 700, 1.2, 0, false);
    return voice;
  }

  function startOscillator(type, frequency, gainValue, filterFrequency = null) {
    if (!ready()) return null;
    const ctx = context();
    const out = output();
    if (!out) return null;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    const gain = ctx.createGain();
    gain.gain.value = gainValue;
    osc.connect(gain);
    if (filterFrequency) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterFrequency;
      gain.disconnect();
      gain.connect(filter);
      filter.connect(out);
    } else {
      gain.connect(out);
    }
    osc.start();
    return {
      osc,
      gain,
      stop() {
        try { osc.stop(); } catch (_) {}
        try { gain.disconnect(); } catch (_) {}
      },
    };
  }

  return {
    ready,
    now() {
      return context()?.currentTime ?? 0;
    },
    glassBell,
    noiseHit,
    toneHit,
    startFurnace,
    startBreath,
    startOscillator,
    ring(streak) {
      return glassBell(streakNote(streak), { gain: 0.10 });
    },
    bead(perfect, streak) {
      const f = streakNote(streak);
      const a = glassBell(f, { gain: 0.11 });
      noiseHit({ frequency: 4000, type: 'highpass', duration: 0.04, gain: 0.045 });
      if (perfect) glassBell(f * 2, { gain: 0.065, decay: 0.8 });
      return a;
    },
    jacksClamp() {
      toneHit({ frequency: 1800, type: 'square', duration: 0.03, gain: 0.035, attack: 0.001 });
      noiseHit({ frequency: 2200, duration: 0.025, gain: 0.04, q: 8 });
    },
    crackoff() {
      toneHit({ frequency: 2637, duration: 0.06, gain: 0.07 });
      toneHit({ frequency: 3951, duration: 0.06, gain: 0.028 });
    },
    masterwork() {
      for (const f of [440, 523.25, 659.26, 880]) glassBell(f, { gain: 0.07, decay: 1.5 });
    },
    shatter() {
      const ctx = context();
      if (!ctx) return;
      for (let i = 0; i < 14; i += 1) {
        noiseHit({
          when: ctx.currentTime + (i / 14) * 0.35 + (i % 3) * 0.008,
          duration: 0.006 + (i % 5) * 0.0035,
          frequency: 2000 + (i * 431) % 5000,
          q: 4,
          gain: 0.055,
        });
      }
      toneHit({ frequency: 80, endFrequency: 40, duration: 0.2, gain: 0.12 });
    },
    slump() {
      noiseHit({ frequency: 400, type: 'lowpass', duration: 0.4, gain: 0.09, attack: 0.02 });
    },
    heartbeat(strainRatio) {
      toneHit({ frequency: 55, duration: 0.12, gain: 0.065 + 0.035 * strainRatio, attack: 0.001 });
    },
    actChange() {
      glassBell(110, { gain: 0.10, decay: 1.6 });
    },
  };
}
