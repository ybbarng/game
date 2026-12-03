import { describe, expect, it } from "vitest";

import {
  crop,
  decodePng,
  diffBox,
  encodePng,
  hsplit,
  hstack,
  inSeam,
  meanDiff,
  type Pixels,
  padBox,
  paste,
  unionBox,
} from "./cubiePack";

/** 한 색으로 채운 그림 */
function solid(w: number, h: number, rgba: number[]): Pixels {
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set(rgba, i * 4);
  return { w, h, data };
}

/** (x, y) 화소 하나를 바꾼 사본 */
function dot(p: Pixels, x: number, y: number, rgba: number[]): Pixels {
  const data = new Uint8Array(p.data);
  data.set(rgba, (y * p.w + x) * 4);
  return { ...p, data };
}

describe("Cubie 엠블럼 짐 꾸리기(docs/47 16-63)", () => {
  it("PNG는 RGBA·RGB 모두 화소 그대로 되읽힌다", () => {
    const p = dot(solid(5, 3, [10, 20, 30, 255]), 4, 2, [200, 100, 50, 255]);
    expect(decodePng(encodePng(p, false)).data).toEqual(p.data);
    const t = dot(p, 1, 1, [9, 8, 7, 60]);
    expect(decodePng(encodePng(t, true)).data).toEqual(t.data);
  });

  it("문턱보다 크게 다른 화소만 네모에 든다", () => {
    const a = solid(10, 8, [50, 50, 50, 255]);
    expect(diffBox(a, a)).toBeNull();
    // 문턱 3: 차 3은 같다고, 4는 다르다고 본다
    expect(diffBox(a, dot(a, 2, 2, [53, 50, 50, 255]))).toBeNull();
    const b = dot(dot(a, 2, 1, [54, 50, 50, 255]), 6, 5, [0, 0, 0, 255]);
    expect(diffBox(a, b)).toEqual({ x: 2, y: 1, w: 5, h: 5 });
  });

  it("네모를 합치고 넓혀도 그림 밖으로 나가지 않는다", () => {
    expect(
      unionBox({ x: 2, y: 3, w: 2, h: 2 }, { x: 5, y: 1, w: 1, h: 1 }),
    ).toEqual({ x: 2, y: 1, w: 4, h: 4 });
    expect(padBox({ x: 1, y: 6, w: 3, h: 2 }, 2, 10, 8)).toEqual({
      x: 0,
      y: 4,
      w: 6,
      h: 4,
    });
  });

  it("잘라 낸 네모를 같은 자리에 다시 얹으면 원래 그림이 된다", () => {
    const base = solid(8, 6, [20, 20, 20, 255]);
    const other = dot(dot(base, 3, 2, [255, 0, 0, 255]), 5, 4, [0, 255, 0, 9]);
    const box = padBox(diffBox(base, other) as never, 1, 8, 6);
    const back = paste(base, crop(other, box), box.x, box.y);
    expect(back.data).toEqual(other.data);
    expect(meanDiff(back, other, true)).toBe(0);
  });

  it("띠를 이어 붙이고 다시 나누면 장마다 그대로다", () => {
    const frames = [0, 1, 2].map((i) =>
      dot(solid(4, 3, [i, i, i, 255]), i, 1, [99, 0, 0, 255]),
    );
    const strip = hstack(frames);
    expect(strip.w).toBe(12);
    expect(hsplit(strip, 3).map((f) => f.data)).toEqual(
      frames.map((f) => f.data),
    );
  });

  it("평균 화소 차: 불투명은 RGB 셋, 투명은 알파를 곱한 RGB와 알파", () => {
    const a = solid(2, 1, [0, 0, 0, 255]);
    expect(meanDiff(a, solid(2, 1, [30, 0, 0, 255]), false)).toBe(10);
    // 다 투명하면 색이 달라도 보이는 차가 없다
    expect(
      meanDiff(solid(1, 1, [255, 0, 0, 0]), solid(1, 1, [0, 255, 0, 0]), true),
    ).toBe(0);
  });

  it("이음매 띠는 네모 경계 안팎 band 화소", () => {
    const seam = inSeam({ x: 10, y: 10, w: 10, h: 10 }, 2);
    expect(seam(8, 15)).toBe(true);
    expect(seam(11, 15)).toBe(true);
    expect(seam(15, 15)).toBe(false);
    expect(seam(7, 15)).toBe(false);
  });
});
