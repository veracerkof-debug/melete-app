// Веса модели «звук → струна и лад» из файла автора (.pt — zip без сжатия, внутри тензоры float32 подряд) → tab.bin
// половинной точности (13 МБ вместо 27) в порядке weights.json; граф с ссылками на него — graph.onnx (см. export.py)
import { readFileSync } from 'node:fs';

export const parts = JSON.parse(readFileSync(new URL('./weights.json', import.meta.url), 'utf8'));
export const graph = () => readFileSync(new URL('./graph.onnx', import.meta.url));

// Записи zip: имя без верхней папки → данные (только несжатые — так пишет PyTorch)
export function zipEntries(buf) {
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('не zip');
  const n = buf.readUInt16LE(e + 10), out = new Map();
  for (let i = 0, p = buf.readUInt32LE(e + 16); i < n; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('каталог zip повреждён');
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 24), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), at = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nl);
    if (method === 0) { const d = at + 30 + buf.readUInt16LE(at + 26) + buf.readUInt16LE(at + 28); out.set(name.slice(name.indexOf('/') + 1), buf.subarray(d, d + size)); }
    p += 46 + nl + xl + cl;
  }
  return out;
}

// float32 → float16 с округлением к ближайшему (при равенстве — к чётному)
const F = new Float32Array(1), U = new Uint32Array(F.buffer);
export function half(v) {
  F[0] = v;
  const x = U[0], s = (x >>> 16) & 0x8000, a = x & 0x7fffffff;
  if (a >= 0x7f800000) return s | 0x7c00 | (a > 0x7f800000 ? 0x200 : 0);
  if (a >= 0x477ff000) return s | 0x7c00;
  if (a < 0x33000001) return s;
  const e = a >>> 23, sub = e < 113, m = sub ? (a & 0x7fffff) | 0x800000 : a - 0x38000000, sh = sub ? 126 - e : 13;
  const q = m >>> sh, r = m & ((1 << sh) - 1), h = 1 << (sh - 1);
  return s | (q + (r > h || (r === h && q & 1) ? 1 : 0));
}

export function convert(pt) {
  const z = zipEntries(pt), out = Buffer.alloc(parts.reduce((a, [, n]) => a + n * 2, 0));
  let o = 0;
  for (const [name, n] of parts) {
    const d = z.get(name);
    if (!d || d.length < n * 4) throw new Error('в файле весов нет ' + name);
    for (let i = 0; i < n; i++, o += 2) out.writeUInt16LE(half(d.readFloatLE(i * 4)), o);
  }
  return out;
}
