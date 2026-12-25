/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
(() => {
"use strict";
const spec = [
  ['curvature', 'Barrel curvature', 0, .35, .005],
  ['scanline_strength', 'Scanlines', 0, 1, .01],
  ['grille', 'RGB phosphor grille', 0, 1, .01],
  ['aberration', 'RGB shift (px)', 0, 8, 1],
  ['vignette', 'Vignette', 0, 1, .01],
  ['dither_strength', 'Bayer dithering', 0, 1, .01],
  ['color_steps', 'Levels per channel', 2, 256, 1],
  ['outline_px', 'Pixel outline (px)', 0, 4, 1],
  ['bloom_strength', 'Bloom', 0, 1, .01],
  ['jitter', 'Tape jitter (px)', 0, 12, 1],
  ['posterize', 'Posterize', 0, 1, .01],
];
const sliders = Object.freeze(spec.map(item => Object.freeze(item)));
const palettes = Object.freeze(Object.fromEntries(Object.entries({
  off: [],
  green: ['0f380f', '306230', '8bac0f', '9bbc0f'],
  gray: ['171d18', '495345', '88907d', 'd0d4bf'],
  sixteen: ['000000','1d2b53','7e2553','008751','ab5236','5f574f','c2c3c7','fff1e8',
    'ff004d','ffa300','ffec27','00e436','29adff','83769c','ff77a8','ffccaa'],
  amber: ['180d06', '6a3210', 'ce7014', 'ffce76'],
}).map(([id, hex]) => [id, Object.freeze(hex.map(value =>
  Object.freeze(value.match(/../g).map(channel => parseInt(channel, 16)))))])));

const neutral = Object.freeze({
  curvature: 0, scanline_strength: 0, grille: 0, aberration: 0, vignette: 0,
  dither_strength: 0, color_steps: 256, outline_px: 0, bloom_strength: 0,
  jitter: 0, posterize: 0, palette: 'off',
});

function makePreset(id, name, edits) {
  return Object.freeze({ id, name, params: Object.freeze({ ...neutral, ...edits }) });
}
const presets = Object.freeze([
  makePreset('aperture_crt', 'Aperture CRT', { curvature: .09, scanline_strength: .3, grille: .28, aberration: 1, vignette: .36, bloom_strength: .16 }),
  makePreset('arcade_cabinet', 'Arcade Cabinet', { curvature: .16, scanline_strength: .48, grille: .13, vignette: .57, bloom_strength: .4 }),
  makePreset('low_bit_console', 'Low-Bit Console Dither', { dither_strength: .86, color_steps: 16, posterize: .14 }),
  makePreset('green_handheld', 'Green Handheld', { palette: 'green', dither_strength: .34, color_steps: 4 }),
  makePreset('gray_handheld', 'Gray Handheld', { palette: 'gray', dither_strength: .25, color_steps: 4 }),
  makePreset('sixteen_color', '16-Color Retro', { palette: 'sixteen', dither_strength: .13 }),
  makePreset('amber_terminal', 'Amber Monochrome Terminal', { palette: 'amber', scanline_strength: .3, bloom_strength: .21, vignette: .26 }),
  makePreset('worn_videotape', 'Worn Videotape', { jitter: 7, aberration: 3, scanline_strength: .22, vignette: .21, color_steps: 40 }),
  makePreset('cyberpunk_bloom', 'Cyberpunk Chromatic Bloom', { aberration: 4, bloom_strength: .66, vignette: .22, grille: .1 }),
  makePreset('crisp_outline', 'Crisp Pixel Outline', { outline_px: 1 }),
]);
function validateParams(params) {
  if (!params || typeof params !== 'object' || Array.isArray(params)) throw new TypeError('Expected shader parameters');
  if (Object.keys(params).length !== sliders.length + 1 || !Object.hasOwn(params, 'palette') ||
      typeof params.palette !== 'string' || !Object.hasOwn(palettes, params.palette)) {
    throw new TypeError('Expected complete shader parameters and a known palette');
  }
  for (const [key, , min, max, step] of sliders) {
    const value = params[key];
    if (!Object.hasOwn(params, key) || !Number.isFinite(value) || value < min || value > max ||
        (step === 1 && !Number.isInteger(value))) throw new RangeError('Invalid parameter: ' + key);
  }
  return params;
}



function validateImage(image, limit = 1024) {
  const { width, height, data } = image ?? {};
  if (!Number.isInteger(width) || !Number.isInteger(height) ||
      width < 1 || height < 1 || width > limit || height > limit) {
    throw new RangeError('Image dimensions must be 1–' + limit + ' pixels');
  }
  if (!(data instanceof Uint8Array || data instanceof Uint8ClampedArray) || data.length !== width * height * 4) {
    throw new TypeError('Expected a complete 8-bit RGBA buffer');
  }
  return image;
}

function fitImage(image, cap) {
  const { width, height, data } = validateImage(image);
  if (!Number.isInteger(cap) || cap < 1 || cap > 1024) throw new RangeError('Invalid preview limit');
  if (Math.max(width, height) <= cap) return image;
  const scale = cap / Math.max(width, height);
  const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
  const output = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const at = (Math.floor(y * height / h) * width + Math.floor(x * width / w)) * 4;
    output.set(data.subarray(at, at + 4), (y * w + x) * 4);
  }
  return { width: w, height: h, data: output };
}

const bayer4 = Object.freeze([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]);
const clampByte = value => Math.max(0, Math.min(255, value));
function render(image, settings) {
  const { width, height, data } = validateImage(image);
  const p = validateParams(settings);
  const output = new Uint8Array(data.length);
  const palette = palettes[p.palette];
  const mono = ['green', 'gray', 'amber'].includes(p.palette);
  const quant = 255 / (p.color_steps - 1);
  const dither = p.dither_strength * (palette.length ? Math.max(56, quant) : quant);
  const shift = p.aberration, outline = p.outline_px;
  const index = (x, y) => (Math.max(0, Math.min(height - 1, y)) * width +
    Math.max(0, Math.min(width - 1, x))) * 4;
  const alpha = (x, y) => x < 0 || y < 0 || x >= width || y >= height ? 0 : data[(y * width + x) * 4 + 3];
  const rgb = [0, 0, 0];
  for (let y = 0; y < height; y++) {
    const yy = (y + .5) * 2 / height - 1;
    const jitter = Math.round((((y * 71 + 19) % 127) / 63 - 1) * p.jitter * (y % 7 < 2 ? 1 : .2));
    for (let x = 0; x < width; x++) {
      const dst = (y * width + x) * 4, xx = (x + .5) * 2 / width - 1;
      const radius = xx * xx + yy * yy;
      const bend = 1 + p.curvature * radius;
      const sx = Math.floor((xx * bend + 1) * width / 2) + jitter;
      const sy = Math.floor((yy * bend + 1) * height / 2);
      if (p.curvature && (sx - jitter < 0 || sx - jitter >= width || sy < 0 || sy >= height)) {
        output[dst + 3] = 255;
        continue;
      }
      const px = Math.max(0, Math.min(width - 1, sx));
      const at = index(px, sy), opacity = data[at + 3];
      if (!opacity) {
        for (let distance = 1; distance <= outline; distance++) {
          if (alpha(px - distance, sy) || alpha(px + distance, sy) ||
              alpha(px, sy - distance) || alpha(px, sy + distance)) {
            output[dst] = 16; output[dst + 1] = 13; output[dst + 2] = 28; output[dst + 3] = 255;
            break;
          }
        }
        continue;
      }
      const brightness = (1 - p.scanline_strength * (y % 2) * .7) *
        Math.max(0, 1 - p.vignette * radius * .5);
      const noise = ((bayer4[(y % 4) * 4 + x % 4] + .5) / 16 - .5) * dither;
      rgb[0] = data[index(px + shift, sy)];
      rgb[1] = data[at + 1];
      rgb[2] = data[index(px - shift, sy) + 2];
      for (let channel = 0; channel < 3; channel++) {
        let value = rgb[channel];
        if (p.bloom_strength) {
          const light = offset => Math.max(0, data[offset + channel] - 150) * data[offset + 3] / 255;
          value += p.bloom_strength * (light(index(px-2,sy)) + light(index(px+2,sy)) +
            light(index(px,sy-2)) + light(index(px,sy+2))) / 4;
        }
        value = Math.round(clampByte(value + noise) / quant) * quant;
        value += (Math.round(value / 51) * 51 - value) * p.posterize;
        rgb[channel] = value;
      }
      if (palette.length) {
        const luminance = (r, g, b) => r * .2126 + g * .7152 + b * .0722;
        const gray = luminance(...rgb);
        let closest = palette[0], best = Infinity;
        for (const color of palette) {
          const distance = mono ? (gray - luminance(...color)) ** 2 :
            (rgb[0] - color[0]) ** 2 + (rgb[1] - color[1]) ** 2 + (rgb[2] - color[2]) ** 2;
          if (distance < best) { closest = color; best = distance; }
        }
        rgb[0] = closest[0]; rgb[1] = closest[1]; rgb[2] = closest[2];
      }
      for (let channel = 0; channel < 3; channel++) {
        output[dst + channel] = Math.round(clampByte(rgb[channel] * brightness *
          (channel === x % 3 ? 1 : 1 - p.grille * .55)));
      }
      output[dst + 3] = opacity;
    }
  }
  return { width, height, data: output };
}

const sampleNames = Object.freeze({
  knight: 'Dungeon Knight', city: 'Neon Cityscape', forest: 'Forest Platformer', bars: 'Color Calibration Bars',
});

function sample(id) {
  if (!Object.hasOwn(sampleNames, id)) throw new RangeError('Unknown sample: ' + id);
  const width = 240, height = 144, data = new Uint8Array(width * height * 4);
  function box(x, y, w, h, color) {
    const r = color >> 16, g = color >> 8 & 255, b = color & 255;
    for (let yy = Math.max(0, y); yy < Math.min(height, y + h); yy++) {
      for (let xx = Math.max(0, x); xx < Math.min(width, x + w); xx++) {
        const at = (yy * width + xx) * 4;
        data[at] = r; data[at + 1] = g; data[at + 2] = b; data[at + 3] = 255;
      }
    }
  }
  function disc(x, y, r, color) {
    for (let dy = -r; dy <= r; dy++) {
      const span = Math.floor(Math.sqrt(r*r - dy*dy));
      box(x - span, y + dy, span * 2 + 1, 1, color);
    }
  }
  let seed = 491;
  function rand(max) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed >>> 16) % max;
  }
  if (id === 'knight') {
    box(0, 0, width, height, 0x1a182c);
    for (let row = 0; row < 11; row++) for (let col = -1; col < 14; col++) {
      const x = col * 20 + row % 2 * 10, y = row * 12;
      box(x, y, 19, 11, [0x26233b,0x312940,0x342a46][rand(3)]);
      box(x + 1, y + 1, 17, 1, 0x3a304e);
    }
    for (const x of [28, 118, 208]) {
      disc(x, 56, 28, 0x45324a); disc(x, 56, 20, 0x5e3b4d);
      box(x-4, 66, 8, 22, 0x1e1527); box(x-2, 64, 4, 23, 0x966149);
      box(x-5, 59, 10, 10, 0xf28d58); box(x-3, 55, 7, 11, 0xffaa63);
      box(x-1, 58, 3, 8, 0xffe09b); box(x+2, 49, 3, 8, 0xfa6c50);
    }
    box(0, 116, width, 28, 0x21192b);
    box(0, 115, width, 2, 0x665269);
    for (let i = 0; i < 30; i++) box(rand(width), 121+rand(22), 6+rand(13), 1, 0x463149);
    const armor = [
      '......A.....','.....ABB....','....ABBBBA..','...ABCCCCBA.','...ABDDDCBA.',
      '...ABCCCABA.','....AABAAB..','...AEEBBFA..','..AEFBBFFFA.','..AEFFBFFFA.',
      '..AEFFBFFFA.','...AFFBFAA..','....ADADA...','...ADDAADDA.','...AAA.AAAA.',
    ];
    const colors = { A:0x141427, B:0xb8bcd9, C:0x626e9b, D:0x303955, E:0xd75568, F:0xb23b58 };
    armor.forEach((line,y) => [...line].forEach((pixel,x) => { if (colors[pixel]) box(80+x*4,55+y*4,4,4,colors[pixel]); }));
    box(126, 93, 5, 16, 0x6c4b58); box(125, 89, 10, 5, 0xf2c27e);
    box(133, 56, 7, 34, 0x777fa3); box(136, 56, 4, 32, 0xdde5f2); box(136, 53, 3, 5, 0xdde5f2);
    box(163, 101, 25, 14, 0x60455b); box(163, 101, 25, 3, 0xc08a65); box(173, 105, 4, 5, 0xf1bd76);
  } else if (id === 'city') {
    for (let y = 0; y < 114; y += 6) box(0,y,width,6, 0x16162f + (Math.floor(y/12) << 16));
    disc(176, 52, 31, 0xd3588b);
    for (let y = 55; y < 83; y += 6) box(146,y,61,2,0x381a49);
    for (let i = 0; i < 26; i++) box(rand(width), 6+rand(51), 1, 1, 0xc59bcc);
    for (let x = -5; x < width; x += 17) {
      const h = 15 + rand(52);
      box(x, 106-h, 15, h, 0x252440); box(x+2, 106-h, 1, h, 0x493559);
      for (let dy = 5; dy < h; dy += 6) for (let dx = 5; dx < 13; dx += 4) {
        if (rand(3)) box(x+dx,106-h+dy,2,2, [0x46ced4,0xdc5a9b,0xf2aa80][rand(3)]);
      }
    }
    box(0, 105, width, 39, 0x141c36);
    box(0, 107, width, 2, 0x5a567e);
    for (let y = 112; y < 142; y += 5) box(0,y,width,1,0x302e5a);
    for (let i = 0; i < 35; i++) box(rand(width), 112+rand(31), 2+rand(15), 1, [0x65376f,0x387e8b,0xa64e80][rand(3)]);
  } else if (id === 'forest') {
    disc(183,40,21,0xf2ce84);
    for (let layer = 0; layer < 3; layer++) for (let x = -12; x < width; x += 11) {
      const h = 15 + rand(40), base = 103 + layer * 10;
      const color = [0x35736f,0x285c59,0x214649][layer];
      for (let step = 0; step < h; step += 3) box(x-Math.floor(step/5),base-h+step,3+2*Math.floor(step/5),3,color);
      box(x-1,base-5,5,9,color);
    }
    for (const [x,y,w] of [[0,116,240],[21,92,46],[81,78,43],[147,96,49],[200,69,40]]) {
      box(x,y,w,18,0x433544); box(x,y,w,4,0x9dc264); box(x,y+4,w,3,0x56794c);
      for (let i = x+3; i < x+w-3; i += 7) box(i,y+8+rand(6),3,2,0x68474f);
    }
    box(99,64,10,11,0x703948); box(99,59,11,7,0xf3be82); box(97,58,12,4,0xf17161);
    box(100,72,4,6,0xd39c6f); box(106,73,4,5,0xd39c6f);
    for (const x of [154,169,184]) { disc(x,87,4,0xeaaf59); box(x,84,1,5,0xffedaa); }
  } else {
    const colors = [0xe0e0e0,0xf0d849,0x4bcfdb,0x54c579,0xd64fbc,0xda4f61,0x4b67d9,0x252639];
    colors.forEach((color,i) => box(i*30,0,30,76,color));
    for (let x = 0; x < width; x += 2) {
      const gray = Math.round(x * 255 / (width - 2));
      box(x,76,2,27,gray*0x010101);
    }
    for (let y = 103; y < height; y += 3) for (let x = 0; x < width; x += 3) {
      box(x,y,3,3,((x+y)/3)%2 ? 0x272635 : 0xabaaba);
    }
  }
  return { width, height, data };
}


