import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { cubeDir, EMBLEM_CUBES } from "./cubes";
import { GEM_TIERS } from "./gemStyle";
import {
  HDR_POSTERS,
  HERO_SIZE,
  LADDER_SIZE,
  POSTER_DIR,
  POSTER_DPR,
  POSTER_PAGE,
  POSTERS,
  posterDir,
  posterFile,
  posterHdrFile,
  posterHdrSrc,
  posterSrc,
  SPRITE_AMP,
  SPRITE_DIR,
  SPRITE_FRAMES,
  SPRITE_FRONT,
  SPRITE_YAWS,
  spriteDir,
  spriteFile,
  spriteSrc,
} from "./poster";
import {
  STILL_CSS,
  STILL_DIR,
  STILL_DPR,
  STILLS,
  stillDir,
  stillFile,
  stillSrc,
  stillStep,
} from "./still";

const PUBLIC = join(__dirname, "../../../../public");
const CUBIE = join(__dirname, "../../../../../cubie/Resources/Emblems");
declare global {
  interface ImportMeta {
    glob<T>(
      pattern: string | string[],
      options: { query: "?raw"; import: "default"; eager: true },
    ): Record<string, T>;
  }
}
// 찍기 스크립트를 import.meta.glob(?raw)으로 읽어 모듈 그래프에 잡히게 한다(스크립트가 바뀌면 `vitest --changed`가 이 시험을 돈다)
const SCRIPT_SOURCE = Object.values(
  import.meta.glob<string>("../../../../scripts/render-emblem-posters.mjs", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
)[0] as string;

/** PNG 그림의 가로·세로와 알파가 있는지(색 형식 6 = RGBA) */
function avifInfo(b: Buffer): { w: number; h: number; alpha: boolean } {
  expect(b.toString("ascii", 4, 12)).toBe("ftypavif");
  // 첫 ispe 상자(판·플래그 4바이트 뒤 가로·세로)
  const at = b.indexOf("ispe", 0, "ascii");
  return {
    w: b.readUInt32BE(at + 8),
    h: b.readUInt32BE(at + 12),
    alpha: b.includes("auxiliary:alpha", 0, "ascii"),
  };
}

/** WebP 그림의 가로·세로(VP8 손실·VP8L 무손실·VP8X 확장 머리) */
function webpSize(b: Buffer): [number, number] {
  expect(b.toString("ascii", 0, 4)).toBe("RIFF");
  expect(b.toString("ascii", 8, 12)).toBe("WEBP");
  const kind = b.toString("ascii", 12, 16);
  if (kind === "VP8X")
    return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  if (kind === "VP8L") {
    const v = b.readUInt32LE(21);
    return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1];
  }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}

describe("큐브 크기별 그림 폴더(docs/47 16-63)", () => {
  it("3×3은 예전 자리, 그 밖은 <n>x<n> 아래, 찍지 않은 크기는 3×3", () => {
    expect(posterDir(3)).toBe(POSTER_DIR);
    expect(posterDir(undefined)).toBe(POSTER_DIR);
    expect(posterDir(2)).toBe(`${POSTER_DIR}/2x2`);
    expect(posterDir(7)).toBe(`${POSTER_DIR}/7x7`);
    expect(posterDir(8)).toBe(POSTER_DIR);
    expect(spriteSrc("gold", 5)).toBe(`${POSTER_DIR}/5x5/sprite/gold.webp`);
    expect(stillSrc("gold", 28, 4)).toBe(`${POSTER_DIR}/4x4/still/gold-s.webp`);
    expect(posterSrc("gold", HERO_SIZE, undefined, 6)).toBe(
      `${POSTER_DIR}/6x6/gold-dark.webp`,
    );
    expect(posterHdrSrc("master", HERO_SIZE, undefined, 2)).toBe(
      `${POSTER_DIR}/2x2/master-dark-hdr.avif`,
    );
  });

  it("찍기 스크립트의 크기 목록이 cubes.ts와 같다", () => {
    expect(SCRIPT_SOURCE).toContain(
      `const ALL_CUBES = [${EMBLEM_CUBES.join(", ")}];`,
    );
  });
});

