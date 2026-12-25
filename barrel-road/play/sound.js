/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
/* Barrel Road: sound from files. The names and calls are the ones the game already used. */
(function () {
  'use strict';
  // name: [file, volume, speed, delay, seconds between two plays]
  var S = {
    shot0: [['blaster', .5, 1.15]], shot1: [['repeater', .3, 1.3]], shot2: [['repeater', .42, 1]],
    shot3: [['repeater', .34, .82]], shot4: [['blaster', .6, .62]],
    tick: [['land', .3, 1.2]], gate: [['swap', .3, 1.1]], fall: [['hurt', .3, .85]],
    boom: [['impact', .7, 1]], burst: [['break', .9, .9], ['impact', .7, .8]],
    prize: [['weapon', 1, 1], ['coin', 1, 1, .12], ['coin', 1, 1.34, .22]],
    join: [['match', .6, 1], ['coin', .9, 1.2, .08]], lose: [['removal', .9, .7]],
    bite: [['attack', .8, 1]], step: [['impact', .5, .5]], smash: [['destroy', .7, .7]],
    horn: [['attack', 1, .4], ['destroy', .5, .45, .1]], down: [['destroy', .9, .5], ['impact', .9, .6, .15]],
    won: [['coin', 1, .75], ['coin', 1, 1, .14], ['coin', 1, 1.12, .28], ['coin', 1.2, 1.5, .42]],
    click: [['toggle', .6, 1]]
  };
  var GAP = { tick: .045, fall: .05, boom: .09, gate: .06, bite: .06, shot3: .075 };
  var FILES = ['blaster', 'repeater', 'land', 'swap', 'hurt', 'impact', 'break', 'weapon', 'coin', 'match', 'removal', 'attack', 'destroy', 'toggle'];
  var MUSIC = ['', 'road', 'boss'], ROUND = [0, 54.857143, 50.909091];
  var raw = {}, buf = {}, ctx = null, out = null, songs = null;
  var allowed = true, muted = false, want = 0, now = 0, song = null, last = {};

  function file(n) {
    return fetch('snd/' + n + '.mp3').then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); })
      .then(function (b) { raw[n] = b; decode(n); });
  }
  function decode(n) {
    if (!ctx || !raw[n]) return;
    var b = raw[n]; raw[n] = null;
    ctx.decodeAudioData(b, function (d) { buf[n] = d; if (n === MUSIC[want]) tune(); }, function () {});
  }
  function power() {
    if (!ctx) return;
    var on = allowed && !muted;
    out.gain.value = on ? 1 : 0;
    var p = on ? (ctx.state !== 'running' && ctx.resume()) : (ctx.state === 'running' && ctx.suspend());
    if (p && p.catch) p.catch(function () {});
  }
  function tune() {
    if (!ctx || (now === want && (song || !want))) return;
    if (song) { try { song.stop(); } catch (e) {} song = null; }
    now = want;
    var b = buf[MUSIC[want]];
    if (!b) return;
    song = ctx.createBufferSource(); song.buffer = b; song.loop = true;
    // the file is a little longer than one round, so the loop has no gap
    song.loopStart = .2; song.loopEnd = .2 + ROUND[want]; song.connect(songs); song.start(0, .2);
  }
  function make(demo) {
    window.PG.onSound(function (on) { allowed = on; power(); });
    return {
      names: Object.keys(S),
      // called from a tap or a key: browsers allow sound only then
      wake: function () {
        var A = window.AudioContext || window.webkitAudioContext;
        if (!ctx && A) {
          ctx = new A(); out = ctx.createGain(); songs = ctx.createGain(); songs.gain.value = .3;
          var c = ctx.createDynamicsCompressor(); c.threshold.value = -14; c.ratio.value = 5;
          songs.connect(c); c.connect(out); out.connect(ctx.destination); make.bus = c;
          Object.keys(raw).forEach(decode);
        }
        power();
      },
      sleep: function () {},
      toggle: function () { muted = !muted; power(); return muted; },
      music: function (n) { if (n !== want) { want = n; tune(); } },
      play: function (n, always) {
        if (!ctx || !allowed || muted || (demo() && !always)) return;
        var t = ctx.currentTime;
        if (t - (last[n] === undefined ? -9 : last[n]) < (GAP[n] || .03)) return;
        last[n] = t;
        (S[n] || []).forEach(function (s) {
          if (!buf[s[0]]) return;
          var a = ctx.createBufferSource(), g = ctx.createGain();
          a.buffer = buf[s[0]]; a.playbackRate.value = s[2] * (.96 + Math.random() * .08); g.gain.value = s[1];
          a.connect(g); g.connect(make.bus); a.start(t + (s[3] || 0));
        });
      }
    };
  }
  make.load = function (tell) {
    var n = 0;
    return Promise.all(FILES.map(function (f) { return file(f).then(null, function () {}).then(function () { tell(++n / FILES.length); }); }));
  };
  make.loadMusic = function () { MUSIC.slice(1).forEach(function (f) { file(f).catch(function () {}); }); };
  make.state = function () { return { ctx: ctx ? ctx.state : 'none', gain: out ? out.gain.value : 0, allowed: allowed, muted: muted, music: now, playing: !!song, files: Object.keys(buf).length }; };
  window.BRSound = make;
})();
