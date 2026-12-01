import {
  applyMoves,
  faceColors,
  parseMoves,
  solvedCube,
} from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { describe, expect, it } from "vitest";

import { pairClaimErrors, pairClaims } from "./__test__/ll-pairs";
import { ollClaims } from "./__test__/oll-claims";
import { LL_CASES, type LlCase } from "./full-ll-picks";
import { goalMet } from "./judge";
import { CFOP_INTRO } from "./lessons-cfop";
import {
  anyGrip,
  caseSteps,
  gripFocus,
  heldSetup,
  OLL_GROUP_LESSONS,
  OLL_LESSONS,
  OLL_RECOGNIZE,
  OLL_SPOTS,
  OLL_TEXT,
  OLL_TREE,
  ollCase,
  ollChunks,
  ollName,
  spotTurn,
  trySetup,
} from "./lessons-cfop-oll";
import { llGroup, llGroupsOf } from "./ll-groups";
import { edgeById } from "./solve-map";
import type { LessonStep } from "./types";

const n = 3;
const OLLS = LL_CASES.filter((c) => c.id.startsWith("oll-"));
const play = (alg: string, s: PuzzleState = solvedCube(n)) =>
  alg.trim() ? applyMoves(n, s, parseMoves(n, alg)) : s;
const held = (c: LlCase) => play(heldSetup(c));
const TURNS = ["", "U", "U2", "U'"] as const;

/** 위를 보는 노란 스티커 꼴(센터 빼고 여덟) */
const upShape = (s: PuzzleState) => {
  const c = faceColors(n, s);
  return [0, 1, 2, 3, 5, 6, 7, 8].map((i) => c[i] === c[4]);
};
const sameShape = (a: PuzzleState, b: PuzzleState) =>
  TURNS.some((t) => upShape(play(t, a)).join() === upShape(b).join());

describe("OLL 강: 강 짜임(docs/57 2절)", () => {
  it("CFOP 강의에서 PLL 강 뒤에 OLL 묶음 강 여덟과 「OLL 57 한 번에 알아보기」가 온다", () => {
    const ids = CFOP_INTRO.lessons.map((l) => l.id);
    const at = ids.indexOf("cfop-pll-recognize");
    expect(ids.slice(at + 1, at + 10)).toEqual([
      "cfop-oll-ocll",
      "cfop-oll-tscw",
      "cfop-oll-ccp",
      "cfop-oll-ifish",
      "cfop-oll-knight",
      "cfop-oll-l",
      "cfop-oll-bolt",
      "cfop-oll-dot",
      "cfop-oll-recognize",
    ]);
  });

  it("강 제목은 docs/57 2-2 표의 제목이다", () => {
    expect(OLL_LESSONS.map((l) => l.title)).toEqual([
      "OLL: 엣지 블럭이 다 위를 볼 때",
      "OLL: T 모양·네모·C 모양·W 모양",
      "OLL: 코너 블럭만 맞음·P",
      "OLL: 가로줄·물고기",
      "OLL: 기사·어색한 모양",
      "OLL: L",
      "OLL: 번개",
      "OLL: 점",
      "OLL 57 한 번에 알아보기",
    ]);
  });

  it("지도 OLL 길의 강은 첫 강과 OLL 강 아홉이다", () => {
    expect(edgeById("oll")?.lessons).toEqual([
      "cfop-full",
      ...OLL_LESSONS.map((l) => l.id),
    ]);
  });

  it("묶음 강을 모두 합치면 OLL 57이 빠짐없이 한 번씩 시연과 해 보기로 나온다", () => {
    const shown = OLL_GROUP_LESSONS.flatMap((l) =>
      l.steps
        .filter((s) => s.kind === "demo")
        .map((s) => s.setup && "alg" in s.setup && s.setup.alg),
    );
    expect(shown).toHaveLength(57);
    expect([...shown].sort()).toEqual(OLLS.map(heldSetup).sort());
    const tries = OLL_GROUP_LESSONS.flatMap((l) =>
      l.steps.filter((s) => s.kind === "try" && !s.cases),
    );
    expect(tries).toHaveLength(57);
  });

  it("묶음 강마다 첫 쪽은 그 묶음 열람 표, 끝 쪽은 그 묶음 섞기 해 보기, 강 끝 연습은 그 묶음으로 좁힌다", () => {
    for (const [i, l] of OLL_GROUP_LESSONS.entries()) {
      const key = llGroupsOf("oll")[i]?.key as string;
      expect(l.id).toBe(`cfop-${key}`);
      expect(l.steps[0]?.sheet).toBe(`ll-${key}`);
      const last = l.steps.at(-1) as LessonStep;
      expect(last.kind).toBe("try");
      expect(last.cases?.ids).toEqual(llGroup(key)?.caseIds);
      expect(l.drill).toBe("oll");
      expect(l.drillGroup).toBe(key);
    }
    expect(OLL_RECOGNIZE.drillGroup).toBe("all");
    expect(OLL_RECOGNIZE.steps.at(-1)?.cases?.ids).toHaveLength(57);
  });
});

