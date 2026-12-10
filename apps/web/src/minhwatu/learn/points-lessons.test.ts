// 민화투 「카드 점수 세기」 단원(points-lessons.ts)의 정답·보기·숫자·그림을 엔진 점수 함수로 다시 확인하고,
// 문제마다 가르치는 개념 하나만 모르는 셈으로는 정답이 나오지 않는지, 같은 단원의 다른 개념만 모르는 셈으로는 정답이 나오는지 본다
// (고정 규칙 1절 「문제는 그 개념 때문에 풀린다」).
import { cardOf, HWATU_DECK, type Kind } from "@game/hwatu";
import { cardPoints, sumPoints } from "@game/minhwatu-engine";
import { describe, expect, it } from "vitest";

import { boardProblems } from "@/hwatu/learn/realism";
import { toneProblems } from "@/study/tone";
import {
  answerSpreadFaults,
  guessMissesEnough,
  optionShortcutFaults,
  rankShortcutHits,
} from "@/tutorial/option-shortcuts";

import { minhwatuLessons } from "../tutorial";
import {
  PILE_LABEL,
  POINTS_STEP_FACTS,
  POINTS_STEP_QUIZ,
  pointsLessonOnce,
} from "./points-lessons";
import {
  BI_RIBBON,
  GUKJIN,
  POINTS_CONCEPTS,
  POINTS_FULL,
  POINTS_IDEAS,
  POINTS_WRONG_CALCS,
  type PointsFact,
  pointsFitting,
  pointsText,
  pointsWith,
  pointsWithout,
  toldPoints,
} from "./points-quiz";

const LESSON = pointsLessonOnce();
const QUIZZES = LESSON.steps.flatMap((s, i) => {
  if (s.kind !== "quiz") return [];
  const data = POINTS_STEP_QUIZ.get(s);
  if (!data) throw new Error(`판정 자료가 없는 퀴즈: ${i}`);
  return [{ step: s, data, name: `${i + 1}쪽 ${data.concept}` }];
});

/** 종류마다 엔진 점수(그 종류 카드를 모두 엔진에 물어 하나인지 본다) */
function engineKindPoints(kind: Kind): number {
  const values = new Set(
    HWATU_DECK.filter((c) => c.kind === kind).map((c) => cardPoints(c.id)),
  );
  expect(values.size).toBe(1);
  return [...values][0] as number;
}

describe("판정은 엔진과 같다", () => {
  it("모든 앎으로 센 점수는 엔진 `sumPoints`와 같다(문제의 먹은 패, 한 장씩, 48장 모두)", () => {
    for (const { data } of QUIZZES)
      expect(pointsWith(data.pile, POINTS_FULL)).toBe(sumPoints(data.pile));
    for (const c of HWATU_DECK)
      expect(pointsWith([c.id], POINTS_FULL), c.id).toBe(cardPoints(c.id));
    const all = HWATU_DECK.map((c) => c.id);
    expect(pointsWith(all, POINTS_FULL)).toBe(sumPoints(all));
  });

  it("국진·비띠를 모르는 셈은 그 카드를 피로 본다(피 0점을 알면 0점)", () => {
    expect(pointsWith([GUKJIN], pointsWithout("gukjin"))).toBe(0);
    expect(pointsWith([BI_RIBBON], pointsWithout("bi-ribbon"))).toBe(0);
    expect(pointsWith(["11d", "01p"], pointsWithout("pi-zero"))).toBe(3);
  });
});

