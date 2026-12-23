// 고요한 밤 거룩한 밤 · music box in D, 6/8. Each slot is a sixteenth note.
// Two verses (about 65 seconds) fade out, then the YouTube playlist takes over and repeats.
(() => {
  'use strict';
  const VIDEO = 'nTIcG-RRGE0', VERSES = 2, VOLUME = 70;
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
  const steps = verse.length * 12, last = steps * VERSES, fadeFrom = last - 36;
  let ctx, master, tune, timer, fadeTimer, next = 0, step = 0, enabled = false;
  // carol → handoff (waiting for the video) → playlist. `blocked` keeps the music box
  // looping when a browser refuses to start the video by itself.
  let part = 'carol', blocked = false, handoffTimer, endTimer, stopped = 0;

  function init() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    tune = ctx.createGain();
    tune.connect(master);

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

  function note(midi, at, volume, soft = false, bus = tune) {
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
      osc.connect(env).connect(bus);
      osc.start(at);
      osc.stop(at + length + .01);
    }
  }

  const stepLength = bar => 10 / (bar >= 11 ? 43 : 49);
  // Ease the last three bars down to silence, wherever playback was resumed.
  function fadeTune() {
    let left = 0;
    for (let i = step; i < last; i++) left += stepLength(Math.floor(i % steps / 12));
    const from = Math.max(0, Math.min(1, (last - step) / (last - fadeFrom)));
    tune.gain.cancelScheduledValues(0);
    tune.gain.setValueAtTime(from, next);
    tune.gain.linearRampToValueAtTime(from * .3, next + left * .5);
    tune.gain.linearRampToValueAtTime(.0001, next + left);
  }

  function schedule() {
    const now = ctx.currentTime;
    if (next < now) {
      next = now + .02;
      if (!blocked && step > fadeFrom) fadeTune();
    }
    while (next < now + .32) {
      if (step >= last) {
        if (!blocked) return void startPlaylist();
        step = 0;
      }
      if (step === fadeFrom && !blocked) fadeTune();
      const at = step % steps, bar = Math.floor(at / 12);
      const [melody, harmony] = verse[bar];
      const i = at % 12;
      note(melody[i], next, i % 6 ? .083 : .104);
      if (!(i % 2)) note(harmony[i / 2], next + .012, i % 6 ? .031 : .057, true);
      next += stepLength(bar);
      step++;
    }
  }

  function playCarol() {
    clearInterval(timer);
    schedule();
    if (part === 'carol') timer = setInterval(schedule, 100);
  }

  // --- YouTube, through its own visible player ------------------------------------------
  // Talks to the embed by postMessage, so no third-party script runs on the letter page.
  const HOST = 'https://www.youtube-nocookie.com';
  let frame, knock, ready = false, state = -1, volume = 0, ramp, wanted = false;
  const card = () => document.getElementById('jukebox');

  function send(message) {
    frame?.contentWindow?.postMessage(JSON.stringify({id: 1, channel: 'widget', ...message}), HOST);
  }
  const command = (func, ...args) => send({event: 'command', func, args});

  function loadPlayer() {
    const slot = card()?.querySelector('.screen');
    if (frame || !slot) return;
    frame = document.createElement('iframe');
    frame.title = '크리스마스 캐럴 재즈 플레이리스트';
    frame.allow = 'autoplay; encrypted-media; picture-in-picture';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    const query = new URLSearchParams({
      enablejsapi: 1, playsinline: 1, rel: 0, loop: 1, playlist: VIDEO, origin: location.origin
    });
    frame.src = HOST + '/embed/' + VIDEO + '?' + query;
    frame.addEventListener('load', () => {
      let tries = 0;
      clearInterval(knock);
      knock = setInterval(() => {
        if (ready || ++tries > 60) clearInterval(knock);
        else send({event: 'listening'});
      }, 250);
    });
    slot.append(frame);
  }

  function fadeVideo(to, seconds) {
    clearInterval(ramp);
    const from = volume, began = Date.now();
    ramp = setInterval(() => {
      const t = Math.min(1, (Date.now() - began) / (seconds * 1000));
      volume = from + (to - from) * t;
      command('setVolume', Math.round(volume));
      if (t === 1) clearInterval(ramp);
    }, 120);
  }

  function askPlay() {
    wanted = true;
    if (!ready) return;
    volume = 0;
    command('setVolume', 0);
    command('unMute');
    command('playVideo');
  }

  function startPlaylist() {
    clearInterval(timer);
    clearTimeout(handoffTimer);
    part = 'handoff';
    loadPlayer();
    show('playing');
    askPlay();
    handoffTimer = setTimeout(() => {
      if (part === 'handoff' && enabled) keepCarol('tap');
    }, 9000);
  }

  // The video could not start: the music box goes on, and the card invites a tap.
  function keepCarol(next) {
    clearTimeout(handoffTimer);
    wanted = false;
    blocked = true;
    part = 'carol';
    step = 0;
    show(next);
    if (!ctx) return;
    tune.gain.cancelScheduledValues(0);
    tune.gain.setTargetAtTime(1, ctx.currentTime, .4);
    if (enabled && !document.hidden) playCarol();
  }

  // The card is only on screen while the sound is on.
  let look = 'off';
  function show(next = look) {
    look = next;
    const el = card(), seen = enabled ? look : 'off';
    if (el) el.dataset.look = seen;
    window.dispatchEvent(new CustomEvent('carolcard', {detail: seen !== 'off'}));
  }

  function announce() {
    window.dispatchEvent(new CustomEvent('carolchange', {detail: enabled}));
  }

  function onState(now) {
    if (now === state) return;
    state = now;
    clearTimeout(endTimer);
    // A start that was already under way when the sound was switched off.
    if (now === 1 && !enabled && Date.now() - stopped < 1500) return command('pauseVideo');
    if (now === 1) {
      const invited = wanted;
      wanted = false;
      clearTimeout(handoffTimer);
      clearInterval(timer);
      if (part !== 'playlist' || !enabled) {
        // Started by the hand-off, or by someone pressing play in the player itself.
        if (ctx && part === 'carol') {
          tune.gain.cancelScheduledValues(0);
          tune.gain.setTargetAtTime(0, ctx.currentTime, .5);
        }
        part = 'playlist';
        if (!enabled) {enabled = true;syncPlayback();announce()}
      }
      show('playing');
      fadeVideo(VOLUME, invited ? 4 : 1);
    } else if (now === 0) {
      // Repeats by itself; this is a second line of defence.
      endTimer = setTimeout(() => {
        if (enabled && state === 0) {command('seekTo', 0, true);command('playVideo')}
      }, 1500);
    } else if (now === 2 && part === 'playlist') {
      endTimer = setTimeout(() => {
        if (enabled && state === 2 && !wanted) {enabled = false;syncPlayback();announce()}
      }, 500);
    }
  }

  window.addEventListener('message', event => {
    if (!frame || event.origin !== HOST || event.source !== frame.contentWindow) return;
    let data;
    try {data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data} catch {return}
    if (!data?.event) return;
    if (!ready) {
      ready = true;
      command('addEventListener', 'onStateChange');
      command('addEventListener', 'onError');
      if (wanted) askPlay();
    }
    if (data.event === 'onStateChange' && typeof data.info === 'number') onState(data.info);
    if (typeof data.info?.playerState === 'number') onState(data.info.playerState);
    if (data.event === 'onError' && part !== 'carol') {
      command('stopVideo');
      keepCarol('off');
    }
  });

  // ----------------------------------------------------------------------------------------
  async function syncPlayback() {
    show();
    clearInterval(timer);
    clearTimeout(fadeTimer);
    if (!ctx) return enabled;
    if (part !== 'carol') {
      if (!enabled) {
        clearTimeout(handoffTimer);
        clearInterval(ramp);
        wanted = false;
        stopped = Date.now();
        command('pauseVideo');
      } else if (part === 'handoff') {
        if (!wanted) startPlaylist();
      } else if (state !== 1 && state !== 3) askPlay();
    }
    if (!enabled || document.hidden) {
      master.gain.setTargetAtTime(0, ctx.currentTime, .025);
      const pause = () => ctx.suspend().catch(() => {});
      if (document.hidden) pause();
      else fadeTimer = setTimeout(pause, 160);
    } else {
      await ctx.resume();
      if (enabled && !document.hidden) {
        master.gain.setTargetAtTime(1, ctx.currentTime, .035);
        if (part === 'carol') playCarol();
      }
    }
    return enabled;
  }

  async function setPlaying(on) {
    try {
      if (on && !ctx) init();
      enabled = !!on;
      // Get the playlist ready during the tap, long before the carol ends.
      if (enabled) loadPlayer();
      return await syncPlayback();
    } catch {
      enabled = false;
      return false;
    }
  }

  function chime(kind) {
    const keys = sounds[kind];
    if (!enabled || document.hidden || ctx?.state !== 'running' || !Array.isArray(keys)) return;
    const at = ctx.currentTime + .01;
    keys.forEach((pitch, i) => note(pitch, at + .108 * i, .072, false, master));
  }

  document.addEventListener('visibilitychange', () => {
    // The video keeps playing in a background tab; only the music box rests.
    if (ctx) syncPlayback();
  });
  window.carol = {
    setPlaying, chime,
    status: () => ({part, blocked, enabled, step, last, state, volume: Math.round(volume), tune: tune?.gain.value, clock: ctx?.currentTime})
  };
})();
