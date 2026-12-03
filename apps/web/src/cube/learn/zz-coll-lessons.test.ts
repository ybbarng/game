import {
  applyMoves,
  createRngFromSeed,
  faceColors,
  parseMoves,
  solvedCube,
} from "@game/cube-engine";
import { nextInt } from "@game/mighty-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { describe, expect, it } from "vitest";
import { TWO_LOOK_OLL, TWO_LOOK_PLL } from "./algs-2look";
import { COLL_CASES, plainAlg } from "./algs-coll";
import {
  COLL_PICKS,
  COLL_SHAPES,
  type CollPick,
  ENDS,
  type End,
  type SpotRule,
} from "./coll-picks";
import { goalMet } from "./judge";
import { BEGINNER_333 } from "./lessons-333";
import { ZZ } from "./lessons-zz";
import {
  COLL_INTRO,
  COLL_RECOGNIZE,
  COLL_SHAPE_LESSONS,
  collAnyGrip,
  collCaseSteps,
  collChunks,
  collDemoAlg,
  collHeldSetup,
  collTrySetup,
  ZZ_COLL_LESSONS,
} from "./lessons-zz-coll";
import { llGroup, llGroupsOf } from "./ll-groups";
import { llSheetText } from "./ll-sheets";
import { invertAlg } from "./notation";
import { edgeById } from "./solve-map";
import type { LessonStep } from "./types";

const n = 3;
const U4 = ["", "U", "U2", "U'"] as const;
const play = (alg: string, s: PuzzleState = solvedCube(n)) =>
  alg.trim() === "" ? s : applyMoves(n, s, parseMoves(n, alg));
const shown = (c: CollPick) => play(collHeldSetup(c));
const corners = (s: PuzzleState) => goalMet(n, s, "yellow-corners");
const same = (a: PuzzleState, b: PuzzleState) =>
  Array.from(a.perm).join() === Array.from(b.perm).join();
/** 쪽의 시작 상황 공식(COLL 강 쪽은 모두 공식으로 만든다) */
const setupAlg = (s: LessonStep) => (s.setup as { alg: string }).alg;

/** 이 상태에서 앞 윗면 돌리기 가운데 하나와 공식으로 코너 블럭이 맞나 */
const solvesFrom = (s: PuzzleState, alg: string) =>
  U4.some((u) => corners(play(`${u} ${alg}`, s)));

// 옆면 윗줄 양 끝 스티커 [면, 자리](엔진 면 차례 U R F D L B)
const END_AT: Record<End, [number, number]> = {
  앞왼: [2, 0],
  앞오: [2, 2],
  오앞: [1, 0],
  오뒤: [1, 2],
  뒤오: [5, 0],
  뒤왼: [5, 2],
  왼뒤: [4, 0],
  왼앞: [4, 2],
};
// 모양 쥐는 법이 노랗다고 말한 자리 [면, 자리]
const HOLD_YELLOW: Record<string, [number, number][]> = {
  "coll-o": [
    [0, 0],
    [0, 2],
    [0, 6],
    [0, 8],
  ],
  "coll-s": [
    [0, 6],
    [2, 2],
  ],
  "coll-as": [
    [0, 2],
    [2, 0],
  ],
  "coll-l": [
    [0, 6],
    [0, 2],
    [2, 2],
  ],
  "coll-t": [
    [0, 2],
    [0, 8],
  ],
  "coll-u": [
    [0, 6],
    [0, 8],
  ],
  "coll-pi": [
    [4, 0],
    [4, 2],
  ],
  "coll-h": [
    [2, 0],
    [2, 2],
    [5, 0],
    [5, 2],
  ],
};
// 맞은편 색(면 번호): 흰↔노랑, 빨강↔주황, 초록↔파랑
const OPP: Record<number, number> = { 0: 3, 3: 0, 1: 4, 4: 1, 2: 5, 5: 2 };

/** 그 경우의 쥐는 법과 알아보는 조건이 이 상태에서 맞나 */
function looksLike(s: PuzzleState, key: string, spot: SpotRule[]): boolean {
  const col = faceColors(n, s);
  const y = col[4];
  const at = (e: End) => {
    const [f, i] = END_AT[e];
    return col[f * 9 + i] as number;
  };
  if (!(HOLD_YELLOW[key] ?? []).every(([f, i]) => col[f * 9 + i] === y))
    return false;
  return spot.every((r) =>
    r.kind === "same"
      ? at(r.a) === at(r.b) && at(r.a) !== y
      : r.kind === "differ"
        ? at(r.a) !== at(r.b)
        : OPP[at(r.a)] === at(r.b),
  );
}