const pngSignature = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10);
const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  for (let bit = 0; bit < 8; bit++) i = i & 1 ? 0xedb88320 ^ (i >>> 1) : i >>> 1;
  return i;
});
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function adler32(bytes) {
  let a = 1, b = 0;
  for (const byte of bytes) {
    a = (a + byte) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}
const read32 = (bytes, at) => (bytes[at] * 0x1000000 + (bytes[at+1] << 16) +
  (bytes[at+2] << 8) + bytes[at+3]) >>> 0;
const read16 = (bytes, at) => bytes[at] * 256 + bytes[at+1];
const lengths = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
const distances = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
const lengthBits = i => i < 8 || i === 28 ? 0 : (i >> 2) - 1;
const distanceBits = i => i < 4 ? 0 : (i >> 1) - 1;
const fixedLengths = Uint8Array.from({ length: 288 }, (_, i) => i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8);
const fixedDistances = new Uint8Array(32).fill(5);

function huffman(widths) {
  const counts = new Uint16Array(16), next = new Uint16Array(16);
  let longest = 0;
  for (const width of widths) if (width) { counts[width]++; longest = Math.max(longest, width); }
  const table = new Int16Array(1 << (longest + 1)).fill(-1);
  let code = 0;
  for (let width = 1; width <= longest; width++) {
    code = (code + counts[width-1]) << 1;
    if (code + counts[width] > 1 << width) throw new Error('Oversubscribed DEFLATE Huffman tree');
    next[width] = code;
  }
  widths.forEach((width, value) => { if (width) table[(1 << width) | next[width]++] = value; });
  return { table, longest };
}
const fixedLiteralTree = huffman(fixedLengths), fixedDistanceTree = huffman(fixedDistances);

function inflatePng(bytes, length) {
  if (bytes.length < 6 || (bytes[0] & 15) !== 8 || (bytes[0] >> 4) > 7 ||
      read16(bytes, 0) % 31 || bytes[1] & 32) throw new Error('Invalid PNG zlib header');
  const maxWindow = 1 << ((bytes[0] >> 4) + 8);
  let bit = 16, written = 0;
  const end = (bytes.length - 4) * 8, output = new Uint8Array(length);
  function bits(count) {
    if (bit + count > end) throw new Error('Truncated DEFLATE data');
    let value = 0;
    for (let shift = 0; shift < count; shift++, bit++) value |= (bytes[bit >> 3] >> (bit & 7) & 1) << shift;
    return value;
  }
  function symbol(tree) {
    let code = 1;
    for (let i = 0; i < tree.longest; i++) {
      code = (code << 1) | bits(1);
      if (tree.table[code] >= 0) return tree.table[code];
    }
    throw new Error('Invalid DEFLATE symbol');
  }
  function dynamicTrees() {
    const literals = bits(5) + 257, offsets = bits(5) + 1, count = bits(4) + 4;
    if (literals > 286) throw new Error('Invalid DEFLATE tree size');
    const order = [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];
    const codes = new Uint8Array(19);
    for (let i = 0; i < count; i++) codes[order[i]] = bits(3);
    const tree = huffman(codes), widths = new Uint8Array(literals + offsets);
    for (let i = 0; i < widths.length;) {
      const value = symbol(tree);
      if (value < 16) { widths[i++] = value; continue; }
      if (value === 16 && i === 0) throw new Error('Invalid DEFLATE repeat');
      const repeat = value === 16 ? bits(2)+3 : value === 17 ? bits(3)+3 : bits(7)+11;
      if (i + repeat > widths.length) throw new Error('Invalid DEFLATE code lengths');
      if (value === 16) widths.fill(widths[i-1], i, i + repeat);
      i += repeat;
    }
    if (!widths[256]) throw new Error('Missing DEFLATE end marker');
    return [huffman(widths.subarray(0,literals)), huffman(widths.subarray(literals))];
  }
  let final;
  do {
    final = bits(1);
    const type = bits(2);
    if (type === 0) {
      bit = (bit + 7) & ~7;
      const size = bits(16), inverse = bits(16);
      if ((size ^ inverse) !== 65535 || size > length - written) throw new Error('Invalid stored DEFLATE block');
      for (let i = 0; i < size; i++) output[written++] = bits(8);
      continue;
    }
    if (type === 3) throw new Error('Reserved DEFLATE block type');
    const [literalTree, distanceTree] = type === 1 ? [fixedLiteralTree, fixedDistanceTree] : dynamicTrees();
    for (;;) {
      const value = symbol(literalTree);
      if (value === 256) break;
      if (value < 256) {
        if (written === length) throw new Error('Excess PNG image data');
        output[written++] = value;
        continue;
      }
      const i = value - 257;
      if (i >= lengths.length) throw new Error('Invalid DEFLATE length');
      const count = lengths[i] + bits(lengthBits(i));
      const k = symbol(distanceTree);
      if (k >= distances.length) throw new Error('Invalid DEFLATE distance');
      const distance = distances[k] + bits(distanceBits(k));
      if (distance > written || distance > maxWindow || count > length - written) throw new Error('Invalid DEFLATE backreference');
      for (let j = 0; j < count; j++, written++) output[written] = output[written - distance];
    }
  } while (!final);
  if (((bit + 7) & ~7) !== end || written !== length || adler32(output) !== read32(bytes, bytes.length - 4)) {
    throw new Error('PNG zlib length or checksum mismatch');
  }
  return output;
}

function paeth(a, b, c) {
  const p = a + b - c, da = Math.abs(p-a), db = Math.abs(p-b), dc = Math.abs(p-c);
  return da <= db && da <= dc ? a : db <= dc ? b : c;
}
function decodePng(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length > 24 * 1024 * 1024 ||
      !pngSignature.every((value, i) => bytes[i] === value)) throw new TypeError('Expected a PNG under 24 MiB');
  let width, height, color, depth, interlace, palette, transparency, ended = false, closedData = false;
  const blocks = [];
  for (let at = 8; at < bytes.length;) {
    if (at + 12 > bytes.length) throw new Error('Truncated PNG chunk');
    const length = read32(bytes, at), end = at + 8 + length;
    if (end + 4 > bytes.length) throw new Error('Invalid PNG chunk size');
    const name = String.fromCharCode(...bytes.subarray(at+4, at+8));
    if (!/^[A-Za-z]{2}[A-Z][A-Za-z]$/.test(name) ||
        crc32(bytes.subarray(at+4, end)) !== read32(bytes, end)) throw new Error('Invalid PNG chunk or CRC');
    const payload = bytes.subarray(at+8,end);
    if (at === 8 && name !== 'IHDR') throw new Error('Expected PNG header');
    at = end + 4;
    if (name === 'IHDR') {
      if (width !== undefined || length !== 13) throw new Error('Invalid PNG header');
      width = read32(payload,0); height = read32(payload,4);
      [depth, color, , , interlace] = payload.subarray(8);
      const depths = { 0:[1,2,4,8,16], 2:[8,16], 3:[1,2,4,8], 4:[8,16], 6:[8,16] };
      if (!width || !height || width > 1024 || height > 1024 ||
          !depths[color]?.includes(depth) || payload[10] || payload[11] || interlace > 1) {
        throw new Error('Unsupported PNG format or dimensions (maximum 1024 × 1024)');
      }
    } else if (name === 'PLTE') {
      if (palette || transparency || blocks.length || color === 0 || color === 4 || !length ||
          length % 3 || length > 768 || (color === 3 && length / 3 > 1 << depth)) throw new Error('Invalid PNG palette');
      palette = payload;
    } else if (name === 'tRNS') {
      if (transparency || blocks.length || !length ||
          !(color === 0 && length === 2 || color === 2 && length === 6 ||
          color === 3 && palette && length <= palette.length / 3)) throw new Error('Invalid PNG transparency');
      transparency = payload;
    } else if (name === 'IDAT') {
      if (closedData || (color === 3 && !palette)) throw new Error('Invalid PNG image data order');
      blocks.push(payload);
    } else if (name === 'IEND') {
      if (length || at !== bytes.length) throw new Error('Invalid PNG end chunk');
      ended = true;
      break;
    } else if (/^[A-Z]/.test(name)) throw new Error('Unsupported critical PNG chunk: ' + name);
    if (name !== 'IDAT' && blocks.length) closedData = true;
  }
  if (!ended || !blocks.length) throw new Error('Incomplete PNG');
  const channels = [1,0,3,1,2,0,4][color];
  const passes = interlace ? [[0,0,8,8],[4,0,8,8],[0,4,4,8],[2,0,4,4],[0,2,2,4],[1,0,2,2],[0,1,1,2]] : [[0,0,1,1]];
  const layouts = passes.map(([x,y,dx,dy]) => {
    const w = Math.ceil((width-x)/dx), h = Math.ceil((height-y)/dy);
    return { x,y,dx,dy,w,h,stride: Math.ceil(w*channels*depth/8) };
  }).filter(pass => pass.w > 0 && pass.h > 0);
  const compressed = new Uint8Array(blocks.reduce((sum, block) => sum + block.length, 0));
  let cursor = 0;
  for (const block of blocks) { compressed.set(block, cursor); cursor += block.length; }
  const raw = inflatePng(compressed, layouts.reduce((sum, pass) => sum + pass.h*(pass.stride+1),0));
  const data = new Uint8Array(width*height*4), bpp = Math.ceil(channels*depth/8), max = (1 << depth)-1;
  const toByte = value => Math.round(value * 255 / max);
  let at = 0;
  for (const {x,y,dx,dy,w,h,stride} of layouts) {
    let prior = new Uint8Array(stride), row = new Uint8Array(stride);
    for (let r = 0; r < h; r++) {
      const filter = raw[at++];
      if (filter > 4) throw new Error('Invalid PNG row filter');
      for (let i = 0; i < stride; i++) {
        const a = row[i - bpp] ?? 0, b = prior[i], c = prior[i - bpp] ?? 0;
        row[i] = raw[at++] + [0,a,b,(a+b)>>1,paeth(a,b,c)][filter];
      }
      const value = i => depth === 8 ? row[i] : depth === 16 ? read16(row,i*2) :
        (row[(i*depth)>>3] >> (8-depth-((i*depth)&7))) & max;
      for (let col = 0; col < w; col++) {
        const i = col * channels, to = ((y+r*dy)*width + x+col*dx)*4;
        const a = value(i);
        if (color === 3) {
          if (a*3 >= palette.length) throw new Error('PNG palette index out of bounds');
          data[to] = palette[a*3]; data[to+1] = palette[a*3+1]; data[to+2] = palette[a*3+2];
          data[to+3] = transparency?.[a] ?? 255;
        } else if (color === 0 || color === 4) {
          data[to] = data[to+1] = data[to+2] = toByte(a);
          data[to+3] = color === 4 ? toByte(value(i+1)) : transparency && read16(transparency,0) === a ? 0 : 255;
        } else {
          const b = value(i+1), c = value(i+2);
          data[to] = toByte(a); data[to+1] = toByte(b); data[to+2] = toByte(c);
          data[to+3] = color === 6 ? toByte(value(i+3)) :
            transparency && a === read16(transparency,0) && b === read16(transparency,2) && c === read16(transparency,4) ? 0 : 255;
        }
      }
      [row, prior] = [prior, row];
    }
  }
  return { width, height, data };
}


