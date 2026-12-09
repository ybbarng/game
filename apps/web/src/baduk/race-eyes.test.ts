// @vitest-environment node
/*
 * 수상전 「유가무가·큰 눈」(docs/25 7-1): 문제마다 가르치는 개념(유가무가 또는 큰 눈)이 정답을 가르는지 본다(고정 규칙 1절 개념 짝).
 * - 단원이 가르치는 세는 법(race-eyes.ts)으로 고른 첫 수는 정답 하나다. 그 개념만 뺀 셈으로는 정답이 나오지 않고, 같은 단원의 다른 개념만 뺀
 *   셈으로는 정답이 나온다. 틀린 풀이도 정답과 같은 셈 함수(`countKeyMoves`)를 거친다
 * - 해설·단원 글이 쓴 수(흑이 열쇠 자리에 둔 뒤, 백이 먼저 둔 뒤)로 정한 결과가 엔진 수상전 읽기와 같다
 * - 개념 없이 자리의 겉모습만 보는 지름길 풀이가 읽는 차례(판 위 줄부터)로 단원 문제의 3분의 1 넘게 틀린다
 * - 엔진 첫 수 읽기·패·벽·끝까지 두기·넓혀 읽기는 bench race-eyes.strength.ts가 기록(race-eyes-checked.json)으로 남기고,
 *   이 시험은 기록이 지금 판·지금 소스와 맞는지 보고 가장 가벼운 1번은 직접 다시 확인한다
 */
import {
  type Board,
  groupOf,
  pointName,
  type RaceProblem,
  raceWinner,
  tryPlace,
} from "@game/baduk-engine";
import { describe, expect, it } from "vitest";
import { BADUK_PUZZLE_SETS, type BadukPuzzle } from "./puzzles";
import {
  type CountRules,
  countKeyMoves,
  FULL_RULES,
  raceEyesFacts,
  raceLiberties,
} from "./race-eyes";
import { checkRaceEyes, raceEyesKey } from "./race-eyes-check-suite";
import CHECKED from "./race-eyes-checked.json";
import { eyesSourceCount, eyesSourceHash } from "./race-eyes-hash-suite";
import { PUZZLE_SIZE, puzzleState, raceProblem, solutionOf } from "./study";

type Race = Extract<BadukPuzzle, { kind: "race" }>;
type Eyes = Race & { eyes: NonNullable<Race["eyes"]> };

const set = BADUK_PUZZLE_SETS.find((s) => s.id === "race-eyes");
const eyes = (set?.puzzles ?? []).filter(
  (p): p is Eyes => p.kind === "race" && p.eyes !== undefined,
);
const name = (p: number) => pointName(p, PUZZLE_SIZE);
const rows = eyes.map((p) => [p.id, p.eyes.concept, p] as const);

/** 개념 하나만 뺀 세는 법(그 개념만 모르는 풀이) */
const without = (concept: "yugamuga" | "bigEye"): CountRules =>
  concept === "yugamuga"
    ? { ...FULL_RULES, yugamuga: false }
    : { ...FULL_RULES, bigEye: false };
const other = (concept: "yugamuga" | "bigEye") =>
  concept === "yugamuga" ? "bigEye" : "yugamuga";

const keyMoves = (p: Eyes, rules: CountRules) => {
  const { board } = puzzleState(p);
  return countKeyMoves(board, raceProblem(p), rules).map(name);
};