/** 엣지 방향과 아래 두 층을 지키는 공식으로 섞은 마지막 층(씨앗 고정) */
const MIX = [
  "R U R' U R U2 R'",
  "R U2 R' U' R U' R'",
  "R U R' U' R' F R2 U' R' U' R U R' F'",
  "M2 U M U2 M' U M2",
  "U",
];
function mixedLastLayer(seed: number): PuzzleState {
  const rng = createRngFromSeed(seed);
  let s = play("z2");
  for (let i = 0; i < 10; i++)
    s = play(MIX[nextInt(rng, MIX.length)] as string, s);
  return s;
}

describe("COLL 공식 고르기(coll-picks.ts)", () => {
  it("고른 공식 42개는 서로 다른 42경우를 하나씩 맞춘다(다른 경우의 공식으로는 맞지 않는다)", () => {
    expect(COLL_PICKS).toHaveLength(42);
    for (const c of COLL_PICKS) {
      const s = shown(c);
      expect(corners(s), c.id).toBe(false);
      const hits = COLL_PICKS.filter((o) => solvesFrom(s, o.alg)).map(
        (o) => o.id,
      );
      expect(hits, c.id).toEqual([c.id]);
    }
  });

  it("엣지 방향이 맞은 마지막 층은 어느 것이든 42경우 가운데 꼭 하나다(섞은 400개가 42경우를 모두 만난다)", () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 400; seed++) {
      const s = mixedLastLayer(seed);
      if (corners(s)) continue;
      const hits = COLL_PICKS.filter((c) => solvesFrom(s, c.alg));
      expect(hits.length, `씨앗 ${seed}`).toBe(1);
      seen.add((hits[0] as CollPick).id);
    }
    expect(seen.size).toBe(42);
  });

  it("CubeSkills 제안 공식(앞의 y만 빼고)도 그 경우를 맞춘다", () => {
    for (const c of COLL_PICKS.filter((x) => x.cubeSkills !== ""))
      expect(solvesFrom(shown(c), plainAlg(c.cubeSkills)), c.id).toBe(true);
  });

  it("CubeSkills 표의 40경우와 코너 방향이 다 맞은 둘(T퍼뮤·Y퍼뮤)로 모양마다 경우 수가 맞다", () => {
    const count = (k: string) =>
      COLL_PICKS.filter((c) => c.lesson === k).length;
    expect(COLL_SHAPES.map((s) => [s.key, count(s.key)])).toEqual([
      ["coll-o", 2],
      ["coll-s", 6],
      ["coll-as", 6],
      ["coll-l", 6],
      ["coll-t", 6],
      ["coll-u", 6],
      ["coll-pi", 6],
      ["coll-h", 4],
    ]);
    expect(COLL_PICKS.filter((c) => c.cubeSkills !== "")).toHaveLength(40);
  });

  it("공식은 아래 두 층과 엣지 블럭 방향을 지키고, 쥔 모양에서 정한 윗면 돌리기 다음 치면 코너 블럭이 맞는다", () => {
    for (const c of COLL_PICKS) {
      const end = play(collDemoAlg(c), shown(c));
      expect(goalMet(n, end, "yellow-cross"), c.id).toBe(true);
      expect(corners(end), c.id).toBe(true);
      // 윗면 돌리기가 필요한 경우는 그것 없이 치면 맞지 않는다
      if (c.pre) expect(corners(play(c.alg, shown(c))), c.id).toBe(false);
    }
  });

  it("덩어리를 이으면 고른 공식과 같은 일을 하고, 덩어리마다 글이 하나씩 있다", () => {
    for (const c of COLL_PICKS) {
      const joined = c.chunks.map((k) => k.moves).join(" ");
      expect(same(play(joined), play(c.alg)), c.id).toBe(true);
      expect(
        collChunks(c)
          .map((k) => k.moves)
          .join(" "),
        c.id,
      ).toBe(`${c.pre} ${joined}`.trim());
      for (const k of collChunks(c)) expect(k.says, c.id).toMatch(/요\.$/);
    }
  });

  it("「앞에서 배운」 덩어리는 정말 그 공식(2단계 공식, 3×3 처음 맞추기 「코너 자리」)이거나 그 일부·수마다 뒤집은 것이다", () => {
    const twoLook = [...TWO_LOOK_OLL, ...TWO_LOOK_PLL];
    const flip = (a: string) =>
      a
        .split(" ")
        .map((m) =>
          m.endsWith("2") ? m : m.endsWith("'") ? m.slice(0, -1) : `${m}'`,
        )
        .join(" ");
    const beginnerText = JSON.stringify(BEGINNER_333);
    const known: Record<string, string> = {
      "333-corner-place": "U R U' L' U R' U' L",
      "333-corner-place-back": "L' U R U' L U R' U'",
    };
    let checked = 0;
    for (const c of COLL_PICKS)
      for (const k of c.chunks) {
        if (!k.from) continue;
        checked++;
        const base =
          known[k.from.ref] ??
          (twoLook.find((x) => x.id === k.from?.ref)?.algs[0] as string);
        expect(base, `${c.id} ${k.from.ref}`).toBeTruthy();
        if (known[k.from.ref]) expect(beginnerText, k.from.ref).toContain(base);
        const want = k.from.as === "flip" ? flip(base) : base;
        if (k.from.part || known[k.from.ref])
          expect(want, `${c.id} ${k.moves}`).toContain(k.moves);
        else expect(k.moves, c.id).toBe(want);
      }
    expect(checked).toBeGreaterThan(20);
  });

  it("공식 훈련 자료의 대표 공식은 고른 공식이고, 다르면 CubeSkills 제안을 대안으로 둔다", () => {
    for (const c of COLL_PICKS) {
      const a = COLL_CASES.find((x) => x.id === c.id);
      expect(a?.algs[0], c.id).toBe(c.alg);
      if (c.cubeSkills && plainAlg(c.cubeSkills) !== c.alg)
        expect(a?.algs[1], c.id).toBe(plainAlg(c.cubeSkills));
    }
  });
});