const $ = id => document.getElementById(id);
const cap = window.__SHADERFORGE_EDITION__ === 'full' && typeof paid === 'object' ? 1024 : 128;
const initial = presets[0];
let current = { source: sample('knight'), scene: 'knight', label: sampleNames.knight,
  stem: 'knight', name: initial.name, params: initial.params, preset: initial.id };
let processed, inputImage, outputImage, frame = 0, pendingEdit, loadToken = 0, split = 44;
const undo = [], redo = [], historyLimit = 16;
const canvas = $('canvas'), ctx = canvas.getContext('2d');
const status = message => { $('status').textContent = message; };
const accents = ['#d2eb75','#f8a976','#bd91ec','#90bb5e','#afc9aa','#ee7aa2','#ffbd64','#8cabf5','#7ed9dd','#dde0e5'];
const presetButtons = new Map(), rangeInputs = new Map();

function push(stack, value) {
  stack.push(value);
  if (stack.length > historyLimit) stack.shift();
}
function historyButtons() {
  $('undo').disabled = !(undo.length || pendingEdit);
  $('redo').disabled = !redo.length || Boolean(pendingEdit);
}
function finishEdit() {
  if (pendingEdit) {
    push(undo, pendingEdit);
    pendingEdit = undefined;
    redo.length = 0;
  }
}
function change(next, message) {
  finishEdit();
  push(undo, current);
  redo.length = 0;
  current = { ...current, ...next };
  sync();
  if (message) status(message);
}
function travel(from, into) {
  finishEdit();
  if (!from.length) return;
  push(into, current);
  current = from.pop();
  sync();
  status(current.label + ' / ' + current.name);
}
$('undo').addEventListener('click', () => travel(undo, redo));
$('redo').addEventListener('click', () => travel(redo, undo));

