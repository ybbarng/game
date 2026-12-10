// 「룩 대 폰: 이기나 비기나」 문제(krkp-quiz.ts): 정답이 bench가 정확한 표로 센 값과 같은지, 문제가 이름 붙인 개념 하나로만
// 갈리는지(고정 규칙 1절), 보기 겉모습 지름길로는 3분의 2 넘게 맞히지 못하는지, 해설이 말하는 사실이 판에서 맞는지.
import { rpCutOff, rpStart } from "@game/chess-ai";
import { describe, expect, it } from "vitest";

import { groupFaultsOf } from "@/tutorial/answer-slots";
import { guessMissesEnough } from "@/tutorial/option-shortcuts";

import {
  RP_CASES,
  type RpConcept,
  rpBehind,
  rpCut,
  rpKingSteps,
  rpLate,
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
} from "./krkp-quiz";
import { readingAnswers } from "./reading";

const CONCEPTS: readonly RpConcept[] = ["cut", "race"];
const exactOf = (id: string) =>
  (CHECKED as { cases?: { id: string; exact: string }[] }).cases?.find(
    (c) => c.id === id,
  )?.exact;

describe("정답", () => {
  it.each(RP_CASES.map((c) => [c.id, c] as const))(
    "%s: 단원 판정이 정확한 표의 결과와 같다(흑이 이기는 판은 없다)",
    (id, c) => {
      expect(rpJudge(c)).not.toBe("unsure");
      expect(exactOf(id)).toBe(rpJudge(c));
    },
  );

  it("화면 정답(보기 글)이 판정과 같다", () => {
    for (const q of RP_JUDGE_SET.quizzes) {
      const c = RP_CASES.find((x) => x.id === q.id);
      expect(readingAnswers(q), q.id).toEqual([
        c && rpJudge(c) === "win" ? RP_WIN : RP_DRAW,
      ]);
    }
  });

  it("자르기 판정은 엔진의 자르기 판정(`rpCutOff`)과 문제 판·연습 판·그림 판 모두에서 같다", () => {
    const boards = [
      ...RP_CASES,
      ...RP_DRILL_TEXTS.map((d) => ({
        wk: d.start[0],
        r: d.start[1],
        bk: d.start[2],
        p: d.start[3],
      })),
      ...Object.values(RP_SOURCE).map((s) => ({
        wk: s.start[0],
        r: s.start[1],
        bk: s.start[2],
        p: s.start[3],
      })),
    ];
    for (const b of boards)
      expect(rpCut(b), `${b.r} ${b.bk} ${b.p}`).toBe(
        rpCutOff(rpStart(b.wk, b.r, b.bk, b.p).s),
      );
  });
});

describe("개념 짝", () => {
  it.each(RP_CASES.map((c) => [c.id, c.concept, c] as const))(
    "%s(%s): 그 개념만 모르는 풀이는 틀리고, 다른 개념만 모르는 풀이는 맞힌다",
    (_, concept, c) => {
      const right = rpJudge(c);
      expect(rpJudge(c, concept)).not.toBe(right);
      for (const other of CONCEPTS.filter((k) => k !== concept))
        expect(rpJudge(c, other), other).toBe(right);
    },
  );

  it("개념마다 문제가 여섯이고 이김 셋·비김 셋이다", () => {
    expect(
      CONCEPTS.map((k) =>
        ["win", "draw"].map(
          (r) =>
            RP_CASES.filter((c) => c.concept === k && rpJudge(c) === r).length,
        ),
      ),
    ).toEqual([
      [3, 3],
      [3, 3],
    ]);
  });

  it("자르지 않은 판은 모두 흑 킹이 폰 곁이고, 경주 판은 내 킹이 늦지 않거나 세 수 이상 늦다(한두 수 늦은 판은 없다)", () => {
    for (const c of RP_CASES) {
      if (rpCut(c)) continue;
      expect(rpKingSteps(c.bk, c.p), c.id).toBe(1);
      const late = rpLate(c);
      expect(late <= 0 || late >= 3, `${c.id} ${late}`).toBe(true);
    }
  });

  it("자르기 비김 문제는 룩이 폰 뒤에 있다(자르기를 모르는 풀이가 이김으로 볼 판)", () => {
    for (const c of RP_CASES.filter(
      (x) => x.concept === "cut" && rpJudge(x) === "draw",
    ))
      expect(rpBehind(c), c.id).toBe(true);
  });
});

