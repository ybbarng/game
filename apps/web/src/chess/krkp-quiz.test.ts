// 「룩 대 폰: 자르기와 경주 세기」 문제(krkp-quiz.ts): 정답이 정확한 표·경주 셈과 같은지, 오답이 이름 붙은 틀린 셈에서만
// 나오는지, 문제가 이름 붙인 개념 하나로만 갈리는지(고정 규칙 1절), 지름길(정답 자리·순위·가로줄·거리 문턱)로 3분의 2 넘게
// 맞히지 못하는지, 해설이 말하는 사실이 판에서 맞는지.
import { rpCutOff, rpStart } from "@game/chess-ai";
import { describe, expect, it } from "vitest";

import { groupFaultsOf, type SlotGroup } from "@/tutorial/answer-slots";
import { guessMissesEnough } from "@/tutorial/option-shortcuts";

import {
  RP_CASES,
  RP_MISTAKES,
  type RpCase,
  type RpMistake,
  rpBehind,
  rpCut,
  rpKingSteps,
  rpLate,
  rpLateBy,
  rpPromotionSquare,
} from "./krkp-cases";
import CHECKED from "./krkp-checked.json";
import { RP_DRILL_TEXTS, RP_SOURCE } from "./krkp-drills";
import {
  explainRp,
  RP_DRAW,
  RP_JUDGE_SET,
  RP_WIN,
  rpCaseFen,
  rpJudge,
  rpRaceAnswer,
  rpRaceText,
  rpRaceValues,
} from "./krkp-quiz";
import { readingAnswers } from "./reading";

const MISTAKES = Object.keys(RP_MISTAKES) as RpMistake[];
const CUT = RP_CASES.filter((c) => c.concept === "cut");
const RACE = RP_CASES.filter((c) => c.concept === "race");
const exactOf = (id: string) =>
  (CHECKED as { cases: { id: string; exact: string }[] }).cases.find(
    (c) => c.id === id,
  )?.exact;
const quizOf = (c: RpCase) => RP_JUDGE_SET.quizzes.find((q) => q.id === c.id);