describe("COLL 알아보는 법", () => {
  it("열람 표 모양(쥔 모양)에서 그 경우의 쥐는 법과 알아보는 조건이 맞다", () => {
    for (const c of COLL_PICKS)
      expect(looksLike(shown(c), c.lesson, c.spot), c.id).toBe(true);
  });

  it("같은 모양의 다른 경우는 윗면을 어떻게 돌려도 그 조건에 맞지 않는다(조건만으로 갈린다)", () => {
    for (const c of COLL_PICKS)
      for (const o of COLL_PICKS.filter(
        (x) => x.lesson === c.lesson && x.id !== c.id,
      ))
        for (const u of U4)
          expect(
            looksLike(play(u, shown(o)), c.lesson, c.spot),
            `${c.id}의 조건이 ${o.id}${u}에 맞음`,
          ).toBe(false);
  });

  it("알아보는 글은 경우마다 다르고, 낱말 「맞은편 색」·스티커 이름은 정해 둔 것만 쓴다", () => {
    // 모양별 평면도 표의 묶음 이름은 사이트 모양 이름 그대로(2단계 노란 면 걸음 이름에서 「코너: 」를 뺀 것)
    expect(llSheetText("ll-coll-all").split("\n")).toEqual(
      COLL_SHAPES.map((s) => s.name),
    );
    for (const g of llGroupsOf("coll")) {
      const t = llSheetText(`ll-${g.key}` as Parameters<typeof llSheetText>[0]);
      const lines = t.split("\n");
      expect(new Set(lines).size, g.key).toBeGreaterThan(g.caseIds.length);
    }
    const names = Object.values(ENDS);
    for (const c of COLL_PICKS)
      for (const r of c.spot) {
        expect(names).toContain(ENDS[r.a]);
        expect(names).toContain(ENDS[r.b]);
      }
  });
});

