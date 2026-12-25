/* (c) 2026 FABROQ LLC. Terms of use: https://loaitayem.github.io/fabroq-free-tools/terms/ */
// Own inflate: keeps what it has unpacked when the data ends badly, as PDF readers do. The browser's
// DecompressionStream throws everything away on a wrong checksum or a byte too many, and the script stays hidden.
const LB = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
const LX = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
const DB = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
const DX = [0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
const CO = [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];
function table(len) {
  const count = new Uint16Array(16), off = new Uint16Array(16), sym = new Uint16Array(len.length);
  for (const l of len) count[l]++;
  count[0] = 0;
  for (let i = 1; i < 16; i++) off[i] = off[i - 1] + count[i - 1];
  len.forEach((l, i) => { if (l) sym[off[l]++] = i; });
  return { count, sym };
}
export function inflate(src, room, raw = false) {
  let p = (!raw && src.length > 1 && (src[0] & 15) === 8 && ((src[0] << 8) | src[1]) % 31 === 0) ? 2 : 0, bit = 0, n = 0, cut = false, whole = false;
  let out = new Uint8Array(Math.min(room, Math.max(1024, src.length * 4)));
  const END = {};
  const b1 = () => { if (p >= src.length) throw END; const v = (src[p] >> bit) & 1; if (++bit === 8) { bit = 0; p++; } return v; };
  const bits = k => { let v = 0; for (let i = 0; i < k; i++) v |= b1() << i; return v; };
  const put = v => { if (n >= room) { cut = true; throw END; } if (n === out.length) { const g = new Uint8Array(Math.min(room, n * 2)); g.set(out); out = g; } out[n++] = v; };
  const next = t => { let code = 0, first = 0, index = 0; for (let l = 1; l < 16; l++) { code |= b1(); const c = t.count[l]; if (code - first < c) return t.sym[index + code - first]; index += c; first = (first + c) << 1; code <<= 1; } throw END; };
  try {
    for (let last = 0; !last;) {
      last = b1(); const type = bits(2);
      if (type === 0) {
        if (bit) { bit = 0; p++; }
        if (p + 4 > src.length) throw END;
        let k = src[p] | (src[p + 1] << 8); p += 4;
        while (k--) { if (p >= src.length) throw END; put(src[p++]); }
      } else if (type < 3) {
        let lt, dt;
        if (type === 1) {
          lt = table(Array.from({ length: 288 }, (_, i) => i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)); dt = table(Array(30).fill(5));
        } else {
          const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, cl = Array(19).fill(0), len = [];
          for (let i = 0; i < nc; i++) cl[CO[i]] = bits(3);
          const ct = table(cl);
          while (len.length < nl + nd) {
            const s = next(ct);
            if (s < 16) len.push(s);
            else { const v = s === 16 ? len[len.length - 1] ?? 0 : 0; let r = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); while (r--) len.push(v); }
          }
          lt = table(len.slice(0, nl)); dt = table(len.slice(nl, nl + nd));
        }
        for (let s; (s = next(lt)) !== 256;) {
          if (s < 256) { put(s); continue; }
          s -= 257; if (s > 28) throw END;
          let k = LB[s] + bits(LX[s]); const d = next(dt); if (d > 29) throw END;
          const back = DB[d] + bits(DX[d]); if (back > n) throw END;
          while (k--) put(out[n - back]);
        }
      } else throw END;
    }
    whole = true;
  } catch (e) { if (e !== END) throw e; }
  return { data: out.subarray(0, n), cut, whole };
}