describe("유가무가·큰 눈: 묶음", () => {
  it("여덟 문제이고, 유가무가 넷은 눈 다툼 자리, 큰 눈 넷은 닫기 하나·막기 셋이다", () => {
    expect(eyes.map((p) => `${p.eyes.concept}:${p.eyes.key}`)).toEqual([
      "yugamuga:eyePoint",
      "yugamuga:eyePoint",
      "yugamuga:eyePoint",
      "yugamuga:eyePoint",
      "bigEye:close",
      "bigEye:deny",
      "bigEye:deny",
      "bigEye:deny",
    ]);
  });

  it.each(rows)(
    "%s(%s): 단원의 세는 법으로 고른 첫 수는 정답 하나다",
    (_id, _concept, p) => {
      expect(keyMoves(p, FULL_RULES)).toEqual([p.solution]);
    },
  );

  it.each(rows)(
    "%s(%s): 그 개념만 모르는 풀이로는 정답이 나오지 않는다",
    (_id, concept, p) => {
      expect(keyMoves(p, without(concept))).not.toEqual([p.solution]);
    },
  );

  it.each(rows)(
    "%s(%s): 같은 단원의 다른 개념만 모르는 풀이로는 정답이 나온다",
    (_id, concept, p) => {
      expect(keyMoves(p, without(other(concept)))).toEqual([p.solution]);
    },
  );

  it("개념만 모르는 풀이는 정답 셈과 같은 함수로 세고, 판마다 실제로 다른 수를 센다(고정 답이 아니다)", () => {
    for (const p of eyes) {
      const { board } = puzzleState(p);
      const f = raceEyesFacts(
        board,
        raceProblem(p),
        solutionOf(p),
        p.eyes.concept,
      );
      const sum = (t: { black: number; white: number }) => t.black + t.white;
      // 개념을 빼면 흑이 열쇠 자리에 둔 판이나 백이 먼저 둔 판의 수가 달라진다
      expect(
        sum(f.naive.after) !== sum(f.after) ||
          sum(f.naive.swap) !== sum(f.swap),
      ).toBe(true);
    }
  });
});

describe("유가무가·큰 눈: 해설·단원 글의 수는 엔진 읽기와 같은 결과를 낸다", () => {
  it.each(rows)(
    "%s: 흑이 열쇠 자리에 둔 뒤(백 차례) 백 수가 흑 수보다 적고, 백이 먼저 둔 뒤(흑 차례) 흑 수가 백 수보다 적다",
    (_id, _concept, p) => {
      const { board } = puzzleState(p);
      const f = raceEyesFacts(
        board,
        raceProblem(p),
        solutionOf(p),
        p.eyes.concept,
      );
      expect(f.after.white).toBeLessThan(f.after.black);
      expect(f.swap.black).toBeLessThan(f.swap.white);
    },
  );

  it.each(rows.filter(([, , p]) => !["race-eyes-7"].includes(p.id)))(
    "%s: 그 두 판을 엔진으로 끝까지 읽어도 같다(흑이 둔 뒤 흑 승, 백이 먼저 둔 뒤 백 승)",
    (_id, _concept, p) => {
      const { board } = puzzleState(p);
      const prob = raceProblem(p);
      const depth = 2 * prob.area.length + 2;
      const mine = tryPlace(board, solutionOf(p), 1);
      const theirs = tryPlace(board, solutionOf(p), 2);
      if (!mine.ok || !theirs.ok) throw new Error("열쇠 자리에 둘 수 없다");
      expect(raceWinner(mine.board, prob, 2, depth - 1)).toBe(1);
      expect(raceWinner(theirs.board, prob, 1, depth - 1)).toBe(2);
    },
  );

  it("각 개념의 첫 문제가 보이는 「개념을 모르고 센 수」는 흑이 둔 뒤에도 백이 이기는 것처럼 보인다", () => {
    for (const concept of ["yugamuga", "bigEye"] as const) {
      const p = eyes.find((q) => q.eyes.concept === concept) as Eyes;
      const { board } = puzzleState(p);
      const f = raceEyesFacts(board, raceProblem(p), solutionOf(p), concept);
      expect(f.naive.after.white).toBeGreaterThanOrEqual(f.naive.after.black);
    }
  });
});

/** 지름길 풀이: 판 위 줄부터 읽는 차례로 조건에 맞는 첫 자리를 고른다. 맞는 자리가 없으면 정한 자리의 맨 앞 */
interface Shortcut {
  name: string;
  pick: (board: Board, prob: RaceProblem) => number;
}

const inOrder = (prob: RaceProblem) => [...prob.area].sort((a, b) => a - b);
const firstOf = (prob: RaceProblem, ok: (m: number) => boolean) =>
  inOrder(prob).find(ok) ?? (inOrder(prob)[0] as number);

