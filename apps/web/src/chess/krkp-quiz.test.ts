// 「룩 대 폰: 자르기와 경주 세기」 문제(krkp-quiz.ts): 정답이 자르기 정의·경주 셈과 같은지, 오답이 이름 붙은 틀린 생각·셈에서만
// 나오는지, 문제가 이름 붙인 개념 하나로만 갈리는지(고정 규칙 1절), 지름길(보기 차례·룩 이동 거리·겉모습, 경주는 정답 자리·순위)로
// 3분의 2 넘게 맞히지 못하는지, 해설이 말하는 사실이 판에서 맞는지.
import { rpCutOff, rpStart } from "@game/chess-ai";
import {
  applyMove,
  inCheck,
  legalMoves,
  parseFen,
  squareAt,
} from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { groupFaultsOf, type SlotGroup } from "@/tutorial/answer-slots";
import { guessMissesEnough } from "@/tutorial/option-shortcuts";

import {
  RP_CASES,
  RP_CUT_MISTAKES,
  RP_MISTAKES,
  type RpCase,
  type RpCutIdea,
  type RpMistake,
  rpChecks,
  rpCut,
  rpCutIdeas,
  rpCutPick,
  rpJudge,
  rpLate,
  rpLateBy,
  rpPromotionSquare,
} from "./krkp-cases";
import CHECKED from "./krkp-checked.json";
import {
  RP_CUT_SHORTCUTS_ONE_DROP,
  RP_CUT_SHORTCUTS_TWO_DROPS,
  rpCutProblem,
  rpCutShortcutHits,
} from "./krkp-cut-suite";
import { RP_DRILL_TEXTS, RP_SOURCE } from "./krkp-drills";
import {
  explainRp,
  RP_JUDGE_SET,
  rpCaseFen,
  rpCutAnswer,
  rpRaceAnswer,
  rpRaceText,
  rpRaceValues,
} from "./krkp-quiz";
import { readingAnswers } from "./reading";

const MISTAKES = Object.keys(RP_MISTAKES) as RpMistake[];
const CUT_MISTAKES = Object.keys(RP_CUT_MISTAKES) as Exclude<
  RpCutIdea,
  "cut"
>[];
const CUT = RP_CASES.filter((c) => c.concept === "cut");
const RACE = RP_CASES.filter((c) => c.concept === "race");
const exactOf = (id: string) =>
  (CHECKED as { cases: { id: string; exact: string }[] }).cases.find(
    (c) => c.id === id,
  )?.exact;
const quizOf = (c: RpCase) => RP_JUDGE_SET.quizzes.find((q) => q.id === c.id);

/** 자르기 문제마다 생각별로 고르는 칸(정답과 틀린 생각 넷, 그 문제에 없는 생각은 null) */
const PICKS: Record<string, Record<RpCutIdea, string | null>> = {
  "rp-judge-2": {
    cut: "d8",
    beside: "f8",
    behind: "b8",
    far: "a8",
    check: null,
  },
  "rp-judge-4": {
    cut: "f7",
    beside: "g7",
    behind: "d7",
    far: null,
    check: "h7",
  },
  "rp-judge-6": {
    cut: "d6",
    beside: "b6",
    behind: "f6",
    far: "g6",
    check: null,
  },
  "rp-judge-8": {
    cut: "f7",
    beside: "d7",
    behind: "g7",
    far: null,
    check: "a4",
  },
  "rp-judge-10": {
    cut: "d8",
    beside: "b8",
    behind: "f8",
    far: "g8",
    check: null,
  },
  "rp-judge-12": {
    cut: "d8",
    beside: "f8",
    behind: "c8",
    far: null,
    check: "g8",
  },
};