function blit() {
  if (!processed) return;
  const { width, height } = processed;
  const boundary = Math.floor(width * split / 100);
  ctx.putImageData(outputImage, 0, 0);
  if (boundary) ctx.putImageData(inputImage, 0, 0, 0, 0, boundary, height);
  const viewport = $('viewport');
  const displayedWidth = Math.min(viewport.clientWidth, viewport.clientHeight * width / height);
  $('split-line').style.left = ((viewport.clientWidth - displayedWidth) / 2 + displayedWidth * split / 100) + 'px';
}
function redraw() {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  const prepared = fitImage(current.source, cap);
  processed = render(prepared, current.params);
  const { width, height } = processed;
  canvas.width = width; canvas.height = height;
  inputImage = new ImageData(new Uint8ClampedArray(prepared.data), width, height);
  outputImage = new ImageData(new Uint8ClampedArray(processed.data), width, height);
  $('dimensions').textContent = width + ' × ' + height + ' PX';
  blit();
}
function schedule() {
  if (!frame) frame = requestAnimationFrame(redraw);
}
function sync() {
  historyButtons();
  $('scene-name').textContent = current.scene ? '' : current.label;
  $('samples').value = current.scene || '';
  for (const [id, button] of presetButtons) button.setAttribute('aria-pressed', String(id === current.preset));
  for (const [key, input] of rangeInputs) {
    input.value = current.params[key];
    $(key + '-value').value = input.value;
  }
  $('palette').value = current.params.palette;
  if (cap === 1024) paid.sync(current);
  schedule();
}

