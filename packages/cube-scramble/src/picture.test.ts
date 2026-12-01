import {
  applyMoves,
  centerTwists,
  invertMoves,
  isPictureSolvable,
  isSolved,
  parseMoves,
  solvedCube,
} from "@game/cube-engine";
import { describe, expect, it } from "vitest";
import {
  centerTwistAlgorithm,
  scramble,
  scramblePicture333,
  simplifyFaceTurns,
} from "./index";

const run = (text: string) => applyMoves(3, solvedCube(3), parseMoves(3, text));

/** 엔진 가운데 값(반시계 90° 횟수)을 시계 방향 횟수로 */
const clockwise = (text: string) =>
  centerTwists(3, run(text)).map((c) => (4 - c.twist) % 4);

/** 합이 짝수인 가운데 방향 모두(4⁶÷2 = 2048가지) */
const EVEN_PATTERNS: number[][] = [];
for (let code = 0; code < 4 ** 6; code++) {
  const t = Array.from({ length: 6 }, (_, i) => Math.floor(code / 4 ** i) % 4);
  if (t.reduce((a, b) => a + b, 0) % 2 === 0) EVEN_PATTERNS.push(t);
}

describe("가운데 돌리기 공식(Jaap 해법 8단계)", () => {
  it("자료에 적힌 공식 일곱은 적힌 대로 가운데만 돌린다", () => {
    expect(clockwise("R L' F B' U D' R' U' D F' B R' L U")).toEqual([
      1, 3, 0, 0, 0, 0,
    ]);
    expect(clockwise("R L' F B' U D' R2 U' D F' B R' L U2")).toEqual([
      2, 2, 0, 0, 0, 0,
    ]);
    expect(clockwise("R L' F B' U D' R U' D F' B R' L U'")).toEqual([
      3, 1, 0, 0, 0, 0,
    ]);
    expect(clockwise("R L' F2 B2 R L' U R L' F2 B2 R L' D'")).toEqual([
      1, 0, 0, 3, 0, 0,
    ]);
    expect(clockwise("R L' F2 B2 R L' U2 R L' F2 B2 R L' D2")).toEqual([
      2, 0, 0, 2, 0, 0,
    ]);
    expect(clockwise("R L' F2 B2 R L' U' R L' F2 B2 R L' D")).toEqual([
      3, 0, 0, 1, 0, 0,
    ]);
    expect(clockwise("R L U2 R' L' U R L U2 R' L' U")).toEqual([
      2, 0, 0, 0, 0, 0,
    ]);
  });

  it("Ruwix 자료의 공식 넷도 적힌 대로 가운데만 돌린다(docs/55 6절)", () => {
    const times = (alg: string, k: number) => Array(k).fill(alg).join(" ");
    const cases: [string, number[]][] = [
      [times("M' U M U'", 5), [3, 0, 1, 0, 0, 0]],
      [times("M' U' M U", 5), [1, 0, 3, 0, 0, 0]],
      [times("R U R' U", 5), [2, 0, 0, 0, 0, 0]],
      [times("R U R' U' R' F R2 U' R' U' R U R' F'", 2), [2, 0, 0, 0, 0, 0]],
    ];
    for (const [alg, want] of cases) {
      expect([alg, isSolved(3, run(alg)), clockwise(alg)]).toEqual([
        alg,
        true,
        want,
      ]);
    }
  });

  it("합이 180°의 배수인 2048가지 방향 모두를, 조각은 제자리에 둔 채 그대로 만든다", () => {
    const wrong: string[] = [];
    for (const t of EVEN_PATTERNS) {
      const alg = centerTwistAlgorithm(t);
      const s = run(alg);
      const got = centerTwists(3, s).map((c) => (4 - c.twist) % 4);
      if (!isSolved(3, s) || got.join() !== t.join())
        wrong.push(`${t.join()} → ${got.join()}`);
    }
    expect(wrong).toEqual([]);
  });

  it("가운데만 돌아간 상태는 일반 판정으로는 맞고 그림 판정으로는 안 맞는다", () => {
    const s = run(centerTwistAlgorithm([1, 0, 0, 0, 3, 0]));
    expect(isSolved(3, s)).toBe(true);
    expect(isSolved(3, s, { orientCenters: true })).toBe(false);
  });

  it("합이 홀수(가운데 하나만 90°)면 만들 수 없다고 알린다", () => {
    expect(() => centerTwistAlgorithm([1, 0, 0, 0, 0, 0])).toThrow(
      "180°의 배수",
    );
  });

  it("가장 긴 가운데 공식은 줄여서 66수다(2048가지 평균 38수)", () => {
    const lens = EVEN_PATTERNS.map(
      (t) =>
        simplifyFaceTurns(centerTwistAlgorithm(t)).split(" ").filter(Boolean)
          .length,
    );
    expect(Math.max(...lens)).toBe(66);
  });
});

describe("면 돌리기 글 줄이기", () => {
  it("같은 축이 이어지면 면마다 합치고, 0이 되면 지운 뒤 다시 본다", () => {
    expect(simplifyFaceTurns("U U")).toBe("U2");
    expect(simplifyFaceTurns("R L R'")).toBe("L");
    expect(simplifyFaceTurns("F R U U' R' B")).toBe("F B");
    expect(simplifyFaceTurns("R L' U D")).toBe("R L' U D");
  });
});

describe("그림 큐브 3×3 섞기", () => {
  const SEEDS = [0, 1, 42, 4294967295, 7, 123456];

  it("같은 씨앗이면 같은 섞기 글", () => {
    expect(scramblePicture333(42).text).toBe(scramblePicture333(42).text);
    expect(scramblePicture333(42).text).not.toBe(scramblePicture333(43).text);
  });

  it("섞은 상태는 짝 조건을 지키고, 조각은 같은 씨앗의 3×3 섞기와 같다", () => {
    for (const seed of SEEDS) {
      const s = run(scramblePicture333(seed).text);
      const plain = run(scramble("333", seed).text);
      expect([seed, isPictureSolvable(3, s)]).toEqual([seed, true]);
      expect([...s.perm]).toEqual([...plain.perm]);
    }
  });

  it("섞기 글을 거꾸로 두면 그림까지 맞은 상태로 돌아온다", () => {
    for (const seed of SEEDS) {
      const moves = parseMoves(3, scramblePicture333(seed).text);
      const back = applyMoves(
        3,
        applyMoves(3, solvedCube(3), moves),
        invertMoves(moves),
      );
      expect(isSolved(3, back, { orientCenters: true })).toBe(true);
    }
  });

  it("여러 씨앗에서 가운데 방향 네 값이 모두 나온다", () => {
    const seen = new Set<number>();
    for (let seed = 0; seed < 12; seed++)
      for (const t of clockwise(scramblePicture333(seed).text)) seen.add(t);
    expect([...seen].sort()).toEqual([0, 1, 2, 3]);
  });
});