describe("3D 엠블럼 대기 그림(고정 규칙 2-1절, docs/47 14-7)", () => {
  it("크기마다 열 티어 모두 있고, 내 티어 3D 칸과 같은 크기(2배 화소)다", () => {
    expect(POSTERS).toHaveLength(10);
    for (const n of EMBLEM_CUBES)
      for (const t of POSTERS) {
        const file = join(PUBLIC, posterDir(n), posterFile(t));
        expect(webpSize(readFileSync(file)), `${n} ${posterFile(t)}`).toEqual([
          HERO_SIZE * POSTER_DPR,
          HERO_SIZE * POSTER_DPR,
        ]);
      }
  });

  it("남은 그림은 목록에 있는 것뿐(쓰지 않는 그림을 남기지 않는다)", () => {
    const want = new Set(POSTERS.map(posterFile));
    for (const n of EMBLEM_CUBES) {
      const have = readdirSync(join(PUBLIC, posterDir(n))).filter((f) =>
        f.endsWith(".webp"),
      );
      expect(have.filter((f) => !want.has(f))).toEqual([]);
    }
  });

  it("칸에 맞는 그림만 고른다: 크기·바탕이 다르면 없다(그때는 작은 로딩 표시)", () => {
    expect(posterSrc("diamond", HERO_SIZE, undefined)).toBe(
      `${POSTER_DIR}/diamond-dark.webp`,
    );
    expect(posterSrc("gold", HERO_SIZE, POSTER_PAGE)).toBe(
      `${POSTER_DIR}/gold-dark.webp`,
    );
    expect(posterSrc("ruby" as never, HERO_SIZE, undefined)).toBeNull();
    expect(posterSrc("diamond", LADDER_SIZE, undefined)).toBeNull();
    expect(posterSrc("diamond", HERO_SIZE, "#f5f5f5")).toBeNull();
  });
});

/** AVIF의 색 표시(colr nclx): 원색·전송 함수·행렬 번호 */
function avifCicp(b: Buffer): [number, number, number] | null {
  expect(b.toString("ascii", 4, 8)).toBe("ftyp");
  const at = b.indexOf("colrnclx", 0, "ascii");
  if (at < 0) return null;
  return [
    b.readUInt16BE(at + 8),
    b.readUInt16BE(at + 10),
    b.readUInt16BE(at + 12),
  ];
}

describe("HDR 대기 그림(docs/47 14-7 「HDR 길」)", () => {
  it("보석 다섯 티어만 있고, BT.2020 PQ(9/16/9) AVIF다", () => {
    expect([...HDR_POSTERS]).toEqual([...GEM_TIERS]);
    for (const n of EMBLEM_CUBES)
      for (const t of HDR_POSTERS) {
        const b = readFileSync(join(PUBLIC, posterDir(n), posterHdrFile(t)));
        expect(avifCicp(b), `${n} ${posterHdrFile(t)}`).toEqual([9, 16, 9]);
      }
  });

  it("남은 HDR 그림은 목록에 있는 것뿐", () => {
    const want = new Set(HDR_POSTERS.map(posterHdrFile));
    for (const n of EMBLEM_CUBES) {
      const have = readdirSync(join(PUBLIC, posterDir(n))).filter((f) =>
        f.endsWith(".avif"),
      );
      expect(have.filter((f) => !want.has(f))).toEqual([]);
    }
  });

  it("보석 티어의 찍은 크기·바탕에만 HDR 그림을 고른다", () => {
    expect(posterHdrSrc("master", HERO_SIZE, undefined)).toBe(
      `${POSTER_DIR}/master-dark-hdr.avif`,
    );
    expect(posterHdrSrc("gold", HERO_SIZE, undefined)).toBeNull();
    expect(posterHdrSrc("master", LADDER_SIZE, undefined)).toBeNull();
    expect(posterHdrSrc("master", HERO_SIZE, "#f5f5f5")).toBeNull();
  });
});