describe("정답", () => {
  it.each(CUT.map((c) => [c.id, c] as const))(
    "자르기 %s: 정답 칸은 자르기 정의에 맞는 칸 하나이고, 룩을 그 칸으로 옮긴 판은 정확한 표로 백이 이긴다",
    (id, c) => {
      const answer = rpCutAnswer(c);
      expect(answer).toBe(PICKS[id]?.cut);
      expect((c.choices ?? []).filter((sq) => rpCut({ ...c, r: sq }))).toEqual([
        answer,
      ]);
      expect(exactOf(id)).toBe("win");
    },
  );

  it.each(RACE.map((c) => [c.id, c] as const))(
    "경주 %s: 정답은 경주 셈이고, 해설이 말하는 이김·비김은 정확한 표와 같다",
    (id, c) => {
      expect(rpRaceAnswer(c)).toBe(rpRaceText(rpLate(c)));
      expect(c.result).toBeDefined();
      expect(exactOf(id)).toBe(c.result);
    },
  );

  it("화면 정답이 자르기 정의·경주 셈과 같다", () => {
    for (const q of RP_JUDGE_SET.quizzes) {
      const c = RP_CASES.find((x) => x.id === q.id) as RpCase;
      expect(readingAnswers(q), q.id).toEqual([
        c.concept === "race" ? rpRaceAnswer(c) : rpCutAnswer(c),
      ]);
    }
  });

  it("자르기 판정은 엔진의 자르기 판정(`rpCutOff`)과 문제 판·고를 칸·연습 판·그림 판 모두에서 같다", () => {
    const boards = [
      ...RP_CASES,
      ...CUT.flatMap((c) => (c.choices ?? []).map((r) => ({ ...c, r }))),
      ...[...RP_DRILL_TEXTS.map((d) => d.start), RP_SOURCE.draw.start].map(
        (s) => ({ wk: s[0], r: s[1], bk: s[2], p: s[3] }),
      ),
    ];
    for (const b of boards)
      expect(rpCut(b), `${b.r} ${b.bk} ${b.p}`).toBe(
        rpCutOff(rpStart(b.wk, b.r, b.bk, b.p).s),
      );
  });
});

describe("자르기 고를 칸", () => {
  it.each(CUT.map((c) => [c.id, c] as const))(
    "%s: 고를 칸 넷은 저마다 생각 하나에만 맞고, 자르기·흑 킹 바로 옆 세로줄·폰 뒤와 폰 반대쪽이나 체크만 하나다",
    (id, c) => {
      const ideas = (c.choices ?? []).map((sq) => rpCutIdeas(c, sq));
      for (const x of ideas) expect(x.length, `${ideas}`).toBe(1);
      const picks = PICKS[id] as Record<RpCutIdea, string | null>;
      const want = (Object.keys(picks) as RpCutIdea[]).filter(
        (k) => picks[k] !== null,
      );
      expect(ideas.map((x) => x[0]).sort()).toEqual(want.sort());
    },
  );

  it("「체크만」이 든 판 셋, 「폰 반대쪽」이 든 판 셋이다", () => {
    const has = (idea: RpCutIdea) =>
      CUT.filter((c) => rpCutPick(c, idea) !== null).length;
    expect([has("check"), has("far")]).toEqual([3, 3]);
  });

  it("룩 처음 자리는 흑 킹 쪽과 폰 쪽에, 흑 킹은 폰의 왼쪽과 오른쪽에 섞여 있다", () => {
    const fileOf = (s: string) => s.charCodeAt(0) - 97;
    const rookSide = CUT.map((c) =>
      Math.abs(fileOf(c.r) - fileOf(c.bk)) < Math.abs(fileOf(c.r) - fileOf(c.p))
        ? "흑 킹 쪽"
        : "폰 쪽",
    );
    const kingSide = CUT.map((c) =>
      fileOf(c.bk) < fileOf(c.p) ? "왼쪽" : "오른쪽",
    );
    expect(rookSide).toEqual([
      "흑 킹 쪽",
      "폰 쪽",
      "폰 쪽",
      "흑 킹 쪽",
      "폰 쪽",
      "폰 쪽",
    ]);
    expect(kingSide).toEqual([
      "오른쪽",
      "오른쪽",
      "왼쪽",
      "왼쪽",
      "왼쪽",
      "오른쪽",
    ]);
  });

  it("문제 판에서 흑 킹은 체크를 받지 않고, 룩은 처음에 자르지 않았다", () => {
    for (const c of CUT) {
      const pos = parseFen(rpCaseFen(c));
      expect(inCheck(pos.board, "b"), c.id).toBe(false);
      expect(rpCut(c), c.id).toBe(false);
    }
  });

  it("「체크만」 판정(`rpChecks`)은 엔진으로 룩을 그 칸에 둔 판의 체크와 고를 칸 모두에서 같다", () => {
    for (const c of CUT) {
      const pos = parseFen(rpCaseFen(c));
      for (const sq of c.choices ?? []) {
        const mv = legalMoves(pos).find(
          (m) => m.from === squareAt(c.r) && m.to === squareAt(sq),
        );
        if (!mv) throw new Error(`${c.id} ${sq}: 둘 수 없는 수`);
        expect(inCheck(applyMove(pos, mv).board, "b"), `${c.id} ${sq}`).toBe(
          rpChecks(c, sq),
        );
      }
    }
  });
});

