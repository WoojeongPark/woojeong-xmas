// 고요한 밤 거룩한 밤 · music box in D, 6/8. Each slot is a sixteenth note.
(() => {
  'use strict';
  const phrase = [69, , , 71, 69, , 66];
  const answer = [71, , , , 71, , 74, , , 73, 71];
  const verse = [
    [phrase,                    [50, 57, 62, 54, 57, 62]],
    [phrase,                    [54, 57, 62, 50, 57, 62]],
    [[76, , , , 76, , 73],      [45, 52, 57, 55, 61, 64]],
    [[74, , , , 74, , 69],      [50, 57, 62, 54, 57, 60]],
    [answer,                    [43, 50, 55, 59, 62, 67]],
    [phrase,                    [42, 50, 57, 62, 57, 54]],
    [answer,                    [43, 50, 59, 55, 62, 67]],
    [phrase,                    [50, 57, 62, 54, 57, 62]],
    [[76, , , , 76, , 79, , , 76, 73], [45, 52, 57, 55, 61, 64]],
    [[74, , , , , , 78],        [50, 57, 62, 54, 57, 64]],
    [[74, , 69, , 66, , 69, , , 67, 64], [45, 57, 62, 45, 55, 61]],
    [[62],                      [38, 45, 50, 54, 57, 62]],
    [[],                        [50, 57, 66, 69]]
  ];
  const sounds = {
    open: [74, 78], memo: [81, 78], letter: [74, 78, 81, 86], train: [69, 74, 69]
  };
  let ctx, master, timer, fadeTimer, next = 0, step = 0, enabled = false;

  function init() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    // A short, dark stereo room tail, synthesized locally.
    const room = ctx.createConvolver();
    const ir = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.8), ctx.sampleRate);
    for (let side = 0; side < 2; side++) {
      const samples = ir.getChannelData(side);
      for (let i = Math.floor(ctx.sampleRate * .022); i < samples.length; i++) {
        samples[i] = (Math.random() * 2 - 1) * Math.exp(-5.5 * i / samples.length);
      }
    }
    room.buffer = ir;
    const lowpass = ctx.createBiquadFilter();
    lowpass.frequency.value = 3200;
    const wet = ctx.createGain();
    wet.gain.value = .22;
    master.connect(lowpass).connect(room).connect(wet).connect(ctx.destination);
  }

  function note(midi, at, volume, soft = false) {
    if (!midi) return;
    const hz = 440 * 2 ** ((midi - 69) / 12);
    const partials = soft
      ? [[1, 1, 2.2], [2, .28, 1.3], [3, .09, .65]]
      : [[1, 1, 2.6], [2.003, .21, 1.1], [5.09, .08, .32]];
    for (const [ratio, level, length] of partials) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.frequency.value = hz * ratio;
      env.gain.setValueAtTime(0, at);
      env.gain.linearRampToValueAtTime(level * volume, at + (soft ? .035 : .008));
      env.gain.exponentialRampToValueAtTime(.00001, at + length);
      osc.connect(env).connect(master);
      osc.start(at);
      osc.stop(at + length + .01);
    }
  }

  function schedule() {
    const now = ctx.currentTime;
    if (next < now) next = now + .02;
    while (next < now + .32) {
      const bar = Math.floor(step / 12);
      const [melody, harmony] = verse[bar];
      const i = step % 12;
      note(melody[i], next, i % 6 ? .083 : .104);
      if (!(i % 2)) note(harmony[i / 2], next + .012, i % 6 ? .031 : .057, true);
      next += 10 / (bar >= 11 ? 43 : 49);
      step = (step + 1) % (verse.length * 12);
    }
  }

  async function syncPlayback() {
    clearInterval(timer);
    clearTimeout(fadeTimer);
    if (!ctx) return false;
    if (!enabled || document.hidden) {
      master.gain.setTargetAtTime(0, ctx.currentTime, .025);
      const pause = () => ctx.suspend().catch(() => {});
      if (document.hidden) pause();
      else fadeTimer = setTimeout(pause, 160);
    } else {
      await ctx.resume();
      if (enabled && !document.hidden) {
        master.gain.setTargetAtTime(1, ctx.currentTime, .035);
        schedule();
        clearInterval(timer);
        timer = setInterval(schedule, 100);
      }
    }
    return enabled;
  }

  async function setPlaying(on) {
    try {
      if (on && !ctx) init();
      enabled = !!on;
      return await syncPlayback();
    } catch {
      enabled = false;
      return false;
    }
  }

  function chime(kind) {
    const keys = sounds[kind];
    if (!enabled || document.hidden || ctx.state !== 'running' || !Array.isArray(keys)) return;
    const at = ctx.currentTime + .01;
    keys.forEach((pitch, i) => note(pitch, at + .108 * i, .072));
  }

  document.addEventListener('visibilitychange', () => { if (ctx) setPlaying(enabled); });
  window.carol = { setPlaying, chime };
})();
