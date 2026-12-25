/* © 2026 FABROQ LLC. Free to play here. Do not copy, resell or share the files. Terms: https://fabroq.com/legal/terms */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VoltRush = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var CONSTANTS = {
    VERSION: '2.3.0-free',
    EDITION: 'Free Demo',
    EDITION_MAX_SECTOR: 10,
    WIDTH: 480,
    HEIGHT: 800,
    LANES: [100, 240, 380],
    MIN_X: 58,
    MAX_X: 422,
    PLAYER_Y: 676,
    PLAYER_RADIUS: 17,
    FIXED_DT: 1 / 60,
    TOTAL_SECTORS: 50,
    FREE_TIER_SECTORS: 10,
    MAX_EMPTY_GAP_TARGET: 1.2,
    LIMITS: {
      BULLETS: 110,
      ENEMY_BULLETS: 130,
      ENEMIES: 54,
      PICKUPS: 18,
      SHARDS: 70,
      PARTICLES: 120,
      EVENTS: 160
    }
  };

  var POWERUPS = {
    overcharge: {
      id: 'overcharge',
      name: 'Overcharge',
      short: 'PWR',
      color: '#ffbe0b',
      maxLevel: 3,
      baseDuration: 7.0,
      desc: 'Triple plasma spread + breaks splitters & heavy armor'
    },
    magnet: {
      id: 'magnet',
      name: 'Magnet Field',
      short: 'MAG',
      color: '#3a86ff',
      maxLevel: 3,
      baseDuration: 8.5,
      desc: 'Wide shard & pickup pull +40% shard score'
    },
    shield: {
      id: 'shield',
      name: 'Phase Shield',
      short: 'SHD',
      color: '#00f5d4',
      maxLevel: 3,
      baseDuration: 9.0,
      desc: 'Absorbs hits, blocks chill & preserves Flawless medal'
    },
    emp: {
      id: 'emp',
      name: 'Blast',
      short: 'BST',
      color: '#ff006e',
      maxLevel: 3,
      baseDuration: 0,
      desc: 'Shockwave clears danger & disrupts boss shields'
    }
  };

  var POWERUP_ORDER = ['overcharge', 'magnet', 'shield', 'emp'];

  var WORLDS = [
    {
      id: 1,
      biome: 'neon_grid',
      name: 'Neon Grid',
      tier: 'free',
      startSector: 1,
      endSector: 10,
      enemies: ['scout_drone', 'speed_gate', 'laser_barrier', 'armored_core', 'homing_spark', 'twin_spark', 'pulse_turret'],
      bosses: ['arc_warden', 'saw_drone', 'volt_overlord'],
      palette: { bgTop: '#070b1a', bgBot: '#101836', grid: '#18c8ff', accent: '#00f5d4' }
    }
  ];

  // Calibrated boss HP + maxDps so Boss 1 holds out >= 15s and Bosses 2-10 hold out >= 20s!
  var BOSSES = {
    arc_warden: {
      id: 'arc_warden', name: 'Arc Warden', title: 'Sector 03 Sentinel',
      sector: 3, world: 1, maxHp: 640, maxDps: 42, radius: 44,
      color: '#00e5ff', accent: '#ff2a85', phases: [1.0, 0.5],
      mechanic: 'lane_lock_lightning', score: 2500,
      defeatTip: 'Watch which lane stays clear between the twin lightning bolts, then fire straight at its glowing core.'
    },
    saw_drone: {
      id: 'saw_drone', name: 'Saw Drone', title: 'Sector 07 Harvester',
      sector: 7, world: 1, maxHp: 820, maxDps: 44, radius: 46,
      color: '#ff9f1c', accent: '#ff0054', phases: [1.0, 0.5],
      mechanic: 'sweeping_blade_back', score: 4200,
      defeatTip: 'Track its sweeping spin across the lanes and fire into its core while its blades swing wide.'
    },
    volt_overlord: {
      id: 'volt_overlord', name: 'Volt Overlord', title: 'Sector 10 Finale',
      sector: 10, world: 1, maxHp: 810, maxDps: 42, radius: 50,
      color: '#c77dff', accent: '#00f5d4', phases: [1.0, 0.65, 0.3],
      mechanic: 'grid_shield_frenzy', score: 6500,
      defeatTip: 'Watch the glowing lane lines, dodge to the dark lane, and save Blast for its third phase.'
    }
  };

  var BOSS_ORDER = [
    'arc_warden', 'saw_drone', 'volt_overlord'
  ];

  var BOSS_BY_SECTOR = {};
  for (var bi0 = 0; bi0 < BOSS_ORDER.length; bi0++) {
    var bd0 = BOSSES[BOSS_ORDER[bi0]];
    if (bd0) BOSS_BY_SECTOR[bd0.sector] = bd0.id;
  }

  // One-at-a-time enemy/hazard/boss introduction schedule across ALL 50 sectors
  var SECTOR_INTRODUCES = {
    1: 'scout_drone',
    2: 'speed_gate',
    3: 'boss:arc_warden',
    4: 'laser_barrier',
    5: 'armored_core',
    6: 'homing_spark',
    7: 'boss:saw_drone',
    8: 'twin_spark',
    9: 'pulse_turret',
    10: 'boss:volt_overlord'
  };

  var ENEMY_UNLOCK_SECTOR = {};
  for (var sk in SECTOR_INTRODUCES) {
    if (Object.prototype.hasOwnProperty.call(SECTOR_INTRODUCES, sk)) {
      var val = SECTOR_INTRODUCES[sk];
      if (val && val.indexOf('boss:') !== 0) {
        ENEMY_UNLOCK_SECTOR[val] = Number(sk);
      }
    }
  }

  var SECTOR_NAMES = [
    'Neon Causeway', 'Ion Bypass', 'Arc Spire', 'Flux Viaduct', 'Plasma Conduit',
    'Cobalt Trench', 'Grinder Yard', 'Pulse Matrix', 'Hyper Rail', 'Volt Citadel'
  ];

  CONSTANTS.TOTAL_SECTORS = SECTOR_NAMES.length;

  // Snappy, non-padded sector lengths:
  // Free tier (S1-10): 16-24s regular, 13-16s boss escort
  // Paid tier (S11-50): 20-26s novelty sectors, 15-17s breather/combo sectors, 16s boss escort
  var SECTORS = [];
  for (var secId = 1; secId <= SECTOR_NAMES.length; secId++) {
    var worldIdx = Math.min(WORLDS.length - 1, Math.floor((secId - 1) / 10));
    var worldDef = WORLDS[worldIdx];
    var bId = BOSS_BY_SECTOR[secId] || null;
    var intro = SECTOR_INTRODUCES[secId] || null;

    var baseDur;
    if (secId <= 10) {
      baseDur = bId ? (secId === 10 ? 14 : (secId === 3 ? 14 : 16)) : (16 + ((secId * 3) % 8));
    } else if (bId) {
      baseDur = 16;
    } else if (intro) {
      baseDur = 21 + ((secId * 2) % 6);
    } else {
      baseDur = 15 + (secId % 3);
    }

    var spawnInt = secId <= 3
      ? (0.86 - (secId - 1) * 0.03)
      : (secId === 10 ? 0.78 : Math.max(0.58, 0.78 - worldIdx * 0.045 - ((secId - 1) % 10) * 0.005));

    var spdScale = secId <= 3
      ? (0.84 + (secId - 1) * 0.04)
      : (secId === 10 ? 1.00 : Math.min(1.32, 0.98 + worldIdx * 0.07 + ((secId - 1) % 10) * 0.008));

    SECTORS.push({
      id: secId,
      world: worldDef.id,
      biome: worldDef.biome,
      worldName: worldDef.name,
      tier: worldDef.tier,
      name: SECTOR_NAMES[secId - 1],
      introduces: intro,
      duration: baseDur,
      bossId: bId,
      spawnInterval: Number(spawnInt.toFixed(3)),
      speedScale: Number(spdScale.toFixed(3)),
      palette: worldDef.palette
    });
  }

  var DAILY_MODIFIERS = [
    { id: 'overclock', name: 'Overclock Grid', desc: '+15% fire rate & +10% score', fireRateMult: 1.15, scoreMult: 1.10, startPowerup: null },
    { id: 'magnet_surge', name: 'Magnet Surge', desc: 'Start with Magnet Lv.1 & +15% shard score', fireRateMult: 1.0, scoreMult: 1.15, startPowerup: 'magnet' },
    { id: 'phase_ready', name: 'Aegis Protocol', desc: 'Start with Phase Shield & +10% score', fireRateMult: 1.0, scoreMult: 1.10, startPowerup: 'shield' },
    { id: 'emp_cache', name: 'Blast Cache', desc: 'Start with 2 Blast charges & +12% score', fireRateMult: 1.0, scoreMult: 1.12, startPowerup: 'emp' },
    { id: 'hyper_core', name: 'Hyper Core', desc: 'Start with Overcharge & +15% score', fireRateMult: 1.05, scoreMult: 1.15, startPowerup: 'overcharge' }
  ];

  function mulberry32(seed) {
    var a = (seed >>> 0) || 0x9e3779b9;
    return function next() {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashString(str) {
    var s = String(str);
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function hashMix(h, a, b) {
    var x = (h ^ (a | 0)) >>> 0;
    x = Math.imul(x, 16777619) >>> 0;
    x = (x ^ (b | 0)) >>> 0;
    return Math.imul(x, 16777619) >>> 0;
  }

  function isValidDateString(dateStr) {
    if (typeof dateStr !== 'string') return false;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
    if (!m) return false;
    var y = Number(m[1]);
    var mo = Number(m[2]);
    var d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
    var dt = new Date(Date.UTC(y, mo - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
  }

  function getTodayDateString() {
    var now = new Date();
    var y = now.getUTCFullYear();
    var m = String(now.getUTCMonth() + 1).padStart(2, '0');
    var d = String(now.getUTCDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }

  function dateToDailySeed(dateStr) {
    if (!isValidDateString(dateStr)) {
      throw new Error('Invalid YYYY-MM-DD date: ' + dateStr);
    }
    var h = hashString('VOLT-RUSH-DAILY-V1:' + dateStr);
    return (h === 0 ? 0x13579bdf : h) >>> 0;
  }

  function getDailyModifier(dateStr) {
    var seed = dateToDailySeed(dateStr);
    return DAILY_MODIFIERS[seed % DAILY_MODIFIERS.length];
  }

  function computeCodeChecksum(body) {
    return (hashString('VRCHK1:' + body) & 0xffff).toString(36).toUpperCase().padStart(4, '0').slice(-4);
  }

  function encodeChallengeCode(config) {
    var cfg = config || {};
    var mode = cfg.mode === 'daily' ? 'daily' : (cfg.mode === 'endless' ? 'endless' : 'arcade');
    var startSector = clampInt(cfg.startSector || 1, 1, SECTORS.length);
    if (mode === 'daily') {
      var date = isValidDateString(cfg.date) ? cfg.date : getTodayDateString();
      var compactDate = date.replace(/-/g, '');
      var body = 'VR1-D-' + compactDate + '-S' + String(startSector).padStart(2, '0');
      return body + '-' + computeCodeChecksum(body);
    }
    var seed = ((cfg.seed === undefined ? 1337 : Number(cfg.seed)) >>> 0);
    var seedHex = seed.toString(16).toUpperCase().padStart(8, '0');
    var kind = mode === 'endless' ? 'E' : 'A';
    var powerNo = POWERUP_ORDER.indexOf(cfg.startingPower) + 1;
    var bodyAE = 'VR1-' + kind + '-' + seedHex + '-S' + String(startSector).padStart(2, '0') + (powerNo ? 'P' + powerNo : '');
    return bodyAE + '-' + computeCodeChecksum(bodyAE);
  }

  function decodeChallengeCode(code) {
    if (typeof code !== 'string') return null;
    var clean = code.trim().toUpperCase();
    var parts = clean.split('-');
    if (parts.length !== 5 || parts[0] !== 'VR1') return null;
    var kind = parts[1];
    var payload = parts[2];
    var secPart = parts[3];
    var chk = parts[4];
    var body = parts.slice(0, 4).join('-');
    if (computeCodeChecksum(body) !== chk) return null;
    var secMatch = /^S(\d{2})(?:P([1-9]))?$/.exec(secPart);
    if (!secMatch) return null;
    var startSector = Number(secMatch[1]);
    var startingPower = secMatch[2] ? POWERUP_ORDER[Number(secMatch[2]) - 1] : null;
    if (secMatch[2] && (!startingPower || kind === 'D')) return null;
    if (startSector < 1 || startSector > SECTORS.length) return null;

    if (kind === 'D') {
      if (!/^\d{8}$/.test(payload)) return null;
      var date = payload.slice(0, 4) + '-' + payload.slice(4, 6) + '-' + payload.slice(6, 8);
      if (!isValidDateString(date)) return null;
      return { mode: 'daily', date: date, seed: dateToDailySeed(date), startSector: startSector, code: clean };
    }
    if (kind === 'A' || kind === 'E') {
      if (!/^[0-9A-F]{8}$/.test(payload)) return null;
      var seed = parseInt(payload, 16) >>> 0;
      return { mode: kind === 'E' ? 'endless' : 'arcade', date: null, seed: seed, startSector: startSector, startingPower: startingPower, code: clean };
    }
    return null;
  }

  function clamp(v, min, max) {
    if (!Number.isFinite(v)) return min;
    return v < min ? min : (v > max ? max : v);
  }

  function clampInt(v, min, max) {
    var n = Math.floor(Number(v));
    if (!Number.isFinite(n)) return min;
    return n < min ? min : (n > max ? max : n);
  }

  function round3(v) {
    return Math.round(v * 1000) / 1000;
  }

  function createGame(options) {
    var state = null;
    var rng = null;
    var dropRng = null;
    var powerupRng = null;
    var nextEntityId = 1;

    function hashWaveSeed(baseSeed, sectorKey, waveSeq) {
      var h = (baseSeed ^ Math.imul(sectorKey + 1, 0x9e3779b1) ^ Math.imul(waveSeq + 1, 0x85ebca6b)) >>> 0;
      h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
      return (h ^ (h >>> 12)) >>> 0;
    }

    function rand() { return rng(); }
    function randRange(min, max) { return min + rand() * (max - min); }
    function randInt(min, max) { return min + Math.floor(rand() * (max - min + 1)); }
    function dropRand() { return dropRng(); }
    function dropRange(min, max) { return min + dropRand() * (max - min); }
    function powerupRand() { return powerupRng(); }
    function powerupRange(min, max) { return min + powerupRand() * (max - min); }
    function powerupInt(min, max) { return min + Math.floor(powerupRand() * (max - min + 1)); }

    function pushEvent(type, payload) {
      var entry = { t: round3(state.time), f: state.frame, type: type, data: payload || null };
      state.events.push(entry);
      if (state.events.length > CONSTANTS.LIMITS.EVENTS) state.events.shift();
      var codeHash = hashString(type);
      var aux = 0;
      if (payload) {
        if (typeof payload.sector === 'number') aux ^= payload.sector * 31;
        if (typeof payload.phase === 'number') aux ^= payload.phase * 131;
        if (typeof payload.hp === 'number') aux ^= payload.hp * 17;
        if (typeof payload.score === 'number') aux ^= payload.score;
        if (typeof payload.type === 'string') aux ^= hashString(payload.type);
        if (typeof payload.id === 'string') aux ^= hashString(payload.id);
      }
      state.eventDigest = hashMix(state.eventDigest, state.frame ^ codeHash, aux);
      state.eventCount += 1;
    }

    function addShake(intensity, duration) {
      if (intensity > state.screenShake.intensity) state.screenShake.intensity = intensity;
      if (duration > state.screenShake.timer) state.screenShake.timer = duration;
    }

    function addHitStop(duration) {
      if (duration > state.hitStop) state.hitStop = duration;
    }

    function addParticle(x, y, vx, vy, color, size, life) {
      if (state.particles.length >= CONSTANTS.LIMITS.PARTICLES) state.particles.shift();
      state.particles.push({
        x: clamp(x, -40, CONSTANTS.WIDTH + 40),
        y: clamp(y, -40, CONSTANTS.HEIGHT + 40),
        vx: vx, vy: vy, color: color, size: size, life: life, maxLife: life
      });
    }

    function spawnBurst(x, y, color, count, speed) {
      var n = Math.min(count || 8, 14);
      var spd = speed || 140;
      for (var i = 0; i < n; i++) {
        var ang = (Math.PI * 2 * i) / n + ((state.frame % 7) * 0.08);
        var mag = spd * (0.65 + ((i * 37) % 10) * 0.05);
        addParticle(x, y, Math.cos(ang) * mag, Math.sin(ang) * mag, color, 3 + (i % 3), 0.26 + (i % 3) * 0.06);
      }
    }

    function addScore(points) {
      var mult = state.player.combo * (state.dailyModifier ? state.dailyModifier.scoreMult : 1.0);
      var gained = Math.max(1, Math.round(points * mult));
      state.score += gained;
      return gained;
    }

    function boostCombo(amount) {
      state.player.combo = clamp(state.player.combo + (amount || 1), 1, 12);
      state.player.comboTimer = 4.0;
      if (state.player.combo > state.maxCombo) state.maxCombo = state.player.combo;
    }

    function getSectorDef(sectorNum) {
      var idx = clampInt(sectorNum, 1, SECTORS.length) - 1;
      return SECTORS[idx];
    }

    function getWorldDefForState() {
      if (state.mode === 'endless') {
        return WORLDS[(state.endlessWave - 1) % WORLDS.length];
      }
      return WORLDS[state.sectorDef.world - 1];
    }

    function reset(opts) {
      var cfg = opts || options || {};
      var mode = cfg.mode === 'daily' ? 'daily' : 'arcade';
      var date = null;
      var seed = 0;
      var dailyMod = null;

      if (cfg.code) {
        var decoded = decodeChallengeCode(cfg.code);
        if (decoded) {
          mode = decoded.mode === 'daily' ? 'daily' : 'arcade';
          date = decoded.date;
          seed = decoded.seed;
          cfg = Object.assign({}, cfg, { startSector: clampInt(decoded.startSector, 1, CONSTANTS.FREE_TIER_SECTORS) });
        }
      }

      // the code alone is enough: seed and power come from it
      if (decoded) cfg = Object.assign({}, cfg, { seed: decoded.seed, startingPower: decoded.startingPower || null });

      if (mode === 'daily') {
        date = isValidDateString(date || cfg.date) ? (date || cfg.date) : getTodayDateString();
        seed = dateToDailySeed(date);
        dailyMod = getDailyModifier(date);
      } else {
        seed = ((cfg.seed === undefined ? 20261225 : Number(cfg.seed)) >>> 0) || 1;
      }

      var startSec = clampInt(cfg.startSector || 1, 1, CONSTANTS.FREE_TIER_SECTORS);
      var maxSec = cfg.maxSector ? clampInt(cfg.maxSector, startSec, CONSTANTS.FREE_TIER_SECTORS) : CONSTANTS.FREE_TIER_SECTORS;
      var startingPower = POWERUPS[cfg.startingPower] ? cfg.startingPower : null;
      var challengeCode = encodeChallengeCode({ mode: mode, date: date, seed: seed, startSector: startSec, startingPower: startingPower });
      var inheritedLosses = {};
      var srcLosses = cfg.bossLosses || (state && state.bossLosses) || null;
      if (srcLosses && typeof srcLosses === 'object') {
        for (var lk in srcLosses) {
          if (Object.prototype.hasOwnProperty.call(srcLosses, lk) && Number(srcLosses[lk]) > 0) {
            inheritedLosses[Number(lk)] = Number(srcLosses[lk]);
          }
        }
      }

      var initSectorKey = mode === 'endless' ? 1001 : startSec;
      rng = mulberry32(hashWaveSeed(seed, initSectorKey, 0));
      dropRng = mulberry32((seed ^ 0x51f15e1d) >>> 0);
      powerupRng = mulberry32((seed ^ 0x6c8e9cf5) >>> 0);
      nextEntityId = 1;

      var secDef = getSectorDef(startSec);
      var priorBossLosses = secDef.bossId ? (inheritedLosses[startSec] || 0) : 0;
      var mercyBonus = priorBossLosses >= 2;
      var initMaxHp = mercyBonus ? 6 : 5;
      var initTip = mercyBonus && BOSSES[secDef.bossId] ? BOSSES[secDef.bossId].defeatTip : null;

      state = {
        mode: mode,
        date: date,
        seed: seed,
        challengeCode: challengeCode,
        dailyModifier: dailyMod,
        status: 'playing',
        time: 0,
        frame: 0,
        score: 0,
        maxCombo: 1,
        kills: 0,
        shardsCollected: 0,
        bossesDefeated: 0,
        bossFightDurations: [],
        bossLosses: inheritedLosses,
        activeBossTip: initTip,
        bonusHeartActive: mercyBonus,
        seenEnemyTypes: {},
        sector: startSec,
        maxSector: maxSec,
        sectorDef: secDef,
        worldDef: WORLDS[Math.min(WORLDS.length - 1, secDef.world - 1)],
        sectorTimer: 0,
        sectorDamageTaken: 0,
        flawlessSectors: [],
        startingPower: startingPower,
        endlessWave: 1,
        endlessWaveDuration: 22,
        sectorBannerTimer: 1.4,
        waveNumber: 1,
        sectorWaveSeq: 0,
        spawnTimer: 0.35,
        powerupSpawnTimer: 8.8,
        powerupCycleIndex: Math.floor(powerupRand() * POWERUP_ORDER.length),
        empWave: null,
        hitStop: 0,
        screenShake: { intensity: 0, timer: 0 },
        scrollOffset: 0,
        polarityForce: 0,
        frozenLane: -1,
        player: {
          x: CONSTANTS.LANES[1],
          y: CONSTANTS.PLAYER_Y,
          vx: 0,
          targetX: CONSTANTS.LANES[1],
          radius: CONSTANTS.PLAYER_RADIUS,
          hp: initMaxHp,
          maxHp: initMaxHp,
          invulnTimer: 0,
          chillTimer: 0,
          fireCooldown: 0.1,
          combo: 1,
          comboTimer: 0,
          empCharges: 1,
          maxEmpCharges: 3,
          empMeter: 0,
          speedGateTimer: 0,
          overchargeTimer: 0,
          magnetTimer: 0,
          shieldTimer: 0,
          shieldHits: 0,
          levels: { overcharge: 0, magnet: 0, shield: 0, emp: 1 }
        },
        bullets: [],
        enemyBullets: [],
        enemies: [],
        pickups: [],
        shards: [],
        particles: [],
        boss: null,
        events: [],
        eventDigest: 2166136261 >>> 0,
        eventCount: 0,
        telemetry: {
          timeSinceLastHazardSpawn: 0,
          maxSpawnGap: 0,
          emptyScreenTime: 0,
          maxEmptyScreenGap: 0,
          maxEmptyGap: 0,
          minSpawnSeparation: 9999,
          peakEntities: 0
        }
      };

      if (dailyMod && dailyMod.startPowerup) applyPowerup(dailyMod.startPowerup, true);
      if (startingPower) {
        applyPowerup(startingPower, false);
        pushEvent('loadout_selected', { power: startingPower, sector: startSec });
      }

      pushEvent('run_start', { mode: mode, seed: seed, sector: startSec });
      spawnSectorDebutWave();
      return state;
    }

    function startSector(sectorNum, opts) {
      var o = opts || {};
      var targetSec = clampInt(sectorNum || 1, 1, CONSTANTS.FREE_TIER_SECTORS);
      var reqMode = o.mode || (state ? state.mode : 'arcade');
      return reset({
        mode: reqMode === 'daily' ? 'daily' : 'arcade',
        seed: o.seed !== undefined ? o.seed : (state ? state.seed : 20261225),
        date: o.date !== undefined ? o.date : (state ? state.date : null),
        startSector: targetSec,
        maxSector: clampInt(o.maxSector !== undefined ? o.maxSector : CONSTANTS.FREE_TIER_SECTORS, targetSec, CONSTANTS.FREE_TIER_SECTORS),
        startingPower: o.startingPower || null,
        bossLosses: o.bossLosses !== undefined ? o.bossLosses : (state ? state.bossLosses : null)
      });
    }

    function spawnSectorDebutWave() {
      var intro = state.sectorDef.introduces;
      if (intro && intro.indexOf('boss:') !== 0) {
        spawnEnemy(intro);
        var altLane = randInt(0, 2);
        if (intro !== 'speed_gate' && state.sector >= 2) {
          spawnEnemy('speed_gate', { x: CONSTANTS.LANES[altLane], y: -90 });
        }
      } else {
        spawnEnemy('scout_drone', { x: CONSTANTS.LANES[randInt(0, 2)], y: -36 });
      }
      state.telemetry.timeSinceLastHazardSpawn = 0;
    }

    function spawnEnemy(type, opts) {
      if (state.enemies.length >= CONSTANTS.LIMITS.ENEMIES) return null;
      var o = opts || {};
      var sec = state.mode === 'endless' ? (12 + state.endlessWave * 3) : state.sector;
      var gentle = state.mode !== 'endless' && sec <= 3;
      var spd = state.sectorDef.speedScale * (state.mode === 'endless' ? (1 + state.endlessWave * 0.035) : 1.0);
      var id = nextEntityId++;
      var entity = null;

      if (type === 'scout_drone') {
        var sdLane = o.lane !== undefined ? o.lane : randInt(0, 2);
        var sdHp = gentle ? 18 : (24 + Math.min(sec, 40) * 0.9);
        entity = {
          id: id, type: 'scout_drone',
          x: o.x !== undefined ? o.x : CONSTANTS.LANES[sdLane], y: o.y !== undefined ? o.y : -30,
          vx: o.vx !== undefined ? o.vx : randRange(-14, 14),
          vy: (o.vy !== undefined ? o.vy : (gentle ? 128 : 158)) * spd * 0.9,
          radius: 17, hp: sdHp, maxHp: sdHp, destructible: true,
          fireTimer: gentle ? 2.8 : 1.5, score: 110
        };
      } else if (type === 'laser_barrier') {
        var wide = o.wide !== undefined ? o.wide : (!gentle && sec >= 6 && rand() < 0.36);
        var width = wide ? 184 : (gentle ? 104 : 122);
        var minCenter = 30 + width * 0.5;
        var maxCenter = CONSTANTS.WIDTH - 30 - width * 0.5;
        var x = o.x !== undefined ? clamp(o.x, minCenter, maxCenter) : randRange(minCenter, maxCenter);
        var vxMag = (o.vx !== undefined ? Math.abs(o.vx) : randRange(gentle ? 34 : 52, gentle ? 52 : 92)) * (0.9 + Math.min(sec, 35) * 0.014);
        var vx = o.vx !== undefined ? o.vx : (rand() < 0.5 ? -vxMag : vxMag);
        entity = {
          id: id, type: 'laser_barrier',
          x: x, y: o.y !== undefined ? o.y : -34,
          vx: vx, vy: (o.vy !== undefined ? o.vy : (gentle ? 142 : 172 + Math.min(sec, 45) * 2.0)) * spd * 0.9,
          width: width, height: 18, radius: 18,
          hp: 9999, maxHp: 9999, destructible: false, phase: randRange(0, 6.28), score: 130
        };
      } else if (type === 'gauss_sweeper') {
        // World 3 magnetic sweeping barrier (faster lateral arc + polarity pull)
        var gw = 148;
        var gMin = 30 + gw * 0.5;
        var gMax = CONSTANTS.WIDTH - 30 - gw * 0.5;
        entity = {
          id: id, type: 'gauss_sweeper',
          x: o.x !== undefined ? clamp(o.x, gMin, gMax) : randRange(gMin, gMax),
          y: o.y !== undefined ? o.y : -34,
          vx: (rand() < 0.5 ? -1 : 1) * (108 + Math.min(sec, 40)),
          vy: (o.vy !== undefined ? o.vy : 176) * spd * 0.9,
          width: gw, height: 18, radius: 18, polarity: rand() < 0.5 ? -1 : 1,
          hp: 9999, maxHp: 9999, destructible: false, phase: 0, score: 220
        };
      } else if (type === 'homing_spark') {
        var sx = o.x !== undefined ? o.x : CONSTANTS.LANES[randInt(0, 2)] + randRange(-32, 32);
        var hHp = gentle ? 14 : (22 + Math.min(sec, 40) * 1.0);
        entity = {
          id: id, type: 'homing_spark',
          x: clamp(sx, CONSTANTS.MIN_X, CONSTANTS.MAX_X), y: o.y !== undefined ? o.y : -28,
          vx: o.vx || 0, vy: (o.vy !== undefined ? o.vy : (gentle ? 156 : 194 + Math.min(sec, 40) * 1.8)) * spd * 0.9,
          radius: 15, hp: hHp, maxHp: hHp, destructible: true,
          homingSpeed: gentle ? 42 : (72 + Math.min(sec, 40) * 1.2), phase: randRange(0, 6.28), score: 140
        };
      } else if (type === 'twin_spark') {
        // Sector 8 debut: linked pair of nimble seekers
        var tsLane = o.lane !== undefined ? o.lane : randInt(0, 2);
        var tsHp = 26 + Math.min(sec, 40) * 0.9;
        entity = {
          id: id, type: 'twin_spark',
          x: CONSTANTS.LANES[tsLane], y: o.y !== undefined ? o.y : -28,
          vx: 0, vy: (o.vy !== undefined ? o.vy : 190) * spd * 0.9,
          radius: 15, hp: tsHp, maxHp: tsHp, destructible: true,
          homingSpeed: 74, phase: randRange(0, 6.28), score: 165
        };
      } else if (type === 'armored_core') {
        var cx = o.x !== undefined ? o.x : CONSTANTS.LANES[randInt(0, 2)];
        var cHp = gentle ? 34 : (46 + Math.min(sec, 45) * 1.8);
        entity = {
          id: id, type: 'armored_core',
          x: clamp(cx, CONSTANTS.MIN_X + 12, CONSTANTS.MAX_X - 12), y: o.y !== undefined ? o.y : -40,
          vx: o.vx !== undefined ? o.vx : randRange(-16, 16),
          vy: (o.vy !== undefined ? o.vy : (gentle ? 100 : 118 + Math.min(sec, 40) * 1.2)) * spd * 0.9,
          radius: 24, hp: cHp, maxHp: cHp, destructible: true, rot: 0,
          fireTimer: gentle ? 2.4 : Math.max(0.95, 1.55 - sec * 0.015), score: 260
        };
      } else if (type === 'pulse_turret') {
        // Sector 9 debut: 2-shot spread sentinel
        var ptLane = o.lane !== undefined ? o.lane : randInt(0, 2);
        var ptHp = 44 + Math.min(sec, 45) * 1.4;
        entity = {
          id: id, type: 'pulse_turret',
          x: o.x !== undefined ? o.x : CONSTANTS.LANES[ptLane], y: o.y !== undefined ? o.y : -36,
          vx: 0, vy: (o.vy !== undefined ? o.vy : 114) * spd * 0.9,
          radius: 22, hp: ptHp, maxHp: ptHp, destructible: true,
          fireTimer: 0.95, rot: 0, score: 270
        };
      } else if (type === 'speed_gate') {
        var gx = o.x !== undefined ? o.x : CONSTANTS.LANES[randInt(0, 2)];
        entity = {
          id: id, type: 'speed_gate',
          x: clamp(gx, CONSTANTS.MIN_X + 20, CONSTANTS.MAX_X - 20), y: o.y !== undefined ? o.y : -30,
          vx: 0, vy: (o.vy !== undefined ? o.vy : 178) * spd * 0.9,
          width: 96, height: 22, radius: 34, hp: 1, maxHp: 1, destructible: false, triggered: false, score: 180
        };
      } else if (type === 'frost_turret') {
        var fLane = o.lane !== undefined ? o.lane : randInt(0, 2);
        var fHp = 44 + Math.min(sec, 40) * 1.4;
        entity = {
          id: id, type: 'frost_turret',
          x: o.x !== undefined ? o.x : CONSTANTS.LANES[fLane], y: o.y !== undefined ? o.y : -36,
          vx: 0, vy: (o.vy !== undefined ? o.vy : 114) * spd * 0.9,
          radius: 22, hp: fHp, maxHp: fHp, destructible: true,
          fireTimer: 0.85, rot: 0, score: 280
        };
      } else if (type === 'ice_shatter_wall') {
        var crackLane = o.crackLane !== undefined ? clampInt(o.crackLane, 0, 2) : randInt(0, 2);
        var crackHp = 26 + Math.min(sec, 35) * 0.55;
        entity = {
          id: id, type: 'ice_shatter_wall',
          x: CONSTANTS.LANES[crackLane], y: o.y !== undefined ? o.y : -32,
          vx: 0, vy: (o.vy !== undefined ? o.vy : 116) * spd * 0.86,
          crackLane: crackLane, crackX: CONSTANTS.LANES[crackLane],
          shattered: false, width: 420, height: 22, radius: 36,
          hp: crackHp, maxHp: crackHp, destructible: true, score: 300
        };
      } else if (type === 'cryo_mine') {
        var mLane = o.lane !== undefined ? o.lane : randInt(0, 2);
        var mHp = 30 + Math.min(sec, 35) * 0.9;
        entity = {
          id: id, type: 'cryo_mine',
          x: o.x !== undefined ? o.x : CONSTANTS.LANES[mLane], y: o.y !== undefined ? o.y : -30,
          vx: 0, vy: (o.vy !== undefined ? o.vy : 142) * spd * 0.9,
          radius: 18, pulseRadius: 50, pulsePhase: randRange(0, 6.28),
          hp: mHp, maxHp: mHp, destructible: true, score: 220
        };
      } else if (type === 'ice_lancer') {
        // Sector 18 debut: fast high-speed vertical cryo spear with lane telegraph
        var ilLane = o.lane !== undefined ? o.lane : randInt(0, 2);
        entity = {
          id: id, type: 'ice_lancer',
          x: CONSTANTS.LANES[ilLane], y: o.y !== undefined ? o.y : -34,
          vx: 0, vy: (o.vy !== undefined ? o.vy : 265) * spd * 0.9,
          radius: 16, hp: 28, maxHp: 28, destructible: true, score: 250
        };
      } else if (type === 'polarity_drone') {
        var pLane = o.lane !== undefined ? o.lane : randInt(0, 2);
        var pHp = 42 + Math.min(sec, 45) * 1.2;
        entity = {
          id: id, type: 'polarity_drone',
          x: o.x !== undefined ? o.x : CONSTANTS.LANES[pLane], y: o.y !== undefined ? o.y : -34,
          vx: 0, vy: (o.vy !== undefined ? o.vy : 126) * spd * 0.9,
          polarity: o.polarity !== undefined ? o.polarity : (rand() < 0.5 ? -1 : 1),
          pullStrength: 145, radius: 22, hp: pHp, maxHp: pHp, destructible: true, phase: 0, score: 290
        };
      } else if (type === 'twin_rail_arc') {
        var safeL = o.safeLane !== undefined ? clampInt(o.safeLane, 0, 2) : randInt(0, 2);
        entity = {
          id: id, type: 'twin_rail_arc',
          x: CONSTANTS.WIDTH * 0.5, y: o.y !== undefined ? o.y : -34,
          vx: 0, vy: (o.vy !== undefined ? o.vy : 148) * spd * 0.88,
          safeLane: safeL, switchTimer: 1.2, height: 20, radius: 20,
          hp: 9999, maxHp: 9999, destructible: false, score: 210
        };
      } else if (type === 'splitter_orb') {
        var spLane = o.lane !== undefined ? o.lane : randInt(0, 2);
        var spHp = 36 + Math.min(sec, 45) * 1.1;
        entity = {
          id: id, type: 'splitter_orb',
          x: o.x !== undefined ? o.x : CONSTANTS.LANES[spLane], y: o.y !== undefined ? o.y : -32,
          vx: randRange(-20, 20), vy: (o.vy !== undefined ? o.vy : 136) * spd * 0.9,
          radius: 21, hp: spHp, maxHp: spHp, destructible: true, rot: 0, score: 270
        };
      } else if (type === 'phase_stalker') {
        var psLane = o.lane !== undefined ? o.lane : randInt(0, 2);
        var psHp = 40 + Math.min(sec, 45) * 1.1;
        entity = {
          id: id, type: 'phase_stalker',
          x: o.x !== undefined ? o.x : CONSTANTS.LANES[psLane], y: o.y !== undefined ? o.y : -34,
          vx: 0, vy: (o.vy !== undefined ? o.vy : 154) * spd * 0.9,
          phased: true, phaseTimer: 0.9, radius: 20, hp: psHp, maxHp: psHp, destructible: true, score: 310
        };
      } else if (type === 'mirror_decoy') {
        var fakeLane = o.fakeLane !== undefined ? clampInt(o.fakeLane, 0, 2) : (rand() < 0.5 ? 0 : 2);
        var realLane = 2 - fakeLane;
        entity = {
          id: id, type: 'mirror_decoy',
          x: CONSTANTS.LANES[fakeLane], y: o.y !== undefined ? o.y : -32,
          fakeLane: fakeLane, realLane: realLane, flipped: false, flipY: 265,
          vx: 0, vy: (o.vy !== undefined ? o.vy : 172) * spd * 0.9,
          radius: 22, hp: 36 + Math.min(sec, 45) * 0.8, maxHp: 36 + Math.min(sec, 45) * 0.8, destructible: true, score: 260
        };
      } else if (type === 'gravity_well') {
        var gwLane = o.lane !== undefined ? o.lane : randInt(0, 2);
        var gwHp = 48 + Math.min(sec, 45) * 1.1;
        entity = {
          id: id, type: 'gravity_well',
          x: o.x !== undefined ? o.x : CONSTANTS.LANES[gwLane], y: o.y !== undefined ? o.y : -36,
          vx: 0, vy: (o.vy !== undefined ? o.vy : 112) * spd * 0.88,
          warpRadius: 195, warpStrength: 260, rot: 0,
          radius: 24, hp: gwHp, maxHp: gwHp, destructible: true, fireTimer: 0.95, score: 320
        };
      } else if (type === 'phantom_sniper') {
        // Sector 38 debut: fast aimed sniper shot from upper screen
        var snLane = o.lane !== undefined ? o.lane : randInt(0, 2);
        entity = {
          id: id, type: 'phantom_sniper',
          x: CONSTANTS.LANES[snLane], y: o.y !== undefined ? o.y : -34,
          vx: 0, vy: (o.vy !== undefined ? o.vy : 118) * spd * 0.88,
          radius: 20, hp: 46, maxHp: 46, destructible: true, fireTimer: 0.78, score: 330
        };
      } else if (type === 'aegis_walker') {
        var awLane = o.lane !== undefined ? o.lane : randInt(0, 2);
        var awHp = 38 + Math.min(sec, 50) * 0.45;
        entity = {
          id: id, type: 'aegis_walker',
          x: o.x !== undefined ? o.x : CONSTANTS.LANES[awLane], y: o.y !== undefined ? o.y : -38,
          vx: 0, vy: (o.vy !== undefined ? o.vy : 108) * spd * 0.86,
          frontShield: true, shieldHp: 22, radius: 23, hp: awHp, maxHp: awHp, destructible: true,
          fireTimer: 1.25, score: 340
        };
      } else if (type === 'prism_laser') {
        var plSafe = o.safeLane !== undefined ? clampInt(o.safeLane, 0, 2) : randInt(0, 2);
        entity = {
          id: id, type: 'prism_laser',
          x: CONSTANTS.WIDTH * 0.5, y: o.y !== undefined ? o.y : -30,
          vx: 0, vy: (o.vy !== undefined ? o.vy : 150) * spd * 0.86,
          safeLane: plSafe, sweepTimer: 1.35, height: 18, radius: 20,
          hp: 9999, maxHp: 9999, destructible: false, score: 250
        };
      } else if (type === 'vortex_core') {
        var vcLane = o.lane !== undefined ? o.lane : randInt(0, 2);
        var vcHp = 38 + Math.min(sec, 50) * 0.45;
        entity = {
          id: id, type: 'vortex_core',
          x: o.x !== undefined ? o.x : CONSTANTS.LANES[vcLane], y: o.y !== undefined ? o.y : -38,
          vx: 0, vy: (o.vy !== undefined ? o.vy : 104) * spd * 0.86,
          orbitAngle: 0, orbitNodes: 2, nodeHp: 14,
          radius: 23, hp: vcHp, maxHp: vcHp, destructible: true,
          fireTimer: 1.2, score: 360
        };
      } else if (type === 'nova_mine') {
        // Sector 47 debut: radial burst mine firing 4 diagonal bolts when mid-screen
        var nmLane = o.lane !== undefined ? o.lane : randInt(0, 2);
        entity = {
          id: id, type: 'nova_mine',
          x: CONSTANTS.LANES[nmLane], y: o.y !== undefined ? o.y : -30,
          vx: 0, vy: (o.vy !== undefined ? o.vy : 138) * spd * 0.86,
          radius: 19, hp: 34, maxHp: 34, destructible: true, burstDone: false, score: 350
        };
      } else if (type === 'singularity_rift') {
        // Sector 49 debut: elite gravity pull + twin bolt emitter
        var srLane = o.lane !== undefined ? o.lane : randInt(0, 2);
        entity = {
          id: id, type: 'singularity_rift',
          x: CONSTANTS.LANES[srLane], y: o.y !== undefined ? o.y : -36,
          vx: 0, vy: (o.vy !== undefined ? o.vy : 108) * spd * 0.86,
          polarity: rand() < 0.5 ? -1 : 1, pullStrength: 85,
          radius: 23, hp: 46, maxHp: 46, destructible: true, fireTimer: 1.45, rot: 0, score: 400
        };
      }

      if (entity) {
        // Enforce minimum 60px vertical separation in same lane against enemies & pickups
        var sepPasses = 0;
        var adjusted = true;
        while (adjusted && sepPasses < 8) {
          adjusted = false;
          sepPasses += 1;
          for (var si0 = 0; si0 < state.enemies.length; si0++) {
            var oe = state.enemies[si0];
            var sameLane = Math.abs(entity.x - oe.x) < 68 || entity.type === 'ice_shatter_wall' || oe.type === 'ice_shatter_wall' || entity.type === 'twin_rail_arc' || oe.type === 'twin_rail_arc' || entity.type === 'prism_laser' || oe.type === 'prism_laser';
            if (sameLane && Math.abs(entity.y - oe.y) < 62) {
              entity.y = Math.min(entity.y, oe.y - 64);
              adjusted = true;
            }
          }
          for (var sp0 = 0; sp0 < state.pickups.length; sp0++) {
            var op = state.pickups[sp0];
            if (Math.abs(entity.x - op.x) < 68 && Math.abs(entity.y - op.y) < 62) {
              entity.y = Math.min(entity.y, op.y - 64);
              adjusted = true;
            }
          }
        }
        for (var si1 = 0; si1 < state.enemies.length; si1++) {
          var oe1 = state.enemies[si1];
          if (Math.abs(entity.x - oe1.x) < 68) {
            var dy1 = Math.abs(entity.y - oe1.y);
            if (dy1 < state.telemetry.minSpawnSeparation) state.telemetry.minSpawnSeparation = dy1;
          }
        }
        for (var sp1 = 0; sp1 < state.pickups.length; sp1++) {
          var op1 = state.pickups[sp1];
          if (Math.abs(entity.x - op1.x) < 68) {
            var dy2 = Math.abs(entity.y - op1.y);
            if (dy2 < state.telemetry.minSpawnSeparation) state.telemetry.minSpawnSeparation = dy2;
          }
        }
        state.enemies.push(entity);
        state.seenEnemyTypes[entity.type] = state.seenEnemyTypes[entity.type] || state.sector;
        state.telemetry.timeSinceLastHazardSpawn = 0;
      }
      return entity;
    }

    function spawnPowerup(type, x, y) {
      var pType = POWERUPS[type] ? type : POWERUP_ORDER[state.powerupCycleIndex % POWERUP_ORDER.length];
      if (!POWERUPS[type]) state.powerupCycleIndex = (state.powerupCycleIndex + 1) % POWERUP_ORDER.length;
      var dropX = x !== undefined ? x : CONSTANTS.LANES[powerupInt(0, 2)];
      if (state.pickups.length >= CONSTANTS.LIMITS.PICKUPS) return null;
      var pickup = {
        id: nextEntityId++,
        type: pType,
        x: clamp(dropX, CONSTANTS.MIN_X, CONSTANTS.MAX_X),
        y: y !== undefined ? y : -24,
        vy: 138,
        radius: 19,
        pulse: 0
      };
      if (y === undefined || y < 0) {
        var pPasses = 0;
        var pAdj = true;
        while (pAdj && pPasses < 8) {
          pAdj = false;
          pPasses += 1;
          for (var pe0 = 0; pe0 < state.enemies.length; pe0++) {
            var e0 = state.enemies[pe0];
            if (Math.abs(pickup.x - e0.x) < 68 && Math.abs(pickup.y - e0.y) < 62) {
              pickup.y = Math.min(pickup.y, e0.y - 64);
              pAdj = true;
            }
          }
          for (var pp0 = 0; pp0 < state.pickups.length; pp0++) {
            var pk0 = state.pickups[pp0];
            if (Math.abs(pickup.x - pk0.x) < 68 && Math.abs(pickup.y - pk0.y) < 62) {
              pickup.y = Math.min(pickup.y, pk0.y - 64);
              pAdj = true;
            }
          }
        }
      }
      state.pickups.push(pickup);
      return pickup;
    }

    function spawnShard(x, y, vx, vy) {
      if (state.shards.length >= CONSTANTS.LIMITS.SHARDS) return null;
      var shard = {
        id: nextEntityId++,
        x: clamp(x, 24, CONSTANTS.WIDTH - 24),
        y: clamp(y, -30, CONSTANTS.HEIGHT - 20),
        vx: vx !== undefined ? vx : dropRange(-50, 50),
        vy: vy !== undefined ? vy : dropRange(70, 140),
        radius: 8,
        value: 35
      };
      state.shards.push(shard);
      return shard;
    }

    function spawnEnemyBullet(x, y, vx, vy, radius, color, chill) {
      if (state.enemyBullets.length >= CONSTANTS.LIMITS.ENEMY_BULLETS) return null;
      var b = {
        id: nextEntityId++, x: x, y: y, vx: vx, vy: vy,
        radius: radius || 7, color: color || '#ff3864', chill: !!chill
      };
      state.enemyBullets.push(b);
      return b;
    }

    function createBossPylons(hpEach) {
      return [
        { x: CONSTANTS.LANES[0], y: 188, lane: 0, radius: 22, hp: hpEach, maxHp: hpEach, alive: true },
        { x: CONSTANTS.LANES[2], y: 188, lane: 2, radius: 22, hp: hpEach, maxHp: hpEach, alive: true }
      ];
    }

    function createBossDecoys(realLane) {
      var arr = [];
      for (var l = 0; l < 3; l++) {
        arr.push({ lane: l, x: CONSTANTS.LANES[l], y: 142, isReal: l === realLane, alive: true, radius: 34 });
      }
      return arr;
    }

    function spawnBoss(bossId) {
      var def = BOSSES[bossId];
      if (!def) return null;
      var scale = state.mode === 'endless' ? (1 + (state.endlessWave - 1) * 0.12) : 1.0;
      var hp = Math.round(def.maxHp * scale);

      var boss = {
        id: def.id, name: def.name, title: def.title, mechanic: def.mechanic,
        x: CONSTANTS.WIDTH * 0.5, y: -70, targetY: 136,
        vx: def.id === 'arc_warden' ? 58 : 78,
        radius: def.radius, hp: hp, maxHp: hp,
        maxDps: def.maxDps, dpsBudget: def.maxDps * 0.35, phaseArmorTimer: 0,
        spawnTime: state.time,
        color: def.color, accent: def.accent,
        phase: 1, phaseThresholds: def.phases.slice(),
        attackTimer: 0.62, attackIndex: 0, rot: 0, flashTimer: 0, score: def.score,
        openLane: 1, exposedBack: false, shieldActive: false, shieldTimer: 0,
        icePylons: null, twinCores: null, polarityDir: 0, disruptedTimer: 0,
        reflectionCrystal: null, shieldCrackedTimer: 0, beamSafeLane: 1,
        decoys: null, realLane: 1, teleportTimer: 2.2,
        frontPlateActive: false, plateBrokenTimer: 0
      };

      if (def.id === 'glacier_titan' || def.id === 'singularity_sovereign') {
        boss.icePylons = createBossPylons(58);
        state.frozenLane = 0;
      }
      if (def.id === 'flux_twin') {
        var half = Math.round(hp * 0.5);
        boss.twinCores = [
          { lane: 0, x: CONSTANTS.LANES[0], y: 142, radius: 34, hp: half, maxHp: half },
          { lane: 2, x: CONSTANTS.LANES[2], y: 142, radius: 34, hp: hp - half, maxHp: hp - half }
        ];
      }
      if (def.id === 'coil_leviathan') boss.polarityDir = 1;
      if (def.id === 'prism_weaver') {
        boss.reflectionCrystal = { x: CONSTANTS.LANES[2], y: 196, radius: 22, hp: 62, maxHp: 62, alive: true };
        boss.beamSafeLane = 1;
      }
      if (def.id === 'mirage_phantom') {
        boss.realLane = 1;
        boss.decoys = createBossDecoys(1);
      }
      if (def.id === 'aegis_dreadnought') boss.frontPlateActive = true;

      state.boss = boss;
      state.telemetry.timeSinceLastHazardSpawn = 0;
      addShake(6, 0.35);
      pushEvent('boss_spawn', { id: def.id, name: def.name, sector: state.sector });
      return boss;
    }

    function applyPowerup(type, silent) {
      var def = POWERUPS[type];
      if (!def) return false;
      var p = state.player;
      p.levels[type] = clampInt(p.levels[type] + 1, 1, def.maxLevel);
      var lv = p.levels[type];

      if (type === 'overcharge') {
        p.overchargeTimer = Math.max(p.overchargeTimer, def.baseDuration + (lv - 1) * 1.5);
      } else if (type === 'magnet') {
        p.magnetTimer = Math.max(p.magnetTimer, def.baseDuration + (lv - 1) * 2.0);
      } else if (type === 'shield') {
        p.shieldTimer = Math.max(p.shieldTimer, def.baseDuration + (lv - 1) * 1.8);
        p.shieldHits = Math.max(p.shieldHits, 1 + Math.floor((lv - 1) / 2));
        p.chillTimer = 0;
      } else if (type === 'emp') {
        if (p.empCharges < p.maxEmpCharges) p.empCharges += 1;
        else addScore(250);
      }

      if (!silent) {
        addScore(150);
        boostCombo(1);
        spawnBurst(p.x, p.y, def.color, 12, 170);
        pushEvent('powerup', { type: type, level: lv });
      }
      return true;
    }

    function triggerEmp() {
      if (state.status !== 'playing') return false;
      var p = state.player;
      if (p.empCharges <= 0) return false;

      p.empCharges -= 1;
      var lv = Math.max(1, p.levels.emp);
      var clearedBullets = state.enemyBullets.length;
      state.enemyBullets.length = 0;

      var clearedEnemies = 0;
      var kept = [];
      for (var i = 0; i < state.enemies.length; i++) {
        var e = state.enemies[i];
        if (e.type === 'speed_gate') kept.push(e);
        else {
          clearedEnemies += 1;
          state.kills += 1;
          addScore(e.score || 120);
          spawnBurst(e.x, e.y, '#ff006e', 8, 170);
          spawnShard(e.x, e.y);
        }
      }
      state.enemies = kept;

      var bossHit = false;
      if (state.boss) {
        bossHit = true;
        var b = state.boss;
        b.disruptedTimer = Math.max(b.disruptedTimer, 3.8);
        b.shieldActive = false;
        b.shieldCrackedTimer = Math.max(b.shieldCrackedTimer, 4.5);
        b.plateBrokenTimer = Math.max(b.plateBrokenTimer, 4.5);
        if (b.icePylons) {
          for (var ip = 0; ip < b.icePylons.length; ip++) {
            b.icePylons[ip].hp = 0;
            b.icePylons[ip].alive = false;
          }
          state.frozenLane = -1;
        }
        // Cap Blast burst to 9% of boss maxHp so Blast feels chunky without insta-melting bosses
        var burst = Math.min(120 + (lv - 1) * 25, b.maxHp * 0.09);
        damageBoss(burst, true, { fromEmpAction: true });
      }

      state.empWave = { x: p.x, y: p.y, radius: 24, maxRadius: 560, alpha: 1.0 };
      boostCombo(1);
      addShake(10, 0.35);
      addHitStop(0.045);
      pushEvent('emp_blast', { level: lv, clearedBullets: clearedBullets, clearedEnemies: clearedEnemies, bossHit: bossHit });
      return true;
    }

    function damagePlayer(sourceType, applyChill) {
      var p = state.player;
      if (p.invulnTimer > 0) return false;

      if (p.shieldTimer > 0 && p.shieldHits > 0) {
        p.shieldHits -= 1;
        if (p.shieldHits <= 0) p.shieldTimer = 0;
        p.invulnTimer = 0.78;
        for (var i = state.enemyBullets.length - 1; i >= 0; i--) {
          var b = state.enemyBullets[i];
          var dx = b.x - p.x;
          var dy = b.y - p.y;
          if (dx * dx + dy * dy < 140 * 140) state.enemyBullets.splice(i, 1);
        }
        addShake(5, 0.2);
        spawnBurst(p.x, p.y, '#00f5d4', 12, 200);
        pushEvent('shield_absorb', { source: sourceType, shieldHitsLeft: p.shieldHits });
        return false;
      }

      p.hp = Math.max(0, p.hp - 1);
      state.sectorDamageTaken += 1;
      var effDmgSec = state.mode === 'endless' ? Math.min(50, 12 + state.endlessWave * 3) : state.sector;
      p.invulnTimer = effDmgSec <= 3 ? 1.40 : (effDmgSec === 10 ? 1.05 : 0.95);
      if (applyChill) p.chillTimer = 2.2;
      p.combo = 1;
      p.comboTimer = 0;
      addShake(9, 0.3);
      addHitStop(0.05);
      spawnBurst(p.x, p.y, '#ff0054', 14, 210);
      pushEvent('player_hit', { source: sourceType, hp: p.hp });

      if (p.hp <= 0) {
        state.status = 'gameover';
        if (state.mode !== 'endless' && state.sectorDef && state.sectorDef.bossId) {
          var prevL = state.bossLosses[state.sector] || 0;
          state.bossLosses[state.sector] = prevL + 1;
          if (state.bossLosses[state.sector] >= 2 && BOSSES[state.sectorDef.bossId]) {
            state.activeBossTip = BOSSES[state.sectorDef.bossId].defeatTip;
          }
        }
        pushEvent('game_over', { score: state.score, sector: state.sector, bossLosses: state.bossLosses[state.sector] || 0 });
      }
      return true;
    }

    function hasAlivePylons(boss) {
      if (!boss || !boss.icePylons) return false;
      for (var i = 0; i < boss.icePylons.length; i++) {
        if (boss.icePylons[i].alive) return true;
      }
      return false;
    }

    function damageBoss(amount, fromEmp, hitInfo) {
      var boss = state.boss;
      if (!boss) return false;
      var info = hitInfo || {};
      var dmg = amount;

      if (info.fromBullet && boss.phaseArmorTimer > 0) {
        return false;
      }

      if (!fromEmp) {
        if (boss.id === 'saw_drone' && boss.exposedBack) {
          dmg *= 1.3;
        } else if (boss.id === 'volt_overlord' && boss.shieldActive) {
          dmg *= 0.25;
        } else if ((boss.id === 'glacier_titan' || (boss.id === 'singularity_sovereign' && boss.phase === 1)) && hasAlivePylons(boss)) {
          dmg *= 0.22;
        } else if (boss.id === 'coil_leviathan' && boss.disruptedTimer > 0) {
          dmg *= 1.35;
        } else if (boss.id === 'prism_weaver' && boss.reflectionCrystal && boss.reflectionCrystal.alive && boss.shieldCrackedTimer <= 0) {
          dmg *= 0.22;
        } else if (boss.id === 'aegis_dreadnought' && boss.frontPlateActive && boss.plateBrokenTimer <= 0) {
          var isOver = !!info.overcharge;
          var isFlank = typeof info.bulletX === 'number' && Math.abs(info.bulletX - boss.x) >= 20;
          if (isOver) { boss.plateBrokenTimer = 4.0; dmg *= 1.1; }
          else if (isFlank) { dmg *= 1.05; }
          else { dmg *= 0.15; }
        }
      }

      // Adaptive boss DPS budget during live bullet hits so bosses hold out meaningfully (>= 15s / >= 20s!)
      if (info.fromBullet) {
        if (boss.dpsBudget <= 0) return false;
        if (dmg > boss.dpsBudget) dmg = boss.dpsBudget;
        boss.dpsBudget = Math.max(0, boss.dpsBudget - dmg);
      }

      if (boss.id === 'flux_twin' && boss.twinCores) {
        var c0 = boss.twinCores[0];
        var c1 = boss.twinCores[1];
        if (fromEmp || info.coreIndex === undefined) {
          c0.hp = Math.max(0, c0.hp - dmg * 0.5);
          c1.hp = Math.max(0, c1.hp - dmg * 0.5);
        } else {
          var idx = info.coreIndex === 1 ? 1 : 0;
          var target = boss.twinCores[idx];
          var other = boss.twinCores[1 - idx];
          var imbalance = other.hp - target.hp;
          var eff = imbalance > target.maxHp * 0.28 ? dmg * 0.45 : dmg;
          target.hp = Math.max(0, target.hp - eff);
        }
        boss.hp = Math.max(0, c0.hp + c1.hp);
      } else {
        boss.hp = Math.max(0, boss.hp - dmg);
      }

      boss.flashTimer = 0.08;

      var ratio = boss.hp / boss.maxHp;
      var newPhase = 1;
      for (var i = 1; i < boss.phaseThresholds.length; i++) {
        if (ratio <= boss.phaseThresholds[i]) newPhase = i + 1;
      }

      if (newPhase > boss.phase && boss.hp > 0) {
        boss.phase = newPhase;
        boss.phaseArmorTimer = 0.85;
        addShake(8, 0.32);
        addHitStop(0.04);
        spawnBurst(boss.x, boss.y, boss.accent, 14, 220);

        if (boss.id === 'volt_overlord') {
          boss.shieldActive = (boss.phase === 2);
          boss.shieldTimer = boss.phase === 2 ? 4.2 : 0;
        } else if (boss.id === 'glacier_titan') {
          boss.icePylons = createBossPylons(Math.round(boss.maxHp * 0.07));
          state.frozenLane = 2;
        } else if (boss.id === 'prism_weaver') {
          boss.reflectionCrystal = { x: CONSTANTS.LANES[0], y: 196, radius: 22, hp: 100, maxHp: 100, alive: true };
          boss.shieldCrackedTimer = 0;
        } else if (boss.id === 'mirage_phantom') {
          boss.realLane = (boss.realLane + 1) % 3;
          boss.decoys = createBossDecoys(boss.realLane);
        } else if (boss.id === 'singularity_sovereign') {
          boss.icePylons = null;
          state.frozenLane = -1;
          boss.polarityDir = 0;
          boss.decoys = null;
          if (boss.phase === 2) boss.polarityDir = 1;
          else if (boss.phase === 3) {
            boss.realLane = 2;
            boss.decoys = createBossDecoys(2);
          }
        }

        pushEvent('boss_phase', { id: boss.id, phase: boss.phase, hp: Math.round(boss.hp) });
        spawnPowerup('emp', clamp(boss.x, 90, CONSTANTS.WIDTH - 90), boss.y + 30);
      }

      if (boss.hp <= 0) {
        var defeated = boss;
        var fightDur = round3(Math.max(0, state.time - defeated.spawnTime));
        state.bossFightDurations.push({ id: defeated.id, sector: state.sector, duration: fightDur });
        state.boss = null;
        state.frozenLane = -1;
        state.polarityForce = 0;
        state.bossesDefeated += 1;
        state.kills += 1;
        var gained = addScore(defeated.score);
        boostCombo(2);
        state.enemyBullets.length = 0;
        addShake(14, 0.5);
        addHitStop(0.06);
        spawnBurst(defeated.x, defeated.y, defeated.color, 16, 250);
        for (var s = 0; s < 6; s++) spawnShard(defeated.x + dropRange(-36, 36), defeated.y + dropRange(-20, 20));
        // Clear repeat-boss loss mercy counter once boss is defeated!
        if (state.bossLosses && state.bossLosses[state.sector]) {
          delete state.bossLosses[state.sector];
        }
        state.activeBossTip = null;
        state.bonusHeartActive = false;
        state.player.maxHp = 5;
        // Boss defeat restores +2 HP & +1 Blast charge
        state.player.hp = Math.min(state.player.maxHp, state.player.hp + 2);
        state.player.empCharges = Math.min(state.player.maxEmpCharges, state.player.empCharges + 1);
        pushEvent('boss_defeated', { id: defeated.id, name: defeated.name, score: gained, duration: fightDur, byEmp: !!fromEmp });
        advanceSector();
        return true;
      }
      return false;
    }

    function advanceSector() {
      if (state.mode === 'endless') {
        state.endlessWave += 1;
        state.sectorWaveSeq = 0;
      state.sinceGate = 0;
      state.lastGate = null;
        rng = mulberry32(hashWaveSeed(state.seed, 1000 + state.endlessWave, 0));
        state.sectorTimer = 0;
        state.sectorBannerTimer = 1.4;
        state.worldDef = getWorldDefForState();
        state.sectorDef = Object.assign({}, SECTORS[(state.endlessWave - 1) % SECTORS.length], {
          world: state.worldDef.id, biome: state.worldDef.biome, worldName: state.worldDef.name, palette: state.worldDef.palette
        });
        if (state.endlessWave % 2 === 0) state.player.hp = Math.min(state.player.maxHp, state.player.hp + 1);
        addScore(600 + state.endlessWave * 120);
        pushEvent('endless_wave_clear', { wave: state.endlessWave, biome: state.worldDef.biome });
        var remE = Math.max(0.12, 0.90 - state.telemetry.timeSinceLastHazardSpawn);
        state.spawnTimer = Math.min(state.spawnTimer, remE);
        return;
      }

      var clearedSector = state.sector;
      if (state.sectorDamageTaken === 0) {
        if (state.flawlessSectors.indexOf(clearedSector) === -1) state.flawlessSectors.push(clearedSector);
        addScore(400);
        pushEvent('flawless_medal', { sector: clearedSector });
      }

      if (state.sector >= state.maxSector) {
        state.status = 'victory';
        addScore(3500 + state.player.hp * 500 + state.flawlessSectors.length * 200);
        pushEvent('victory', { score: state.score, sector: state.sector, bossesDefeated: state.bossesDefeated });
        return;
      }

      state.sector += 1;
      state.sectorWaveSeq = 0;
      state.sinceGate = 0;
      state.lastGate = null;
      rng = mulberry32(hashWaveSeed(state.seed, state.sector, 0));
      state.sectorDef = getSectorDef(state.sector);
      state.worldDef = WORLDS[state.sectorDef.world - 1];
      state.sectorTimer = 0;
      state.sectorDamageTaken = 0;
      state.sectorBannerTimer = 1.4;
      state.waveNumber += 1;
      // Modest recovery: +1 HP per sector clear (max 5) so attrition matters across Worlds 2-5
      state.player.hp = Math.min(state.player.maxHp, state.player.hp + 1);
      addScore(500 + state.sector * 60);
      pushEvent('sector_clear', { nextSector: state.sector, name: state.sectorDef.name, biome: state.sectorDef.biome });
      var remainingBudget = Math.max(0.12, 0.88 - state.telemetry.timeSinceLastHazardSpawn);
      state.spawnTimer = Math.min(state.spawnTimer, remainingBudget);
      // Immediately showcase any newly introduced enemy/hazard on this sector
      if (state.sectorDef.introduces && state.sectorDef.introduces.indexOf('boss:') !== 0) {
        spawnEnemy(state.sectorDef.introduces);
      }
    }

    function hasActiveFullGate() {
      for (var i = 0; i < state.enemies.length; i++) {
        var t = state.enemies[i].type;
        if ((t === 'ice_shatter_wall' || t === 'twin_rail_arc' || t === 'prism_laser') && state.enemies[i].y < 520) return true;
      }
      return false;
    }

    // How long a wall needs to leave the upper 520 points, from its own speed in this sector.
    function gateClearSeconds() {
      var spd = state.sectorDef.speedScale * (state.mode === 'endless' ? (1 + state.endlessWave * 0.035) : 1.0);
      var ice = state.lastGate ? state.lastGate === 'ice_shatter_wall' : state.worldDef.enemies.indexOf('ice_shatter_wall') >= 0;
      return 560 / ((ice ? 99 : 129) * spd);
    }

    function getUnlockedPoolForCurrentSector() {
      var sec = state.mode === 'endless' ? 50 : state.sector;
      var wEnemies = state.worldDef.enemies;
      var pool = [];
      for (var i = 0; i < wEnemies.length; i++) {
        var t = wEnemies[i];
        var req = ENEMY_UNLOCK_SECTOR[t] || 1;
        if (sec >= req) pool.push(t);
      }
      if (state.worldDef.id >= 2) {
        pool.push('speed_gate');
        if (pool.length < 3) {
          pool.push('scout_drone');
          pool.push('laser_barrier');
        }
      }
      if (pool.length === 0) pool.push('scout_drone');
      return pool;
    }

    function spawnWave() {
      var sec = state.mode === 'endless' ? (12 + state.endlessWave * 3) : state.sector;
      // Planned, not looked up on the screen: the same code brings the same enemies whatever a player shot away.
      // sinceGate adds up the planned gaps between waves. A sector starts at 0, because a wall of the one before may still be there.
      var gateBusy = (state.sinceGate || 0) < gateClearSeconds();
      var pool = getUnlockedPoolForCurrentSector();
      state.waveNumber += 1;
      state.sectorWaveSeq = (state.sectorWaveSeq || 0) + 1;
      var waveSectorKey = state.mode === 'endless' ? (1000 + state.endlessWave) : state.sector;
      rng = mulberry32(hashWaveSeed(state.seed, waveSectorKey, state.sectorWaveSeq));

      // Bias slightly toward the newest unlocked enemy on novelty sectors!
      var intro = state.sectorDef.introduces;
      var chosen;
      if (intro && intro.indexOf('boss:') !== 0 && rand() < 0.38) {
        chosen = intro;
      } else {
        chosen = pool[randInt(0, pool.length - 1)];
      }

      if (gateBusy && (chosen === 'ice_shatter_wall' || chosen === 'twin_rail_arc' || chosen === 'prism_laser')) {
        chosen = pool[0];
        if (chosen === 'ice_shatter_wall' || chosen === 'twin_rail_arc' || chosen === 'prism_laser') chosen = 'scout_drone';
      }

      if (chosen === 'ice_shatter_wall' || chosen === 'twin_rail_arc' || chosen === 'prism_laser') { state.sinceGate = 0; state.lastGate = chosen; }
      if (chosen === 'twin_spark') {
        var l1 = randInt(0, 2);
        spawnEnemy('twin_spark', { lane: l1, y: -28 });
        spawnEnemy('twin_spark', { lane: (l1 + 1) % 3, y: -56 });
      } else if (chosen === 'speed_gate') {
        var gLane = randInt(0, 2);
        spawnEnemy('speed_gate', { x: CONSTANTS.LANES[gLane], y: -28 });
        var flank = pool[randInt(0, pool.length - 1)];
        if (flank !== 'speed_gate' && flank !== 'ice_shatter_wall' && flank !== 'twin_rail_arc' && flank !== 'prism_laser') {
          spawnEnemy(flank, { lane: (gLane + 1) % 3, x: CONSTANTS.LANES[(gLane + 1) % 3], y: -64 });
        }
      } else {
        spawnEnemy(chosen);
        // Escalating dual-threat pressure in Sectors 15-50 (fairly capped to avoid impossible walls)
        if (sec >= 15 && !gateBusy && chosen !== 'ice_shatter_wall' && chosen !== 'twin_rail_arc' && chosen !== 'prism_laser' && rand() < Math.min(0.32, 0.16 + (sec - 15) * 0.005)) {
          var second = pool[randInt(0, pool.length - 1)];
          if (second !== 'ice_shatter_wall' && second !== 'twin_rail_arc' && second !== 'prism_laser') {
            spawnEnemy(second, { y: -74 });
          }
        }
      }
    }

    function updateBoss(dt) {
      var boss = state.boss;
      if (!boss) return;

      boss.rot += dt * (boss.phase >= 2 ? 3.2 : 1.9);
      boss.dpsBudget = Math.min(boss.maxDps * 0.42, boss.dpsBudget + boss.maxDps * dt);
      if (boss.phaseArmorTimer > 0) boss.phaseArmorTimer = Math.max(0, boss.phaseArmorTimer - dt);
      if (boss.flashTimer > 0) boss.flashTimer = Math.max(0, boss.flashTimer - dt);
      if (boss.disruptedTimer > 0) boss.disruptedTimer = Math.max(0, boss.disruptedTimer - dt);
      if (boss.shieldCrackedTimer > 0) boss.shieldCrackedTimer = Math.max(0, boss.shieldCrackedTimer - dt);
      if (boss.plateBrokenTimer > 0) boss.plateBrokenTimer = Math.max(0, boss.plateBrokenTimer - dt);
      if (boss.shieldTimer > 0) {
        boss.shieldTimer = Math.max(0, boss.shieldTimer - dt);
        if (boss.shieldTimer <= 0) boss.shieldActive = false;
      }

      if (boss.y < boss.targetY) {
        boss.y = Math.min(boss.targetY, boss.y + 155 * dt);
      } else if (boss.id !== 'flux_twin' && !boss.decoys) {
        var speedMult = 1 + (boss.phase - 1) * 0.26;
        boss.x += boss.vx * speedMult * dt;
        if (boss.x <= 80) { boss.x = 80; boss.vx = Math.abs(boss.vx); }
        else if (boss.x >= CONSTANTS.WIDTH - 80) { boss.x = CONSTANTS.WIDTH - 80; boss.vx = -Math.abs(boss.vx); }
      }

      if (boss.id === 'saw_drone') boss.exposedBack = (Math.sin(boss.rot * 0.8) > 0.2);
      if (boss.id === 'flux_twin' && boss.twinCores) {
        var sway = Math.sin(state.time * 1.4) * 32;
        boss.twinCores[0].x = clamp(CONSTANTS.LANES[0] + sway, 72, 185);
        boss.twinCores[1].x = clamp(CONSTANTS.LANES[2] - sway, 295, 408);
      }
      if (boss.id === 'coil_leviathan' || (boss.id === 'singularity_sovereign' && boss.phase === 2)) {
        if (boss.disruptedTimer <= 0) state.polarityForce += boss.polarityDir * (boss.phase >= 2 ? 135 : 105);
      }
      if (boss.id === 'prism_weaver' && boss.reflectionCrystal && boss.reflectionCrystal.alive) {
        boss.reflectionCrystal.x = clamp(CONSTANTS.WIDTH * 0.5 + Math.cos(state.time * 1.7) * 140, 74, CONSTANTS.WIDTH - 74);
      }
      if ((boss.id === 'mirage_phantom' || (boss.id === 'singularity_sovereign' && boss.phase === 3)) && boss.decoys) {
        boss.teleportTimer -= dt;
        if (boss.teleportTimer <= 0) {
          boss.teleportTimer = boss.phase >= 2 ? 2.3 : 2.9;
          boss.realLane = (boss.realLane + 1 + (boss.attackIndex % 2)) % 3;
          boss.decoys = createBossDecoys(boss.realLane);
          boss.x = CONSTANTS.LANES[boss.realLane];
        }
      }

      boss.attackTimer -= dt;
      if (boss.attackTimer <= 0) {
        boss.attackIndex += 1;
        state.telemetry.timeSinceLastHazardSpawn = 0;

        if (boss.id === 'arc_warden') {
          boss.attackTimer = boss.phase >= 2 ? 0.78 : 0.88;
          boss.openLane = boss.attackIndex % 3;
          for (var al = 0; al < 3; al++) {
            if (al === boss.openLane) continue;
            spawnEnemyBullet(CONSTANTS.LANES[al], boss.y + 28, 0, 200 + boss.phase * 15, 8, '#00e5ff');
          }
        } else if (boss.id === 'saw_drone') {
          boss.attackTimer = boss.phase >= 2 ? 0.66 : 0.78;
          if (boss.attackIndex % 3 === 0) {
            spawnEnemy('homing_spark', { x: CONSTANTS.LANES[boss.attackIndex % 3], y: boss.y + 20, vy: 225 });
          } else {
            var fan = boss.phase >= 2 ? 4 : 3;
            for (var j = 0; j < fan; j++) {
              var ang = Math.PI * 0.5 + (j - (fan - 1) / 2) * 0.27;
              spawnEnemyBullet(boss.x, boss.y + 28, Math.cos(ang) * 260, Math.sin(ang) * 260, 9, '#ff9f1c');
            }
          }
        } else if (boss.id === 'volt_overlord') {
          // Calibrated S10 finale: exciting >= 20s fight, fair 40-60% win window for weaker players
          boss.attackTimer = boss.phase === 3 ? 0.68 : (boss.phase === 2 ? 0.76 : 0.84);
          if (boss.attackIndex % 3 === 0) {
            spawnEnemy('laser_barrier', { x: CONSTANTS.LANES[boss.attackIndex % 3], y: boss.y + 36, wide: false, vy: 202 });
          } else {
            var rays = boss.phase === 3 ? 4 : 3;
            var aimO = Math.atan2(state.player.y - boss.y, state.player.x - boss.x);
            var bSpdV = boss.phase === 3 ? 244 : 224;
            for (var k = 0; k < rays; k++) {
              var a = aimO + (k - (rays - 1) / 2) * 0.26;
              spawnEnemyBullet(boss.x, boss.y + 30, Math.cos(a) * bSpdV, Math.sin(a) * bSpdV, 8, '#c77dff');
            }
          }
        } else if (boss.id === 'glacier_titan') {
          boss.attackTimer = boss.phase >= 2 ? 0.64 : 0.76;
          if (boss.attackIndex % 3 === 0) {
            spawnEnemy('cryo_mine', { lane: boss.attackIndex % 3, y: boss.y + 24 });
          } else {
            var gAim = Math.atan2(state.player.y - boss.y, state.player.x - boss.x);
            for (var gi = -1; gi <= 1; gi++) {
              spawnEnemyBullet(boss.x, boss.y + 26, Math.cos(gAim + gi * 0.23) * 265, Math.sin(gAim + gi * 0.23) * 265, 8, '#90e0ef', true);
            }
          }
        } else if (boss.id === 'flux_twin') {
          boss.attackTimer = boss.phase >= 2 ? 0.62 : 0.76;
          for (var tc = 0; tc < boss.twinCores.length; tc++) {
            var core = boss.twinCores[tc];
            if (core.hp <= 0) continue;
            var ftAim = Math.atan2(state.player.y - core.y, state.player.x - core.x);
            spawnEnemyBullet(core.x, core.y + 22, Math.cos(ftAim) * 275, Math.sin(ftAim) * 275, 8, tc === 0 ? '#00f5d4' : '#ffbe0b');
            if (boss.phase >= 2) {
              spawnEnemyBullet(core.x, core.y + 22, Math.cos(ftAim + 0.18) * 255, Math.sin(ftAim + 0.18) * 255, 7, '#ffbe0b');
            }
          }
        } else if (boss.id === 'coil_leviathan') {
          boss.attackTimer = boss.phase >= 2 ? 0.62 : 0.74;
          if (boss.attackIndex % 4 === 0) boss.polarityDir = -boss.polarityDir;
          if (boss.attackIndex % 3 === 0 && !hasActiveFullGate()) {
            spawnEnemy('twin_rail_arc', { y: boss.y + 34 });
          } else {
            var clAim = Math.atan2(state.player.y - boss.y, state.player.x - boss.x);
            for (var ci = -1; ci <= 1; ci++) {
              spawnEnemyBullet(boss.x, boss.y + 28, Math.cos(clAim + ci * 0.20) * 280, Math.sin(clAim + ci * 0.20) * 280, 8, '#3a86ff');
            }
          }
        } else if (boss.id === 'prism_weaver') {
          boss.attackTimer = boss.phase >= 2 ? 0.72 : 0.82;
          if (!hasActiveFullGate()) {
            boss.beamSafeLane = (boss.beamSafeLane + 1) % 3;
            if (boss.attackIndex % 3 === 0) {
              spawnEnemy('prism_laser', { safeLane: boss.beamSafeLane, y: boss.y + 34 });
            } else {
              for (var pl = 0; pl < 3; pl++) {
                if (pl === boss.beamSafeLane) continue;
                spawnEnemyBullet(CONSTANTS.LANES[pl], boss.y + 28, 0, 245, 8, '#ff4d94');
              }
            }
          } else {
            // Keep bullets out of the active prism_laser safe lane to avoid checkmate traps
            for (var pl2 = 0; pl2 < 3; pl2++) {
              if (pl2 === boss.beamSafeLane) continue;
              spawnEnemyBullet(CONSTANTS.LANES[pl2], boss.y + 28, 0, 235, 8, '#ff4d94');
            }
          }
        } else if (boss.id === 'mirage_phantom') {
          boss.attackTimer = boss.phase >= 2 ? 0.66 : 0.76;
          var rx = CONSTANTS.LANES[boss.realLane];
          var mpAim = Math.atan2(state.player.y - boss.y, state.player.x - rx);
          var mpN = boss.phase >= 2 ? 4 : 3;
          for (var mi = 0; mi < mpN; mi++) {
            var ma = mpAim + (mi - (mpN - 1) / 2) * 0.22;
            spawnEnemyBullet(rx, boss.y + 26, Math.cos(ma) * 260, Math.sin(ma) * 260, 8, '#ffbe0b');
          }
        } else if (boss.id === 'aegis_dreadnought') {
          boss.attackTimer = boss.phase >= 2 ? 0.66 : 0.76;
          if (boss.attackIndex % 3 === 0) {
            spawnEnemy('laser_barrier', { x: boss.x, y: boss.y + 38, wide: false, vy: 215 });
          } else {
            var adFan = boss.phase >= 2 ? 4 : 3;
            for (var ai = 0; ai < adFan; ai++) {
              var aa = Math.PI * 0.5 + (ai - (adFan - 1) / 2) * 0.24;
              spawnEnemyBullet(boss.x, boss.y + 30, Math.cos(aa) * 265, Math.sin(aa) * 265, 8, '#ef476f');
            }
          }
        } else if (boss.id === 'singularity_sovereign') {
          boss.attackTimer = boss.phase === 4 ? 0.66 : (boss.phase >= 2 ? 0.70 : 0.78);
          if (boss.phase === 1) {
            spawnEnemy('cryo_mine', { lane: boss.attackIndex % 3, y: boss.y + 26 });
          } else if (boss.phase === 2 && !hasActiveFullGate()) {
            if (boss.attackIndex % 3 === 0) boss.polarityDir = -boss.polarityDir;
            spawnEnemy('twin_rail_arc', { y: boss.y + 34 });
          } else if (boss.phase === 3) {
            var sx = CONSTANTS.LANES[boss.realLane];
            var sAim = Math.atan2(state.player.y - boss.y, state.player.x - sx);
            for (var si2 = -1; si2 <= 1; si2++) {
              spawnEnemyBullet(sx, boss.y + 28, Math.cos(sAim + si2 * 0.22) * 265, Math.sin(sAim + si2 * 0.22) * 265, 8, '#e0aaff');
            }
          } else {
            var fRays = 4;
            var fAim = Math.atan2(state.player.y - boss.y, state.player.x - boss.x);
            for (var fi = 0; fi < fRays; fi++) {
              var fa = fAim + (fi - (fRays - 1) / 2) * 0.23;
              spawnEnemyBullet(boss.x, boss.y + 30, Math.cos(fa) * 270, Math.sin(fa) * 270, 8, '#00f5d4');
            }
          }
        }
      }
    }

    function firePlayerWeapon() {
      var p = state.player;
      var over = p.overchargeTimer > 0;
      var ovLv = Math.max(1, p.levels.overcharge);
      var baseDmg = over ? (18 + (ovLv - 1) * 4) : 15;
      var speed = over ? -660 : -595;

      if (over) {
        var offsets = [-15, 0, 15];
        var vxs = [-55, 0, 55];
        for (var i = 0; i < 3; i++) {
          if (state.bullets.length < CONSTANTS.LIMITS.BULLETS) {
            state.bullets.push({
              id: nextEntityId++, x: p.x + offsets[i], y: p.y - 22, vx: vxs[i], vy: speed,
              radius: 5, damage: baseDmg, color: '#ffbe0b', overcharge: true
            });
          }
        }
      } else {
        if (state.bullets.length < CONSTANTS.LIMITS.BULLETS) {
          state.bullets.push({
            id: nextEntityId++, x: p.x - 7, y: p.y - 20, vx: 0, vy: speed,
            radius: 4.5, damage: baseDmg * 0.55, color: '#00f5d4', overcharge: false
          });
        }
        if (state.bullets.length < CONSTANTS.LIMITS.BULLETS) {
          state.bullets.push({
            id: nextEntityId++, x: p.x + 7, y: p.y - 20, vx: 0, vy: speed,
            radius: 4.5, damage: baseDmg * 0.55, color: '#00f5d4', overcharge: false
          });
        }
      }
    }

    function circleRectHit(cx, cy, cr, rx, ry, rw, rh) {
      var halfW = rw * 0.5;
      var halfH = rh * 0.5;
      var nearX = clamp(cx, rx - halfW, rx + halfW);
      var nearY = clamp(cy, ry - halfH, ry + halfH);
      var dx = cx - nearX;
      var dy = cy - nearY;
      return dx * dx + dy * dy <= cr * cr;
    }

    function laneFromX(x) {
      if (x < 170) return 0;
      if (x > 310) return 2;
      return 1;
    }

    function step(dtInput, input) {
      if (state.status !== 'playing') return state;

      var dt = clamp(dtInput || CONSTANTS.FIXED_DT, 0.001, 0.05);
      var inp = input || {};

      state.frame += 1;
      state.time += dt;

      if (state.screenShake.timer > 0) {
        state.screenShake.timer = Math.max(0, state.screenShake.timer - dt);
        if (state.screenShake.timer <= 0) state.screenShake.intensity = 0;
      }
      if (state.hitStop > 0) state.hitStop = Math.max(0, state.hitStop - dt);

      var p = state.player;
      var effRoadSec = state.mode === 'endless' ? Math.min(50, 12 + state.endlessWave * 3) : state.sector;
      var roadSpeed = (280 + Math.min(effRoadSec, 50) * 6) * (p.speedGateTimer > 0 ? 1.35 : 1.0);
      state.scrollOffset = (state.scrollOffset + roadSpeed * dt) % 80;

      if (state.sectorBannerTimer > 0) state.sectorBannerTimer = Math.max(0, state.sectorBannerTimer - dt);
      if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
      if (p.chillTimer > 0) p.chillTimer = Math.max(0, p.chillTimer - dt);
      if (p.overchargeTimer > 0) p.overchargeTimer = Math.max(0, p.overchargeTimer - dt);
      if (p.magnetTimer > 0) p.magnetTimer = Math.max(0, p.magnetTimer - dt);
      if (p.speedGateTimer > 0) p.speedGateTimer = Math.max(0, p.speedGateTimer - dt);
      if (p.shieldTimer > 0) {
        p.shieldTimer = Math.max(0, p.shieldTimer - dt);
        if (p.shieldTimer <= 0) p.shieldHits = 0;
      }
      if (p.comboTimer > 0) {
        p.comboTimer = Math.max(0, p.comboTimer - dt);
        if (p.comboTimer <= 0) p.combo = 1;
      }

      var polForce = state.polarityForce;
      state.polarityForce = 0;
      for (var pei = 0; pei < state.enemies.length; pei++) {
        var pe = state.enemies[pei];
        if ((pe.type === 'polarity_drone' || pe.type === 'singularity_rift' || pe.type === 'gauss_sweeper') && pe.y > 0 && pe.y < CONSTANTS.HEIGHT - 60) {
          polForce += (pe.polarity || 1) * (pe.pullStrength || 95);
        }
      }

      var chillMult = (p.chillTimer > 0 && p.shieldHits <= 0) ? 0.56 : 1.0;
      var steerSpeed = 435 * chillMult;
      if (typeof inp.targetX === 'number' && Number.isFinite(inp.targetX)) {
        p.targetX = clamp(inp.targetX, CONSTANTS.MIN_X, CONSTANTS.MAX_X);
        var diff = p.targetX - p.x;
        var maxStep = steerSpeed * dt;
        if (Math.abs(diff) <= maxStep) {
          p.x = p.targetX;
          p.vx = diff / dt;
        } else {
          var dir = diff > 0 ? 1 : -1;
          p.x = clamp(p.x + dir * maxStep, CONSTANTS.MIN_X, CONSTANTS.MAX_X);
          p.vx = dir * steerSpeed;
        }
      } else if (inp.moveDir) {
        var md = inp.moveDir > 0 ? 1 : -1;
        p.vx = md * steerSpeed;
        p.x = clamp(p.x + p.vx * dt, CONSTANTS.MIN_X, CONSTANTS.MAX_X);
        p.targetX = p.x;
      } else {
        p.vx *= 0.72;
        if (Math.abs(p.vx) < 2) p.vx = 0;
      }

      if (polForce !== 0) p.x = clamp(p.x + clamp(polForce, -155, 155) * dt, CONSTANTS.MIN_X, CONSTANTS.MAX_X);
      if (inp.triggerEmp) triggerEmp();

      if (state.empWave) {
        state.empWave.radius += 1150 * dt;
        state.empWave.alpha = clamp(1 - state.empWave.radius / state.empWave.maxRadius, 0, 1);
        if (state.empWave.radius >= state.empWave.maxRadius) state.empWave = null;
      }

      var modFireMult = state.dailyModifier ? state.dailyModifier.fireRateMult : 1.0;
      var fireInterval = (p.overchargeTimer > 0 ? 0.115 : 0.165) / modFireMult;
      p.fireCooldown -= dt;
      if (p.fireCooldown <= 0) {
        p.fireCooldown += fireInterval;
        firePlayerWeapon();
      }

      // Power-ups feel meaningful rather than permanent invulnerability
      state.powerupSpawnTimer -= dt;
      if (state.powerupSpawnTimer <= 0) {
        state.powerupSpawnTimer = powerupRange(8.5, 11.2);
        spawnPowerup(null);
      }

      if (!state.boss) {
        state.sectorTimer += dt;
        state.spawnTimer -= dt;
        if (state.spawnTimer <= 0) {
          spawnWave();
          var baseInt = state.sectorDef.spawnInterval;
          state.spawnTimer = clamp(baseInt * randRange(0.84, 1.08), 0.42, 0.90);
          state.sinceGate = (state.sinceGate || 0) + state.spawnTimer;
        }

        if (state.mode === 'endless') {
          if (state.sectorTimer >= state.endlessWaveDuration) {
            if (state.endlessWave % 3 === 0) {
              var bIdx = (Math.floor(state.endlessWave / 3) - 1) % BOSS_ORDER.length;
              spawnBoss(BOSS_ORDER[bIdx]);
            } else {
              advanceSector();
            }
          }
        } else if (state.sectorTimer >= state.sectorDef.duration) {
          if (state.sectorDef.bossId) spawnBoss(state.sectorDef.bossId);
          else advanceSector();
        }
      } else {
        updateBoss(dt);
      }

      // Update player bullets
      for (var bi = state.bullets.length - 1; bi >= 0; bi--) {
        var bul = state.bullets[bi];
        bul.x += bul.vx * dt;
        bul.y += bul.vy * dt;
        if (bul.y < -24 || bul.x < -20 || bul.x > CONSTANTS.WIDTH + 20) {
          state.bullets.splice(bi, 1);
          continue;
        }

        var consumed = false;

        if (state.boss) {
          var b = state.boss;
          if (b.icePylons) {
            for (var ip = 0; ip < b.icePylons.length; ip++) {
              var pyl = b.icePylons[ip];
              if (!pyl.alive) continue;
              var pdx = bul.x - pyl.x;
              var pdy = bul.y - pyl.y;
              var pr = bul.radius + pyl.radius;
              if (pdx * pdx + pdy * pdy <= pr * pr) {
                pyl.hp -= bul.damage;
                consumed = true;
                if (pyl.hp <= 0) {
                  pyl.alive = false;
                  spawnBurst(pyl.x, pyl.y, '#90e0ef', 10, 170);
                  if (!hasAlivePylons(b)) state.frozenLane = -1;
                  pushEvent('boss_pylon_shattered', { id: b.id, lane: pyl.lane });
                }
                break;
              }
            }
          }

          if (!consumed && b.reflectionCrystal && b.reflectionCrystal.alive) {
            var rc = b.reflectionCrystal;
            var rdx = bul.x - rc.x;
            var rdy = bul.y - rc.y;
            var rr = bul.radius + rc.radius;
            if (rdx * rdx + rdy * rdy <= rr * rr) {
              rc.hp -= bul.damage;
              consumed = true;
              if (rc.hp <= 0) {
                rc.alive = false;
                b.shieldCrackedTimer = 5.0;
                spawnBurst(rc.x, rc.y, '#00f5d4', 12, 180);
                pushEvent('boss_crystal_cracked', { id: b.id });
              }
            }
          }

          if (!consumed && b.id === 'flux_twin' && b.twinCores) {
            for (var tc = 0; tc < b.twinCores.length; tc++) {
              var core = b.twinCores[tc];
              if (core.hp <= 0) continue;
              var cdx = bul.x - core.x;
              var cdy = bul.y - core.y;
              var cr = bul.radius + core.radius;
              if (cdx * cdx + cdy * cdy <= cr * cr) {
                consumed = true;
                damageBoss(bul.damage, false, { fromBullet: true, coreIndex: tc, bulletX: bul.x, overcharge: bul.overcharge });
                break;
              }
            }
          }

          if (!consumed && b.decoys) {
            for (var di = 0; di < b.decoys.length; di++) {
              var dec = b.decoys[di];
              if (!dec.alive) continue;
              var ddx = bul.x - dec.x;
              var ddy = bul.y - dec.y;
              var dr = bul.radius + dec.radius;
              if (ddx * ddx + ddy * ddy <= dr * dr) {
                consumed = true;
                if (dec.isReal) {
                  damageBoss(bul.damage, false, { fromBullet: true, bulletX: bul.x, overcharge: bul.overcharge });
                } else {
                  dec.alive = false;
                  spawnBurst(dec.x, dec.y, '#c77dff', 8, 150);
                  pushEvent('boss_decoy_cleared', { id: b.id, lane: dec.lane });
                }
                break;
              }
            }
          }

          if (!consumed && state.boss && b.id !== 'flux_twin' && !b.decoys) {
            var bdx = bul.x - b.x;
            var bdy = bul.y - b.y;
            var br = bul.radius + b.radius;
            if (bdx * bdx + bdy * bdy <= br * br) {
              consumed = true;
              damageBoss(bul.damage, false, { fromBullet: true, bulletX: bul.x, overcharge: bul.overcharge });
            }
          }

          if (consumed) {
            state.bullets.splice(bi, 1);
            continue;
          }
        }

        // Enemy collisions
        for (var ei = state.enemies.length - 1; ei >= 0; ei--) {
          var en = state.enemies[ei];
          if (!en.destructible) continue;
          if (en.type === 'phase_stalker' && en.phased) continue;
          if (en.type === 'ice_shatter_wall' && en.shattered) continue;

          var hitEnemy = false;
          if (en.type === 'ice_shatter_wall') {
            hitEnemy = circleRectHit(bul.x, bul.y, bul.radius, en.crackX, en.y, 110, 26);
          } else {
            var edx = bul.x - en.x;
            var edy = bul.y - en.y;
            var er = bul.radius + en.radius;
            hitEnemy = (edx * edx + edy * edy <= er * er);
          }

          if (hitEnemy) {
            var effDmg = bul.damage;
            if (en.type === 'aegis_walker' && en.frontShield) {
              if (bul.overcharge || Math.abs(bul.x - en.x) >= 12) en.frontShield = false;
              else {
                en.shieldHp -= bul.damage;
                if (en.shieldHp <= 0) en.frontShield = false;
                effDmg *= 0.25;
              }
            } else if (en.type === 'vortex_core' && en.orbitNodes > 0) {
              en.nodeHp -= bul.damage;
              effDmg = 0;
              if (en.nodeHp <= 0) {
                en.orbitNodes -= 1;
                en.nodeHp = 14;
                spawnBurst(en.x, en.y, '#e0aaff', 6, 130);
              }
            }

            en.hp -= effDmg;
            consumed = true;
            if (en.hp <= 0) {
              if (en.type === 'ice_shatter_wall') {
                en.shattered = true;
                state.kills += 1;
                addScore(en.score);
                boostCombo(1);
                spawnBurst(en.crackX, en.y, '#90e0ef', 12, 180);
                pushEvent('ice_wall_shattered', { lane: en.crackLane });
              } else {
                state.enemies.splice(ei, 1);
                state.kills += 1;
                addScore(en.score);
                boostCombo(1);
                spawnBurst(en.x, en.y, '#ffbe0b', 10, 160);
                spawnShard(en.x, en.y);
                if (en.type === 'splitter_orb' && !bul.overcharge && p.overchargeTimer <= 0) {
                  var prevWaveRng = rng;
                  rng = dropRng;
                  spawnEnemy('homing_spark', { x: clamp(en.x - 42, CONSTANTS.MIN_X, CONSTANTS.MAX_X), y: en.y, vy: 205 });
                  spawnEnemy('homing_spark', { x: clamp(en.x + 42, CONSTANTS.MIN_X, CONSTANTS.MAX_X), y: en.y, vy: 205 });
                  rng = prevWaveRng;
                  pushEvent('splitter_split', { x: Math.round(en.x) });
                } else if (en.type === 'armored_core' && dropRand() < 0.22) {
                  spawnPowerup(POWERUP_ORDER[Math.floor(dropRand() * POWERUP_ORDER.length)], en.x, en.y);
                }
                pushEvent('enemy_destroyed', { type: en.type, x: Math.round(en.x) });
              }
            }
            break;
          }
        }
        if (consumed) state.bullets.splice(bi, 1);
      }

      // Update enemies & hazards
      var pLane = laneFromX(p.x);
      var effSec = state.mode === 'endless' ? Math.min(50, 12 + state.endlessWave * 3) : state.sector;
      var secBulletSpd = effSec <= 3 ? 165 : (effSec === 10 ? 202 : Math.min(252, 198 + effSec * 1.25));

      for (var i = state.enemies.length - 1; i >= 0; i--) {
        var e = state.enemies[i];
        if (e.type === 'scout_drone') {
          e.x = clamp(e.x + e.vx * dt, 44, CONSTANTS.WIDTH - 44);
          e.y += e.vy * dt;
          e.fireTimer -= dt;
          if (e.fireTimer <= 0 && e.y > 40 && e.y < 380 && effSec >= 4) {
            e.fireTimer = 1.9;
            spawnEnemyBullet(e.x, e.y + 14, 0, secBulletSpd * 0.9, 6, '#ff9f1c');
          }
          if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + p.radius - 3) {
            state.enemies.splice(i, 1);
            damagePlayer('scout_drone');
            continue;
          }
        } else if (e.type === 'laser_barrier' || e.type === 'gauss_sweeper') {
          e.phase += dt * 5;
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          var minB = 26 + e.width * 0.5;
          var maxB = CONSTANTS.WIDTH - 26 - e.width * 0.5;
          if (e.x <= minB) { e.x = minB; e.vx = Math.abs(e.vx); }
          else if (e.x >= maxB) { e.x = maxB; e.vx = -Math.abs(e.vx); }
          if (circleRectHit(p.x, p.y, p.radius - 2, e.x, e.y, e.width - 8, e.height - 4)) {
            damagePlayer(e.type);
          }
        } else if (e.type === 'homing_spark' || e.type === 'twin_spark') {
          e.phase += dt * 9;
          if (e.y < 515) {
            var desiredVx = clamp((p.x - e.x) * 2.1, -e.homingSpeed, e.homingSpeed);
            e.vx += (desiredVx - e.vx) * Math.min(1, dt * 4.2);
          }
          e.x = clamp(e.x + e.vx * dt, 24, CONSTANTS.WIDTH - 24);
          e.y += e.vy * dt;
          if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + p.radius - 3) {
            state.enemies.splice(i, 1);
            damagePlayer(e.type);
            continue;
          }
        } else if (e.type === 'armored_core' || e.type === 'pulse_turret') {
          e.rot += dt * 2.0;
          e.x = clamp(e.x + e.vx * dt, 48, CONSTANTS.WIDTH - 48);
          e.y += e.vy * dt;
          e.fireTimer -= dt;
          if (e.fireTimer <= 0 && e.y > 40 && e.y < 430) {
            e.fireTimer = effSec <= 3 ? 2.4 : Math.max(1.0, 1.55 - effSec * 0.01);
            var angC = Math.atan2(p.y - e.y, p.x - e.x);
            if (e.type === 'pulse_turret') {
              spawnEnemyBullet(e.x, e.y + 18, Math.cos(angC - 0.14) * secBulletSpd, Math.sin(angC - 0.14) * secBulletSpd, 7, '#ff2a85');
              spawnEnemyBullet(e.x, e.y + 18, Math.cos(angC + 0.14) * secBulletSpd, Math.sin(angC + 0.14) * secBulletSpd, 7, '#ff2a85');
            } else {
              spawnEnemyBullet(e.x, e.y + 18, Math.cos(angC) * secBulletSpd, Math.sin(angC) * secBulletSpd, 7, '#ff9f1c');
            }
          }
          if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + p.radius - 4) {
            state.enemies.splice(i, 1);
            damagePlayer(e.type);
            continue;
          }
        } else if (e.type === 'speed_gate') {
          e.y += e.vy * dt;
          if (!e.triggered && circleRectHit(p.x, p.y, p.radius + 6, e.x, e.y, e.width, e.height)) {
            e.triggered = true;
            p.speedGateTimer = Math.max(p.speedGateTimer, 1.8);
            p.empMeter += 34;
            if (p.empMeter >= 100) {
              p.empMeter -= 100;
              if (p.empCharges < p.maxEmpCharges) p.empCharges += 1;
            }
            boostCombo(1);
            addScore(e.score);
            spawnBurst(p.x, p.y, '#00f5d4', 10, 180);
            pushEvent('speed_gate', { combo: p.combo });
            state.enemies.splice(i, 1);
            continue;
          }
        } else if (e.type === 'frost_turret') {
          e.rot += dt * 1.5;
          e.y += e.vy * dt;
          e.fireTimer -= dt;
          if (e.fireTimer <= 0 && e.y > 30 && e.y < 430) {
            e.fireTimer = 1.15;
            var fAng = Math.atan2(p.y - e.y, p.x - e.x);
            spawnEnemyBullet(e.x, e.y + 18, Math.cos(fAng) * secBulletSpd, Math.sin(fAng) * secBulletSpd, 8, '#90e0ef', true);
          }
          if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + p.radius - 3) {
            state.enemies.splice(i, 1);
            damagePlayer('frost_turret', true);
            continue;
          }
        } else if (e.type === 'ice_shatter_wall') {
          e.y += e.vy * dt;
          if (Math.abs(e.y - p.y) <= (e.height * 0.5 + p.radius - 2)) {
            var inShatteredGap = e.shattered && Math.abs(p.x - e.crackX) <= 72;
            if (!inShatteredGap) damagePlayer('ice_shatter_wall', true);
          }
        } else if (e.type === 'cryo_mine') {
          e.pulsePhase += dt * 5;
          e.y += e.vy * dt;
          var curRad = e.radius + (Math.sin(e.pulsePhase) > 0.55 ? 20 : 4);
          if (Math.hypot(e.x - p.x, e.y - p.y) <= curRad + p.radius - 4) {
            state.enemies.splice(i, 1);
            damagePlayer('cryo_mine', true);
            continue;
          }
        } else if (e.type === 'ice_lancer') {
          e.y += e.vy * dt;
          if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + p.radius - 3) {
            state.enemies.splice(i, 1);
            damagePlayer('ice_lancer', true);
            continue;
          }
        } else if (e.type === 'polarity_drone') {
          e.phase += dt * 6;
          e.y += e.vy * dt;
          if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + p.radius - 3) {
            state.enemies.splice(i, 1);
            damagePlayer('polarity_drone');
            continue;
          }
        } else if (e.type === 'twin_rail_arc' || e.type === 'prism_laser') {
          e.y += e.vy * dt;
          if (e.type === 'twin_rail_arc') {
            e.switchTimer -= dt;
            if (e.switchTimer <= 0 && e.y < 360) { e.switchTimer = 1.2; e.safeLane = (e.safeLane + 1) % 3; }
          } else {
            e.sweepTimer -= dt;
            if (e.sweepTimer <= 0 && e.y < 360) { e.sweepTimer = 1.3; e.safeLane = (e.safeLane + 1) % 3; }
          }
          if (Math.abs(e.y - p.y) <= (e.height * 0.5 + p.radius - 3) && pLane !== e.safeLane) {
            damagePlayer(e.type);
          }
        } else if (e.type === 'splitter_orb') {
          e.rot += dt * 3;
          e.x = clamp(e.x + e.vx * dt, 48, CONSTANTS.WIDTH - 48);
          e.y += e.vy * dt;
          if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + p.radius - 3) {
            state.enemies.splice(i, 1);
            damagePlayer('splitter_orb');
            continue;
          }
        } else if (e.type === 'phase_stalker') {
          e.y += e.vy * dt;
          e.phaseTimer -= dt;
          if (e.phaseTimer <= 0) {
            e.phased = !e.phased;
            e.phaseTimer = e.phased ? 0.85 : 1.35;
          }
          if (!e.phased && Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + p.radius - 3) {
            state.enemies.splice(i, 1);
            damagePlayer('phase_stalker');
            continue;
          }
        } else if (e.type === 'mirror_decoy') {
          e.y += e.vy * dt;
          if (!e.flipped && e.y >= e.flipY) {
            e.flipped = true;
            e.x = CONSTANTS.LANES[e.realLane];
          }
          if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + p.radius - 3) {
            state.enemies.splice(i, 1);
            damagePlayer('mirror_decoy');
            continue;
          }
        } else if (e.type === 'gravity_well' || e.type === 'singularity_rift') {
          e.rot += dt * 4;
          e.y += e.vy * dt;
          e.fireTimer -= dt;
          if (e.fireTimer <= 0 && e.y > 40 && e.y < 420) {
            e.fireTimer = e.type === 'singularity_rift' ? 1.55 : 1.25;
            spawnEnemyBullet(e.x - 16, e.y + 18, -40, secBulletSpd * 0.90, 7, '#c77dff');
            spawnEnemyBullet(e.x + 16, e.y + 18, 40, secBulletSpd * 0.90, 7, '#c77dff');
          }
          if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + p.radius - 3) {
            state.enemies.splice(i, 1);
            damagePlayer(e.type);
            continue;
          }
        } else if (e.type === 'phantom_sniper') {
          e.y += e.vy * dt;
          e.fireTimer -= dt;
          if (e.fireTimer <= 0 && e.y > 35 && e.y < 390) {
            e.fireTimer = 1.15;
            var sAng = Math.atan2(p.y - e.y, p.x - e.x);
            spawnEnemyBullet(e.x, e.y + 18, Math.cos(sAng) * (secBulletSpd * 1.12), Math.sin(sAng) * (secBulletSpd * 1.12), 7, '#ffbe0b');
          }
          if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + p.radius - 3) {
            state.enemies.splice(i, 1);
            damagePlayer('phantom_sniper');
            continue;
          }
        } else if (e.type === 'nova_mine') {
          e.y += e.vy * dt;
          if (!e.burstDone && e.y >= 300) {
            e.burstDone = true;
            var nSpd = secBulletSpd * 0.85;
            spawnEnemyBullet(e.x, e.y, -nSpd * 0.55, nSpd * 0.85, 7, '#ff006e');
            spawnEnemyBullet(e.x, e.y, nSpd * 0.55, nSpd * 0.85, 7, '#ff006e');
          }
          if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + p.radius - 3) {
            state.enemies.splice(i, 1);
            damagePlayer('nova_mine');
            continue;
          }
        } else if (e.type === 'aegis_walker' || e.type === 'vortex_core') {
          if (e.type === 'vortex_core') e.orbitAngle += dt * 3.8;
          e.y += e.vy * dt;
          e.fireTimer -= dt;
          if (e.fireTimer <= 0 && e.y > 40 && e.y < 430) {
            e.fireTimer = 1.25;
            var wAng = Math.atan2(p.y - e.y, p.x - e.x);
            spawnEnemyBullet(e.x, e.y + 20, Math.cos(wAng) * secBulletSpd, Math.sin(wAng) * secBulletSpd, 7, '#e0aaff');
          }
          if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + p.radius - 3) {
            state.enemies.splice(i, 1);
            damagePlayer(e.type);
            continue;
          }
        }

        if (state.status !== 'playing') break;
        if (e.y > CONSTANTS.HEIGHT + 60) state.enemies.splice(i, 1);
      }

      // Update enemy bullets (with Gravity Well warping)
      for (var ebi = state.enemyBullets.length - 1; ebi >= 0; ebi--) {
        if (ebi >= state.enemyBullets.length) continue;
        var eb = state.enemyBullets[ebi];
        if (!eb) continue;

        for (var gwi = 0; gwi < state.enemies.length; gwi++) {
          var gw = state.enemies[gwi];
          if (gw.type !== 'gravity_well') continue;
          var gdx = gw.x - eb.x;
          var gdy = gw.y - eb.y;
          var gd2 = gdx * gdx + gdy * gdy;
          if (gd2 > 400 && gd2 < gw.warpRadius * gw.warpRadius) {
            var gd = Math.sqrt(gd2);
            eb.vx += (gdx / gd) * gw.warpStrength * dt;
          }
        }

        eb.x += eb.vx * dt;
        eb.y += eb.vy * dt;
        if (eb.y > CONSTANTS.HEIGHT + 30 || eb.y < -30 || eb.x < -30 || eb.x > CONSTANTS.WIDTH + 30) {
          state.enemyBullets.splice(ebi, 1);
          continue;
        }
        var dxb = eb.x - p.x;
        var dyb = eb.y - p.y;
        var rb = eb.radius + p.radius - 3;
        if (dxb * dxb + dyb * dyb <= rb * rb) {
          state.enemyBullets.splice(ebi, 1);
          damagePlayer('enemy_bullet', eb.chill);
          if (state.status !== 'playing') break;
          if (ebi > state.enemyBullets.length) ebi = state.enemyBullets.length;
        }
      }

      // Pickups
      var magActive = p.magnetTimer > 0;
      var magRadius = magActive ? (220 + (p.levels.magnet - 1) * 75) : 0;
      for (var pi = state.pickups.length - 1; pi >= 0; pi--) {
        var pk = state.pickups[pi];
        pk.pulse += dt * 6;
        pk.y += pk.vy * dt;
        if (magActive) {
          var pdx = p.x - pk.x;
          var pdy = p.y - pk.y;
          var pdist = Math.hypot(pdx, pdy);
          if (pdist > 1 && pdist < magRadius) {
            var pull = (320 + p.levels.magnet * 55) * dt;
            pk.x += (pdx / pdist) * pull;
            pk.y += (pdy / pdist) * pull;
          }
        }
        if (Math.hypot(pk.x - p.x, pk.y - p.y) <= pk.radius + p.radius + 4) {
          state.pickups.splice(pi, 1);
          applyPowerup(pk.type, false);
          continue;
        }
        if (pk.y > CONSTANTS.HEIGHT + 40) state.pickups.splice(pi, 1);
      }

      // Shards
      for (var si = state.shards.length - 1; si >= 0; si--) {
        var sh = state.shards[si];
        sh.vx *= 0.96;
        sh.x += sh.vx * dt;
        sh.y += sh.vy * dt;
        var sdx = p.x - sh.x;
        var sdy = p.y - sh.y;
        var sdist = Math.hypot(sdx, sdy);
        var pullRad = magActive ? magRadius : 72;
        if (sdist > 1 && sdist < pullRad) {
          var spull = (magActive ? (420 + p.levels.magnet * 70) : 190) * dt;
          sh.x += (sdx / sdist) * spull;
          sh.y += (sdy / sdist) * spull;
        }
        if (sdist <= sh.radius + p.radius + 4) {
          state.shards.splice(si, 1);
          state.shardsCollected += 1;
          addScore(magActive ? Math.round(sh.value * 1.4) : sh.value);
          p.comboTimer = Math.max(p.comboTimer, 2.2);
          continue;
        }
        if (sh.y > CONSTANTS.HEIGHT + 30) state.shards.splice(si, 1);
      }

      // Particles
      for (var pti = state.particles.length - 1; pti >= 0; pti--) {
        var pt = state.particles[pti];
        pt.life -= dt;
        if (pt.life <= 0) { state.particles.splice(pti, 1); continue; }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.94;
        pt.vy *= 0.94;
      }

      // Telemetry
      state.telemetry.timeSinceLastHazardSpawn += dt;
      if (state.telemetry.timeSinceLastHazardSpawn > state.telemetry.maxSpawnGap) {
        state.telemetry.maxSpawnGap = state.telemetry.timeSinceLastHazardSpawn;
      }
      var activeHazards = state.enemies.length + (state.boss ? 1 : 0) + state.enemyBullets.length;
      if (activeHazards === 0) {
        state.telemetry.emptyScreenTime += dt;
        if (state.telemetry.emptyScreenTime > state.telemetry.maxEmptyScreenGap) {
          state.telemetry.maxEmptyScreenGap = state.telemetry.emptyScreenTime;
        }
      } else {
        state.telemetry.emptyScreenTime = 0;
      }
      state.telemetry.maxEmptyGap = Math.max(state.telemetry.maxSpawnGap, state.telemetry.maxEmptyScreenGap);

      var totalEntities = state.bullets.length + state.enemyBullets.length + state.enemies.length + state.pickups.length + state.shards.length + (state.boss ? 1 : 0);
      if (totalEntities > state.telemetry.peakEntities) state.telemetry.peakEntities = totalEntities;

      return state;
    }

    function getSnapshot() {
      return {
        mode: state.mode, date: state.date, seed: state.seed, challengeCode: state.challengeCode,
        status: state.status, frame: state.frame, time: round3(state.time),
        score: state.score, hp: state.player.hp, sector: state.sector,
        world: state.worldDef.id, biome: state.worldDef.biome,
        endlessWave: state.endlessWave, wave: state.waveNumber,
        combo: state.player.combo, maxCombo: state.maxCombo, kills: state.kills,
        bossesDefeated: state.bossesDefeated,
        bossFightDurations: state.bossFightDurations.slice(),
        bossLosses: Object.assign({}, state.bossLosses),
        activeBossTip: state.activeBossTip,
        bonusHeartActive: state.bonusHeartActive,
        flawlessSectors: state.flawlessSectors.slice(),
        startingPower: state.startingPower,
        playerX: round3(state.player.x),
        eventCount: state.eventCount, eventDigest: state.eventDigest,
        maxEmptyGap: round3(state.telemetry.maxEmptyGap)
      };
    }

    reset(options);

    return {
      get state() { return state; },
      reset: reset, startSector: startSector, step: step, triggerEmp: triggerEmp,
      spawnEnemy: spawnEnemy, spawnPowerup: spawnPowerup, spawnShard: spawnShard,
      spawnEnemyBullet: spawnEnemyBullet, spawnBoss: spawnBoss,
      damageBoss: damageBoss, damagePlayer: damagePlayer, applyPowerup: applyPowerup,
      getSnapshot: getSnapshot
    };
  }

  function createBot(skill) {
    var level = (skill === 'casual' || skill === 'pro') ? skill : 'usual';
    var cfg = level === 'pro'
      ? { decisionInterval: 2, lookahead: 1.02, safetyWeight: 2.35, pickupWeight: 0.88, empThreshold: 3.1, aimWeight: 0.78, cushion: 0 }
      : (level === 'usual'
        ? { decisionInterval: 5, lookahead: 0.90, safetyWeight: 1.95, pickupWeight: 0.75, empThreshold: 3.8, aimWeight: 0.65, cushion: 0 }
        : { decisionInterval: 15, lookahead: 0.44, safetyWeight: 0.65, pickupWeight: 0.35, empThreshold: 7.0, aimWeight: 0.25, cushion: 0 });

    var tick = 0;
    var lastTargetX = CONSTANTS.LANES[1];
    var candidates = [60, 86, 112, 138, 164, 190, 216, 240, 264, 290, 316, 342, 368, 394, 420];
    var out = { targetX: CONSTANTS.LANES[1], triggerEmp: false };

    function reset() { tick = 0; lastTargetX = CONSTANTS.LANES[1]; }

    function getBossAimX(state) {
      var b = state.boss;
      if (!b) return null;
      if (b.icePylons) {
        for (var i = 0; i < b.icePylons.length; i++) {
          if (b.icePylons[i].alive) return b.icePylons[i].x;
        }
      }
      if (b.id === 'flux_twin' && b.twinCores) {
        return b.twinCores[0].hp >= b.twinCores[1].hp ? b.twinCores[0].x : b.twinCores[1].x;
      }
      if (b.id === 'prism_weaver' && b.reflectionCrystal && b.reflectionCrystal.alive && b.shieldCrackedTimer <= 0) {
        return b.reflectionCrystal.x;
      }
      if (b.decoys) return CONSTANTS.LANES[b.realLane];
      if (b.id === 'aegis_dreadnought' && b.frontPlateActive && b.plateBrokenTimer <= 0 && state.player.overchargeTimer <= 0) {
        return clamp(b.x + (state.player.x >= b.x ? 26 : -26), CONSTANTS.MIN_X, CONSTANTS.MAX_X);
      }
      return b.x;
    }

    function posAtTime(px, cx, t, chillActive) {
      var spd = chillActive ? 240 : 435;
      var maxMove = spd * Math.max(0.03, t);
      var d = cx - px;
      if (d > maxMove) return px + maxMove;
      if (d < -maxMove) return px - maxMove;
      return cx;
    }

    function evaluateX(state, cx) {
      var p = state.player;
      var danger = 0;
      var reward = 0;
      var cLane = cx < 170 ? 0 : (cx > 310 ? 2 : 1);
      var useKinematics = level === 'pro';
      var chilled = p.chillTimer > 0 && p.shieldHits <= 0;

      for (var i = 0; i < state.enemies.length; i++) {
        var e = state.enemies[i];
        var dy = p.y - e.y;
        if (dy < -36 || dy > 660) continue;
        var tHit = e.vy > 1 ? dy / e.vy : 99;

        if (e.type === 'ice_shatter_wall') {
          if (!e.shattered) {
            if (Math.abs(cx - e.crackX) < 34) reward += 7.5 * cfg.aimWeight;
            else danger += 5.5 / Math.max(0.25, tHit + 0.12);
          } else if (tHit < 1.8 && Math.abs(cx - e.crackX) > 40) {
            danger += 7.0 / Math.max(0.16, tHit + 0.08);
          }
          continue;
        }

        if (dy > 580 || tHit < -0.15 || tHit > cfg.lookahead + 0.35) continue;

        if (e.type === 'speed_gate') {
          if (Math.abs(cx - e.x) < e.width * 0.45 && tHit > 0.05) reward += 1.6 * cfg.pickupWeight;
          continue;
        }

        if (e.type === 'twin_rail_arc' || e.type === 'prism_laser') {
          var safeCenter = CONSTANTS.LANES[e.safeLane];
          if (cLane !== e.safeLane) danger += 6.5 / Math.max(0.16, tHit + 0.08);
          else reward += Math.max(0, 2.5 - Math.abs(cx - safeCenter) * 0.03);
          continue;
        }

        if (tHit > cfg.lookahead) continue;

        var predX = e.x + (e.vx || 0) * Math.max(0, tHit);
        if (e.type === 'mirror_decoy' && !e.flipped && e.y < e.flipY) predX = CONSTANTS.LANES[e.realLane];

        if (e.type === 'laser_barrier' || e.type === 'gauss_sweeper') {
          var minB = 26 + e.width * 0.5;
          var maxB = CONSTANTS.WIDTH - 26 - e.width * 0.5;
          if (predX < minB) predX = minB + (minB - predX);
          if (predX > maxB) predX = maxB - (predX - maxB);
          var halfW = e.width * 0.5 + p.radius + 18 + cfg.cushion;
          var shipX1 = useKinematics ? posAtTime(p.x, cx, tHit, chilled) : cx;
          var distX = Math.abs(shipX1 - predX);
          if (distX < halfW) danger += (1 - distX / halfW + 0.75) * 5.4 / Math.max(0.12, tHit + 0.06);
          if (tHit < 0.42) {
            var segMin = Math.min(p.x, shipX1);
            var segMax = Math.max(p.x, shipX1);
            if (e.x + halfW * 0.7 > segMin && e.x - halfW * 0.7 < segMax && Math.abs(p.x - e.x) > halfW * 0.8) {
              danger += 4.6 / Math.max(0.12, tHit + 0.06);
            }
          }
        } else {
          var extraR = e.type === 'cryo_mine' ? 24 : 0;
          var safeRad = e.radius + p.radius + 22 + extraR + cfg.cushion;
          var shipX2 = useKinematics ? posAtTime(p.x, cx, tHit, chilled) : cx;
          var dx = Math.abs(shipX2 - predX);
          if (dx < safeRad) danger += (1 - dx / safeRad + 0.65) * 4.9 / Math.max(0.12, tHit + 0.06);
          if (tHit < 0.36) {
            var eMin = Math.min(p.x, shipX2);
            var eMax = Math.max(p.x, shipX2);
            if (predX > eMin - 16 && predX < eMax + 16 && Math.abs(p.x - predX) > safeRad * 0.85) {
              danger += 4.3 / Math.max(0.11, tHit + 0.05);
            }
          }
          if (e.destructible && dy > 270 && Math.abs(cx - e.x) < 28) reward += 0.85 * cfg.aimWeight;
        }
      }

      for (var j = 0; j < state.enemyBullets.length; j++) {
        var b = state.enemyBullets[j];
        var bdy = p.y - b.y;
        if (bdy < -24 || bdy > 480 || b.vy <= 1) continue;
        var bt = bdy / b.vy;
        if (bt < -0.1 || bt > cfg.lookahead) continue;
        var bPredX = b.x + b.vx * Math.max(0, bt);
        var shipXb = useKinematics ? posAtTime(p.x, cx, bt, chilled) : cx;
        var bdx = Math.abs(shipXb - bPredX);
        var bSafe = b.radius + p.radius + 24 + cfg.cushion;
        if (bdx < bSafe) danger += (1 - bdx / bSafe + 0.65) * 6.0 / Math.max(0.12, bt + 0.06);
        if (bt < 0.34) {
          var bMin = Math.min(p.x, shipXb);
          var bMax = Math.max(p.x, shipXb);
          if (bPredX > bMin - 14 && bPredX < bMax + 14 && Math.abs(p.x - bPredX) > 22) {
            danger += 4.9 / Math.max(0.10, bt + 0.05);
          }
        }
      }

      for (var k = 0; k < state.pickups.length; k++) {
        var pk = state.pickups[k];
        var pdy = p.y - pk.y;
        if (pdy > 10 && pdy < 360) {
          var pdx = Math.abs(cx - pk.x);
          if (pdx < 60) reward += (1 - pdx / 60) * 2.3 * cfg.pickupWeight;
        }
      }

      var bossAim = getBossAimX(state);
      if (bossAim !== null) {
        var bAlign = Math.abs(cx - bossAim);
        if (bAlign < 64) reward += (1 - bAlign / 64) * 2.6 * cfg.aimWeight;
      }

      var moveCost = Math.abs(cx - p.x) * 0.0022;
      var edgeCost = Math.abs(cx - CONSTANTS.WIDTH * 0.5) * 0.0007;
      return { danger: danger, score: reward - danger * cfg.safetyWeight - moveCost - edgeCost };
    }

    function decide(state) {
      tick += 1;
      if (tick % cfg.decisionInterval !== 0) {
        out.targetX = lastTargetX;
        out.triggerEmp = false;
        return out;
      }

      var bestX = state.player.x;
      var bestScore = -Infinity;
      var bestDanger = Infinity;

      for (var i = 0; i < candidates.length; i++) {
        if (level === 'casual' && (i % 4 !== 0)) continue;
        if (level !== 'casual' && (i % 2 === 1)) continue;
        var cx = candidates[i];
        var res = evaluateX(state, cx);
        if (res.score > bestScore) {
          bestScore = res.score;
          bestX = cx;
          bestDanger = res.danger;
        }
      }

      lastTargetX = bestX;
      var curEval = evaluateX(state, state.player.x);
      var shouldEmp = false;
      if (state.player.empCharges > 0 && state.player.invulnTimer <= 0) {
        if (bestDanger >= cfg.empThreshold && curEval.danger >= cfg.empThreshold) shouldEmp = true;
        else if (level === 'pro' && state.player.hp <= 2 && curEval.danger >= 2.2) shouldEmp = true;
        else if (level === 'pro' && state.player.empCharges >= 2 && curEval.danger >= 2.6) shouldEmp = true;
        else if (level !== 'casual' && state.boss && state.player.empCharges >= 2 && state.enemyBullets.length >= 6) shouldEmp = true;
      }

      out.targetX = bestX;
      out.triggerEmp = shouldEmp;
      return out;
    }

    return { skill: level, reset: reset, decide: decide };
  }

  function simulateRun(opts) {
    var cfg = opts || {};
    var game = createGame(cfg);
    var bot = createBot(cfg.skill || 'usual');
    var dt = cfg.dt || CONSTANTS.FIXED_DT;
    var maxFrames = Math.round((cfg.maxSeconds || 2200) / dt);

    var peakBullets = 0;
    var peakEnemyBullets = 0;
    var peakEnemies = 0;
    var peakPickups = 0;
    var peakShards = 0;
    var hadInvalidNumber = false;

    for (var f = 0; f < maxFrames; f++) {
      if (game.state.status !== 'playing') break;
      var inp = bot.decide(game.state);
      game.step(dt, inp);

      var s = game.state;
      if (s.bullets.length > peakBullets) peakBullets = s.bullets.length;
      if (s.enemyBullets.length > peakEnemyBullets) peakEnemyBullets = s.enemyBullets.length;
      if (s.enemies.length > peakEnemies) peakEnemies = s.enemies.length;
      if (s.pickups.length > peakPickups) peakPickups = s.pickups.length;
      if (s.shards.length > peakShards) peakShards = s.shards.length;

      if (!Number.isFinite(s.player.x) || !Number.isFinite(s.player.y) || !Number.isFinite(s.score)) hadInvalidNumber = true;
      for (var ei = 0; ei < s.enemies.length; ei++) {
        if (!Number.isFinite(s.enemies[ei].x) || !Number.isFinite(s.enemies[ei].y)) hadInvalidNumber = true;
      }
      if (s.boss && (!Number.isFinite(s.boss.x) || !Number.isFinite(s.boss.y) || !Number.isFinite(s.boss.hp))) hadInvalidNumber = true;
    }

    return {
      snapshot: game.getSnapshot(),
      telemetry: Object.assign({}, game.state.telemetry, {
        peakBullets: peakBullets, peakEnemyBullets: peakEnemyBullets, peakEnemies: peakEnemies,
        peakPickups: peakPickups, peakShards: peakShards, hadInvalidNumber: hadInvalidNumber
      })
    };
  }

  function getBossTip(sectorOrId) {
    if (typeof sectorOrId === 'number') {
      var bId = BOSS_BY_SECTOR[sectorOrId];
      return (bId && BOSSES[bId]) ? BOSSES[bId].defeatTip : null;
    }
    return BOSSES[sectorOrId] ? BOSSES[sectorOrId].defeatTip : null;
  }

  function isSectorUnlocked(sectorNum, unlockedSector) {
    var s = clampInt(sectorNum, 1, SECTORS.length);
    var u = clampInt(unlockedSector === undefined ? 1 : unlockedSector, 1, SECTORS.length);
    return s <= u;
  }

  function sectorLockMessage(sectorNum) {
    var s = clampInt(sectorNum, 1, SECTORS.length);
    return 'Clear sector ' + Math.max(1, s - 1) + ' first';
  }

  function canStartSectorFromMenu(sectorNum, unlockedSector) {
    if (isSectorUnlocked(sectorNum, unlockedSector)) {
      return { ok: true };
    }
    return { ok: false, reason: sectorLockMessage(sectorNum) };
  }

  function isFirstVisit(save) {
    var s = save || {};
    return (Number(s.runsCompleted) || 0) === 0 && (Number(s.unlockedSector) || 1) <= 1 && (Number(s.bestScore) || 0) === 0;
  }

  return {
    CONSTANTS: CONSTANTS,
    POWERUPS: POWERUPS,
    POWERUP_ORDER: POWERUP_ORDER,
    WORLDS: WORLDS,
    BOSSES: BOSSES,
    BOSS_ORDER: BOSS_ORDER,
    SECTORS: SECTORS,
    SECTOR_INTRODUCES: SECTOR_INTRODUCES,
    ENEMY_UNLOCK_SECTOR: ENEMY_UNLOCK_SECTOR,
    DAILY_MODIFIERS: DAILY_MODIFIERS,
    getBossTip: getBossTip,
    isSectorUnlocked: isSectorUnlocked,
    sectorLockMessage: sectorLockMessage,
    canStartSectorFromMenu: canStartSectorFromMenu,
    isFirstVisit: isFirstVisit,
    mulberry32: mulberry32,
    hashString: hashString,
    isValidDateString: isValidDateString,
    getTodayDateString: getTodayDateString,
    dateToDailySeed: dateToDailySeed,
    getDailyModifier: getDailyModifier,
    encodeChallengeCode: encodeChallengeCode,
    decodeChallengeCode: decodeChallengeCode,
    createGame: createGame,
    createBot: createBot,
    simulateRun: simulateRun
  };
});
