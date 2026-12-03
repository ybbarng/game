import {
  applyMoves,
  faceColors,
  isSolved,
  parseMoves,
  solvedCube,
} from "@game/cube-engine";
import type { PuzzleState } from "@game/puzzle-core";
import { describe, expect, it } from "vitest";

import { pairClaimErrors, pairClaims } from "./__test__/ll-pairs";
import { LL_CASES, type LlCase } from "./full-ll-picks";
import { goalMet } from "./judge";
import { CFOP_INTRO } from "./lessons-cfop";
import {
  anyGrip,
  caseSteps,
  demoAlg,
  heldSetup,
  LEFT_VIEW,
  leftViewTurn,
  type PairAt,
  PLL_GROUP_LESSONS,
  PLL_LESSONS,
  PLL_RECOGNIZE,
  PLL_TEXT,
  permName,
  pllCase,
  pllChunks,
  trySetup,
} from "./lessons-cfop-pll";
import { llGroup, llGroupsOf } from "./ll-groups";
import { edgeById } from "./solve-map";
import type { LessonStep } from "./types";

const n = 3;
const PLLS = LL_CASES.filter((c) => c.id.startsWith("pll-"));
const play = (alg: string, s: PuzzleState = solvedCube(n)) =>
  applyMoves(n, s, parseMoves(n, alg));
const held = (c: LlCase) => play(heldSetup(c));

/** 옆면 윗줄 세 스티커 색(앞 F: 왼→오른, 오른 R: 앞→뒤, 뒤 B: 오른→왼, 왼 L: 뒤→앞) */
const SIDE = { 앞: 2, 오른쪽: 1, 뒤: 5, 왼쪽: 4 } as const;
type Side = keyof typeof SIDE;
const row = (s: PuzzleState, side: Side) => {
  const col = faceColors(n, s);
  return [0, 1, 2].map((i) => col[SIDE[side] * 9 + i]);
};
const SIDES = Object.keys(SIDE) as Side[];
const headlights = (s: PuzzleState) =>
  SIDES.filter((x) => row(s, x)[0] === row(s, x)[2]).length;
const blocks = (s: PuzzleState) =>
  SIDES.filter((x) => new Set(row(s, x)).size === 1).length;
/** 옆면 윗줄에 나란히 같은 색인 두 스티커(코너-엣지)가 있는 옆면 수(셋이 같은 옆면 빼고) */
const pairs = (s: PuzzleState) =>
  SIDES.filter((x) => {
    const [a, b, c] = row(s, x);
    return (a === b) !== (b === c);
  }).length;

/** 옆면의 윗층 조각 자리 이름(쥐는 기준 고리 이름) */
const SIDE_PIECES: Record<Side, string[]> = {
  앞: ["UFL", "UF", "UFR"],
  뒤: ["UBL", "UB", "UBR"],
  왼쪽: ["UFL", "UL", "UBL"],
  오른쪽: ["UFR", "UR", "UBR"],
};
const corners = (names: string[]) => names.filter((x) => x.length === 3);