const SHORTCUTS: Shortcut[] = [
  {
    name: "백 바깥 공배를 메운다",
    pick: (b, prob) => {
      const l = raceLiberties(b, prob);
      return firstOf(prob, (m) => !!l?.white.outside.includes(m));
    },
  },
  {
    name: "공동 공배를 메운다",
    pick: (b, prob) => {
      const l = raceLiberties(b, prob);
      return firstOf(prob, (m) => !!l?.shared.includes(m));
    },
  },
  {
    name: "흑 바깥 공배에 둔다",
    pick: (b, prob) => {
      const l = raceLiberties(b, prob);
      return firstOf(prob, (m) => !!l?.black.outside.includes(m));
    },
  },
  {
    name: "두면 흑 눈이 생기는 자리",
    pick: (b, prob) =>
      firstOf(prob, (m) => {
        const t = tryPlace(b, m, 1);
        const l = t.ok ? raceLiberties(t.board, prob) : null;
        return !!l && l.black.eye.length > 0;
      }),
  },
  {
    name: "흑 공배가 가장 많아지는 자리",
    pick: (b, prob) => {
      let best = inOrder(prob)[0] as number;
      let most = -1;
      for (const m of inOrder(prob)) {
        const t = tryPlace(b, m, 1);
        if (!t.ok) continue;
        const n = groupOf(t.board, prob.black).liberties.length;
        if (n > most) {
          most = n;
          best = m;
        }
      }
      return best;
    },
  },
  {
    name: "백 공배가 가장 적어지는 자리",
    pick: (b, prob) => {
      let best = inOrder(prob)[0] as number;
      let least = Number.POSITIVE_INFINITY;
      for (const m of inOrder(prob)) {
        const t = tryPlace(b, m, 1);
        if (!t.ok) continue;
        const n = groupOf(t.board, prob.white).liberties.length;
        if (n < least) {
          least = n;
          best = m;
        }
      }
      return best;
    },
  },
];

describe("유가무가·큰 눈: 지름길 풀이", () => {
  it.each(SHORTCUTS.map((s) => [s.name, s] as const))(
    "「%s」는 단원 문제의 3분의 1 넘게 틀린다",
    (_name, s) => {
      const hits = eyes.filter((p) => {
        const { board } = puzzleState(p);
        return s.pick(board, raceProblem(p)) === solutionOf(p);
      });
      expect(eyes.length - hits.length).toBeGreaterThan(eyes.length / 3);
    },
  );

  it("지름길 풀이는 읽는 차례로 고른다: 「공동 공배를 메운다」는 1번에서 위 줄 귀의 공동 공배를 고른다", () => {
    const p = eyes[0] as Eyes;
    const { board } = puzzleState(p);
    const s = SHORTCUTS.find((x) => x.name === "공동 공배를 메운다");
    expect(s && name(s.pick(board, raceProblem(p)))).toBe("A9");
  });
});

describe("유가무가·큰 눈: 엔진 확인 기록(race-eyes.strength.ts)", () => {
  it("기록이 지금 소스·지금 판 모두로 만든 것이고, 모두 걸림이 없다", () => {
    expect(eyesSourceCount()).toBe(8);
    expect(
      CHECKED.source,
      "결과를 정하는 소스가 바뀌었어요. `UPDATE=1 pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/baduk/race-eyes.strength.ts`로 기록을 다시 만들어요",
    ).toBe(eyesSourceHash());
    expect(CHECKED.puzzles.map((r) => r.key)).toEqual(eyes.map(raceEyesKey));
    for (const r of CHECKED.puzzles) expect(r.problems).toEqual([]);
  });

  it("가장 가벼운 1번은 직접 다시 확인해 기록과 같다", () => {
    const p = eyes[0] as Eyes;
    expect(checkRaceEyes(p)).toEqual(
      CHECKED.puzzles.find((r) => r.key === raceEyesKey(p)),
    );
  });
});