describe("COLL 알아보는 법: 첫 쪽의 가르는 차례(T·U·파이·H)", () => {
  /** 쥔 모양의 스티커 견주기 도우미 */
  const view = (s: PuzzleState) => {
    const col = faceColors(n, s);
    const at = (e: End) => {
      const [f, i] = END_AT[e];
      return col[f * 9 + i] as number;
    };
    return {
      eq: (a: End, b: End) => at(a) === at(b),
      opp: (a: End, b: End) => OPP[at(a)] === at(b),
    };
  };
  // 강 첫 쪽 글의 차례를 그대로 옮긴 것(번호는 「○○ 모양 n」)
  const TREES: Record<string, (s: PuzzleState) => number> = {
    "coll-t": (s) => {
      const v = view(s);
      const r = v.eq("오앞", "오뒤");
      const l = v.eq("왼뒤", "왼앞");
      if (r && l) return 3;
      if (r) return 2;
      if (l) return 4;
      if (v.eq("앞오", "뒤오")) return 5;
      if (v.eq("앞오", "왼앞")) return 6;
      return 1;
    },
    "coll-u": (s) => {
      const v = view(s);
      if (v.eq("앞왼", "앞오")) return v.eq("오뒤", "왼뒤") ? 4 : 5;
      const left = v.eq("앞왼", "왼뒤");
      const right = v.eq("앞오", "오뒤");
      if (left && right) return 3;
      if (left) return 1;
      if (right) return 2;
      return 6;
    },
    "coll-pi": (s) => {
      const v = view(s);
      if (v.eq("오앞", "오뒤")) return v.eq("앞왼", "뒤왼") ? 2 : 3;
      if (v.eq("앞왼", "뒤왼")) return 1;
      const a = v.eq("앞왼", "오뒤");
      const b = v.eq("오앞", "뒤왼");
      if (a && b) return 4;
      return a ? 5 : 6;
    },
    "coll-h": (s) => {
      const v = view(s);
      const r = v.eq("오앞", "오뒤");
      const l = v.eq("왼뒤", "왼앞");
      if (r && l) return 2;
      if (r || l) return 3;
      return v.eq("오앞", "왼앞") && v.eq("오뒤", "왼뒤") ? 1 : 4;
    },
  };

  it("모양대로 쥔 열람 표 모양에서 첫 쪽의 차례를 따라가면 그 경우의 번호가 나온다", () => {
    for (const [key, tree] of Object.entries(TREES))
      for (const c of COLL_PICKS.filter((x) => x.lesson === key))
        expect(
          `${c.name.split(" ").slice(0, -1).join(" ")} ${tree(shown(c))}`,
          c.id,
        ).toBe(c.name);
  });

  it("U 모양 5는 두 옆면 모두 양 끝이 맞은편 색이고, H 모양 4는 한 쌍만 같은 색이고 다른 쌍은 맞은편 색이다(글의 괄호 풀이)", () => {
    const u5 = view(
      shown(COLL_PICKS.find((c) => c.name === "U 모양 5") as CollPick),
    );
    expect([u5.opp("오앞", "오뒤"), u5.opp("왼뒤", "왼앞")]).toEqual([
      true,
      true,
    ]);
    const h4 = view(
      shown(COLL_PICKS.find((c) => c.name === "H 모양 4") as CollPick),
    );
    expect([h4.eq("오뒤", "왼뒤"), h4.opp("오앞", "왼앞")]).toEqual([
      true,
      true,
    ]);
  });
});

describe("COLL 강: 짜임", () => {
  it("ZZ 강의에서 「마지막 층」 바로 뒤에 첫 강, 모양 강 일곱, 「COLL 42 한 번에 알아보기」가 온다", () => {
    const ids = ZZ.lessons.map((l) => l.id);
    const at = ids.indexOf("zz-ll");
    expect(ids.slice(at + 1, at + 10)).toEqual(
      ZZ_COLL_LESSONS.map((l) => l.id),
    );
    expect(ZZ_COLL_LESSONS.map((l) => l.title)).toEqual([
      "COLL로 넓히기",
      "COLL: 수네 모양",
      "COLL: 안티수네 모양",
      "COLL: 나비넥타이 모양",
      "COLL: T 모양",
      "COLL: U 모양",
      "COLL: 파이 모양",
      "COLL: H 모양",
      "COLL 42 한 번에 알아보기",
    ]);
  });

  it("지도 COLL 길의 강은 COLL 강 아홉이고, 공식은 COLL 42다", () => {
    expect(edgeById("coll")?.lessons).toEqual(ZZ_COLL_LESSONS.map((l) => l.id));
    expect(edgeById("coll")?.formulas).toHaveLength(42);
  });

  it("강을 모두 합치면 COLL 42가 빠짐없이 한 번씩 시연과 해 보기로 나온다", () => {
    const demos = ZZ_COLL_LESSONS.flatMap((l) =>
      l.steps.filter((s) => s.kind === "demo").map((s) => s.alg as string),
    );
    expect(demos).toHaveLength(42);
    expect([...demos].sort()).toEqual(COLL_PICKS.map(collDemoAlg).sort());
  });

  it("모양 강마다 첫 쪽은 그 모양 열람 표, 끝 쪽은 그 모양 섞기 해 보기, 강 끝 연습은 그 모양으로 좁힌다", () => {
    const keys = llGroupsOf("coll").map((g) => g.key);
    const lessons = [COLL_INTRO, ...COLL_SHAPE_LESSONS];
    expect(lessons.map((l) => l.drillGroup)).toEqual(keys);
    for (const l of lessons) {
      const key = l.drillGroup as string;
      expect(l.drill).toBe("coll");
      expect(
        l.steps.some((s) => s.sheet === `ll-${key}`),
        l.id,
      ).toBe(true);
      const last = l.steps.at(-1) as LessonStep;
      expect(last.kind).toBe("try");
      expect(last.goal).toBe("yellow-corners");
      expect(last.cases?.ids).toEqual(llGroup(key)?.caseIds);
    }
    for (const l of COLL_SHAPE_LESSONS)
      expect(l.steps[0]?.sheet, l.id).toBe(`ll-${l.drillGroup}`);
    expect(COLL_RECOGNIZE.drillGroup).toBe("all");
    expect(COLL_RECOGNIZE.steps.at(-1)?.cases?.ids).toHaveLength(42);
  });
});