describe("정답과 보기", () => {
  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 엔진 `sumPoints`와 같은 보기는 정답 하나뿐이고, 보기는 작은 값부터 서로 다르다",
    (_name, { step: st, data }) => {
      expect(pointsFitting(data, st.options, POINTS_FULL)).toEqual([st.answer]);
      expect(st.options[st.answer]).toBe(pointsText(sumPoints(data.pile)));
      expect(new Set(st.options).size).toBe(st.options.length);
      const ns = st.options.map((o) => Number(o.replace("점", "")));
      expect(ns).toEqual([...ns].sort((a, b) => a - b));
      expect(st.ordered).toBe(true);
      expect(st.options.length).toBeGreaterThanOrEqual(3);
    },
  );

  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 오답은 모두 이름 붙은 틀린 셈이 낸 값이다(값을 지어 채우지 않는다)",
    (_name, { step: st, data }) => {
      const named = new Set(
        POINTS_WRONG_CALCS.map((w) => pointsText(w.value(data))),
      );
      for (const [i, o] of st.options.entries())
        if (i !== st.answer) expect(named, o).toContain(o);
    },
  );

  it("틀린 셈 「열끗과 띠 점수를 바꿔 셈」·「광을 열끗처럼 셈」은 엔진 종류 점수로 센 값이다", () => {
    const pile = ["01g", "02a", "02r", "03r", "11d"];
    const calc = (id: string) =>
      POINTS_WRONG_CALCS.find((w) => w.id === id)?.value({
        concept: "gukjin",
        pile,
      });
    const [g, a, r] = [
      engineKindPoints("gwang"),
      engineKindPoints("animal"),
      engineKindPoints("ribbon"),
    ];
    expect(calc("swap")).toBe(g + r + 2 * a);
    expect(calc("gwang")).toBe(a + a + 2 * r);
  });
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 그 개념만 모르는 셈은 틀린 보기 하나를 고르고, 다른 개념만 모르는 셈은 정답을 고른다",
    (_name, { step: st, data }) => {
      const picked = pointsFitting(
        data,
        st.options,
        pointsWithout(data.concept),
      );
      expect(picked).toHaveLength(1);
      expect(picked).not.toEqual([st.answer]);
      for (const other of POINTS_CONCEPTS)
        if (other !== data.concept)
          expect(pointsFitting(data, st.options, pointsWithout(other))).toEqual(
            [st.answer],
          );
    },
  );

  it("개념마다 문제가 다섯 이상이고, 두 개념을 모두 모르는 셈은 문제의 반 넘게 틀린다", () => {
    for (const c of POINTS_CONCEPTS)
      expect(
        QUIZZES.filter((q) => q.data.concept === c).length,
      ).toBeGreaterThanOrEqual(5);
    const naive = pointsWithout(...POINTS_CONCEPTS);
    const wrong = QUIZZES.filter(
      (q) =>
        !pointsFitting(q.data, q.step.options, naive).includes(q.step.answer),
    );
    expect(wrong.length).toBeGreaterThan(QUIZZES.length / 2);
  });

  it("문제의 먹은 패에는 그 개념의 카드만 있다(국진 문제에 비띠가, 비띠 문제에 국진이 없다)", () => {
    for (const { name, data } of QUIZZES) {
      const own = data.concept === "gukjin" ? GUKJIN : BI_RIBBON;
      const other = data.concept === "gukjin" ? BI_RIBBON : GUKJIN;
      expect(data.pile, name).toContain(own);
      expect(data.pile, name).not.toContain(other);
    }
  });
});

describe("지름길: 보기 겉모습만 보는 풀이는 많이 맞히지 못한다", () => {
  const GROUPS = [
    ["단원", QUIZZES] as const,
    ...POINTS_CONCEPTS.map(
      (c) => [c, QUIZZES.filter((q) => q.data.concept === c)] as const,
    ),
  ];
  it.each(GROUPS)(
    "%s 묶음: 보기 글·수·자리·글자 수로 빼고 고르기와 순위(가장 작은·큰·가운데·k번째)가 모두 3분의 2에 못 미친다(여럿이면 기대값)",
    (_name, qs) => {
      const problems = qs.map((q) => ({
        options: q.step.options,
        answer: q.step.answer,
      }));
      expect(optionShortcutFaults(problems)).toEqual([]);
      expect(answerSpreadFaults(problems)).toEqual([]);
      for (const h of rankShortcutHits(
        problems.map((p) => ({ rank: p.answer, count: p.options.length })),
      ))
        expect(guessMissesEnough(h.hits, h.total), `${h.name} ${h.hits}`).toBe(
          true,
        );
    },
  );
});

/* ---------- 글 속 숫자 ---------- */

function computed(fact: PointsFact): string {
  switch (fact.kind) {
    case "kind":
      return `${engineKindPoints(fact.of)}점`;
    case "total":
      return `${HWATU_DECK.reduce((n, c) => n + cardPoints(c.id), 0)}점`;
    case "cards":
      return `${HWATU_DECK.length}장`;
    case "count":
      return `${fact.pile.filter((id) => cardOf(id).kind === fact.of).length}장`;
    case "sum":
      return `${sumPoints(fact.pile)}점`;
  }
}