describe("지름길", () => {
  it("화면 보기 차례의 정답 자리·차례 지름길이 기준을 넘는다(공용 점검)", () => {
    const qs = RP_JUDGE_SET.quizzes;
    const g = {
      name: "룩 대 폰",
      slots: qs.map((q) => (q.options ?? []).indexOf(q.answer[0] as string)),
      counts: qs.map((q) => (q.options ?? []).length),
      shown: qs.map((q) => [...(q.options ?? [])]),
    };
    expect(groupFaultsOf(g)).toEqual([]);
  });

  it.each([...CONCEPTS, "전체"])(
    "「%s」 묶음에서 이김만·비김만 고르는 풀이는 3분의 2 넘게 맞히지 못한다",
    (name) => {
      const group = RP_CASES.filter(
        (c) => name === "전체" || c.concept === name,
      );
      for (const pick of ["win", "draw"] as const) {
        const hits = group.filter((c) => rpJudge(c) === pick).length;
        expect(
          guessMissesEnough(hits, group.length),
          `${pick} ${hits}/${group.length}`,
        ).toBe(true);
      }
    },
  );

  it.each([...CONCEPTS, "전체"])(
    "「%s」 묶음에서 내 킹과 폰의 킹 걸음 거리 문턱(그 안이면 이김) 풀이는 어느 문턱으로도 3분의 2 넘게 맞히지 못한다",
    (name) => {
      const group = RP_CASES.filter(
        (c) => name === "전체" || c.concept === name,
      );
      const best = Math.max(
        ...[0, 1, 2, 3, 4, 5, 6, 7].map(
          (t) =>
            group.filter(
              (c) =>
                (rpKingSteps(c.wk, c.p) <= t ? "win" : "draw") === rpJudge(c),
            ).length,
        ),
      );
      expect(
        guessMissesEnough(best, group.length),
        `${best}/${group.length}`,
      ).toBe(true);
    },
  );
});

describe("설명 쪽 그림과 해설", () => {
  it("문제 판과 같은 그림이 없다", () => {
    const quizFens = new Set(RP_CASES.map(rpCaseFen));
    expect(RP_JUDGE_SET.pages.filter((p) => quizFens.has(p.fen))).toEqual([]);
  });

  it("설명 쪽 그림의 판정이 쪽이 말하는 결과와 같다(자르기 이김·경주 이김·비김)", () => {
    const [cut, race, draw] = RP_JUDGE_SET.pages;
    const of = (s: readonly [string, string, string, string]) => ({
      id: "",
      wk: s[0],
      r: s[1],
      bk: s[2],
      p: s[3],
      concept: "cut" as const,
    });
    expect([cut?.title, race?.title, draw?.title]).toEqual([
      "룩으로 자르기",
      "내 킹 경주",
      "비기는 판",
    ]);
    const c = of(RP_DRILL_TEXTS[2]?.start as [string, string, string, string]);
    const r = of(RP_DRILL_TEXTS[0]?.start as [string, string, string, string]);
    const d = of(RP_SOURCE.draw.start);
    expect([rpCut(c), rpJudge(c)]).toEqual([true, "win"]);
    expect([rpCut(r), rpJudge(r)]).toEqual([false, "win"]);
    expect([rpCut(d), rpJudge(d), rpLate(d)]).toEqual([false, "draw", 3]);
  });

  it("해설은 정답과 같은 결론으로 끝나고, 경주 판은 승급 칸과 두 수를 말한다", () => {
    for (const c of RP_CASES) {
      const text = explainRp(c).join(" ");
      expect(
        text.endsWith(rpJudge(c) === "win" ? "이겨요." : "비겨요."),
        c.id,
      ).toBe(true);
      if (!rpCut(c)) expect(text, c.id).toContain(`${c.p[0]}1`);
    }
  });
});