describe("진열 칸 그림(각도별 장을 이어 붙인 그림)", () => {
  it("열 티어 모두 있고, 사다리 칸 크기(2배 화소)의 장이 좌우 각 수만큼 가로로 이어진다", () => {
    expect(spriteDir(3)).toBe(SPRITE_DIR);
    const want = new Set(POSTERS.map(spriteFile));
    for (const n of EMBLEM_CUBES) {
      for (const t of POSTERS) {
        const px = LADDER_SIZE * POSTER_DPR;
        expect(
          webpSize(readFileSync(join(PUBLIC, spriteDir(n), spriteFile(t)))),
          `${n} ${spriteFile(t)}`,
        ).toEqual([px * SPRITE_FRAMES, px]);
      }
      expect(
        readdirSync(join(PUBLIC, spriteDir(n))).filter((f) => !want.has(f)),
      ).toEqual([]);
    }
  });

  it("각은 정면 둘레로 고르게, 가운데 장이 정면", () => {
    expect(SPRITE_YAWS).toHaveLength(SPRITE_FRAMES);
    expect(SPRITE_YAWS[SPRITE_FRONT]).toBeCloseTo(0, 9);
    expect(SPRITE_YAWS[0]).toBeCloseTo(-SPRITE_AMP, 9);
    expect(SPRITE_YAWS[SPRITE_FRAMES - 1]).toBeCloseTo(SPRITE_AMP, 9);
  });

  it("찍기 스크립트의 크기·각 수가 poster.ts와 같다", () => {
    const script = SCRIPT_SOURCE;
    expect(script).toContain(`const HERO_SIZE = ${HERO_SIZE};`);
    expect(script).toContain(`const LADDER_SIZE = ${LADDER_SIZE};`);
    expect(script).toContain(`const SPRITE_FRAMES = ${SPRITE_FRAMES};`);
    expect(script).toContain(`const SPRITE_AMP = ${SPRITE_AMP};`);
  });
});

describe("3D 엠블럼 정지 그림(docs/47 14-7 「정지 그림」)", () => {
  it("열 티어 × 세 단계가 모두 있고, 단계 크기의 두 배 화소다", () => {
    expect(STILLS).toHaveLength(30);
    expect(stillDir(3)).toBe(STILL_DIR);
    for (const n of EMBLEM_CUBES)
      for (const s of STILLS) {
        const file = join(PUBLIC, stillDir(n), stillFile(s));
        const px = STILL_CSS[s.step] * STILL_DPR;
        expect(webpSize(readFileSync(file)), `${n} ${stillFile(s)}`).toEqual([
          px,
          px,
        ]);
      }
  });

  it("남은 그림은 목록에 있는 것뿐", () => {
    const want = new Set(STILLS.map(stillFile));
    for (const n of EMBLEM_CUBES) {
      const have = readdirSync(join(PUBLIC, stillDir(n)));
      expect(have.filter((f) => !want.has(f))).toEqual([]);
    }
  });

  it("칸보다 크거나 같은 가장 작은 단계를 고른다", () => {
    expect(stillStep(18)).toBe("s");
    expect(stillStep(28)).toBe("s");
    expect(stillStep(32)).toBe("s");
    expect(stillStep(48)).toBe("m");
    expect(stillStep(64)).toBe("m");
    expect(stillStep(112)).toBe("l");
    expect(stillStep(300)).toBe("l");
    expect(stillSrc("master", 28)).toBe(`${STILL_DIR}/master-s.webp`);
  });

  it("Cubie에 묶는 정지 그림은 같은 길로 찍은 투명 AVIF(32pt 64px, 64pt 128px), 크기마다", () => {
    for (const n of EMBLEM_CUBES) {
      const dir = join(CUBIE, cubeDir(n));
      for (const s of STILLS.filter((x) => x.step === "s")) {
        const small = avifInfo(readFileSync(join(dir, `${s.tier}.avif`)));
        expect(small).toEqual({ w: 64, h: 64, alpha: true });
        const big = avifInfo(readFileSync(join(dir, "big", `${s.tier}.avif`)));
        expect(big).toEqual({ w: 128, h: 128, alpha: true });
      }
    }
  });
});