describe("개념 짝", () => {
  it.each(RACE.map((c) => [c.id, c] as const))(
    "경주 %s: 틀린 셈 어느 것으로 세어도 틀리고, 자르기만 모르는 풀이(셈은 그대로)는 맞힌다",
    (_, c) => {
      const right = rpRaceAnswer(c);
      for (const m of MISTAKES)
        expect(rpRaceText(rpLateBy(c, m)), m).not.toBe(right);
      // 자르기를 몰라도 경주 셈은 바뀌지 않는다
      expect(rpRaceText(rpLateBy(c))).toBe(right);
    },
  );

  it.each(CUT.map((c) => [c.id, c] as const))(
    "자르기 %s: 틀린 생각마다 정해진 틀린 칸을 고르고(그 생각의 칸이 없으면 고르지 못함), 경주만 틀리게 세는 풀이 넷은 정답 칸을 고른다",
    (id, c) => {
      const picks = PICKS[id] as Record<RpCutIdea, string | null>;
      for (const idea of CUT_MISTAKES) {
        expect(rpCutPick(c, idea), idea).toBe(picks[idea]);
        expect(rpCutPick(c, idea), idea).not.toBe(rpCutAnswer(c));
      }
      for (const m of MISTAKES) expect(rpCutPick(c, m), m).toBe(picks.cut);
    },
  );

  it("개념마다 문제가 여섯이다", () => {
    expect([CUT.length, RACE.length]).toEqual([6, 6]);
  });
});

describe("지름길", () => {
  /** 경주 문제의 화면 정답 자리와 작은 차례 순위 */
  const raceGroup = (): SlotGroup => {
    const qs = RACE.map((c) => quizOf(c) ?? { options: [], answer: [] });
    return {
      name: "경주",
      slots: qs.map((q) => (q.options ?? []).indexOf(q.answer[0] as string)),
      counts: qs.map((q) => (q.options ?? []).length),
      shown: qs.map((q) => [...(q.options ?? [])]),
      ranks: RACE.map((c) =>
        rpRaceValues(c).findIndex((v) => v.value === rpLate(c)),
      ),
    };
  };

  it("「경주」 묶음: 정답 자리·차례·화면 보기·순위 지름길이 기준을 넘는다(공용 점검)", () => {
    expect(groupFaultsOf(raceGroup())).toEqual([]);
  });

  it("같은 보기 글을 늘 고르는 풀이는 경주 묶음의 3분의 2 넘게 맞히지 못한다", () => {
    const counts = new Map<string, number>();
    for (const c of RACE)
      counts.set(rpRaceAnswer(c), (counts.get(rpRaceAnswer(c)) ?? 0) + 1);
    for (const [text, n] of counts)
      expect(guessMissesEnough(n, RACE.length), `${text} ${n}`).toBe(true);
  });

  it("「자르기」 묶음: 보기 차례·룩 이동 거리·겉모습 지름길 어느 것도 3분의 2 넘게 맞히지 못한다(가장 많이 맞히는 것이 3.08)", () => {
    const hits = rpCutShortcutHits(CUT);
    const over = [...hits].filter(([, h]) => !guessMissesEnough(h, CUT.length));
    expect(over).toEqual([]);
    expect(Math.max(...hits.values()).toFixed(2)).toBe("3.08");
  });

  it("단원 전체: 판 칸 지름길은 경주 문제에서 보기를 아무거나 고른 셈으로 더해도 3분의 2 넘게 맞히지 못한다", () => {
    const race = RACE.reduce(
      (s, c) => s + 1 / (quizOf(c)?.options?.length ?? 1),
      0,
    );
    for (const [name, h] of rpCutShortcutHits(CUT))
      expect(guessMissesEnough(h + race, RP_CASES.length), name).toBe(true);
  });

  it("같은 칸 이름을 늘 고르는 풀이(없으면 아무거나)는 자르기 묶음의 3분의 2 넘게 맞히지 못한다", () => {
    const names = new Set(CUT.flatMap((c) => [...(c.choices ?? [])]));
    for (const sq of names) {
      const hits = CUT.reduce((s, c) => {
        const choices = c.choices ?? [];
        if (!choices.includes(sq)) return s + 1 / choices.length;
        return s + (rpCutAnswer(c) === sq ? 1 : 0);
      }, 0);
      expect(guessMissesEnough(hits, CUT.length), `${sq} ${hits}`).toBe(true);
    }
  });

  it("빼기를 섞은 지름길의 최대값은 docs/26에 적은 값(한 번 빼기 5, 두 번 빼기 6)이다", () => {
    const max = (table: typeof RP_CUT_SHORTCUTS_ONE_DROP) => {
      const sums = new Float64Array(table.names.length);
      for (const c of CUT) {
        const p = rpCutProblem(c);
        const v = table.chances(p.facts, p.answer);
        for (let i = 0; i < sums.length; i++)
          sums[i] = (sums[i] as number) + (v[i] as number);
      }
      return Math.max(...sums);
    };
    expect([
      max(RP_CUT_SHORTCUTS_ONE_DROP),
      max(RP_CUT_SHORTCUTS_TWO_DROPS),
    ]).toEqual([5, 6]);
  });
});

