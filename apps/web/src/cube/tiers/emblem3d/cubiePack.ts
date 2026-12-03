import { crc32, deflateSync, inflateSync } from "node:zlib";

/**
 * Cubie 앱에 묶는 엠블럼 그림 짐 꾸리기(docs/47 16-63 「앱 용량」). 찍기 스크립트(`scripts/render-emblem-posters.mjs`)가
 * 부른다. 화면 코드는 쓰지 않는다(노드 전용, `node:zlib`).
 *
 * 크기마다 엠블럼은 큐브 둘레만 다르다(틀·날개·볏·배경판은 같다). 그래서 3×3 장은 통째로, 3×3이 아닌 크기는 3×3 장과
 * 다른 곳을 덮는 네모(크기 여섯·모든 장에 같은 자리) 하나만 잘라 둔다. 앱은 3×3 장 위에 그 네모를 얹는다
 * (`CubieCore.EmblemPatch.compose`). 얹은 결과는 그 크기의 원래 장과 평균 화소 차가 `PATCH_MAX_DIFF` 안이어야 한다.
 */

/** RGBA 8비트 화소(위 줄부터) */
export interface Pixels {
  w: number;
  h: number;
  data: Uint8Array;
}

/** 네모(위가 0, 화소) */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 3×3 장과 다르다고 보는 문턱(채널 차)의 기본값 */
export const PATCH_THRESHOLD = 3;
/**
 * 네모를 고를 때 해 보는 문턱(큰 것부터). 문턱이 클수록 네모가 작고(보석 번짐의 옅은 끝을 3×3 장으로 둔다) 네모 밖에 남는
 * 차가 크다. 남는 차가 `PATCH_LEFT` 안인 가장 큰 문턱을 쓴다
 */
export const PATCH_THRESHOLDS = [16, 10, 6, 3] as const;
/** 무손실 원본끼리 얹었을 때 네모 밖에 남아도 되는 차(평균, 이음매 띠 평균). 나머지는 AVIF 손실 몫 */
export const PATCH_LEFT = { mean: 0.5, seam: 0.8 } as const;
/** 네모 둘레 여유(화소) */
export const PATCH_PAD = 2;
/** 얹은 결과와 원래 장의 평균 화소 차 상한(0~255) */
export const PATCH_MAX_DIFF = 3;
/** 이음매 띠(네모 경계 안팎 이만큼) 평균 화소 차 상한 */
export const PATCH_SEAM_MAX_DIFF = 3;
export const SEAM_BAND = 3;

const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** PNG(8비트, 회색·회색+알파·RGB·RGBA, 비월 없음) → RGBA */
export function decodePng(buf: Uint8Array): Pixels {
  const b = Buffer.from(buf);
  if (!b.subarray(0, 8).equals(SIG)) throw new Error("PNG 아님");
  let at = 8;
  let w = 0;
  let h = 0;
  let type = 0;
  const idat: Buffer[] = [];
  while (at < b.length) {
    const len = b.readUInt32BE(at);
    const kind = b.toString("ascii", at + 4, at + 8);
    const body = b.subarray(at + 8, at + 8 + len);
    if (kind === "IHDR") {
      w = body.readUInt32BE(0);
      h = body.readUInt32BE(4);
      if (body[8] !== 8) throw new Error(`PNG 깊이 ${body[8]}는 못 읽음`);
      type = body[9] as number;
      if (body[12] !== 0) throw new Error("비월 PNG는 못 읽음");
    } else if (kind === "IDAT") idat.push(body);
    else if (kind === "IEND") break;
    at += 12 + len;
  }
  const ch = ({ 0: 1, 2: 3, 4: 2, 6: 4 } as Record<number, number>)[type];
  if (!ch) throw new Error(`PNG 색 형식 ${type}는 못 읽음`);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * ch;
  const cur = new Uint8Array(stride);
  const prev = new Uint8Array(stride);
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)] as number;
    const row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? (cur[i - ch] as number) : 0;
      const up = prev[i] as number;
      const c = i >= ch ? (prev[i - ch] as number) : 0;
      const x = row[i] as number;
      let v = x;
      if (f === 1) v = x + a;
      else if (f === 2) v = x + up;
      else if (f === 3) v = x + ((a + up) >> 1);
      else if (f === 4) {
        const p = a + up - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - c);
        v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? up : c);
      }
      cur[i] = v & 255;
    }
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      const s = x * ch;
      const g = cur[s] as number;
      out[o] = g;
      out[o + 1] = ch >= 3 ? (cur[s + 1] as number) : g;
      out[o + 2] = ch >= 3 ? (cur[s + 2] as number) : g;
      out[o + 3] =
        ch === 4
          ? (cur[s + 3] as number)
          : ch === 2
            ? (cur[s + 1] as number)
            : 255;
    }
    prev.set(cur);
  }
  return { w, h, data: out };
}

function chunk(type: string, body: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(body.length);
  const tb = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([tb, body])));
  return Buffer.concat([len, tb, body, crc]);
}

