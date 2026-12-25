/* © 2026 FABROQ LLC. Free to play here. Do not copy, resell or share the files. Terms: https://fabroq.com/legal/terms */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VoltRushSaveBridge = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var CODE_PREFIX = 'VRS1';
  var MAX_SECTORS = 50;
  var MASK_25_MAX = 0x1ffffff; // 25 bits: sectors 1..25 (lo) and 26..50 (hi)
  var UINT32_MAX = 0xffffffff;
  var UINT16_MAX = 0xffff;
  var POWER_ORDER = ['overcharge', 'magnet', 'shield', 'emp'];

  function fnv1a32(str) {
    var s = String(str);
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function computeChecksum(body) {
    var h1 = fnv1a32('VRS1-SAVE-BRIDGE:' + body);
    var h2 = fnv1a32(body + ':VOLT-RUSH-CHK:' + h1.toString(16));
    var mixed = ((h1 ^ ((h2 << 13) | (h2 >>> 19))) >>> 0);
    return mixed.toString(36).toUpperCase().padStart(7, '0').slice(-7);
  }

  function clampInt(value, min, max, fallback) {
    var n = Math.floor(Number(value));
    if (!Number.isFinite(n)) return fallback;
    if (n < min) return min;
    if (n > max) return max;
    return n;
  }

  function normalizeFlawlessList(list) {
    if (!Array.isArray(list)) return [];
    var seen = {};
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var n = Math.floor(Number(list[i]));
      if (Number.isFinite(n) && n >= 1 && n <= MAX_SECTORS && !seen[n]) {
        seen[n] = true;
        out.push(n);
      }
    }
    out.sort(function (a, b) { return a - b; });
    return out;
  }

  function encodeFlawlessMask(list) {
    var clean = normalizeFlawlessList(list);
    var lo = 0;
    var hi = 0;
    for (var i = 0; i < clean.length; i++) {
      var sec = clean[i];
      if (sec <= 25) {
        lo = (lo | (1 << (sec - 1))) >>> 0;
      } else {
        hi = (hi | (1 << (sec - 26))) >>> 0;
      }
    }
    return { lo: lo, hi: hi };
  }

  function decodeFlawlessMask(lo, hi) {
    var out = [];
    for (var b = 0; b < 25; b++) {
      if ((lo & (1 << b)) !== 0) out.push(b + 1);
    }
    for (var b2 = 0; b2 < 25; b2++) {
      if ((hi & (1 << b2)) !== 0) out.push(b2 + 26);
    }
    return out;
  }

  function normalizePower(power) {
    var idx = POWER_ORDER.indexOf(power);
    return idx >= 0 ? POWER_ORDER[idx] : 'shield';
  }

  function normalizeState(raw) {
    var src = (raw && typeof raw === 'object') ? raw : {};
    return {
      unlockedSector: clampInt(src.unlockedSector, 1, MAX_SECTORS, 1),
      bestScore: clampInt(src.bestScore, 0, UINT32_MAX, 0),
      flawlessSectors: normalizeFlawlessList(src.flawlessSectors),
      bestEndlessScore: clampInt(src.bestEndlessScore, 0, UINT32_MAX, 0),
      bestEndlessWave: clampInt(src.bestEndlessWave, 0, UINT16_MAX, 0),
      preferredPower: normalizePower(src.preferredPower),
      muted: Boolean(src.muted),
      maxCombo: clampInt(src.maxCombo, 1, 12, 1)
    };
  }

  function parseBase36Strict(token, maxVal) {
    if (typeof token !== 'string' || !/^[0-9A-Z]+$/.test(token)) return null;
    var val = parseInt(token, 36);
    if (!Number.isFinite(val) || val < 0 || val > maxVal) return null;
    if (val.toString(36).toUpperCase() !== token) return null;
    return val;
  }

  /**
   * Encodes a Volt Rush save state into a compact, versioned, checksum-protected
   * Save Transfer Code (`VRS1-...`).
   */
  function exportSave(state) {
    var s = normalizeState(state);
    var powerIdx = POWER_ORDER.indexOf(s.preferredPower);
    var mutedBit = s.muted ? 1 : 0;
    // Pack meta: bits 0..5 unlockedSector (1..50), bits 6..7 powerIdx (0..3),
    // bit 8 muted (0..1), bits 9..12 maxCombo (1..12)
    var meta = (s.unlockedSector & 0x3f)
      | ((powerIdx & 0x3) << 6)
      | (mutedBit << 8)
      | ((s.maxCombo & 0xf) << 9);

    var mask = encodeFlawlessMask(s.flawlessSectors);
    var body = [
      CODE_PREFIX,
      meta.toString(36).toUpperCase(),
      s.bestScore.toString(36).toUpperCase(),
      mask.lo.toString(36).toUpperCase(),
      mask.hi.toString(36).toUpperCase(),
      s.bestEndlessScore.toString(36).toUpperCase(),
      s.bestEndlessWave.toString(36).toUpperCase()
    ].join('-');

    return body + '-' + computeChecksum(body);
  }

  /**
   * Validates and decodes a `VRS1-...` Save Transfer Code.
   * Returns `{ ok: true, state, error: null }` or `{ ok: false, state: null, error }`.
   */
  function importSave(code) {
    if (typeof code !== 'string') {
      return {
        ok: false,
        state: null,
        error: 'Please paste a Volt Rush save code starting with VRS1-.'
      };
    }

    var trimmed = code.trim().toUpperCase();
    if (!trimmed) {
      return {
        ok: false,
        state: null,
        error: 'Please paste a Volt Rush save code starting with VRS1-.'
      };
    }

    if (trimmed.indexOf('VR1-') === 0) {
      return {
        ok: false,
        state: null,
        error: 'That is a Friend Run code, not a Save Transfer code. Save codes start with VRS1-.'
      };
    }

    var verMatch = /^VRS([0-9A-Z]+)-/.exec(trimmed);
    if (verMatch && verMatch[1] !== '1') {
      return {
        ok: false,
        state: null,
        error: 'Unsupported save code version (VRS' + verMatch[1] + '). This game reads VRS1 save codes.'
      };
    }

    if (trimmed.indexOf(CODE_PREFIX + '-') !== 0) {
      return {
        ok: false,
        state: null,
        error: 'Invalid save code format. Volt Rush save codes must start with VRS1-.'
      };
    }

    var parts = trimmed.split('-');
    if (parts.length !== 8) {
      return {
        ok: false,
        state: null,
        error: 'Save code is incomplete or truncated. Copy the full VRS1 code and try again.'
      };
    }

    var checksum = parts[7];
    if (!/^[0-9A-Z]{7}$/.test(checksum)) {
      return {
        ok: false,
        state: null,
        error: 'Save code checksum is missing or corrupted. Copy the full VRS1 code and try again.'
      };
    }

    for (var i = 1; i <= 6; i++) {
      if (!/^[0-9A-Z]+$/.test(parts[i])) {
        return {
          ok: false,
          state: null,
          error: 'Save code contains invalid characters. Check for typos and try again.'
        };
      }
    }

    var body = parts.slice(0, 7).join('-');
    if (computeChecksum(body) !== checksum) {
      return {
        ok: false,
        state: null,
        error: 'Save code check failed. It may have been mistyped, cut off, or modified.'
      };
    }

    var meta = parseBase36Strict(parts[1], 0x1fff);
    var bestScore = parseBase36Strict(parts[2], UINT32_MAX);
    var flawLo = parseBase36Strict(parts[3], MASK_25_MAX);
    var flawHi = parseBase36Strict(parts[4], MASK_25_MAX);
    var bestEndlessScore = parseBase36Strict(parts[5], UINT32_MAX);
    var bestEndlessWave = parseBase36Strict(parts[6], UINT16_MAX);

    if (
      meta === null ||
      bestScore === null ||
      flawLo === null ||
      flawHi === null ||
      bestEndlessScore === null ||
      bestEndlessWave === null
    ) {
      return {
        ok: false,
        state: null,
        error: 'Save code values are out of range or corrupted.'
      };
    }

    var unlockedSector = meta & 0x3f;
    var powerIdx = (meta >>> 6) & 0x3;
    var muted = ((meta >>> 8) & 0x1) === 1;
    var maxCombo = (meta >>> 9) & 0xf;

    if (unlockedSector < 1 || unlockedSector > MAX_SECTORS || powerIdx >= POWER_ORDER.length || maxCombo < 1 || maxCombo > 12) {
      return {
        ok: false,
        state: null,
        error: 'Save code contains unsupported progress values.'
      };
    }

    return {
      ok: true,
      state: {
        unlockedSector: unlockedSector,
        bestScore: bestScore,
        flawlessSectors: decodeFlawlessMask(flawLo, flawHi),
        bestEndlessScore: bestEndlessScore,
        bestEndlessWave: bestEndlessWave,
        preferredPower: POWER_ORDER[powerIdx],
        muted: muted,
        maxCombo: maxCombo
      },
      error: null
    };
  }

  /**
   * Non-destructively merges an imported save state into an existing save state:
   * - Takes the higher unlockedSector, bestScore, bestEndlessScore, bestEndlessWave, and maxCombo.
   * - Takes the sorted union of flawlessSectors across all 50 sectors.
   * - Preserves existing dailyBest map if present.
   */
  function mergeSave(existingState, importedState) {
    var baseRaw = (existingState && typeof existingState === 'object') ? existingState : {};
    var base = normalizeState(baseRaw);
    var inc = normalizeState(importedState);

    var dailyBest = {};
    if (baseRaw.dailyBest && typeof baseRaw.dailyBest === 'object') {
      var keys = Object.keys(baseRaw.dailyBest);
      for (var i = 0; i < keys.length; i++) {
        dailyBest[keys[i]] = baseRaw.dailyBest[keys[i]];
      }
    }

    var mergedFlawless = normalizeFlawlessList(base.flawlessSectors.concat(inc.flawlessSectors));

    return {
      unlockedSector: Math.max(base.unlockedSector, inc.unlockedSector),
      bestScore: Math.max(base.bestScore, inc.bestScore),
      flawlessSectors: mergedFlawless,
      bestEndlessScore: Math.max(base.bestEndlessScore, inc.bestEndlessScore),
      bestEndlessWave: Math.max(base.bestEndlessWave, inc.bestEndlessWave),
      preferredPower: inc.preferredPower || base.preferredPower,
      muted: Boolean(base.muted || inc.muted),
      maxCombo: Math.max(base.maxCombo, inc.maxCombo),
      dailyBest: dailyBest
    };
  }

  /**
   * Convenience helper: imports a code and non-destructively merges into existingState.
   */
  function importAndMerge(code, existingState) {
    var res = importSave(code);
    if (!res.ok) {
      return { ok: false, state: null, imported: null, error: res.error };
    }
    return {
      ok: true,
      state: mergeSave(existingState, res.state),
      imported: res.state,
      error: null
    };
  }

  return {
    VERSION: 1,
    CODE_PREFIX: CODE_PREFIX,
    MAX_SECTORS: MAX_SECTORS,
    POWER_ORDER: POWER_ORDER.slice(),
    exportSave: exportSave,
    importSave: importSave,
    mergeSave: mergeSave,
    importAndMerge: importAndMerge
  };
});