describe("글 속 숫자는 근거 항목이 채우고, 그 값을 엔진으로 다시 센다", () => {
  it("근거 항목의 값은 엔진·카드 자료로 따로 센 값이다", () => {
    let seen = 0;
    for (const st of LESSON.steps)
      for (const f of POINTS_STEP_FACTS.get(st) ?? []) {
        expect(f.shown, f.kind).toBe(computed(f));
        seen++;
      }
    expect(seen).toBeGreaterThan(QUIZZES.length * 3);
  });

  it("근거 항목이 채운 자리를 지우면 숫자도 수 낱말도 남지 않는다", () => {
    expect(`${LESSON.title} ${LESSON.summary}`).not.toMatch(/\d/);
    for (const st of LESSON.steps) {
      let rest =
        st.kind === "explain"
          ? [st.title, ...st.body].join("\n")
          : [st.question, st.explain].join("\n");
      for (const fact of POINTS_STEP_FACTS.get(st) ?? [])
        rest = rest.replace(toldPoints(fact), "");
      expect(rest, rest).not.toMatch(/\d/);
      expect(rest, rest).not.toMatch(
        /(?<![가-힣])(한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열) ?(장|점|번|배)(?![가-힣])/,
      );
    }
  });

  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 풀이에 보인 숫자(종류마다 장수 × 한 장 점수)로 다시 셈해도 정답 보기가 나온다",
    (_name, { step: st, data }) => {
      const fs = POINTS_STEP_FACTS.get(st) ?? [];
      const counts = fs.filter((f) => f.kind === "count");
      const per = fs.filter((f) => f.kind === "kind");
      expect(counts).toHaveLength(per.length);
      const num = (s: string) => Number(s.replace(/[장점]/g, ""));
      const sum = counts.reduce(
        (n, f, i) => n + num(f.shown) * num(per[i]?.shown ?? ""),
        0,
      );
      expect(counts.reduce((n, f) => n + num(f.shown), 0)).toBe(
        data.pile.length,
      );
      expect(pointsText(sum)).toBe(st.options[st.answer]);
    },
  );
});

describe("그림과 장면", () => {
  it("그림은 내 먹은 패 한 줄(먹은 차례대로, 종류로 나누지 않음)이고 화면 읽기 이름에 카드 이름을 넣지 않는다", () => {
    for (const { step: st, data } of QUIZZES) {
      expect(st.scene?.secret).toBe(true);
      expect(st.scene?.rows.map((r) => r.label)).toEqual([PILE_LABEL]);
      expect(st.scene?.rows[0]?.cards.map((c) => c.id)).toEqual(data.pile);
    }
  });

  it("먹은 패는 판에서 나올 수 있다: 달마다 짝(둘이나 넷)이 맞고, 다른 자리가 남은 카드를 먹어 판을 채울 수 있다", () => {
    for (const { name, data } of QUIZZES) {
      expect(new Set(data.pile).size, name).toBe(data.pile.length);
      expect(
        boardProblems({ captured: [data.pile], partial: true }),
        name,
      ).toEqual([]);
      for (let m = 1; m <= 12; m++) {
        const n = data.pile.filter((id) => cardOf(id).month === m).length;
        expect([0, 2, 4], `${name} ${m}월`).toContain(n);
      }
    }
  });

  it("판정은 한 달을 홀수로 먹은 먹은 패를 잡는다", () => {
    const pile = QUIZZES[0]?.data.pile.slice(1) ?? [];
    expect(boardProblems({ captured: [pile], partial: true })).not.toEqual([]);
  });
});

/** 개념마다 그 개념을 가르치는 설명 글(단원은 아무 차례로 시작할 수 있으니 같은 단원에 있어야 한다) */
const TAUGHT_BY: Record<(typeof POINTS_IDEAS)[number], RegExp> = {
  "pi-zero":
    /쌍피도 피라서 \*\*0점\*\*이에요\. 다른 화투 게임인 고스톱에서는 피를 장수로 세지만, 민화투는 피를 몇 장 먹어도 점수가 없어요/,
  gukjin: /민화투에서는 열끗이라 \*\*10점\*\*이에요/,
  "bi-ribbon": /띠라서 \*\*5점\*\*이에요/,
};

describe("단원은 아무 차례로 시작할 수 있다", () => {
  const text = LESSON.steps
    .flatMap((s) => (s.kind === "explain" ? s.body : []))
    .join("\n");
  it("문제를 푸는 데 드는 앎(종류마다 점수, 쌍피·국진·비띠)은 모두 이 단원 설명 쪽에 있다", () => {
    expect(text).toMatch(
      /광은 \*\*20점\*\*, 열끗은 \*\*10점\*\*, 띠는 \*\*5점\*\*, 피는 \*\*0점\*\*이에요/,
    );
    for (const idea of POINTS_IDEAS)
      expect(text, idea).toMatch(TAUGHT_BY[idea]);
  });
});

describe("글", () => {
  it("설명·물음·해설 글은 해요체 마침표·물음표 문장이다", () => {
    const texts = LESSON.steps.flatMap((s) =>
      s.kind === "explain" ? s.body : [s.question, s.explain],
    );
    expect(toneProblems(texts)).toEqual([]);
  });

  it("배우기 목록 자리: 「카드 점수」 바로 뒤, 문제는 열 이상", () => {
    const ids = minhwatuLessons().map((l) => l.id);
    expect(ids[ids.indexOf("points") + 1]).toBe("points-count");
    expect(QUIZZES.length).toBeGreaterThanOrEqual(10);
  });
});
