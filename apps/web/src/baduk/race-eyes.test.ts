// @vitest-environment node
/*
 * 수상전 「유가무가·큰 눈」 판단 문제(docs/25 7-1): 흑이 먼저 둘 때 □ 흑 무리 수, △ 백 무리 수, 누가 먼저 따내나.
 * - 개념 짝(고정 규칙 1절): 그 문제의 개념만 모르는 셈은 판단과 수 가운데 적어도 하나를 틀리고, 같은 단원의 다른 개념만 모르는 셈은
 *   모두 맞힌다. 틀린 셈도 정답과 같은 셈 함수(`judgeByCount`)를 거치고, 그 셈이 내는 틀린 수는 보기에 들어 있다
 * - 지름길: 개념 묶음마다 어느 지름길도 3분의 2 이상 맞히지 못한다(늘 흑, 늘 백, 눈 있는 쪽이 이긴다, 공배가 많은 쪽이 이긴다,
 *   수 보기 가운데 가장 큰 것·가장 작은 것, 공배 칸을 그대로 센 값)
 * - 엔진: 판단이 엔진 수상전 읽기와 같고, 패·벽·끝까지 두기·넓혀 읽기에 걸림이 없다는 것은 bench race-eyes.strength.ts가 기록
 *   (race-eyes-checked.json·race-eyes-play.json)으로 남긴다. 이 시험은 기록이 지금 판·지금 소스와 맞는지 보고, 가벼운 판은 직접 다시 확인한다
 */
import { pointAt } from "@game/baduk-engine";
import { describe, expect, it } from "vitest";

import { groupFaultsOf } from "@/tutorial/answer-slots";
import { neighborGuessFaults } from "@/tutorial/neighbor-answers-suite";

import { BADUK_PUZZLE_SETS, type BadukPuzzle } from "./puzzles";
import { FULL_RULES, judgeByCount, rawLiberties } from "./race-eyes";
import { buildPlay, checkRaceEyes, raceEyesKey } from "./race-eyes-check-suite";
import CHECKED from "./race-eyes-checked.json";
import { eyesSourceCount, eyesSourceHash } from "./race-eyes-hash-suite";
import PLAY from "./race-eyes-play.json";
import {
  countOptions,
  eyesQuestions,
  rulesWithout,
  WINNER_OPTIONS,
} from "./race-eyes-quiz";
import {
  judgeEyesMove,
  judgeRaceApply,
  PUZZLE_SIZE,
  puzzleState,
  raceProblem,
} from "./study";

type Race = Extract<BadukPuzzle, { kind: "race" }>;
type Eyes = Race & { eyes: NonNullable<Race["eyes"]> };

const set = BADUK_PUZZLE_SETS.find((s) => s.id === "race-eyes");
const list = set?.puzzles ?? [];
const eyes = list.filter(
  (p): p is Eyes => p.kind === "race" && p.eyes !== undefined,
);
const rows = eyes.map((p) => [p.id, p.eyes.concept, p] as const);
const judge = (p: Eyes, rules = FULL_RULES) =>
  judgeByCount(puzzleState(p).board, raceProblem(p), rules);
const otherConcept = (c: Eyes["eyes"]["concept"]) =>
  c === "yugamuga" ? "bigEye" : "yugamuga";

describe("유가무가·큰 눈: 묶음", () => {
  it("여덟 문제이고, 개념마다 넷씩, 개념마다 흑이 따내는 판 둘·백이 따내는 판 둘이다", () => {
    expect(
      eyes.map(
        (p) => `${p.eyes.concept}:${judge(p).winner === 1 ? "흑" : "백"}`,
      ),
    ).toEqual([
      "yugamuga:흑",
      "yugamuga:백",
      "bigEye:흑",
      "yugamuga:흑",
      "bigEye:흑",
      "yugamuga:백",
      "bigEye:백",
      "bigEye:백",
    ]);
    expect(eyes.map((p) => p.id.replace("race-eyes-", "")).sort()).toEqual([
      ..."12345678",
    ]);
  });

  it.each(rows)(
    "%s(%s): 물음 셋의 정답은 단원의 세는 법으로 센 흑 수·백 수·누가 따내나다",
    (_id, _c, p) => {
      const right = judge(p);
      const [black, white, winner] = eyesQuestions(p, list);
      expect(black?.options[black.answer]).toBe(`${right.black}수`);
      expect(white?.options[white.answer]).toBe(`${right.white}수`);
      expect(winner?.options[winner.answer]).toBe(
        WINNER_OPTIONS[right.winner === 1 ? 0 : 1],
      );
    },
  );
});

