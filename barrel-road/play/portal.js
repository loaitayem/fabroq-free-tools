/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
/* Barrel Road: the one place that talks to the page around the game.
   On CrazyGames it uses their SDK v3. Anywhere else it contacts nobody.
   Rule of this file: a missing, refusing or silent SDK never stops the game. No ads: Basic Launch has none. */
(function () {
  'use strict';
  var T = Object.assign({ sfx: 6000, sdk: 4000, gap: 1025 }, window.PORTAL_TIMES || {});
  var KEY = 'barrel-road', $ = function (id) { return document.getElementById(id); };
  var safe = function (f, d) {
    try { var v = f(); if (v && v.then) v.then(null, function () {}); return v === undefined ? d : v; } catch (e) { return d; }
  };

  /* ---- saved game ---- */
  var num = function (v) { v = Math.floor(Number(v)); return v > 0 && v < 1e9 ? v : 0; };
  var data = safe(function () { return JSON.parse(localStorage.getItem(KEY)); }) || {};
  window.Keep = {
    get: function (k) { return num(data[k]); },
    put: function (k, v) {
      v = num(v); if (num(data[k]) === v) return;
      data[k] = v; safe(function () { localStorage.setItem(KEY, JSON.stringify(data)); });
    }
  };

  /* ---- sound: silent while hidden, while the site says so, and until the site has said anything ---- */
  var host = location.hostname.toLowerCase();
  var ours = /(^|\.)crazygames\.com$/.test(host) || window.PORTAL_TEST === true;
  var hidden = document.hidden, muted = ours, listeners = [];
  function apply() { listeners.forEach(function (f) { f(!hidden && !muted); }); }
  function settings(s) { muted = !!(s && s.muteAudio === true); apply(); }
  document.addEventListener('visibilitychange', function () { hidden = document.hidden; apply(); });
  ['contextmenu', 'selectstart', 'dragstart'].forEach(function (k) {
    document.addEventListener(k, function (e) { e.preventDefault(); });
  });

  /* ---- CrazyGames ---- */
  var sdk = null, game = null, loading = false, gameReady = false;
  var playing = false, told = false, cheer = false, last = -Infinity, timer = 0;
  // The SDK takes each of these messages once a second at most; the newest state is sent when it may be sent.
  function sync() {
    if (!game) return;
    if (gameReady && loading) { loading = false; safe(function () { return game.loadingStop(); }); }
    if (playing !== told) {
      var wait = last + T.gap - performance.now();
      clearTimeout(timer);
      if (wait > 0) { timer = setTimeout(sync, wait + 1); return; }
      told = playing; last = performance.now();
      safe(function () { return playing ? game.gameplayStart() : game.gameplayStop(); });
    }
    if (cheer) { cheer = false; safe(function () { return game.happytime(); }); }
  }
  function play(on) { playing = on; sync(); }
  function alone() { if (!game) settings(null); }
  function join() {
    sdk = safe(function () { return window.CrazyGames.SDK; });
    if (!sdk) return alone();
    var start = safe(function () { return Promise.resolve(sdk.init()); });
    if (!start) return alone();
    start.then(function () {
      if (['crazygames', 'local'].indexOf(sdk.environment) < 0 || !sdk.game) return alone();
      game = sdk.game;
      settings(safe(function () { return game.settings; }));
      safe(function () { return game.addSettingsChangeListener(settings); });
      if (!gameReady) { loading = true; safe(function () { return game.loadingStart(); }); }
      sync();
    }).then(null, alone);
  }
  if (ours) {
    setTimeout(alone, T.sdk);
    var s = document.createElement('script');
    s.src = 'https://sdk.crazygames.com/crazygames-sdk-v3.js'; s.async = true; s.onload = join; s.onerror = alone;
    document.head.appendChild(s);
  }

  /* ---- what the game asks for ---- */
  function sorry(text, again) {
    $('p').textContent = text;
    if (again) { var b = document.createElement('button'); b.textContent = 'Try again'; b.onclick = function () { location.reload(); }; $('btns').replaceChildren(b); }
  }
  var finger = false;
  addEventListener('pointerdown', function (e) { finger = e.pointerType === 'touch'; }, true);
  window.PG = {
    held: function () { return false; },
    between: function (place, next) { next(); },
    onSound: function (f) { listeners.push(f); f(!hidden && !muted); },
    desktop: function () {
      if (finger) return false;
      var t = game && safe(function () { return sdk.user.systemInfo.device.type; });
      return t ? t === 'desktop' : matchMedia('(pointer: fine)').matches;
    },
    start: function (run) {
      requestAnimationFrame(function () { setTimeout(function () {
        try { run(); } catch (e) { sorry('This browser cannot draw the road. Please try another one.'); }
      }, 0); });
    },
    ready: function () { gameReady = true; sync(); window.BRSound.loadMusic(); },
    event: function (name, g, demo) {
      if (demo) return;
      if (name === 'start') play(true);
      if (name === 'won' || name === 'lost') play(false);
      if (name === 'bossdead') { cheer = true; sync(); }
    },
    paused: function (on) { play(!on); }
  };

  function script(src, ok, no) {
    var s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = no; document.body.appendChild(s);
  }
  var lost = function () { sorry('The road did not load. Check your connection.', true); };
  var begun = false, engine = function () { if (!begun) { begun = true; script('game.js', function () {}, lost); } };
  script('sound.js', function () { setTimeout(engine, T.sfx); window.BRSound.load(function () {}).then(engine, engine); }, lost);
})();