presets.forEach(({ id, name, params }, i) => {
  const button = document.createElement('button'), dot = document.createElement('span');
  dot.className = 'dot';
  dot.style.setProperty('--dot', accents[i]);
  button.type = 'button';
  button.className = 'preset';
  button.dataset.preset = id;
  button.append(dot, document.createTextNode(name));
  button.addEventListener('click', () => change({ name, params, preset: id }, name));
  $('presets').append(button);
  presetButtons.set(id, button);
});
for (const [key, label, min, max, step] of sliders) {
  const group = document.createElement('label'), output = document.createElement('output');
  const input = document.createElement('input');
  group.className = 'param';
  group.htmlFor = key;
  output.id = key + '-value';
  input.type = 'range';
  input.id = key;
  input.setAttribute('aria-label', label);
  input.min = min; input.max = max; input.step = step;
  input.addEventListener('input', () => {
    pendingEdit ??= current;
    current = { ...current, params: { ...current.params, [key]: Number(input.value) }, preset: null };
    sync();
  });
  input.addEventListener('change', () => { finishEdit(); historyButtons(); });
  input.addEventListener('blur', () => { finishEdit(); historyButtons(); });
  group.append(document.createTextNode(label), output, input);
  $('controls').append(group);
  rangeInputs.set(key, input);
}
$('palette').addEventListener('change', () => change({
  params: { ...current.params, palette: $('palette').value }, preset: null,
}, 'Palette updated'));
$('reset').addEventListener('click', () => change({ params: neutral, preset: null, name: 'Custom' }, 'Effects reset'));
const emptyOption = new Option('Uploaded PNG', '');
emptyOption.hidden = true; emptyOption.disabled = true;
$('samples').append(emptyOption);
for (const [id, name] of Object.entries(sampleNames)) $('samples').append(new Option(name, id));
$('samples').addEventListener('change', () => {
  const scene = $('samples').value;
  if (!scene) return;
  loadToken++;
  change({ scene, source: sample(scene), label: sampleNames[scene], stem: scene }, sampleNames[scene]);
});