describe("정답", () => {
  it.each(CUT.map((c) => [c.id, c] as const))(
    "자르기 %s: 단원 판정이 정확한 표의 결과와 같다(흑이 이기는 판은 없다)",
    (id, c) => {
      expect(rpJudge(c)).not.toBe("unsure");
      expect(exactOf(id)).toBe(rpJudge(c));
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

  it("화면 정답(보기 글)이 판정·셈과 같다", () => {
    for (const q of RP_JUDGE_SET.quizzes) {
      const c = RP_CASES.find((x) => x.id === q.id) as RpCase;
      expect(readingAnswers(q), q.id).toEqual([
        c.concept === "race"
          ? rpRaceAnswer(c)
          : rpJudge(c) === "win"
            ? RP_WIN
            : RP_DRAW,
      ]);
    }
  });

  it("자르기 판정은 엔진의 자르기 판정(`rpCutOff`)과 문제 판·연습 판·그림 판 모두에서 같다", () => {
    const boards = [
      ...RP_CASES,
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

describe("경주 보기", () => {
  it.each(RACE.map((c) => [c.id, c] as const))(
    "%s: 틀린 셈 넷의 값이 모두 정답과 다르고, 보기는 정답과 틀린 셈의 값뿐이며 오답마다 셈 이름이 붙는다",
    (_, c) => {
      const right = rpLate(c);
      for (const m of MISTAKES) expect(rpLateBy(c, m), m).not.toBe(right);
      const values = rpRaceValues(c);
      for (const v of values)
        if (v.value === right) expect(v.mistakes).toEqual([]);
        else expect(v.mistakes.length, `${v.value}`).toBeGreaterThan(0);
      expect(new Set(quizOf(c)?.options)).toEqual(
        new Set(values.map((v) => rpRaceText(v.value))),
      );
    },
  );

  it("경주 보기는 늦는 수 차례(작은 차례나 거꾸로)로 보인다", () => {
    for (const c of RACE) {
      const shown = quizOf(c)?.options ?? [];
      const asc = rpRaceValues(c).map((v) => rpRaceText(v.value));
      expect([asc, [...asc].reverse()], c.id).toContainEqual(shown);
    }
  });

  it("같은 보기 글을 늘 고르는 풀이는 경주 묶음의 3분의 2 넘게 맞히지 못한다", () => {
    const counts = new Map<string, number>();
    for (const c of RACE)
      counts.set(rpRaceAnswer(c), (counts.get(rpRaceAnswer(c)) ?? 0) + 1);
    for (const [text, n] of counts)
      expect(guessMissesEnough(n, RACE.length), `${text} ${n}`).toBe(true);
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
    "자르기 %s: 자르기만 모르는 풀이는 틀리고, 경주를 틀린 셈으로 세는 풀이 넷은 모두 맞힌다",
    (_, c) => {
      const right = rpJudge(c);
      expect(rpJudge(c, "cut")).not.toBe(right);
      for (const m of MISTAKES) expect(rpJudge(c, m), m).toBe(right);
    },
  );

  it("개념마다 문제가 여섯이고, 자르기는 이김 셋·비김 셋이다", () => {
    expect([CUT.length, RACE.length]).toEqual([6, 6]);
    expect(
      ["win", "draw"].map((r) => CUT.filter((c) => rpJudge(c) === r).length),
    ).toEqual([3, 3]);
  });

  it("자르기 비김 문제는 룩이 폰 뒤에 있고 흑 킹이 폰 곁이다(자르기를 모르는 풀이가 이김으로 볼 판)", () => {
    for (const c of CUT.filter((x) => rpJudge(x) === "draw")) {
      expect(rpBehind(c), c.id).toBe(true);
      expect(rpKingSteps(c.bk, c.p), c.id).toBe(1);
    }
  });
});

describe("지름길", () => {
  /** 화면 정답 자리와, 차례 있는 보기면 작은 차례 순위 */
  const group = (name: string, cases: readonly RpCase[]): SlotGroup => {
    const qs = cases.map((c) => quizOf(c) ?? { options: [], answer: [] });
    return {
      name,
      slots: qs.map((q) => (q.options ?? []).indexOf(q.answer[0] as string)),
      counts: qs.map((q) => (q.options ?? []).length),
      shown: qs.map((q) => [...(q.options ?? [])]),
      ranks: cases.map((c) =>
        c.concept === "race"
          ? rpRaceValues(c).findIndex((v) => v.value === rpLate(c))
          : null,
      ),
    };
  };

  it.each([
    ["전체", RP_CASES],
    ["자르기", CUT],
    ["경주", RACE],
  ] as const)(
    "「%s」 묶음: 정답 자리·차례·화면 보기·순위 지름길이 기준을 넘는다(공용 점검)",
    (name, cases) => {
      expect(groupFaultsOf(group(name, cases))).toEqual([]);
    },
  );

  // 이기나 비기나 물음은 자르기 묶음뿐이라 「전체」의 이김·비김 지름길도 이 여섯을 센다
  it("자르기 묶음에서 이김만·비김만 고르는 풀이는 3분의 2 넘게 맞히지 못한다", () => {
    for (const pick of ["win", "draw"] as const) {
      const hits = CUT.filter((c) => rpJudge(c) === pick).length;
      expect(guessMissesEnough(hits, CUT.length), pick).toBe(true);
    }
  });

  it("자르기 묶음에서 내 킹과 폰의 거리 문턱(그 안이면 이김)은 어느 문턱으로도 3분의 2 넘게 맞히지 못한다", () => {
    for (let t = 0; t <= 7; t++) {
      const hits = CUT.filter(
        (c) => (rpKingSteps(c.wk, c.p) <= t ? "win" : "draw") === rpJudge(c),
      ).length;
      expect(guessMissesEnough(hits, CUT.length), `${t}: ${hits}`).toBe(true);
    }
  });

  it("자르기 묶음에서 폰 가로줄 문턱(폰이 그 줄 이상이면 이김)은 어느 문턱으로도 3분의 2 넘게 맞히지 못한다", () => {
    for (let t = 1; t <= 8; t++) {
      const hits = CUT.filter(
        (c) => (Number(c.p[1]) >= t ? "win" : "draw") === rpJudge(c),
      ).length;
      expect(guessMissesEnough(hits, CUT.length), `${t}: ${hits}`).toBe(true);
    }
  });
});

describe("설명 쪽 그림과 해설", () => {
  it("문제 판과 같은 그림이 없다", () => {
    const quizFens = new Set(RP_CASES.map(rpCaseFen));
    expect(RP_JUDGE_SET.pages.filter((p) => quizFens.has(p.fen))).toEqual([]);
  });

  it("설명 쪽 그림의 판정이 쪽이 말하는 결과와 같다(자르기 이김·경주 이김·비김)", () => {
    const of = (s: readonly [string, string, string, string]) => ({
      id: "",
      wk: s[0],
      r: s[1],
      bk: s[2],
      p: s[3],
      concept: "cut" as const,
    });
    const c = of(RP_DRILL_TEXTS[2]?.start as [string, string, string, string]);
    const r = of(RP_DRILL_TEXTS[0]?.start as [string, string, string, string]);
    const d = of(RP_SOURCE.draw.start);
    expect([rpCut(c), rpJudge(c)]).toEqual([true, "win"]);
    expect([rpCut(r), rpJudge(r), rpLate(r) < 0]).toEqual([false, "win", true]);
    expect([rpCut(d), rpJudge(d), rpLate(d)]).toEqual([false, "draw", 3]);
  });

  it("자르기 해설은 판정과 같은 결론으로, 경주 해설은 승급 칸·셈·표 결과로 끝난다", () => {
    for (const c of RP_CASES) {
      const text = explainRp(c).join(" ");
      if (c.concept === "cut") {
        expect(
          text.endsWith(rpJudge(c) === "win" ? "이겨요." : "비겨요."),
          c.id,
        ).toBe(true);
        continue;
      }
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