describe("유가무가·큰 눈: 개념 짝", () => {
  it.each(rows)(
    "%s(%s): 그 개념만 모르는 셈은 판단과 수 가운데 적어도 하나를 틀린다",
    (_id, concept, p) => {
      const right = judge(p);
      const naive = judge(p, rulesWithout(concept));
      expect([
        naive.winner === right.winner,
        naive.black === right.black,
        naive.white === right.white,
      ]).toContain(false);
    },
  );

  it.each(rows)(
    "%s(%s): 같은 단원의 다른 개념만 모르는 셈은 판단과 수를 모두 맞힌다",
    (_id, concept, p) => {
      const right = judge(p);
      const other = judge(p, rulesWithout(otherConcept(concept)));
      expect([other.winner, other.black, other.white]).toEqual([
        right.winner,
        right.black,
        right.white,
      ]);
    },
  );

  it.each(rows)(
    "%s(%s): 그 개념만 모르는 셈이 내는 틀린 수는 수 보기에 들어 있다(모르는 사람이 고를 보기가 있다)",
    (_id, concept, p) => {
      const naive = judge(p, rulesWithout(concept));
      const [black, white] = eyesQuestions(p, list);
      expect(black?.options).toContain(`${naive.black}수`);
      expect(white?.options).toContain(`${naive.white}수`);
    },
  );
});

/** 지름길 풀이: 물음마다 겉모습만 보고 고르는 보기 차례(없으면 null) */
interface Shortcut {
  name: string;
  /** 누가 따내나 물음에 고르는 보기(0 흑, 1 백) */
  winner?: (p: Eyes) => number;
  /** 수 물음에 고르는 값 */
  count?: (p: Eyes, side: "black" | "white", values: number[]) => number;
}

const values = (options: readonly string[]) =>
  options.map((o) => Number(o.replace("수", "")));

const SHORTCUTS: Shortcut[] = [
  { name: "늘 흑", winner: () => 0 },
  { name: "늘 백", winner: () => 1 },
  {
    name: "눈 있는 쪽이 이긴다",
    winner: (p) => (judge(p).libs.black.eye.length > 0 ? 0 : 1),
  },
  {
    name: "공배가 많은 쪽이 이긴다(같으면 차례인 흑)",
    winner: (p) => {
      const raw = rawLiberties(puzzleState(p).board, raceProblem(p));
      return raw.black >= raw.white ? 0 : 1;
    },
  },
  { name: "수 보기 가운데 가장 큰 것", count: (_p, _s, v) => Math.max(...v) },
  { name: "수 보기 가운데 가장 작은 것", count: (_p, _s, v) => Math.min(...v) },
  {
    name: "공배 칸을 그대로 센 값",
    count: (p, side) =>
      rawLiberties(puzzleState(p).board, raceProblem(p))[side],
  },
];