describe("PLL 강: 강 짜임(docs/57 2절)", () => {
  it("CFOP 강의에서 첫 강 「전체 OLL·PLL로 넓히기」 바로 뒤에 PLL 묶음 강 다섯과 「PLL 21 한 번에 알아보기」가 온다", () => {
    const ids = CFOP_INTRO.lessons.map((l) => l.id);
    const at = ids.indexOf("cfop-full");
    expect(ids.slice(at, at + 7)).toEqual([
      "cfop-full",
      "cfop-pll-edges",
      "cfop-pll-corners",
      "cfop-pll-adjacent",
      "cfop-pll-diagonal",
      "cfop-pll-g",
      "cfop-pll-recognize",
    ]);
  });

  it("강 제목은 docs/57 2-2 표의 제목(조각 이름은 블럭을 붙여, G는 퍼뮤 이름으로, docs/47 16-58)이다", () => {
    expect(PLL_LESSONS.map((l) => l.title)).toEqual([
      "PLL: 엣지 블럭만 바꾸기",
      "PLL: 코너 블럭만 바꾸기",
      "PLL: 이웃한 코너 블럭 둘 바꾸기",
      "PLL: 대각선 코너 블럭 둘 바꾸기",
      "PLL: G퍼뮤 넷",
      "PLL 21 한 번에 알아보기",
    ]);
  });

  it("지도 PLL 길의 강은 첫 강과 PLL 강 여섯이다(OLL 길은 cfop-oll-lessons.test.ts)", () => {
    expect(edgeById("pll")?.lessons).toEqual([
      "cfop-full",
      ...PLL_LESSONS.map((l) => l.id),
    ]);
  });

  it("묶음 강을 모두 합치면 PLL 21이 빠짐없이 한 번씩 시연과 해 보기로 나온다", () => {
    const shown = PLL_GROUP_LESSONS.flatMap((l) =>
      l.steps.filter((s) => s.kind === "demo").map((s) => s.alg),
    );
    expect(shown).toHaveLength(21);
    expect(new Set(shown).size).toBe(21);
    expect([...shown].sort()).toEqual(PLLS.map(demoAlg).sort());
  });

  it("묶음 강마다 첫 쪽은 그 묶음 열람 표, 끝 쪽은 그 묶음 섞기 해 보기, 강 끝 연습은 그 묶음으로 좁힌다", () => {
    for (const [i, l] of PLL_GROUP_LESSONS.entries()) {
      const key = llGroupsOf("pll")[i]?.key as string;
      expect(l.id).toBe(`cfop-${key}`);
      expect(l.steps[0]?.sheet).toBe(`ll-${key}`);
      const last = l.steps.at(-1) as LessonStep;
      expect(last.kind).toBe("try");
      expect(last.cases?.ids).toEqual(llGroup(key)?.caseIds);
      expect(l.drill).toBe("pll");
      expect(l.drillGroup).toBe(key);
    }
    expect(PLL_RECOGNIZE.drillGroup).toBe("all");
    expect(PLL_RECOGNIZE.steps.at(-1)?.cases?.ids).toHaveLength(21);
  });
});