describe("OLL 강: 경우마다 시연과 해 보기", () => {
  it("시연 상황에서 공식을 치면 아래 두 층이 맞은 채 윗면이 다 노래진다", () => {
    for (const c of OLLS)
      expect(goalMet(n, play(c.alg, held(c)), "oll"), c.id).toBe(true);
  });

  it("덩어리를 이으면 공식이고, 덩어리마다 하는 일 글이 있다", () => {
    for (const c of OLLS) {
      const chunks = ollChunks(c);
      expect(chunks.map((k) => k.moves).join(" "), c.id).toBe(c.alg);
      for (const k of chunks)
        expect(k.says, `${c.id} ${k.moves}`).toMatch(/요\.$/);
      if (!OLL_TEXT[c.id]?.chunks)
        expect(OLL_TEXT[c.id]?.says, c.id).toHaveLength(chunks.length);
    }
  });

  it("덩어리 글의 「아래 두 층이 흐트러져요·돌아와요·흐트러졌다 돌아와요」가 엔진 상태와 같다", () => {
    let checked = 0;
    for (const c of OLLS) {
      let s = held(c);
      for (const k of ollChunks(c)) {
        const before = s;
        s = play(k.moves, s);
        const f2l = goalMet(n, s, "f2l");
        if (/아래 두 층(이|은)? ?(흐트러져|흐트러진)/.test(k.says)) {
          expect(f2l, `${c.id} ${k.moves}`).toBe(false);
          checked++;
        }
        if (
          /아래 두 층(이|은)? (돌아(와|오고)|흐트러졌다 돌아와)/.test(k.says)
        ) {
          expect(f2l, `${c.id} ${k.moves}`).toBe(true);
          checked++;
        }
        // 「흐트러졌다 돌아와요」는 덩어리 안에서 정말 한 번 흐트러진다
        if (/흐트러졌다 돌아와/.test(k.says)) {
          const mid = parseMoves(n, k.moves);
          let t = before;
          let broke = false;
          for (const m of mid) {
            t = applyMoves(n, t, [m]);
            if (!goalMet(n, t, "f2l")) broke = true;
          }
          expect(broke, `${c.id} ${k.moves}`).toBe(true);
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
  });

  it("덩어리 글이 말하는 흐트러진 짝(앞-오른쪽 등)이 엔진 상태와 같다", () => {
    let checked = 0;
    for (const c of OLLS) {
      let s = held(c);
      for (const k of ollChunks(c)) {
        s = play(k.moves, s);
        expect(pairClaimErrors(k.says, s), `${c.id} ${k.moves}`).toEqual([]);
        checked += pairClaims(k.says).length;
      }
    }
    expect(checked).toBeGreaterThan(60);
  });

  it("쥐는 기준 고리는 쥐는 법이 말한 조각이고, 어느 쪽으로 쥐어도 되는 경우만 고리가 없다", () => {
    for (const c of OLLS) {
      const [demo] = caseSteps(c.id) as [LessonStep];
      expect(demo.focus ?? [], c.id).toEqual(gripFocus(c.grip));
      expect((demo.focus ?? []).length === 0, c.id).toBe(anyGrip(c));
    }
    // 낱말마다 고리 조각(대표 몇)
    expect(gripFocus(ollCase("oll-27").grip)).toEqual(["UFL"]);
    expect(gripFocus(ollCase("oll-44").grip).sort()).toEqual(["UB", "UL"]);
    expect(gripFocus(ollCase("oll-6").grip).sort()).toEqual([
      "UB",
      "UBR",
      "UR",
    ]);
    expect(gripFocus(ollCase("oll-1").grip).sort()).toEqual(
      ["UBL", "UBR", "UFL", "UFR", "UL", "UR"].sort(),
    );
  });

  it("해 보기는 시연 모양에서 윗면을 한 번 돌려 둬서, 쥐는 법대로 U'로 되돌려야 풀린다", () => {
    for (const c of OLLS) {
      const [, t] = caseSteps(c.id) as [LessonStep, LessonStep];
      const start = play(trySetup(c));
      expect(goalMet(n, play(t.alg as string, start), "oll"), c.id).toBe(true);
      if (anyGrip(c)) continue;
      expect(t.alg?.startsWith("U' "), c.id).toBe(true);
      expect(goalMet(n, play(c.alg, start), "oll"), c.id).toBe(false);
    }
  });

  it("「OLL n」으로 부른 공식은 그 강이나 앞 강에서 먼저 나온다", () => {
    const order = OLL_GROUP_LESSONS.flatMap((l) =>
      l.steps
        .filter((s) => s.kind === "demo")
        .map((s) => s.body.match(/^OLL (\d+):/)?.[1]),
    );
    let checked = 0;
    for (const c of OLLS) {
      const t = OLL_TEXT[c.id];
      const text = [t?.plan, ...(t?.says ?? [])].join(" ");
      const me = order.indexOf(c.id.slice(4));
      for (const m of text.matchAll(/OLL (\d+)/g)) {
        if (m[1] === c.id.slice(4)) continue;
        expect(
          order.indexOf(m[1] as string),
          `${c.id} → OLL ${m[1]}`,
        ).toBeLessThan(me);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(20);
  });
});

describe("OLL 강: 가르기 쪽", () => {
  const claimsOf = (lead: string, says: string) => ollClaims(`${lead} ${says}`);

  it("가르기 글이 그 보기 모양에 맞고, 맞춰 볼 낱말이 있다", () => {
    for (const spot of Object.values(OLL_SPOTS))
      for (const sh of spot.shapes)
        for (const x of sh.cases) {
          const s = play(x.pre, held(ollCase(x.id)));
          const found = claimsOf(sh.lead, x.says);
          expect(ollClaims(x.says).length, x.id).toBeGreaterThan(0);
          for (const k of found)
            expect(k.holds(s), `${x.id}: ${k.text}`).toBe(true);
        }
  });

  it("같은 모양끼리는 다른 경우를 어느 방향으로 쥐어도 그 경우의 글과 다 맞지는 않는다(서로 갈린다)", () => {
    for (const spot of Object.values(OLL_SPOTS))
      for (const sh of spot.shapes)
        for (const x of sh.cases) {
          const found = claimsOf(sh.lead, x.says);
          for (const y of sh.cases) {
            if (y.id === x.id) continue;
            for (const t of TURNS) {
              const s = play(t, held(ollCase(y.id)));
              expect(
                found.every((k) => k.holds(s)),
                `${x.id}의 글이 ${y.id} ${t}에도 맞음`,
              ).toBe(false);
            }
          }
        }
  });

  it("가르기 쪽에 없는 경우는 그 묶음에서 위를 보는 모양이 하나뿐이다", () => {
    for (const g of llGroupsOf("oll")) {
      const listed = new Set(
        (OLL_SPOTS[g.key]?.shapes ?? []).flatMap((s) =>
          s.cases.map((x) => x.id),
        ),
      );
      for (const id of g.caseIds) {
        if (listed.has(id)) continue;
        const twins = g.caseIds.filter(
          (o) => o !== id && sameShape(held(ollCase(o)), held(ollCase(id))),
        );
        expect(twins, id).toEqual([]);
      }
      // 같은 모양(가르기 한 칸) 안의 경우는 정말 위를 보는 모양이 같다
      for (const sh of OLL_SPOTS[g.key]?.shapes ?? [])
        for (const x of sh.cases)
          expect(
            upShape(play(x.pre, held(ollCase(x.id)))).join(),
            `${g.key} ${x.id}`,
          ).toBe(
            upShape(
              play(
                sh.cases[0]?.pre ?? "",
                held(ollCase(sh.cases[0]?.id ?? "")),
              ),
            ).join(),
          );
    }
  });

  it("알아본 뒤 옮겨 쥐는 글의 윗면 돌리기는 보기에서 쥐는 자리로 되돌리는 수다", () => {
    for (const spot of Object.values(OLL_SPOTS))
      for (const sh of spot.shapes)
        for (const x of sh.cases) {
          const turn = spotTurn(x.id, x.pre);
          if (!x.pre) {
            expect(turn).toBe("");
            continue;
          }
          const m = turn.match(/(U2|U'|U)(?:로|으로) 돌려/);
          const c = ollCase(x.id);
          const back = play(`${heldSetup(c)} ${x.pre} ${m?.[1] ?? "?"}`);
          expect(Array.from(back.perm), x.id).toEqual(Array.from(held(c).perm));
        }
  });

  it("가르기 문제의 답은 그 쪽 큐브의 이름이다", () => {
    for (const l of OLL_GROUP_LESSONS) {
      const spot = l.steps.at(-2) as LessonStep;
      const key = l.id.replace(/^cfop-/, "");
      const want = OLL_SPOTS[key]?.quiz as string;
      expect(spot.quiz?.choices[spot.quiz.answer], l.id).toBe(ollName(want));
    }
  });
});

describe("OLL 57 한 번에 알아보기: 묶음을 좁히는 법", () => {
  const classify = (c: LlCase) => {
    const col = faceColors(n, held(c));
    const up = (i: number) => col[i] === col[4];
    const e = [1, 3, 5, 7].filter(up);
    const k = [0, 2, 6, 8].filter(up);
    const line =
      e.length === 2 &&
      ((e[0] === 1 && e[1] === 7) || (e[0] === 3 && e[1] === 5));
    const corner =
      k.length === 2
        ? [0, 8].every((i) => k.includes(i)) ||
          [2, 6].every((i) => k.includes(i))
          ? "diag"
          : "adj"
        : String(k.length);
    return { edges: e.length, line, corner };
  };
  const nums = (text: string) =>
    [...text.matchAll(/OLL ((?:\d+)(?:·\d+)*)/g)].map((m) =>
      (m[1] as string).split("·").map((x) => `oll-${x}`),
    );

  it("위를 보는 노란 엣지 블럭은 넷·둘·없음뿐이고, 넷은 엣지가 다 위를 볼 때 일곱, 없음은 점 여덟이다", () => {
    for (const c of OLLS) {
      const { edges } = classify(c);
      expect([0, 2, 4], c.id).toContain(edges);
      expect(edges === 4, c.id).toBe(c.lesson === "oll-ocll");
      expect(edges === 0, c.id).toBe(c.lesson === "oll-dot");
    }
  });

  it("가로줄·ㄱ자 갈래 글의 경우 목록은 코너 블럭 없음·하나·이웃한 둘·대각선 둘·넷 차례로 엔진이 가른 것과 같다", () => {
    for (const [line, text] of [
      [true, OLL_TREE.line],
      [false, OLL_TREE.L],
    ] as const) {
      const want = ["0", "1", "adj", "diag", "4"].map((k) =>
        OLLS.filter((c) => {
          const x = classify(c);
          return x.edges === 2 && x.line === line && x.corner === k;
        }).map((c) => c.id),
      );
      expect(nums(text)).toEqual(want);
    }
  });

  it("ㄱ자 안의 갈래(안쪽·맞은편·끝 코너 블럭)와 가로줄 T·C 갈래 글의 경우 목록이 엔진이 가른 것과 같다", () => {
    // 윗면 스티커 자리: 0 뒤-왼쪽 2 뒤-오른쪽 6 앞-왼쪽 8 앞-오른쪽, 엣지 1 뒤 3 왼쪽 5 오른쪽 7 앞
    const INSIDE: Record<string, number> = {
      "1,3": 0,
      "1,5": 2,
      "3,7": 6,
      "5,7": 8,
    };
    const OPP: Record<number, number> = { 0: 8, 2: 6, 6: 2, 8: 0 };
    /** 위를 보는 코너 블럭이 이웃한 둘인가(대각선 둘이 아님) */
    const adj = (k: number[]) => k.length === 2 && OPP[k[0] as number] !== k[1];
    const lInfo = (c: LlCase) => {
      const col = faceColors(n, held(c));
      const up = (i: number) => col[i] === col[4];
      const e = [1, 3, 5, 7].filter(up);
      const k = [0, 2, 6, 8].filter(up);
      const inside = INSIDE[e.join()] as number;
      return { k, inside, opp: OPP[inside] as number };
    };
    const ells = OLLS.filter((c) => {
      const x = classify(c);
      return x.edges === 2 && !x.line;
    });
    const pick = (f: (i: ReturnType<typeof lInfo>) => boolean) =>
      ells.filter((c) => f(lInfo(c))).map((c) => c.id);
    expect(nums(OLL_TREE.Lsplit)).toEqual([
      pick((i) => i.k.length === 1 && i.k[0] === i.inside),
      pick((i) => i.k.length === 1 && i.k[0] === i.opp),
      pick((i) => i.k.length === 1 && i.k[0] !== i.inside && i.k[0] !== i.opp),
      pick((i) => adj(i.k) && i.k.includes(i.inside)),
      pick((i) => adj(i.k) && !i.k.includes(i.inside)),
      pick(
        (i) =>
          i.k.length === 2 && i.k.includes(i.inside) && i.k.includes(i.opp),
      ),
      pick(
        (i) =>
          i.k.length === 2 &&
          OPP[i.k[0] as number] === i.k[1] &&
          !i.k.includes(i.inside),
      ),
    ]);
    // 가로줄 + 이웃한 코너 블럭 둘: 둘이 가로줄 끝 쪽 옆면(가로줄이 가리키는 옆면)에 붙으면 T, 가로줄 옆을 따라 붙으면 C
    const lines = OLLS.filter((c) => {
      const x = classify(c);
      return x.edges === 2 && x.line && x.corner === "adj";
    });
    const atEnd = (c: LlCase) => {
      const col = faceColors(n, held(c));
      const up = (i: number) => col[i] === col[4];
      const lr = up(3) && up(5);
      const k = [0, 2, 6, 8].filter(up);
      // 가로줄이 왼쪽-오른쪽이면 끝 쪽 옆면은 왼쪽·오른쪽(코너 둘이 같은 열), 앞-뒤면 앞·뒤(같은 줄)
      const sameCol =
        k[0] !== undefined && k[1] !== undefined && k[0] % 3 === k[1] % 3;
      return lr ? sameCol : !sameCol;
    };
    expect(nums(OLL_TREE.lineSplit)).toEqual([
      lines.filter(atEnd).map((c) => c.id),
      lines.filter((c) => !atEnd(c)).map((c) => c.id),
    ]);
  });

  it("이름 맞히기 문제의 답 글이 그 쪽 큐브에 맞다", () => {
    const last = OLL_RECOGNIZE.steps.at(-2) as LessonStep;
    const s = play(last.setup && "alg" in last.setup ? last.setup.alg : "");
    for (const k of ollClaims(last.quiz?.why ?? ""))
      expect(k.holds(s), k.text).toBe(true);
    expect(last.quiz?.choices[last.quiz.answer]).toBe("OLL 53");
  });
});
