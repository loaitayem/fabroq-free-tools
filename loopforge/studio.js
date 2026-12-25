/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
(() => {
'use strict';
const TOOL = 'LoopForge & Chiptune BGM Studio';
const VERSION = '1.0.0';
const STEPS = 16;
const CHANNELS = 4;
const MAX_PATTERNS = 16;
const DEMO_MAX_PATTERNS = 2;
const MAX_ORDER = 64;
const SAMPLE_RATES = [22050, 44100];
const DUTIES = [0.125, 0.25, 0.5];
const CHANNEL_NAMES = ['Lead', 'Harmony', 'Bass', 'Percussion'];
const WAVES = [['pulse'], ['pulse', 'saw'], ['tri', 'tri4'], ['noise']];
const REST = -1;
const TIE = -2;
const KICK = 1;
const SNARE = 2;
const HAT = 4;
class LoopForgeError extends Error {
constructor(message) { super(message); this.name = 'LoopForgeError'; }
}
const fail = message => { throw new LoopForgeError(message); };
const isInt = (v, lo, hi) => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const dense = a => Array.isArray(a) && [...a.keys()].every(i => Object.hasOwn(a, i));
const isNum = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const RESERVED = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
function safeName(raw, fallback = 'loop') {
const clean = String(raw ?? '').normalize('NFKD').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/_{2,}/g, '_').replace(/^[_-]+|[_-]+$/g, '').slice(0, 48).replace(/[_-]+$/, '');
return RESERVED.test(clean) ? `loop_${clean}` : clean || fallback;
}
function cleanTitle(raw, fallback = 'Untitled') {
if (raw != null && typeof raw !== 'string') fail('A title must be text.');
const clean = String(raw ?? '').replace(/[\u0000-\u001f\u007f\\/"'`<>]+/g, ' ').replace(/\s{2,}/g, ' ').trim().slice(0, 48);
return clean || fallback;
}
function validateBpm(bpm) { if (!isInt(bpm, 40, 240)) fail('BPM must be a whole number from 40 to 240.'); return bpm; }
function validateSampleRate(rate) { if (!SAMPLE_RATES.includes(rate)) fail('Sample rate must be 22050 or 44100.'); return rate; }
function validateNote(note) { if (!isInt(note, 0, 127)) fail('MIDI note numbers must be whole numbers from 0 to 127.'); return note; }
function defaultChannels() {
return [
{ wave: 'pulse', duty: 0.25, volume: 0.8, mute: false, solo: false, a: 0.004, d: 0.08, s: 0.6, r: 0.06, vibRate: 5.5, vibDepth: 0, arp: [0], gate: 0.9 },
{ wave: 'pulse', duty: 0.125, volume: 0.7, mute: false, solo: false, a: 0.004, d: 0.1, s: 0.5, r: 0.05, vibRate: 5, vibDepth: 0, arp: [0], gate: 0.85 },
{ wave: 'tri', duty: 0.5, volume: 0.9, mute: false, solo: false, a: 0.003, d: 0.05, s: 0.9, r: 0.04, vibRate: 5, vibDepth: 0, arp: [0], gate: 0.92 },
{ wave: 'noise', duty: 0.5, volume: 0.8, mute: false, solo: false, a: 0, d: 0, s: 1, r: 0, vibRate: 5, vibDepth: 0, arp: [0], gate: 1 }
];
}
function emptyPattern(name = 'A') {
return { name, cells: [0, 1, 2, 3].map(c => new Array(STEPS).fill(c === 3 ? 0 : REST)) };
}
function newProject(name = 'Untitled') {
return { format: 'loopforge-project', version: 1, name, bpm: 120, swing: 0, sampleRate: 44100, stereo: false, key: 0, scale: 'major', channels: defaultChannels(), patterns: [emptyPattern('A')], order: [0] };
}
const SCALES = ['major', 'minor', 'dorian', 'phrygian', 'pentatonic'];
const SCALE_STEPS = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], pentatonic: [0, 2, 4, 7, 9] };
function checkChannel(c, i) {
const where = CHANNEL_NAMES[i];
if (!c || typeof c !== 'object') fail(`${where}: channel settings are missing.`);
if (!WAVES[i].includes(c.wave)) fail(`${where}: wave must be one of ${WAVES[i].join(', ')}.`);
if (!DUTIES.includes(c.duty)) fail(`${where}: duty must be 0.125, 0.25 or 0.5.`);
if (!isNum(c.volume, 0, 1)) fail(`${where}: volume must be a number from 0 to 1.`);
if (typeof c.mute !== 'boolean' || typeof c.solo !== 'boolean') fail(`${where}: mute and solo must be true or false.`);
if (!isNum(c.a, 0, 2) || !isNum(c.d, 0, 2) || !isNum(c.s, 0, 1) || !isNum(c.r, 0, 2)) fail(`${where}: ADSR values are out of range.`);
if (!isNum(c.vibRate, 0.5, 12) || !isNum(c.vibDepth, 0, 100)) fail(`${where}: vibrato is out of range.`);
if (!dense(c.arp) || c.arp.length < 1 || c.arp.length > 4 || !c.arp.every(v => isInt(v, -24, 24))) fail(`${where}: arpeggio must list 1 to 4 whole semitone offsets from -24 to 24.`);
if (!isNum(c.gate, 0.1, 1)) fail(`${where}: gate must be from 0.1 to 1.`);
return { wave: c.wave, duty: c.duty, volume: c.volume, mute: c.mute, solo: c.solo, a: c.a, d: c.d, s: c.s, r: c.r, vibRate: c.vibRate, vibDepth: c.vibDepth, arp: [...c.arp], gate: c.gate };
}
function normalizeProject(p, { maxPatterns = MAX_PATTERNS } = {}) {
if (!p || typeof p !== 'object' || Array.isArray(p)) fail('The project is not an object.');
if (p.format !== 'loopforge-project' || p.version !== 1) fail('This is not a LoopForge project (format or version mismatch).');
validateBpm(p.bpm);
validateSampleRate(p.sampleRate);
if (!isInt(p.swing, 0, 50)) fail('Swing must be a whole number from 0 to 50.');
if (typeof p.stereo !== 'boolean') fail('Stereo must be true or false.');
if (!isInt(p.key, 0, 11) || !SCALES.includes(p.scale)) fail('Key must be 0-11 and scale one of ' + SCALES.join(', ') + '.');
if (!dense(p.channels) || p.channels.length !== CHANNELS) fail('A project needs exactly 4 channels.');
if (!dense(p.patterns) || p.patterns.length < 1) fail('A project needs at least one pattern.');
if (p.patterns.length > maxPatterns) fail(`This edition allows up to ${maxPatterns} patterns; the project has ${p.patterns.length}.`);
const patterns = p.patterns.map((pat, n) => {
if (!pat || !dense(pat.cells) || pat.cells.length !== CHANNELS) fail(`Pattern ${n + 1} needs 4 channel rows.`);
const cells = pat.cells.map((row, c) => {
if (!dense(row) || row.length !== STEPS) fail(`Pattern ${n + 1}, ${CHANNEL_NAMES[c]}: every row needs exactly ${STEPS} steps.`);
row.forEach(v => {
if (c === 3 ? !isInt(v, 0, 7) : !isInt(v, TIE, 127)) fail(`Pattern ${n + 1}, ${CHANNEL_NAMES[c]}: a step value is out of range.`);
});
return [...row];
});
return { name: cleanTitle(pat.name, String.fromCharCode(65 + (n % 26))).slice(0, 16), cells };
});
if (!dense(p.order) || p.order.length < 1 || p.order.length > MAX_ORDER) fail(`The song order needs 1 to ${MAX_ORDER} entries.`);
if (!p.order.every(i => isInt(i, 0, patterns.length - 1))) fail('The song order points at a pattern that does not exist.');
return {
format: 'loopforge-project', version: 1, name: cleanTitle(p.name), bpm: p.bpm, swing: p.swing, sampleRate: p.sampleRate, stereo: p.stereo,
key: p.key, scale: p.scale, channels: p.channels.map(checkChannel), patterns, order: [...p.order]
};
}
function stepStart(i, bpm, rate, swing) {
const base = Math.round((i * 15 * rate) / bpm);
return i % 2 === 1 ? base + Math.round((swing / 100) * ((15 * rate) / bpm)) : base;
}
function loopSamples(p) { return Math.round((p.order.length * STEPS * 15 * p.sampleRate) / p.bpm); }
function loopSeconds(p) { return loopSamples(p) / p.sampleRate; }
function noteName(n) {
return ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][n % 12] + (Math.floor(n / 12) - 1);
}
const GAIN = [0.3, 0.22, 0.34, 0.3];
const PAN = [-0.3, 0.3, 0, 0];
const SEMITONE = 1.0594630943592953;
const A4_NOTE = 69;
const TWO_PI = 6.283185307179586;
const LIMIT = 0.95;
const POW_UP = [1]; for (let i = 1; i <= 127; i++) POW_UP[i] = POW_UP[i - 1] * SEMITONE;
const semitoneRatio = s => (s >= 0 ? POW_UP[s] : 1 / POW_UP[-s]);
const midiFreq = n => (n >= A4_NOTE ? 440 * POW_UP[n - A4_NOTE] : 440 / POW_UP[A4_NOTE - n]);
function sinTurn(turns) {
const u = turns - Math.floor(turns), x = (u < 0.5 ? u : u - 1) * TWO_PI;
const y = 1.2732395447351628 * x - 0.4052847345693511 * x * Math.abs(x);
return 0.225 * (y * Math.abs(y) - y) + y;
}
function oscillator(wave, duty, phase) {
if (wave === 'pulse') return phase < duty ? 1 : -1;
if (wave === 'saw') return 2 * phase - 1;
const tri = phase < 0.5 ? 4 * phase - 1 : 3 - 4 * phase;
return wave === 'tri4' ? Math.round((tri + 1) * 7.5) / 7.5 - 1 : tri; // tri4: the 16-level NES-style triangle
}
function lfsrBits(count, short) {
let s = 1;
const out = new Int8Array(count);
for (let i = 0; i < count; i++) {
const fb = (s & 1) ^ ((s >> (short ? 6 : 1)) & 1);
s = (s >> 1) | (fb << 14);
out[i] = s & 1 ? -1 : 1;
}
return out;
}
function adsrLevel(t, a, d, s) {
if (t < a) return t / a;
if (t < a + d) return 1 - (1 - s) * ((t - a) / d);
return s;
}
function renderTone(out, L, start, gate, c, note, rate, stepLen) {
const a = Math.max(1, Math.round(c.a * rate)), d = Math.max(1, Math.round(c.d * rate)), r = Math.max(1, Math.round(c.r * rate));
const gateLevel = adsrLevel(gate, a, d, c.s), total = gate + r, f0 = midiFreq(note);
const ratios = c.arp.map(semitoneRatio), tick = Math.max(1, Math.round(stepLen / 2));
const depth = (c.vibDepth * 0.000577623), turn = c.vibRate / rate;
let phase = 0;
for (let t = 0; t < total; t++) {
const env = t < gate ? adsrLevel(t, a, d, c.s) : gateLevel * (1 - (t - gate) / r);
let f = f0 * ratios[Math.floor(t / tick) % ratios.length];
if (depth > 0) f *= 1 + depth * sinTurn(turn * t);
phase += f / rate; phase -= Math.floor(phase);
out[(start + t) % L] += oscillator(c.wave, c.duty, phase) * env;
}
}
function renderDrum(out, L, start, kind, rate) {
const ramp = Math.round(0.002 * rate), onset = t => (t < ramp ? t / ramp : 1);
if (kind === KICK) {
const len = Math.round(0.18 * rate), fall = 1 - 1 / (0.035 * rate), click = lfsrBits(24, false);
let phase = 0, sweep = 1;
for (let t = 0; t < len; t++) {
phase += (45 + 105 * sweep) / rate; phase -= Math.floor(phase); sweep *= fall;
const x = 1 - t / len;
out[(start + t) % L] += onset(t) * (sinTurn(phase) * x * x * 1.1 + (t < 24 ? click[t] * (1 - t / 24) * 0.25 : 0));
}
} else if (kind === SNARE) {
const len = Math.round(0.15 * rate), bits = lfsrBits(Math.ceil((len * 11000) / rate) + 2, false), toneLen = Math.round(0.06 * rate);
let phase = 0;
for (let t = 0; t < len; t++) {
const x = 1 - t / len;
let v = bits[Math.floor((t * 11000) / rate)] * x * Math.sqrt(x) * 0.8;
if (t < toneLen) { phase += 190 / rate; v += sinTurn(phase) * (1 - t / toneLen) * 0.5; }
out[(start + t) % L] += v * onset(t);
}
} else {
const len = Math.round(0.045 * rate), bits = lfsrBits(Math.ceil((len * 16000) / rate) + 2, true);
let prev = 0;
for (let t = 0; t < len; t++) {
const x = 1 - t / len, n = bits[Math.floor((t * 16000) / rate)];
out[(start + t) % L] += (n - prev) * 0.5 * x * x * 0.55 * onset(t); prev = n;
}
}
}
function audibleChannels(p) {
const solo = p.channels.some(c => c.solo);
return p.channels.map(c => (solo ? c.solo : !c.mute));
}
function flatRow(p, c) { return p.order.flatMap(i => p.patterns[i].cells[c]); }
function noteEvents(row) {
const n = row.length, events = [];
for (let i = 0; i < n; i++) {
if (row[i] < 0) continue;
let end = i + 1;
while (end - i < n && row[end % n] === TIE) end++;
events.push({ step: i, end, note: row[i] });
}
return events;
}
function renderSong(project, { loops = 1, maxPatterns } = {}) {
if (!Number.isInteger(loops) || loops < 1 || loops > 16) throw new RangeError('loops must be a whole number from 1 to 16');
const p = normalizeProject(project, maxPatterns ? { maxPatterns } : undefined);
const rate = p.sampleRate, L = loopSamples(p), stepLen = (15 * rate) / p.bpm, audible = audibleChannels(p);
const at = i => stepStart(i, p.bpm, rate, p.swing);
const buffers = [];
for (let ch = 0; ch < CHANNELS; ch++) {
const out = new Float32Array(L);
buffers.push(out);
if (!audible[ch]) continue;
const row = flatRow(p, ch), cfg = p.channels[ch];
if (ch < 3) {
for (const e of noteEvents(row)) {
const start = at(e.step), gate = Math.max(1, Math.round((at(e.end) - start) * cfg.gate));
renderTone(out, L, start, gate, cfg, e.note, rate, stepLen);
}
} else {
row.forEach((mask, i) => { for (const kind of [KICK, SNARE, HAT]) if (mask & kind) renderDrum(out, L, at(i), kind, rate); });
}
const gain = GAIN[ch] * cfg.volume;
for (let i = 0; i < L; i++) out[i] *= gain;
}
const chans = p.stereo ? 2 : 1, mix = new Float32Array(L * chans);
for (let ch = 0; ch < CHANNELS; ch++) {
const out = buffers[ch], gl = Math.sqrt(1 - PAN[ch]), gr = Math.sqrt(1 + PAN[ch]);
for (let i = 0; i < L; i++) {
if (chans === 1) mix[i] += out[i];
else { mix[2 * i] += out[i] * gl; mix[2 * i + 1] += out[i] * gr; }
}
}
let peak = 0;
for (let i = 0; i < mix.length; i++) { const v = Math.abs(mix[i]); if (v > peak) peak = v; }
const scale = peak > LIMIT ? LIMIT / peak : 1, loopPcm = new Int16Array(mix.length);
for (let i = 0; i < mix.length; i++) loopPcm[i] = Math.round(Math.max(-1, Math.min(1, mix[i] * scale)) * 32767);
const pcm = new Int16Array(loopPcm.length * loops);
for (let k = 0; k < loops; k++) pcm.set(loopPcm, k * loopPcm.length);
return { sampleRate: rate, channels: chans, frames: L * loops, loopFrames: L, pcm, peak: Math.min(peak * scale, 1) };
}
const pcmToFloat = pcm => Float32Array.from(pcm, v => v / 32768);
const PRESET_SOURCES = [{"id":"overworld","title":"Overworld Adventure","mood":"Bright 144 BPM travelling theme in C major.","bpm":144,"key":0,"scale":"major","swing":0,"channels":{"lead":{"duty":0.25},"harm":{"duty":0.125,"volume":0.6,"arp":[0]}},"order":[0,1,0,1],"patterns":[{"name":"C","lead":"E5 . G5 . C6 . G5 . E5 . G5 . E5 - D5 .","harm":"C4 E4 G4 E4 C4 E4 G4 E4 C4 E4 G4 E4 C4 E4 G4 E4","bass":"C2 . C3 . C2 . C3 . C2 . C3 . G2 . C3 .","drums":"kh . h . sh . h . kh . kh . sh . h k"},{"name":"G","lead":"D5 . G5 . B5 . G5 . D5 . B5 . A5 - G5 .","harm":"B3 D4 G4 D4 B3 D4 G4 D4 B3 D4 G4 D4 B3 D4 G4 D4","bass":"G2 . G3 . G2 . G3 . G2 . G3 . D3 . G3 .","drums":"kh . h . sh . h . kh . kh . sh . h k"}]},{"id":"boss_battle","title":"Boss Battle","mood":"Driving 172 BPM A minor riff with sixteenth-note bass.","bpm":172,"key":9,"scale":"minor","swing":0,"channels":{"lead":{"duty":0.5,"vibDepth":12,"volume":0.75},"harm":{"wave":"saw","volume":0.45,"d":0.06,"s":0.7},"bass":{"wave":"tri4"}},"order":[0,1,0,1],"patterns":[{"name":"Am","lead":"A4 A4 . C5 . A4 . E5 . D5 . C5 . B4 . .","harm":"A3 . A3 . A3 . A3 . A3 . A3 . A3 . A3 .","bass":"A1 A1 A2 A1 A1 A1 A2 A1 A1 A1 A2 A1 A1 A1 A2 A1","drums":"kh . k h sh . h k kh . k h sh . h h"},{"name":"Am hi","lead":"E5 E5 . G5 . E5 . A5 . G5 . E5 . D5 . .","harm":"A3 . A3 . A3 . A3 . A3 . A3 . A3 . A3 .","bass":"A1 A1 A2 A1 A1 A1 A2 A1 A1 A1 A2 A1 A1 A1 A2 A1","drums":"kh . k h sh . h k kh . k h sh . h h"}]},{"id":"dungeon","title":"Dungeon Crawl","mood":"Slow 84 BPM D minor with a saw drone and sparse echoes.","bpm":84,"key":2,"scale":"minor","swing":0,"channels":{"lead":{"duty":0.125,"vibDepth":16,"a":0.03,"r":0.25,"volume":0.7},"harm":{"wave":"saw","volume":0.35,"a":0.08,"r":0.3,"s":0.8},"bass":{"volume":1}},"order":[0,1],"patterns":[{"name":"Dm","lead":"D4 - - - . . . . F4 - - - E4 - . .","harm":"D3 - - - - - - - A3 - - - - - - -","bass":"D2 . . . D2 . . . D2 . . . A1 . . .","drums":"k . . . . . h . . . k . s . . ."},{"name":"Dm2","lead":"A3 - - - . . . . C4 - - - D4 - . .","harm":"D3 - - - - - - - A3 - - - - - - -","bass":"D2 . . . D2 . . . D2 . . . A1 . . .","drums":"k . . . . . h . . . k . s . . ."}]},{"id":"village","title":"Cozy Village","mood":"Relaxed swung 100 BPM G major with gentle arpeggios.","bpm":100,"key":7,"scale":"major","swing":18,"channels":{"lead":{"duty":0.5,"volume":0.6,"gate":0.8,"vibDepth":6},"harm":{"duty":0.25,"volume":0.5},"drums":{"volume":0.55}},"order":[0,1],"patterns":[{"name":"G","lead":"B4 . D5 . G5 . D5 . B4 . D5 . E5 - D5 .","harm":"G3 B3 D4 B3 G3 B3 D4 B3 G3 B3 D4 B3 G3 B3 D4 B3","bass":"G2 . . . D3 . . . G2 . . . D3 . . .","drums":"k . . . h . . . k . . . h . h ."},{"name":"D","lead":"A4 . D5 . F#5 . D5 . A4 . D5 . C#5 - D5 .","harm":"F#3 A3 D4 A3 F#3 A3 D4 A3 F#3 A3 D4 A3 F#3 A3 D4 A3","bass":"D2 . . . A2 . . . D2 . . . A2 . . .","drums":"k . . . h . . . k . . . h . h ."}]},{"id":"scifi","title":"Sci-Fi Corridor","mood":"Pulsing 118 BPM E minor with an arpeggiated lead and saw pad.","bpm":118,"key":4,"scale":"dorian","swing":0,"channels":{"lead":{"duty":0.125,"arp":[0,7,12],"vibDepth":10,"volume":0.65},"harm":{"wave":"saw","volume":0.4,"a":0.05,"r":0.2},"bass":{"wave":"tri4"}},"order":[0,1],"patterns":[{"name":"Em","lead":"E4 . . . E4 . G4 . . . B4 . . . G4 .","harm":"E3 - - - - - - - B3 - - - - - - -","bass":"E2 . . E2 . . E2 . E2 . . E2 . . E2 .","drums":"kh . . h sh . h . k . . h sh . h h"},{"name":"D","lead":"D4 . . . D4 . F#4 . . . A4 . . . F#4 .","harm":"D3 - - - - - - - A3 - - - - - - -","bass":"D2 . . D2 . . D2 . D2 . . D2 . . D2 .","drums":"kh . . h sh . h . k . . h sh . h h"}]},{"id":"title","title":"Title Fanfare","mood":"Heroic 112 BPM C major fanfare for a title screen.","bpm":112,"key":0,"scale":"major","swing":0,"channels":{"lead":{"duty":0.5,"vibDepth":8,"volume":0.8,"a":0.01,"r":0.12},"harm":{"duty":0.25,"volume":0.6}},"order":[0,1],"patterns":[{"name":"I","lead":"C5 - - . C5 . E5 . G5 - - - G5 - - -","harm":"E4 - - . E4 . G4 . C5 - - - C5 - - -","bass":"C2 - - . C2 . C2 . C3 - - - C3 - - -","drums":"ks . . . k . s . ks . k . s . ks s"},{"name":"IV","lead":"A4 - - . A4 . C5 . F5 - - - F5 - - -","harm":"C4 - - . C4 . F4 . A4 - - - A4 - - -","bass":"F2 - - . F2 . F2 . F3 - - - F3 - - -","drums":"ks . . . k . s . ks . k . s . ks s"}]},{"id":"shop","title":"Shop Theme","mood":"Bouncy swung 126 BPM F major for a merchant.","bpm":126,"key":5,"scale":"major","swing":25,"channels":{"lead":{"duty":0.25,"gate":0.7},"harm":{"duty":0.125,"volume":0.5,"gate":0.6},"drums":{"volume":0.7}},"order":[0,1],"patterns":[{"name":"F","lead":"A4 . C5 A4 F5 . C5 . A4 . C5 A4 G5 . F5 .","harm":". A3 . A3 . A3 . A3 . A3 . A3 . A3 . A3","bass":"F2 . C3 . F2 . A2 . F2 . C3 . F2 . C3 .","drums":"k . h . s . h . k . h . s . h h"},{"name":"Bb","lead":"Bb4 . D5 Bb4 F5 . D5 . Bb4 . D5 Bb4 G5 . F5 .","harm":". D4 . D4 . D4 . D4 . D4 . D4 . D4 . D4","bass":"Bb1 . F2 . Bb1 . D2 . Bb1 . F2 . Bb1 . F2 .","drums":"k . h . s . h . k . h . s . h h"}]},{"id":"victory","title":"Victory Jingle","mood":"Short triumphant 150 BPM C major jingle (three bars).","bpm":150,"key":0,"scale":"major","swing":0,"channels":{"lead":{"duty":0.5,"volume":0.8,"gate":0.8},"harm":{"duty":0.25,"volume":0.6}},"order":[0,1],"patterns":[{"name":"Hit","lead":"C5 . C5 . C5 . C5 - G4 - A4 - C5 . A4 C5","harm":"E4 . E4 . E4 . E4 - E4 - F4 - E4 . F4 E4","bass":"C2 . . . C2 . . . F2 . . . F2 . . .","drums":"k . s . k . s . k . s . k . s s"},{"name":"Climb","lead":"D5 - - - . . . . F5 . F5 . G5 - - -","harm":"F4 - - - . . . . A4 . A4 . B4 - - -","bass":"G2 . . . G2 . . . G2 . G2 . G2 - - -","drums":"k . s . k . s . k s k s k s k s"}]},{"id":"chase","title":"Chase Tension","mood":"Relentless 168 BPM D minor with staccato lead and breakbeat.","bpm":168,"key":2,"scale":"minor","swing":0,"channels":{"lead":{"duty":0.125,"gate":0.6,"volume":0.75},"harm":{"wave":"saw","volume":0.45,"gate":0.5},"bass":{"wave":"tri4"}},"order":[0,1],"patterns":[{"name":"Dm","lead":"D5 . D5 F5 . D5 . A4 . D5 . F5 . E5 D5 .","harm":"D4 . . D4 . . D4 . . . D4 . . . . .","bass":"D2 D2 D3 D2 D2 D2 D3 D2 D2 D2 D3 D2 D2 D2 D3 D2","drums":"k . . h s . h . . k . h s . h ."},{"name":"Bb","lead":"Bb4 . Bb4 D5 . Bb4 . F4 . Bb4 . D5 . C5 Bb4 .","harm":"Bb3 . . Bb3 . . Bb3 . . . Bb3 . . . . .","bass":"Bb1 Bb1 Bb2 Bb1 Bb1 Bb1 Bb2 Bb1 Bb1 Bb1 Bb2 Bb1 Bb1 Bb1 Bb2 Bb1","drums":"k . . h s . h . . k . h s . h ."}]},{"id":"game_over","title":"Game Over","mood":"Slow 66 BPM C minor descent with a wobbling lead.","bpm":66,"key":0,"scale":"minor","swing":0,"channels":{"lead":{"duty":0.5,"vibDepth":22,"a":0.05,"r":0.4,"volume":0.7},"harm":{"duty":0.25,"volume":0.4,"a":0.06,"r":0.4},"drums":{"volume":0.8}},"order":[0,1],"patterns":[{"name":"Cm","lead":"G4 - - - - - - - Eb4 - - - - - - -","harm":"Eb4 - - - - - - - C4 - - - - - - -","bass":"C2 - - - - - - - G1 - - - - - - -","drums":"k . . . . . . . . . . . . . . ."},{"name":"Bb","lead":"F4 - - - - - - - D4 - - - - - - -","harm":"D4 - - - - - - - Bb3 - - - - - - -","bass":"Bb1 - - - - - - - F1 - - - - - - -","drums":"k . . . . . . . . . . . s . . ."}]}];
const NOTE_TOKEN = /^([A-G])(#|b)?(-?\d)$/;
const BASE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function parseNote(token) {
const m = NOTE_TOKEN.exec(token);
if (!m) throw new LoopForgeError(`"${token}" is not a note name such as C4, F#3 or Bb2.`);
const n = (Number(m[3]) + 1) * 12 + BASE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
if (n < 0 || n > 127) throw new LoopForgeError(`${token} is outside the MIDI range.`);
return n;
}
function parseTonalRow(text) {
const tokens = String(text).trim().split(/\s+/);
if (tokens.length !== STEPS) throw new LoopForgeError(`A row needs ${STEPS} steps; found ${tokens.length} in "${text}".`);
return tokens.map(t => (t === '.' ? REST : t === '-' ? TIE : parseNote(t)));
}
function parseDrumRow(text) {
const tokens = String(text).trim().split(/\s+/);
if (tokens.length !== STEPS) throw new LoopForgeError(`A percussion row needs ${STEPS} steps; found ${tokens.length}.`);
return tokens.map(t => {
if (t === '.') return 0;
if (!/^[ksh]+$/.test(t)) throw new LoopForgeError(`"${t}" is not a percussion step (use k, s, h or .).`);
return (t.includes('k') ? KICK : 0) | (t.includes('s') ? SNARE : 0) | (t.includes('h') ? HAT : 0);
});
}
const PRESET_LIST = PRESET_SOURCES.map(({ id, title, mood, bpm }) => ({ id, title, mood, bpm }));
const presetIds = () => PRESET_SOURCES.map(s => s.id);
function buildPreset(id) {
const src = PRESET_SOURCES.find(s => s.id === id);
if (!src) throw new LoopForgeError(`Unknown preset "${id}". Run with --list-presets to see the names.`);
const channels = defaultChannels();
[['lead', 0], ['harm', 1], ['bass', 2], ['drums', 3]].forEach(([key, i]) => Object.assign(channels[i], src.channels[key] ?? {}));
return normalizeProject({
format: 'loopforge-project', version: 1, name: src.title, bpm: src.bpm, swing: src.swing, sampleRate: 44100, stereo: false, key: src.key, scale: src.scale,
channels, order: [...src.order],
patterns: src.patterns.map(p => ({ name: p.name, cells: [parseTonalRow(p.lead), parseTonalRow(p.harm), parseTonalRow(p.bass), parseDrumRow(p.drums)] }))
});
}
const VIEW_BASE = [60, 48, 24];
function generateRow(p, ch, seed) {
if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('seed must be a whole number from 0 to 4294967295');
let a = (seed * 4 + ch + 1) >>> 0;
const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
if (ch === 3) return Array.from({ length: STEPS }, (_, i) => (i % 8 === 0 ? KICK : i % 8 === 4 ? SNARE : 0) | (i % 2 === 0 && rnd() < 0.7 ? HAT : 0));
const steps = SCALE_STEPS[p.scale], notes = [];
for (let n = VIEW_BASE[ch]; n <= VIEW_BASE[ch] + 24; n++) if (steps.includes(((n - p.key) % 12 + 12) % 12)) notes.push(n);
let at = notes.length >> 1;
return Array.from({ length: STEPS }, (_, i) => {
at = Math.max(0, Math.min(notes.length - 1, at + Math.floor(rnd() * 5) - 2));
return i > 0 && (rnd() < 0.3 || (ch === 2 && i % 2)) ? REST : notes[at];
});
}
function startStudio() {
'use strict';
const FULL = typeof EXPORTERS !== 'undefined';
const MAXP = FULL ? MAX_PATTERNS : DEMO_MAX_PATTERNS;
const $ = id => document.getElementById(id);
const COLORS = ['#ffcc33', '#ff6f91', '#4dd0e1', '#9ccc65'];
const W = 696, H = 214, LABEL_W = 44, HEAD_H = 14, CELL_W = 40, ROWS = 25;
const DRUM_ROWS = [['Hat', HAT], ['Snare', SNARE], ['Kick', KICK]];
let project = null, selPattern = 0, selChannel = 0, varySeed = 1, undoStack = [], redoStack = [], renderTimer = 0;
const viewBase = [...VIEW_BASE];
let song = null, audio = null, source = null, buffer = null, playing = false, startedAt = 0, raf = 0, generation = 0;
const roll = $('roll'), waveView = $('wave-view');
const el = (tag, attrs = {}, text = '') => {
const n = document.createElement(tag);
for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
if (text) n.textContent = text;
return n;
};
let noticeUntil = 0;
const setStatus = text => { noticeUntil = Date.now() + 6000; $('status').textContent = text; };
const clone = p => JSON.parse(JSON.stringify(p));
const cellsOf = (ch = selChannel, pat = selPattern) => project.patterns[pat].cells[ch];
function fitView(ch) {
if (ch > 2) return;
const notes = cellsOf(ch).filter(v => v >= 0);
if (!notes.length) { viewBase[ch] = VIEW_BASE[ch]; return; }
const lo = Math.min(...notes), hi = Math.max(...notes);
let base = Math.floor(lo / 12) * 12;
if (hi > base + ROWS - 1) base = Math.floor(hi / 12) * 12 - 12;
viewBase[ch] = Math.max(0, Math.min(103, base));
}
const fitAll = () => [0, 1, 2].forEach(fitView);
let lastKey = '', lastAt = 0;
function mutate(change, key = '') {
const before = JSON.stringify(project), now = Date.now(), merge = key !== '' && key === lastKey && now - lastAt < 700;
change(project);
if (!merge) { undoStack.push(before); if (undoStack.length > 100) undoStack.shift(); }
lastKey = key; lastAt = now;
redoStack = [];
selPattern = Math.min(selPattern, project.patterns.length - 1);
changed();
}
function replaceProject(next, keepHistory = true) {
const before = JSON.stringify(project);
project = next;
if (keepHistory && before !== 'null') { undoStack.push(before); redoStack = []; }
selPattern = Math.min(selPattern, project.patterns.length - 1);
fitAll();
changed();
}
function step(from, to) {
if (!from.length) return;
to.push(JSON.stringify(project));
project = JSON.parse(from.pop());
selPattern = Math.min(selPattern, project.patterns.length - 1);
changed();
}
function changed() { refreshUI(); scheduleRender(); }
function scheduleRender() { clearTimeout(renderTimer); renderTimer = setTimeout(doRender, 90); }
function doRender() {
clearTimeout(renderTimer);
try { song = renderSong(project, { maxPatterns: MAXP }); } catch (e) { setStatus(`Cannot render: ${e.message}`); return; }
drawWave();
if (audio) { buffer = makeBuffer(); if (playing) startSource(position()); }
updateClock();
if (Date.now() >= noticeUntil) $('status').textContent = `${project.name}: ${song.loopFrames} samples, ${(song.loopFrames / song.sampleRate).toFixed(2)} s loop, peak ${(song.peak * 100).toFixed(0)}%`;
}
function makeBuffer() {
const b = audio.createBuffer(song.channels, song.loopFrames, song.sampleRate);
for (let c = 0; c < song.channels; c++) { const d = b.getChannelData(c); for (let i = 0; i < song.loopFrames; i++) d[i] = song.pcm[i * song.channels + c] / 32768; }
return b;
}
const duration = () => (song ? song.loopFrames / song.sampleRate : 1);
const position = () => (playing && audio ? (((audio.currentTime - startedAt) % duration()) + duration()) % duration() : 0);
function stopSource() { if (source) { try { source.stop(); } catch { /* already stopped */ } source.disconnect(); source = null; } }
function startSource(at) {
stopSource();
source = audio.createBufferSource();
source.buffer = buffer; source.loop = true; source.connect(audio.destination);
source.start(0, at % duration());
startedAt = audio.currentTime - at;
}
function play() {
if (playing) return;
if (!audio) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) { setStatus('No Web Audio here.'); return; } audio = new AC(); }
if (renderTimer) doRender();
if (!song) doRender();
buffer = makeBuffer();
audio.resume();
playing = true; generation++;
startSource(0);
$('play').textContent = 'Stop';
tick();
}
function stop() {
playing = false; stopSource(); cancelAnimationFrame(raf);
$('play').textContent = 'Play'; updateClock(); drawRoll();
}
function tick() { if (!playing) return; updateClock(); drawRoll(); raf = requestAnimationFrame(tick); }
const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function updateClock() { $('clock').textContent = `${fmt(position())} / ${fmt(duration())}`; }
function drawWave() {
const g = waveView.getContext('2d'), n = song.pcm.length / song.channels, mid = waveView.height / 2, bars = Math.floor(waveView.width / 4);
g.fillStyle = '#0f0d1a'; g.fillRect(0, 0, waveView.width, waveView.height);
g.fillStyle = '#ffcc33';
for (let k = 0; k < bars; k++) {
const a = Math.floor((k * n) / bars), b = Math.floor(((k + 1) * n) / bars); let hi = 0;
for (let i = a; i < b; i += 4) { const v = Math.abs(song.pcm[i * song.channels]); if (v > hi) hi = v; }
const h = Math.max(1, Math.round((hi / 32768) * (mid - 2)));
g.fillRect(k * 4, mid - h, 3, 2 * h);
}
g.fillStyle = '#4a4580';
for (let i = 1; i < project.order.length; i++) g.fillRect(Math.round((i * waveView.width) / project.order.length), 0, 1, waveView.height);
}
function barAtPlayhead() { return Math.min(project.order.length - 1, Math.floor((position() / duration()) * project.order.length)); }
function drawRoll() {
const g = roll.getContext('2d'), tonal = selChannel < 3, rows = tonal ? ROWS : 3, rowH = (H - HEAD_H) / rows, row = cellsOf();
g.fillStyle = '#0f0d1a'; g.fillRect(0, 0, W, H);
g.font = '9px system-ui, sans-serif'; g.textBaseline = 'middle';
for (let r = 0; r < rows; r++) {
const y = HEAD_H + r * rowH, note = viewBase[selChannel] + ROWS - 1 - r;
const black = tonal && [1, 3, 6, 8, 10].includes(note % 12);
g.fillStyle = tonal ? (black ? '#171428' : '#1b1830') : (r % 2 ? '#171428' : '#1b1830'); g.fillRect(LABEL_W, y, W - LABEL_W, rowH);
g.fillStyle = tonal && note % 12 === 0 ? COLORS[selChannel] : '#8d87b8';
if (!tonal) g.fillText(DRUM_ROWS[r][0], 6, y + rowH / 2); else if (note % 12 === 0 || note % 12 === 7) g.fillText(noteName(note), 6, y + rowH / 2);
}
for (let s = 0; s <= STEPS; s++) {
const x = LABEL_W + s * CELL_W;
g.strokeStyle = s % 4 === 0 ? '#4a4580' : '#2a2650'; g.beginPath(); g.moveTo(x + 0.5, HEAD_H); g.lineTo(x + 0.5, H); g.stroke();
if (s < STEPS) { g.fillStyle = s % 4 === 0 ? '#c9c3ff' : '#6f6a9c'; g.fillText(String(s + 1), x + 3, HEAD_H / 2); }
}
g.fillStyle = COLORS[selChannel];
if (tonal) {
row.forEach((v, i) => {
if (v < 0) return;
let end = i + 1; while (end < STEPS && row[end] === TIE) end++;
const r = viewBase[selChannel] + ROWS - 1 - v;
if (r < 0 || r >= rows) return;
g.fillRect(LABEL_W + i * CELL_W + 1, HEAD_H + r * rowH + 1, (end - i) * CELL_W - 2, Math.max(2, rowH - 2));
});
} else {
row.forEach((mask, i) => DRUM_ROWS.forEach(([, bit], r) => { if (mask & bit) g.fillRect(LABEL_W + i * CELL_W + 3, HEAD_H + r * rowH + 3, CELL_W - 6, rowH - 6); }));
}
if (playing && project.order[barAtPlayhead()] === selPattern) {
const frac = (position() / duration()) * project.order.length - barAtPlayhead(), x = LABEL_W + Math.floor(frac * STEPS) * CELL_W;
g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.strokeRect(x + 1, HEAD_H + 1, CELL_W - 2, H - HEAD_H - 2); g.lineWidth = 1;
}
}
function refreshUI() {
$('bpm').value = project.bpm; $('bpm-label').textContent = String(project.bpm);
$('swing').value = project.swing; $('swing-label').textContent = String(project.swing);
$('rate').value = String(project.sampleRate); $('stereo').checked = project.stereo;
const c = project.channels[selChannel];
$('strip-title').textContent = CHANNEL_NAMES[selChannel];
const wave = $('wave'); if (wave.dataset.ch !== String(selChannel)) { wave.dataset.ch = String(selChannel); wave.replaceChildren(...WAVES[selChannel].map(w => el('option', { value: w }, w === 'tri4' ? 'triangle 4-bit' : w === 'tri' ? 'triangle' : w))); } wave.value = c.wave; wave.disabled = WAVES[selChannel].length < 2;
$('duty').value = String(c.duty); $('duty-row').hidden = selChannel > 1 || c.wave !== 'pulse';
$('vol').value = c.volume; $('mute').setAttribute('aria-pressed', String(c.mute)); $('solo').setAttribute('aria-pressed', String(c.solo));
$('vib').value = c.vibDepth; $('arp').value = c.arp.join(',');
for (const k of ['a', 'd', 's', 'r']) $('env-' + k).value = c[k];
document.querySelectorAll('.tonal').forEach(n => { n.hidden = selChannel > 2; });
const tabs = $('tabs'); tabs.replaceChildren(...CHANNEL_NAMES.map((name, i) => {
const b = el('button', { type: 'button', role: 'tab', 'data-ch': String(i), 'aria-selected': String(i === selChannel) }, name);
b.style.borderBottomColor = i === selChannel ? COLORS[i] : '';
return b;
}));
$('patterns').replaceChildren(...project.patterns.map((p, i) => el('button', { type: 'button', class: 'chip', 'data-pattern': String(i), 'aria-current': String(i === selPattern) }, p.name)));
$('pattern-count').textContent = `${project.patterns.length} / ${MAXP} patterns`;
const bar = playing ? barAtPlayhead() : -1;
$('order').replaceChildren(...project.order.map((idx, pos) => el('button', { type: 'button', class: 'chip' + (pos === bar ? ' playing' : ''), 'data-pos': String(pos), 'aria-current': String(idx === selPattern) }, project.patterns[idx].name)));
$('undo').disabled = !undoStack.length; $('redo').disabled = !redoStack.length;
$('edition-note').hidden = false;
drawRoll();
}
function editCell(ch, stepIndex, value, shift) {
mutate(p => {
const row = p.patterns[selPattern].cells[ch];
if (ch === 3) row[stepIndex] ^= value;
else if (shift) row[stepIndex] = row[stepIndex] === TIE ? REST : TIE;
else row[stepIndex] = row[stepIndex] === value ? REST : value;
});
}
roll.addEventListener('pointerdown', ev => {
const box = roll.getBoundingClientRect(), x = (ev.clientX - box.left) * (W / box.width), y = (ev.clientY - box.top) * (H / box.height);
if (x < LABEL_W || y < HEAD_H) return;
const s = Math.min(STEPS - 1, Math.floor((x - LABEL_W) / CELL_W));
if (selChannel === 3) { const r = Math.min(2, Math.floor(((y - HEAD_H) / (H - HEAD_H)) * 3)); editCell(3, s, DRUM_ROWS[r][1], false); }
else { const r = Math.min(ROWS - 1, Math.floor((y - HEAD_H) / ((H - HEAD_H) / ROWS))); editCell(selChannel, s, viewBase[selChannel] + ROWS - 1 - r, ev.shiftKey); }
});
const pick = (id, attr, apply) => $(id).addEventListener('click', ev => { const v = ev.target.closest(`[data-${attr}]`)?.dataset[attr]; if (v === undefined) return; apply(Number(v)); fitAll(); refreshUI(); });
pick('tabs', 'ch', v => { selChannel = v; });
pick('patterns', 'pattern', v => { selPattern = v; });
pick('order', 'pos', v => { selPattern = project.order[v]; });
function locked(what) {
setStatus(`${what} is part of the full edition ($9.99, one payment, works offline). This demo has ${MAXP} patterns.`);
$('edition-note').hidden = false;
}
function addPattern(copy) {
if (project.patterns.length >= MAXP) { locked(`More than ${MAXP} patterns`); return false; }
mutate(p => {
const made = copy ? clone(p.patterns[selPattern]) : emptyPattern();
made.name = String.fromCharCode(65 + (p.patterns.length % 26));
p.patterns.push(made);
});
selPattern = project.patterns.length - 1; fitAll(); refreshUI();
return true;
}
$('add-pattern').addEventListener('click', () => addPattern(false));
$('dup-pattern').addEventListener('click', () => addPattern(true));
$('del-pattern').addEventListener('click', () => {
if (project.patterns.length < 2) { setStatus('Keep at least one pattern.'); return; }
const gone = selPattern;
mutate(p => {
p.patterns.splice(gone, 1);
p.order = p.order.filter(i => i !== gone).map(i => (i > gone ? i - 1 : i));
if (!p.order.length) p.order = [0];
});
selPattern = Math.min(gone, project.patterns.length - 1); refreshUI();
});
$('order-add').addEventListener('click', () => { if (project.order.length >= MAX_ORDER) { setStatus(`Up to ${MAX_ORDER} bars.`); return; } mutate(p => { p.order.push(selPattern); }); });
$('order-remove').addEventListener('click', () => { if (project.order.length < 2) { setStatus('Keep at least one bar.'); return; } mutate(p => { p.order.pop(); }); });
$('vary').addEventListener('click', () => { mutate(p => { p.patterns[selPattern].cells[selChannel] = generateRow(p, selChannel, varySeed++); }); fitView(selChannel); refreshUI(); });
$('clear').addEventListener('click', () => mutate(p => { p.patterns[selPattern].cells[selChannel] = new Array(STEPS).fill(selChannel === 3 ? 0 : REST); }));
$('oct-up').addEventListener('click', () => { if (selChannel < 3) { viewBase[selChannel] = Math.min(103, viewBase[selChannel] + 12); drawRoll(); } });
$('oct-down').addEventListener('click', () => { if (selChannel < 3) { viewBase[selChannel] = Math.max(0, viewBase[selChannel] - 12); drawRoll(); } });
const bindChannel = (id, ev, apply) => $(id).addEventListener(ev, () => mutate(p => apply(p.channels[selChannel], $(id)), ev === 'input' ? `${id}:${selChannel}` : ''));
bindChannel('wave', 'change', (c, n) => { c.wave = n.value; });
bindChannel('duty', 'change', (c, n) => { c.duty = Number(n.value); });
bindChannel('vol', 'input', (c, n) => { c.volume = Number(n.value); });
bindChannel('vib', 'input', (c, n) => { c.vibDepth = Number(n.value); });
bindChannel('arp', 'change', (c, n) => { c.arp = n.value.split(',').map(Number); });
for (const k of ['a', 'd', 's', 'r']) bindChannel('env-' + k, 'input', (c, n) => { c[k] = Number(n.value); });
$('mute').addEventListener('click', () => mutate(p => { const c = p.channels[selChannel]; c.mute = !c.mute; }));
$('solo').addEventListener('click', () => mutate(p => { const c = p.channels[selChannel]; c.solo = !c.solo; }));
$('bpm').addEventListener('input', () => mutate(p => { p.bpm = Number($('bpm').value); }, 'bpm'));
$('swing').addEventListener('input', () => mutate(p => { p.swing = Number($('swing').value); }, 'swing'));
$('rate').addEventListener('change', () => mutate(p => { p.sampleRate = Number($('rate').value); }));
$('stereo').addEventListener('change', () => mutate(p => { p.stereo = $('stereo').checked; }));
$('preset').addEventListener('change', () => loadPreset($('preset').value));
$('undo').addEventListener('click', () => step(undoStack, redoStack));
$('redo').addEventListener('click', () => step(redoStack, undoStack));
$('play').addEventListener('click', () => (playing ? stop() : play()));
document.addEventListener('keydown', ev => {
const tag = (ev.target.tagName || '').toLowerCase();
if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); step(ev.shiftKey ? redoStack : undoStack, ev.shiftKey ? undoStack : redoStack); }
else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'y') { ev.preventDefault(); step(redoStack, undoStack); }
else if (ev.key === ' ' && tag !== 'input' && tag !== 'select' && tag !== 'button' && tag !== 'textarea') { ev.preventDefault(); playing ? stop() : play(); }
});
function loadPreset(id) {
const next = normalizeProject(buildPreset(id), { maxPatterns: MAXP });
const wasPlaying = playing;
selPattern = 0;
replaceProject(next);
$('export-name').dataset.touched = ''; $('export-name').value = id;
if (wasPlaying) doRender();
}
const exportAs = () => locked('Exporting');
for (const kind of ['wav', 'midi', 'json', 'godot']) $('export-' + kind).addEventListener('click', () => exportAs(kind));
$('load-json').addEventListener('click', () => locked('Loading projects'));
$('load-file').addEventListener('change', () => { $('load-file').value = ''; });
$('loops').addEventListener('change', refreshUI);
$('export-name').addEventListener('input', () => { $('export-name').dataset.touched = '1'; refreshUI(); });
for (const id of ['export-wav', 'export-midi', 'export-json', 'export-godot', 'load-json']) if (!FULL) $(id).setAttribute('aria-disabled', 'true');
$('preset').replaceChildren(...PRESET_LIST.map(p => el('option', { value: p.id }, `${p.title} (${p.bpm})`)));
project = null;
loadPreset(PRESET_LIST[0].id);
undoStack = []; redoStack = [];
doRender(); refreshUI();
window.LoopForge = {
edition: FULL ? 'full' : 'demo', maxPatterns: MAXP,
getProject: () => clone(project),
getSong: () => song,
setCell: (ch, s, v) => mutate(p => { p.patterns[selPattern].cells[ch][s] = v; }),
loadPreset, addPattern: () => addPattern(false), flush: doRender, play, stop,
getState: () => ({ playing, ctxState: audio ? audio.state : 'none', position: position(), duration: duration(), frames: song.loopFrames, rate: song.sampleRate, channels: song.channels, peak: song.peak,
patterns: project.patterns.length, order: project.order.slice(), selPattern, selChannel, undo: undoStack.length, redo: redoStack.length, status: $('status').textContent })
};
}
startStudio();

})();