function readLocal(file, method) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read the selected file'));
    reader.onabort = () => reject(new Error('File read canceled'));
    reader[method](file);
  });
}
async function openImage(file) {
  if (!file) return;
  const token = ++loadToken;
  try {
    if (file.size > 24 * 1024 * 1024) throw new Error('PNG exceeds 24 MiB');
    const bytes = await readLocal(file, 'readAsArrayBuffer');
    if (token !== loadToken) return;
    const source = fitImage(decodePng(new Uint8Array(bytes)), cap);
    const stem = file.name.replace(/\.png$/i, '').slice(0,120);
    change({ source, scene: '', label: file.name, stem }, 'Opened ' + file.name);
  } catch (error) {
    if (token === loadToken) status('Open failed: ' + error.message);
  }
}
$('image-file').addEventListener('change', event => {
  openImage(event.target.files[0]); event.target.value = '';
});
$('drop').addEventListener('dragover', event => {
  event.preventDefault(); $('drop').setAttribute('data-dragging', '');
});
$('drop').addEventListener('dragleave', event => {
  if (!$('drop').contains(event.relatedTarget)) $('drop').removeAttribute('data-dragging');
});
$('drop').addEventListener('drop', event => {
  event.preventDefault(); $('drop').removeAttribute('data-dragging'); openImage(event.dataTransfer.files[0]);
});
$('compare').addEventListener('input', event => { split = Number(event.target.value); blit(); });
window.addEventListener('resize', blit);
if (cap === 1024) paid.init();
sync();
status(cap === 128 && document.querySelector('.export-tools') ? 'Full edition unavailable. Exports locked.' : current.name + ' selected');

})();