describe("설명 쪽 그림과 해설", () => {
  it("문제 판과 같은 그림이 없다", () => {
    const quizFens = new Set(RP_CASES.map(rpCaseFen));
    expect(RP_JUDGE_SET.pages.filter((p) => quizFens.has(p.fen))).toEqual([]);
  });

  it("설명 쪽 그림의 판정이 쪽이 말하는 결과와 같다(자르기 이김·경주 이김·비김)", () => {
    const of = (s: readonly [string, string, string, string]) => ({
      wk: s[0],
      r: s[1],
      bk: s[2],
      p: s[3],
    });
    const c = of(RP_DRILL_TEXTS[2]?.start as [string, string, string, string]);
    const r = of(RP_DRILL_TEXTS[0]?.start as [string, string, string, string]);
    const d = of(RP_SOURCE.draw.start);
    expect([rpCut(c), rpJudge(c)]).toEqual([true, "win"]);
    expect([rpCut(r), rpJudge(r), rpLate(r) < 0]).toEqual([false, "win", true]);
    expect([rpCut(d), rpJudge(d), rpLate(d)]).toEqual([false, "draw", 3]);
  });

  it("자르기 해설은 정답 칸과 빈 세로줄 수, 다른 칸마다 틀린 생각의 까닭을 말하고, 정답 수를 고른 기준으로 끝나며 오답의 승패는 말하지 않는다", () => {
    expect(explainRp(CUT[0] as RpCase)).toEqual([
      "룩을 d8로 옮기면 흑 킹(g4)과 폰(b3) 사이 d 세로줄에 서고, 흑 킹과 룩 사이에 빈 세로줄이 2줄 있어요. 흑 킹은 d 세로줄을 넘어 폰 곁으로 오지 못해요.",
      "a8은 폰 반대쪽이라 흑 킹과 폰 사이 세로줄이 아니에요.",
      "b8은 폰 뒤라 흑 킹과 폰 사이 세로줄이 아니에요.",
      "f8은 흑 킹 바로 옆 세로줄이라 흑 킹과 룩 사이에 빈 세로줄이 없어요.",
      "정답 칸은 그 수를 두면 표로 세어 백이 이기는 판이 되는 것만 골랐어요.",
    ]);
    for (const c of CUT) {
      const text = explainRp(c).join(" ");
      expect(text, c.id).not.toMatch(/비겨요|져요|이기지 못/);
      for (const sq of c.choices ?? []) expect(text, c.id).toContain(sq);
    }
  });

  it("경주 해설은 승급 칸·셈·표 결과로 끝난다", () => {
    for (const c of RACE) {
      const text = explainRp(c).join(" ");
      expect(text, c.id).toContain(rpPromotionSquare(c.p));
      expect(text, c.id).toContain(
        c.result === "win"
          ? "표로 세면 이 판은 백이 이겨요."
          : "표로 세면 이 판은 비겨요.",
      );
      const late = rpLate(c);
      if (late !== 0)
        expect(text, c.id).toContain(
          late < 0 ? `${-late}수 빨라요` : `${late}수 늦어요`,
        );
    }
  });
});