/** RGBA → PNG(8비트). `alpha`가 거짓이면 RGB로 쓴다(불투명 그림에 알파 판을 싣지 않는다) */
export function encodePng(px: Pixels, alpha: boolean): Buffer {
  const ch = alpha ? 4 : 3;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(px.w, 0);
  ihdr.writeUInt32BE(px.h, 4);
  ihdr[8] = 8;
  ihdr[9] = alpha ? 6 : 2;
  const raw = Buffer.alloc(px.h * (1 + px.w * ch));
  for (let y = 0; y < px.h; y++) {
    const r = y * (1 + px.w * ch);
    for (let x = 0; x < px.w; x++)
      for (let k = 0; k < ch; k++)
        raw[r + 1 + x * ch + k] = px.data[(y * px.w + x) * 4 + k] as number;
  }
  return Buffer.concat([
    SIG,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 6 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** 두 그림이 `threshold`보다 크게 다른 화소(RGBA 채널 차)의 둘레 네모. 같으면 null */
export function diffBox(
  a: Pixels,
  b: Pixels,
  threshold = PATCH_THRESHOLD,
): Box | null {
  if (a.w !== b.w || a.h !== b.h) throw new Error("크기가 다르다");
  let x0 = a.w;
  let y0 = a.h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < a.h; y++)
    for (let x = 0; x < a.w; x++) {
      const o = (y * a.w + x) * 4;
      for (let k = 0; k < 4; k++)
        if (
          Math.abs((a.data[o + k] as number) - (b.data[o + k] as number)) >
          threshold
        ) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
          break;
        }
    }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** 두 네모를 모두 덮는 네모 */
export function unionBox(a: Box | null, b: Box | null): Box | null {
  if (!a) return b;
  if (!b) return a;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    w: Math.max(a.x + a.w, b.x + b.w) - x,
    h: Math.max(a.y + a.h, b.y + b.h) - y,
  };
}

/** 둘레에 `pad`만큼 넓힌 네모(그림 밖으로는 나가지 않는다) */
export function padBox(b: Box, pad: number, w: number, h: number): Box {
  const x = Math.max(0, b.x - pad);
  const y = Math.max(0, b.y - pad);
  return {
    x,
    y,
    w: Math.min(w, b.x + b.w + pad) - x,
    h: Math.min(h, b.y + b.h + pad) - y,
  };
}

export function crop(px: Pixels, b: Box): Pixels {
  const out = new Uint8Array(b.w * b.h * 4);
  for (let y = 0; y < b.h; y++)
    out.set(
      px.data.subarray(
        ((b.y + y) * px.w + b.x) * 4,
        ((b.y + y) * px.w + b.x + b.w) * 4,
      ),
      y * b.w * 4,
    );
  return { w: b.w, h: b.h, data: out };
}

/** `base`의 (x, y)에 `patch`를 바꿔 넣은 새 그림(알파까지 그대로 바꾼다) */
export function paste(
  base: Pixels,
  patch: Pixels,
  x: number,
  y: number,
): Pixels {
  const data = new Uint8Array(base.data);
  for (let j = 0; j < patch.h; j++)
    data.set(
      patch.data.subarray(j * patch.w * 4, (j + 1) * patch.w * 4),
      ((y + j) * base.w + x) * 4,
    );
  return { w: base.w, h: base.h, data };
}

/** 가로로 이어 붙인다(높이가 같아야 한다) */
export function hstack(list: readonly Pixels[]): Pixels {
  const h = list[0]?.h ?? 0;
  const w = list.reduce((s, p) => s + p.w, 0);
  const data = new Uint8Array(w * h * 4);
  let x0 = 0;
  for (const p of list) {
    if (p.h !== h) throw new Error("높이가 다르다");
    for (let y = 0; y < h; y++)
      data.set(
        p.data.subarray(y * p.w * 4, (y + 1) * p.w * 4),
        (y * w + x0) * 4,
      );
    x0 += p.w;
  }
  return { w, h, data };
}

/** 가로로 이어 붙인 띠를 `count`장으로 나눈다 */
export function hsplit(strip: Pixels, count: number): Pixels[] {
  const w = strip.w / count;
  return Array.from({ length: count }, (_, i) =>
    crop(strip, { x: i * w, y: 0, w, h: strip.h }),
  );
}

/**
 * 평균 화소 차(0~255). `alpha`면 알파를 곱한 RGB와 알파 넷을(투명 그림: 바탕이 무엇이든 보이는 차), 아니면 RGB 셋을
 * 센다. `where`를 주면 그 화소만
 */
export function meanDiff(
  a: Pixels,
  b: Pixels,
  alpha: boolean,
  where?: (x: number, y: number) => boolean,
): number {
  let sum = 0;
  let n = 0;
  for (let y = 0; y < a.h; y++)
    for (let x = 0; x < a.w; x++) {
      if (where && !where(x, y)) continue;
      const o = (y * a.w + x) * 4;
      const aa = alpha ? (a.data[o + 3] as number) / 255 : 1;
      const ba = alpha ? (b.data[o + 3] as number) / 255 : 1;
      for (let k = 0; k < 3; k++) {
        sum += Math.abs(
          (a.data[o + k] as number) * aa - (b.data[o + k] as number) * ba,
        );
        n++;
      }
      if (alpha) {
        sum += Math.abs((a.data[o + 3] as number) - (b.data[o + 3] as number));
        n++;
      }
    }
  return n ? sum / n : 0;
}

/** 네모 경계에서 안팎 `band` 화소 안인지(이음매 띠) */
export function inSeam(b: Box, band = SEAM_BAND) {
  return (x: number, y: number): boolean => {
    const inside = x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h;
    const near =
      x >= b.x - band &&
      x < b.x + b.w + band &&
      y >= b.y - band &&
      y < b.y + b.h + band;
    if (!near) return false;
    if (!inside) return true;
    return (
      x < b.x + band ||
      x >= b.x + b.w - band ||
      y < b.y + band ||
      y >= b.y + b.h - band
    );
  };
}