describe("유가무가·큰 눈: 지름길 풀이", () => {
  const groups = ["yugamuga", "bigEye"] as const;
  const cases = SHORTCUTS.flatMap((s) =>
    groups.map((g) => [s.name, g, s] as const),
  );
  it.each(cases)(
    "「%s」는 %s 묶음 물음의 3분의 2 이상을 맞히지 못한다",
    (_name, group, s) => {
      let hits = 0;
      let total = 0;
      for (const p of eyes.filter((q) => q.eyes.concept === group)) {
        const [black, white, winner] = eyesQuestions(p, list);
        if (s.winner && winner) {
          total++;
          // 지름길이 고른 쪽(0 흑, 1 백)을 보기 글로 견준다(화면 보기 차례는 공용 셈이 섞는다)
          if (WINNER_OPTIONS[s.winner(p)] === winner.options[winner.answer])
            hits++;
        }
        if (s.count)
          for (const [side, q] of [
            ["black", black],
            ["white", white],
          ] as const) {
            if (!q) continue;
            total++;
            const v = values(q.options);
            if (s.count(p, side, v) === v[q.answer]) hits++;
          }
      }
      expect(total).toBeGreaterThan(0);
      expect(hits * 3).toBeLessThan(total * 2);
    },
  );

  it("물음 전체(문제마다 흑 수·백 수·누가 따내나)에서 누가 따내나의 정답 자리는 고르고, 차례 지름길·화면 보기 지름길·수 물음의 순위 지름길에 걸리지 않는다(공용 groupFaultsOf)", () => {
    const asked = eyes
      .filter((p) => list.includes(p))
      .flatMap((p) => eyesQuestions(p, list));
    expect(asked.length).toBe(eyes.length * 3);
    expect(
      groupFaultsOf({
        name: "유가무가·큰 눈 물음",
        slots: asked.map((q) => q.answer),
        counts: asked.map((q) => q.options.length),
        shown: asked.map((q) => q.options),
        ranks: asked.map((q) => (q.ordered ? q.answer : null)),
      }),
    ).toEqual([]);
  });

  it.each(["black", "white", "winner"] as const)(
    "%s 물음: 앞 문제의 같은 물음 정답만 보고 찍는 풀이가 3분의 2를 넘게 맞히지 못한다",
    (kind) => {
      const asked = eyes
        .flatMap((p) => eyesQuestions(p, list))
        .filter((q) => q.kind === kind);
      expect(asked.length).toBe(eyes.length);
      expect(neighborGuessFaults(asked)).toEqual([]);
    },
  );

  // 이름 붙은 예외: 흑이 따내는 판은 흑 수와 백 수가 같아, 바로 앞 흑 수 답을 백 수에 다시 고르면 여섯 번 가운데 네 번 맞는다.
  // 같은 문제 안의 물음이라 문제 차례를 바꿔도 그대로이고, 판을 바꿔야 없어진다(docs/map.json 「바둑 수 배우기」)
  it("물음을 나오는 차례로 이으면 앞 답을 다시 고르는 찍기가 4/6으로 기준에 걸리는 예외다", () => {
    expect(
      neighborGuessFaults(eyes.flatMap((p) => eyesQuestions(p, list))),
    ).toEqual([
      "앞 정답 글을 다시 고른다 4.00/6",
      "두 보기: 앞과 같은 쪽 4.00/6",
    ]);
  });

  it("수 보기는 정답과 이름 붙은 틀린 셈 값(그 개념만 모르는 셈·공배 칸 그대로)만 작은 것부터 둔다(둘레 값을 지어 채우지 않는다)", () => {
    expect(countOptions(3, [4, 6])).toEqual({ values: [3, 4, 6], answer: 0 });
    // 두 틀린 셈이 같으면 보기가 둘로 줄어든다
    expect(countOptions(3, [4, 4])).toEqual({ values: [3, 4], answer: 0 });
    expect(countOptions(3, [1, -1])).toEqual({ values: [1, 3], answer: 1 });
    // 틀린 셈이 모두 정답과 같을 때만 흔한 실수 하나(공배 하나를 빼먹음 −1, 두 번 셈 +1)를 쓴다
    expect(countOptions(3, [3, 3], -1)).toEqual({ values: [2, 3], answer: 1 });
    expect(countOptions(3, [3, 3], 1)).toEqual({ values: [3, 4], answer: 0 });
    expect(countOptions(0, [0, 0], -1)).toEqual({ values: [0, 1], answer: 0 });
    // 정답이 두 틀린 셈 사이에 끼면 그 개념만 모르는 셈(앞 것)만 둔다
    expect(countOptions(3, [2, 5])).toEqual({ values: [2, 3], answer: 1 });
  });

  it("묶음의 수 물음은 틀린 셈이 정답과 달라 보기가 둘 이상이다", () => {
    for (const p of eyes.filter((x) => list.includes(x))) {
      const [black, white] = eyesQuestions(p, list);
      for (const q of [black, white])
        expect(q?.options.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("물음 전체에서 수 물음은 작은 것부터, 누가 따내나는 흑·백 두 보기를 모두 보인다", () => {
    for (const p of eyes.filter((x) => list.includes(x))) {
      const [black, white, winner] = eyesQuestions(p, list);
      for (const q of [black, white]) {
        const ns = (q?.options ?? []).map((o) => Number(o.replace("수", "")));
        expect(ns).toEqual([...ns].sort((a, b) => a - b));
        expect(q?.ordered).toBe(true);
      }
      expect([...(winner?.options ?? [])].sort()).toEqual(
        [...WINNER_OPTIONS].sort(),
      );
    }
  });
});

describe("유가무가·큰 눈: 엔진 확인 기록(race-eyes.strength.ts)", () => {
  const numbered = (n: number) =>
    eyes.find((p) => p.id === `race-eyes-${n}`) as Eyes;
  const recorded = (p: Eyes) =>
    CHECKED.puzzles.find((r) => r.key === raceEyesKey(p));

  it("기록 둘이 지금 소스·지금 판 모두로 만든 것이고, 모두 걸림이 없다", () => {
    expect(eyesSourceCount()).toBe(10);
    const hint =
      "결과를 정하는 소스가 바뀌었어요. `UPDATE=1 pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false src/baduk/race-eyes.strength.ts`로 기록을 다시 만들어요";
    expect(CHECKED.source, hint).toBe(eyesSourceHash());
    expect(PLAY.source, hint).toBe(eyesSourceHash());
    // 기록은 문제 번호 차례, 화면은 보이는 차례라 모아 견준다
    expect(CHECKED.puzzles.map((r) => r.key).sort()).toEqual(
      eyes.map(raceEyesKey).sort(),
    );
    for (const r of CHECKED.puzzles) expect(r.problems).toEqual([]);
  });

  it.each(rows)(
    "%s(%s): 단원의 셈으로 한 판단이 엔진 수상전 읽기 결과(기록)와 같고, 흑이 따내는 판만 끝까지 두기 길이 있다",
    (_id, _c, p) => {
      const winner = judge(p).winner;
      expect(recorded(p)?.winner).toBe(winner);
      expect(Object.keys(PLAY.puzzles).includes(p.id)).toBe(winner === 1);
    },
  );

  it.each(rows.filter(([, , p]) => judge(p).winner === 1))(
    "%s(%s): 흑이 따내는 판의 정답 첫 수(힌트·정답 보기가 두는 수)는 길 표에서 이기는 수다",
    (_id, _c, p) => {
      const first = judgeEyesMove(
        p,
        puzzleState(p),
        pointAt(p.solution, PUZZLE_SIZE),
        0,
      );
      expect(first.verdict).not.toBe("wrong");
    },
  );

  it("가벼운 2·4번은 직접 다시 확인해 기록과 같다", () => {
    for (const p of [numbered(2), numbered(4)]) {
      const { check, play } = checkRaceEyes(p);
      expect(check).toEqual(recorded(p));
      expect(play).toBeNull();
    }
  });

  it("3번의 끝까지 두기 길은 직접 다시 만들어도 기록과 같고, 화면 판정은 그 길에서 읽은 판정과 같다", () => {
    const p = numbered(3);
    const built = buildPlay(p);
    expect(built.problems).toEqual([]);
    expect(built.play).toEqual((PLAY.puzzles as Record<string, unknown>)[p.id]);
    const state = puzzleState(p);
    for (const m of raceProblem(p).area) {
      if (state.board[m] !== 0) continue;
      expect(judgeEyesMove(p, state, m, 0)).toEqual(
        judgeRaceApply(p, state, m, 0),
      );
    }
  });
});