describe("PLL 강: 경우마다 시연과 해 보기", () => {
  it("시연 상황에서 공식과 그 뒤 윗면 돌리기를 치면 큐브가 다 맞는다", () => {
    for (const c of PLLS)
      expect(isSolved(n, play(demoAlg(c), held(c))), c.id).toBe(true);
  });

  it("덩어리를 이으면 시연 공식이고, 덩어리마다 하는 일 글이 있다", () => {
    for (const c of PLLS) {
      const chunks = pllChunks(c);
      expect(chunks.map((k) => k.moves).join(" "), c.id).toBe(demoAlg(c));
      for (const k of chunks)
        expect(k.says, `${c.id} ${k.moves}`).toMatch(/요\.$/);
      // 2단계 덩어리를 다시 쓰는 경우(`chunks`)가 아니면 덩어리마다 글이 하나씩
      if (!PLL_TEXT[c.id]?.chunks)
        expect(PLL_TEXT[c.id]?.says, c.id).toHaveLength(chunks.length);
    }
  });

  it("덩어리 글이 「아래 두 층이 흐트러져요」면 그 뒤 아래 두 층이 흐트러졌고, 「아래 두 층이 돌아와요·돌아오고」면 맞아 있다", () => {
    let checked = 0;
    for (const c of PLLS) {
      let s = held(c);
      for (const k of pllChunks(c)) {
        s = play(k.moves, s);
        const f2l = goalMet(n, s, "f2l");
        if (/아래 두 층(이|은)? ?(흐트러져|흐트러진)/.test(k.says)) {
          expect(f2l, `${c.id} ${k.moves}`).toBe(false);
          checked++;
        }
        if (/아래 두 층(이|은)? 돌아(와|오고)/.test(k.says)) {
          expect(f2l, `${c.id} ${k.moves}`).toBe(true);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(30);
  });

  it("쥐는 기준 고리는 쥐는 법이 말한 옆면의 헤드라이트 코너 블럭 둘이나 윗줄 셋 조각이고, 실제로 그 옆면이 그렇다", () => {
    for (const c of PLLS) {
      const focus = PLL_TEXT[c.id]?.focus;
      const m = c.grip.match(
        /^(헤드라이트|윗줄 셋이 같은 색인 옆면)[을를] (앞|뒤|왼쪽|오른쪽)에 두고/,
      );
      if (!m) continue;
      const side = m[2] as Side;
      const want =
        m[1] === "헤드라이트" ? corners(SIDE_PIECES[side]) : SIDE_PIECES[side];
      expect([...(focus ?? [])].sort(), c.id).toEqual([...want].sort());
      const r = row(held(c), side);
      expect(r[0], c.id).toBe(r[2]);
    }
  });

  it("어느 쪽으로 쥐어도 되는 경우는 고리가 없고, 정말 윗면을 어떻게 돌려 둬도 공식이 위 층을 맞춘다", () => {
    for (const c of PLLS.filter(anyGrip)) {
      expect(PLL_TEXT[c.id]?.focus, c.id).toBeUndefined();
      for (const u of ["U", "U2", "U'"])
        expect(
          goalMet(n, play(c.alg, play(u, held(c))), "ll"),
          `${c.id} ${u}`,
        ).toBe(true);
    }
  });

  it("해 보기는 시연 모양에서 윗면을 한 번 돌려 둬서, 쥐는 법대로 U'로 되돌려야 풀린다", () => {
    for (const c of PLLS) {
      const [, t] = caseSteps(c.id) as [LessonStep, LessonStep];
      const start = play(trySetup(c));
      expect(goalMet(n, play(t.alg as string, start), "ll"), c.id).toBe(true);
      if (anyGrip(c)) continue;
      expect(t.alg?.startsWith("U' "), c.id).toBe(true);
      // 돌려 둔 채 공식만 치면 맞지 않는다(쥐는 법이 필요하다)
      expect(goalMet(n, play(demoAlg(c), start), "ll"), c.id).toBe(false);
    }
  });

  it("해 보기 글이 말한 자리에 정말 헤드라이트나 윗줄 셋이 와 있다", () => {
    for (const c of PLLS) {
      const [, t] = caseSteps(c.id) as [LessonStep, LessonStep];
      const m = t.body.match(
        /^(헤드라이트가|윗줄 셋이 같은 색인 옆면이) (앞|뒤|왼쪽|오른쪽)에 있어요/,
      );
      if (!m) continue;
      const r = row(play(trySetup(c)), m[2] as Side);
      expect(r[0], c.id).toBe(r[2]);
      if (m[1] !== "헤드라이트가") expect(r[1], c.id).toBe(r[0]);
    }
  });
});

describe("PLL 강: 공식 짜임 글", () => {
  const tok = (a: string) => a.split(" ");
  const flip = (t: string) =>
    t.endsWith("2") ? t : t.endsWith("'") ? t.slice(0, -1) : `${t}'`;
  const alg = (id: string) => LL_CASES.find((c) => c.id === id)?.alg as string;

  it("Ab퍼뮤는 Aa퍼뮤를 거꾸로 친 공식이다", () => {
    expect(alg("pll-ab")).toBe(
      tok(alg("pll-aa")).toReversed().map(flip).join(" "),
    );
  });

  it("Gc퍼뮤는 Ga퍼뮤의 수마다 '를 붙이고 뗀 공식이다", () => {
    expect(alg("pll-gc")).toBe(tok(alg("pll-ga")).map(flip).join(" "));
  });

  it("Gb퍼뮤는 Gd퍼뮤의 수마다 '를 붙이고 뗀 공식이고, G 강에서 Gd퍼뮤 바로 뒤에 온다", () => {
    expect(alg("pll-gb")).toBe(tok(alg("pll-gd")).map(flip).join(" "));
    expect(llGroup("pll-g")?.caseIds).toEqual([
      "pll-ga",
      "pll-gc",
      "pll-gd",
      "pll-gb",
    ]);
  });

  it("Ua·Ub 쥐는 법: 앞 엣지 블럭의 옆면 스티커가 오른쪽(Ua)·왼쪽(Ub) 옆면 헤드라이트 색이다", () => {
    expect(row(held(pllCase("pll-ua")), "앞")[1]).toBe(
      row(held(pllCase("pll-ua")), "오른쪽")[0],
    );
    expect(row(held(pllCase("pll-ub")), "앞")[1]).toBe(
      row(held(pllCase("pll-ub")), "왼쪽")[0],
    );
    expect(pllCase("pll-ua").grip).toContain("오른쪽 옆면 헤드라이트 색");
    expect(pllCase("pll-ub").grip).toContain("왼쪽 옆면 헤드라이트 색");
  });

  it("G퍼뮤 넷은 모두 헤드라이트를 왼쪽에 두고 쥔다", () => {
    for (const id of ["pll-ga", "pll-gb", "pll-gc", "pll-gd"])
      expect(pllCase(id).grip, id).toBe("헤드라이트를 왼쪽에 두고 쥐어요.");
  });

  it("덩어리 글이 말하는 흐트러진 짝(앞-오른쪽 등)이 엔진 상태와 같다", () => {
    let checked = 0;
    for (const c of PLLS) {
      let s = held(c);
      for (const k of pllChunks(c)) {
        s = play(k.moves, s);
        expect(pairClaimErrors(k.says, s), `${c.id} ${k.moves}`).toEqual([]);
        checked += pairClaims(k.says).length;
      }
    }
    expect(checked).toBeGreaterThan(20);
  });

  it("Aa퍼뮤는 2×2 처음 맞추기의 위 층 코너 바꾸기를 큐브를 x로 굴려 친 것과 같은 일을 한다", () => {
    expect(Array.from(play(alg("pll-aa")).perm)).toEqual(
      Array.from(play("R' F R' B2 R F' R' B2 R2").perm),
    );
  });

  it("「「강 이름」 강에서 배운 ○퍼뮤」는 정말 그 강에 있고 그 강은 앞에 온다(Na퍼뮤 안의 Jb퍼뮤)", () => {
    const lessonOf = (id: string) =>
      PLL_GROUP_LESSONS.findIndex((l) =>
        l.steps.some(
          (s) =>
            s.kind === "demo" &&
            s.alg === demoAlg(LL_CASES.find((c) => c.id === id) as LlCase),
        ),
      );
    let checked = 0;
    for (const c of PLLS) {
      const text = [PLL_TEXT[c.id]?.plan, ...(PLL_TEXT[c.id]?.says ?? [])].join(
        " ",
      );
      for (const m of text.matchAll(/「([^」]+)」 강에서 배운 (\w+)퍼뮤/g)) {
        const ref = `pll-${(m[2] as string).toLowerCase()}`;
        const at = lessonOf(ref);
        expect(PLL_GROUP_LESSONS[at]?.title, `${c.id} → ${ref}`).toBe(m[1]);
        expect(at, `${c.id} → ${ref}`).toBeLessThan(lessonOf(c.id));
        checked++;
      }
    }
    expect(checked).toBe(2);
  });
});

describe("헤드라이트를 왼쪽에 두고 가르기(LEFT_VIEW)", () => {
  /** 옆면 윗줄에서 나란히 같은 색인 두 스티커(셋이 다 같은 옆면은 빼고)의 자리 */
  const pairsAt = (s: PuzzleState): PairAt[] => {
    const out: PairAt[] = [];
    const add = (side: Side, a: PairAt, b: PairAt) => {
      const [x, y, z] = row(s, side);
      if (x === y && y === z) return;
      if (x === y) out.push(a);
      if (y === z) out.push(b);
    };
    add("앞", "앞면 왼쪽", "앞면 오른쪽");
    add("오른쪽", "오른쪽 면 앞쪽", "오른쪽 면 뒤쪽");
    add("뒤", "뒷면 오른쪽", "뒷면 왼쪽");
    return out;
  };

  it("헤드라이트가 한 면인 열두 경우 모두 있고, 보기에서 헤드라이트(또는 윗줄 셋)가 왼쪽에 있다", () => {
    const ones = PLLS.filter((c) => headlights(held(c)) === 1).map((c) => c.id);
    expect(Object.keys(LEFT_VIEW).sort()).toEqual(ones.sort());
    for (const id of ones) {
      const s = play(`${heldSetup(pllCase(id))} ${LEFT_VIEW[id]?.pre ?? ""}`);
      const r = row(s, "왼쪽");
      expect(r[0], id).toBe(r[2]);
    }
  });

  it("보기에서 나란히 같은 색인 두 스티커의 자리가 적어 둔 자리와 같고, 열둘이 모두 서로 갈린다", () => {
    const seen = new Set<string>();
    for (const [id, v] of Object.entries(LEFT_VIEW)) {
      const s = play(`${heldSetup(pllCase(id))} ${v.pre}`);
      expect(pairsAt(s).sort(), id).toEqual([...v.pairs].sort());
      seen.add(`${blocks(s)}:${[...v.pairs].sort().join(",")}`);
    }
    expect(seen.size).toBe(12);
  });

  it("윗줄 셋이 같은 셋(Ja·Jb·F)은 글이 말하는 앞면 윗줄만으로 서로 갈린다", () => {
    const front = (id: string) => {
      const v = LEFT_VIEW[id];
      for (const p of v?.say ?? []) expect(v?.pairs, id).toContain(p);
      return (v?.say ?? v?.pairs ?? [])
        .filter((p) => p.startsWith("앞면"))
        .join(",");
    };
    expect(new Set(["pll-ja", "pll-jb", "pll-f"].map(front)).size).toBe(3);
  });

  it("알아본 뒤 옮겨 쥐는 글의 윗면 돌리기는 보기에서 쥐는 자리로 되돌리는 수다", () => {
    for (const [id, v] of Object.entries(LEFT_VIEW)) {
      const turn = leftViewTurn(id);
      if (!v.pre) {
        expect(turn, id).toBe("");
        continue;
      }
      const m = turn.match(/퍼뮤는 (U2|U'|U)(?:로|으로) /);
      expect(m?.[1], id).toBeDefined();
      const back = play(`${heldSetup(pllCase(id))} ${v.pre} ${m?.[1] ?? ""}`);
      expect(Array.from(back.perm), id).toEqual(
        Array.from(held(pllCase(id)).perm),
      );
    }
  });
});

describe("PLL 21 한 번에 알아보기: 묶음을 좁히는 법", () => {
  const groupOf = (id: string) =>
    llGroupsOf("pll").find((g) => g.caseIds.includes(id))?.key;

  it("헤드라이트(윗줄 셋도 셈)는 네 면·한 면·없음뿐이고, 네 면은 엣지 블럭만 바꾸는 넷뿐이다", () => {
    for (const c of PLLS) {
      const h = headlights(held(c));
      expect([0, 1, 4], c.id).toContain(h);
      expect(h === 4, c.id).toBe(groupOf(c.id) === "pll-edges");
    }
  });

  it("헤드라이트가 없으면 E퍼뮤이거나 대각선 코너 블럭 둘 바꾸기이고, 나란히 같은 색 두 스티커가 없는 것은 E퍼뮤뿐이다", () => {
    for (const c of PLLS.filter((x) => headlights(held(x)) === 0)) {
      expect(c.id === "pll-e" || groupOf(c.id) === "pll-diagonal", c.id).toBe(
        true,
      );
      expect(pairs(held(c)) === 0, c.id).toBe(c.id === "pll-e");
    }
  });

  it("헤드라이트가 한 면이고 윗줄 셋이 같은 옆면이 있으면 Ja·Jb·F퍼뮤뿐이다", () => {
    const hit = PLLS.filter(
      (c) => headlights(held(c)) === 1 && blocks(held(c)) === 1,
    ).map((c) => c.id);
    expect(hit.sort()).toEqual(["pll-f", "pll-ja", "pll-jb"]);
  });

  it("대각선 코너 블럭 둘 바꾸기 가르기: 나란히 같은 색 두 스티커가 Na·Nb는 네 옆면, Y·V는 두 옆면이고, V만 그 둘이 한 코너 블럭을 사이에 둔다", () => {
    for (const id of ["pll-na", "pll-nb"])
      expect(pairs(held(pllCase(id))), id).toBe(4);
    for (const id of ["pll-y", "pll-v"])
      expect(pairs(held(pllCase(id))), id).toBe(2);
    // 쥔 모양에서 두 스티커를 품은 코너 블럭: 앞면 왼쪽 둘은 앞-왼쪽 코너, 왼쪽 면 앞쪽 둘도 앞-왼쪽 코너(V), Y는 앞-왼쪽과 뒤-오른쪽
    const sides = (id: string) => {
      const s = held(pllCase(id));
      return SIDES.filter((x) => {
        const [a, b, c] = row(s, x);
        return a === b || b === c;
      });
    };
    expect(sides("pll-y").sort()).toEqual(["앞", "오른쪽"].sort());
    expect(sides("pll-v").sort()).toEqual(["앞", "왼쪽"].sort());
    const quiz = PLL_GROUP_LESSONS[3]?.steps.at(-2);
    expect(quiz?.quiz?.choices[quiz.quiz.answer]).toBe("Y퍼뮤");
  });

  it("이름 맞히기 문제의 답은 그 쪽 큐브의 이름이다", () => {
    for (const s of PLL_RECOGNIZE.steps) {
      if (s.quiz?.question !== "이 큐브는 어느 것일까요?") continue;
      const c = PLLS.find(
        (x) => s.setup && "alg" in s.setup && s.setup.alg === heldSetup(x),
      ) as LlCase;
      expect(s.quiz.choices[s.quiz.answer]).toBe(permName(c.id));
    }
  });
});