describe("COLL 강: 경우마다 시연과 해 보기", () => {
  it("시연 상황에서 시연 공식을 치면 코너 블럭이 맞는다", () => {
    for (const c of COLL_PICKS) {
      const [demo] = collCaseSteps(c.id) as [LessonStep, LessonStep];
      expect(
        corners(play(demo.alg as string, play(setupAlg(demo)))),
        c.id,
      ).toBe(true);
    }
  });

  it("덩어리 글이 「아래 두 층이 흐트러져요」면 그 뒤 아래 두 층이 흐트러졌고, 「돌아와요·돌아오고」면 맞아 있다", () => {
    let checked = 0;
    for (const c of COLL_PICKS) {
      let s = shown(c);
      for (const k of collChunks(c)) {
        s = play(k.moves, s);
        const f2l = goalMet(n, s, "f2l");
        if (/아래 두 층이 흐트러져/.test(k.says)) {
          expect(f2l, `${c.id} ${k.moves}`).toBe(false);
          checked++;
        }
        if (/아래 두 층이 돌아(와|오고)/.test(k.says)) {
          expect(f2l, `${c.id} ${k.moves}`).toBe(true);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(60);
  });

  it("해 보기는 윗면을 한 번 돌려 둬서, U'로 되돌린 뒤 치면 맞고 돌려 둔 채 치면 맞지 않는다", () => {
    for (const c of COLL_PICKS) {
      const [, t] = collCaseSteps(c.id) as [LessonStep, LessonStep];
      const start = play(collTrySetup(c));
      expect(corners(play(t.alg as string, start)), c.id).toBe(true);
      if (collAnyGrip(c)) continue;
      // H 모양 1·2는 반 바퀴 돌려도 같은 모양이라 U로 쥐어도 된다. 그래도 돌려 둔 그대로는 맞지 않는다
      expect(corners(play(collDemoAlg(c), start)), c.id).toBe(false);
    }
  });

  it("Y퍼뮤는 정말 윗면을 어떻게 돌려 둬도 공식이 코너 블럭을 맞춘다", () => {
    const y = COLL_PICKS.find((c) => c.id === "coll-o-diag") as CollPick;
    for (const u of U4)
      expect(corners(play(`${u} ${y.alg}`, shown(y)))).toBe(true);
  });

  it("시연 상황 공식은 열람 표 그림과 같은 모양이다(그림 공식의 거꾸로)", () => {
    for (const c of COLL_PICKS)
      expect(collHeldSetup(c)).toBe(`z2 ${invertAlg(collDemoAlg(c))}`);
  });
});

describe("COLL 강: 가르기 쪽", () => {
  const spots = COLL_SHAPE_LESSONS.map((l) => l.steps.at(-2) as LessonStep);

  it("모양 강마다 끝 앞 쪽은 그 모양 경우를 모두 이름으로 고르는 문제이고, 답이 시작 상황의 경우다", () => {
    for (const [i, s] of spots.entries()) {
      const key = COLL_SHAPE_LESSONS[i]?.drillGroup as string;
      const ids = llGroup(key)?.caseIds ?? [];
      expect(s.kind).toBe("quiz");
      expect(s.quiz?.choices).toHaveLength(ids.length);
      const answer = COLL_PICKS.find(
        (c) => c.name === s.quiz?.choices[s.quiz?.answer as number],
      ) as CollPick;
      expect(same(play(setupAlg(s)), shown(answer)), key).toBe(true);
    }
  });
});
