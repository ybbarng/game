// 나이롱뽕 「약일까?」 단원(yak-lessons.ts)의 정답·숫자·장면을 엔진으로 약 내기를 해 다시 확인하고,
// 문제마다 가르치는 개념 하나만 모르는 판정으로는 정답이 나오지 않는지 본다(고정 규칙 1절 「문제는 그 개념 때문에 풀린다」).
import { HWATU_DECK, type Month } from "@game/hwatu";
import {
  createMatch,
  findYak,
  STANDARD_RULES,
  YAK_INFO,
  YAK_NAMES,
  type YakKind,
} from "@game/nyrongppong-engine";
import { describe, expect, it } from "vitest";

import { toneProblems } from "@/study/tone";

import {
  YAK_EXPLAIN_SCENES,
  YAK_STEP_FACTS,
  YAK_STEP_QUIZ,
  yakLesson,
  yakPicture,
} from "./yak-lessons";
import {
  declareState,
  engineVerdict,
  FULL,
  fittingOptions,
  knowingWithout,
  LINE_CONCEPTS,
  NO_YAK,
  points,
  sceneOf,
  toldYak,
  verdictText,
  verdictWith,
  YAK_CONCEPTS,
  YAK_LINES,
  YAK_RULES,
  type YakConcept,
  type YakFact,
  type YakScene,
  type YakSpec,
} from "./yak-quiz";

const LESSON = yakLesson();
const QUIZZES = LESSON.steps.flatMap((step, i) => {
  if (step.kind !== "quiz") return [];
  const data = YAK_STEP_QUIZ.get(step);
  if (!data) throw new Error(`판정 자료가 없는 퀴즈: ${i}`);
  return [{ step, data, name: `${i + 1}쪽` }];
});

/* ---------- 카드 id 글자로 따로 세기(단원 코드의 셈 함수를 쓰지 않는다) ---------- */

const monthOfId = (id: string) => Number(id.slice(0, 2));
const sumOf = (ids: readonly string[]) =>
  ids.reduce((n, id) => n + monthOfId(id), 0);
const countsOf = (ids: readonly string[]) => {
  const counts = new Map<number, number>();
  for (const id of ids)
    counts.set(monthOfId(id), (counts.get(monthOfId(id)) ?? 0) + 1);
  return counts;
};
const WORDS = ["", "한", "두", "석", "넉", "다섯", "여섯"];
/** 실제 판에서 선이 처음 받는 장수(약이 되는 손패 장수와 같다) */
const DEALER_HAND = (() => {
  const { state } = createMatch(STANDARD_RULES, 1);
  return state.hands[state.dealer]?.length ?? 0;
})();
/** 실제 판에서 선이 아닌 사람이 처음 받는 장수 */
const START_HAND = (() => {
  const { state } = createMatch(STANDARD_RULES, 1);
  return state.hands[(state.dealer + 1) % state.hands.length]?.length ?? 0;
})();

/** 약 표를 카드 id로 따로 세어 맞는 약을 모두 적는다(엔진 findYak과 같은 차례: 모양 약 먼저) */
function plainMatches(ids: readonly string[]): [string, number][] {
  if (ids.length !== DEALER_HAND) return [];
  const shape = [...countsOf(ids).values()].sort((a, b) => b - a).join("");
  const months = ids.map(monthOfId).sort((a, b) => a - b);
  const sum = sumOf(ids);
  const out: [string, number][] = [];
  if (shape === "42") out.push(["네 장 또이", -50]);
  if (shape === "222" || shape === "33") out.push(["또이또이", 0]);
  if (months.every((m, i) => i === 0 || m === (months[i - 1] as number) + 1))
    out.push(["줄", -sum]);
  if (sum <= 10) out.push(["10 부족", -100]);
  if (sum >= 60) out.push(["60 이상", -100]);
  return out;
}
const plainText = ([name, value]: [string, number]) =>
  `${name} ${points(value)}`;
const plainBest = (ids: readonly string[]) => {
  const all = plainMatches(ids);
  return all.length === 0
    ? NO_YAK
    : plainText(all.reduce((a, b) => (b[1] < a[1] ? b : a)));
};

/** 근거 항목의 대상을 따로 세어 보일 값과 같은 꼴로 적는다 */
function computed(fact: YakFact): string {
  switch (fact.kind) {
    case "size":
      return `${WORDS[DEALER_HAND]} 장`;
    case "start":
      return `${WORDS[START_HAND]} 장`;
    case "count": {
      // 네 장 또이 = 넉 장 + 두 장, 또이또이 = 석 장씩 두 묶음 또는 두 장씩 세 묶음(엔진 약 설명 글에서 읽는다)
      const text = YAK_INFO.map((y) => y.text).join(" ");
      const want = { four: "넉", triple: "석", pair: "두" }[fact.of];
      expect(text).toContain(`${want} 장`);
      return `${want} 장`;
    }
    case "line":
      return fact.of === "under" ? "10" : "60";
    case "wrap":
      return "12월과 1월";
    case "rule":
      return YAK_INFO.find((y) => y.kind === fact.yak)?.text ?? "";
    case "runs":
      return [1, 2, 3, 4, 5, 6, 7]
        .map((s) => `${s}~${s + 5}월 **${points(-(6 * s + 15))}**`)
        .join(", ");
    case "groups":
      return [...countsOf(fact.hand)]
        .sort(([a], [b]) => a - b)
        .map(([m, n]) => `${m}월 ${WORDS[n]} 장`)
        .join(", ");
    case "months":
      return `${[...new Set(fact.hand.map(monthOfId))].sort((a, b) => a - b).join("·")}월`;
    case "sum":
      return `${fact.hand
        .map(monthOfId)
        .sort((a, b) => a - b)
        .join(" + ")}|${sumOf(fact.hand)}`;
    case "matches":
      return plainMatches(fact.hand)
        .map((m) => `**${plainText(m)}**`)
        .join(", ");
    case "verdict":
      return fact.scene.timing === "afterPpong"
        ? NO_YAK
        : plainBest(fact.scene.hand);
  }
}
const shownOf = (fact: YakFact) =>
  fact.kind === "sum" ? `${fact.terms}|${fact.shown}` : fact.shown;

const stepTexts = (step: (typeof LESSON.steps)[number]) =>
  step.kind === "explain"
    ? [step.title, ...step.body]
    : [step.question, step.explain];

/* ---------- 고정 씨앗으로 뽑은 장면 ---------- */

function randomScenes(count: number): YakScene[] {
  let seed = 20261209;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const month = () => (1 + Math.floor(next() * 12)) as Month;
  // 약이 자주 나오게 모양을 섞는다
  const six = (): Month[] => {
    const a = month();
    const b = month();
    const c = month();
    const s = 1 + Math.floor(next() * 8);
    const shapes: Month[][] = [
      Array.from({ length: 6 }, month),
      [a, a, b, b, c, c],
      [a, a, a, b, b, b],
      [a, a, a, a, b, b],
      [a, a, a, b, b, c],
      [0, 1, 2, 3, 4, 5].map((i) => (((s + i - 1) % 12) + 1) as Month),
      [1, 1, 1, month(), month(), month()],
      [12, 12, 11, 11, month(), month()],
    ];
    return shapes[Math.floor(next() * shapes.length)] as Month[];
  };
  const out: YakScene[] = [];
  for (let i = 0; out.length < count && i < count * 5; i++) {
    const kind = i % 3;
    const spec: YakSpec =
      kind === 2
        ? (() => {
            const meld = month();
            const hand = Array.from({ length: 3 }, month).map((m) =>
              m === meld ? (((m % 12) + 1) as Month) : m,
            );
            return { hand, meld, timing: "afterPpong" };
          })()
        : { hand: six(), timing: kind === 0 ? "drawn" : "dealer" };
    try {
      out.push(sceneOf(spec));
    } catch {
      // 같은 달 다섯 장 이상은 건너뛴다
    }
  }
  return out;
}

/* ---------- 시험 ---------- */

describe("판정은 엔진과 같다", () => {
  it("모든 개념을 아는 판정은 엔진으로 약 내기를 해 본 결과와 같다: 문제·설명 그림 장면과 고정 씨앗으로 뽑은 장면", () => {
    const random = randomScenes(600);
    const verdicts = random.map(engineVerdict);
    // 약 다섯 가지와 낼 수 없는 때, 손패가 된 때 셋이 모두 들어 있다
    const kinds = new Set(verdicts.map((v) => v?.kind ?? "none"));
    expect([...kinds].sort()).toEqual(
      [...Object.keys(YAK_NAMES), "none"].sort(),
    );
    for (const timing of ["drawn", "dealer", "afterPpong"])
      expect(random.filter((s) => s.timing === timing).length).toBeGreaterThan(
        100,
      );
    const scenes = [
      ...QUIZZES.map((q) => q.data.scene),
      ...YAK_EXPLAIN_SCENES.values(),
      ...random,
    ];
    for (const scene of scenes)
      expect(verdictText(verdictWith(scene, FULL)), JSON.stringify(scene)).toBe(
        verdictText(engineVerdict(scene)),
      );
  });

  it("단원이 세는 규칙은 이 사이트 기본값이다(약 점수·기준은 옵션이 없는 고정 값)", () => {
    expect(YAK_RULES).toEqual(STANDARD_RULES);
    expect(YAK_LINES()).toEqual({ under: 10, over: 60 });
  });
});

describe("정답은 엔진으로 가린 하나다", () => {
  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 엔진 결과와 같은 보기는 단원 정답 하나뿐이다",
    (_name, q) => {
      expect(fittingOptions(q.data, FULL)).toEqual([q.step.answer]);
      expect(q.step.options[q.step.answer]).toBe(
        verdictText(engineVerdict(q.data.scene)),
      );
      expect(new Set(q.step.options).size).toBe(q.step.options.length);
      expect(q.step.options).toHaveLength(4);
    },
  );

  it("정답 자리와 정답 값이 한쪽으로 몰리지 않는다(어느 것도 반을 넘지 않는다)", () => {
    for (let i = 0; i < 4; i++)
      expect(
        QUIZZES.filter((q) => q.step.answer === i).length,
      ).toBeLessThanOrEqual(QUIZZES.length / 2);
    const values = QUIZZES.map((q) => q.step.options[q.step.answer]);
    for (const v of new Set(values))
      expect(values.filter((x) => x === v).length).toBeLessThan(
        QUIZZES.length / 2,
      );
  });

  it("같은 정답이 두 문제 넘게 잇따르지 않는다(앞 문제 정답으로 짐작할 수 없게)", () => {
    const answers = QUIZZES.map((q) => q.step.options[q.step.answer]);
    const runs = answers.filter(
      (a, i) => i >= 2 && a === answers[i - 1] && a === answers[i - 2],
    );
    expect(runs).toEqual([]);
  });

  it("정답에 약 다섯 가지와 「약을 낼 수 없어요」가 모두 나온다", () => {
    const answers = new Set(
      QUIZZES.map((q) => engineVerdict(q.data.scene)?.kind ?? "none"),
    );
    expect([...answers].sort()).toEqual(
      [...Object.keys(YAK_NAMES), "none"].sort(),
    );
  });
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(QUIZZES.map((q) => [q.name, q.data.concept, q] as const))(
    "%s(%s): 그 개념만 모르는 판정은 틀린 보기 하나를 고른다",
    (_name, concept, q) => {
      const picked = fittingOptions(q.data, knowingWithout(concept));
      expect(picked).toHaveLength(1);
      expect(picked).not.toEqual([q.step.answer]);
    },
  );

  it("개념마다 문제가 있다", () => {
    const taught = new Set(QUIZZES.map((q) => q.data.concept));
    expect(YAK_CONCEPTS.filter((c) => !taught.has(c))).toEqual([]);
  });

  it("단원의 중심 개념(약 모양·합 기준·낼 수 있는 때)을 모르는 판정은 문제의 반 넘게 틀린다", () => {
    const naive = knowingWithout(...YAK_CONCEPTS);
    const wrong = QUIZZES.filter(
      (q) => !fittingOptions(q.data, naive).includes(q.step.answer),
    );
    expect(wrong.length).toBeGreaterThan(QUIZZES.length / 2);
  });

  it("손패가 된 때 셋(가져와 여섯 장·선의 첫 손패·뽕한 뒤)이 모두 문제로 나온다", () => {
    for (const timing of ["drawn", "dealer", "afterPpong"])
      expect(
        QUIZZES.filter((q) => q.data.scene.timing === timing).length,
        timing,
      ).toBeGreaterThanOrEqual(2);
  });
});

describe("경계 문제와 가름 폭", () => {
  const sixSum = (scene: YakScene) => sumOf(scene.hand);

  it("약 모양마다 경계 문제가 있다: 합 기준 값과 그 바로 바깥, 넉 장과 석 장, 줄인지 아닌지", () => {
    const { under, over } = YAK_LINES();
    const of = (concept: YakConcept) =>
      QUIZZES.filter((q) => q.data.concept === concept).map((q) => q.data);
    // 합: 기준 값 바로 위(10 부족)·바로 아래(60 이상)는 약, 10 부족 기준 바로 바깥은 약이 아니다
    expect(of("under10-line").map((d) => sixSum(d.scene))).toContain(under);
    expect(of("over60-line").map((d) => sixSum(d.scene))).toContain(over);
    expect(
      QUIZZES.some(
        (q) =>
          sixSum(q.data.scene) === under + 1 &&
          q.data.scene.timing !== "afterPpong" &&
          engineVerdict(q.data.scene) === null,
      ),
    ).toBe(true);
    // 넉 장과 석 장: 같은 달 석 장 + 짝 + 한 장, 넉 장 + 서로 다른 두 장은 약이 아니다
    const shapes = (concept: YakConcept) =>
      of(concept).map((d) =>
        [...countsOf(d.scene.hand).values()].sort((a, b) => b - a).join(""),
      );
    expect(shapes("four-needs-four")).toContain("321");
    expect(shapes("four-needs-pair")).toContain("411");
    // 줄인지 아닌지: 12월에서 1월로 넘어가는 여섯 달, 한 달을 건너뛴 여섯 달
    for (const d of [...of("straight-no-wrap"), ...of("straight-run")]) {
      expect(new Set(d.scene.hand.map(monthOfId)).size).toBe(6);
      expect(engineVerdict(d.scene)).toBe(null);
    }
  });

  it("합 기준을 가르치지 않는 문제는 기준 값을 셋까지 옮겨도 정답이 그대로다", () => {
    const { under, over } = YAK_LINES();
    for (const { name, data, step } of QUIZZES) {
      if (LINE_CONCEPTS.has(data.concept)) continue;
      for (let d = -3; d <= 3; d++)
        for (let e = -3; e <= 3; e++)
          expect(
            fittingOptions(data, FULL, { under: under + d, over: over + e }),
            `${name} 기준 ${under + d}·${over + e}`,
          ).toEqual([step.answer]);
    }
  });
});

describe("글 속 숫자는 근거 항목이 채우고, 그 값을 따로 센다", () => {
  const allFacts = LESSON.steps.flatMap((s) => YAK_STEP_FACTS.get(s) ?? []);

  it.each(allFacts.map((f) => [toldYak(f), f] as const))("%s", (_t, fact) => {
    expect(computed(fact)).toBe(shownOf(fact));
  });

  it("기준 값은 엔진이 가르는 자리다: 기준 값은 약이고 한 칸 바깥은 약이 아니다", () => {
    const ids = (months: number[]) => {
      const used = new Map<number, number>();
      return months.map((m) => {
        const k = used.get(m) ?? 0;
        used.set(m, k + 1);
        return HWATU_DECK.filter((c) => c.month === m)[k]?.id as string;
      });
    };
    expect(findYak(ids([1, 1, 1, 2, 2, 3]))?.kind).toBe("under10");
    expect(findYak(ids([1, 1, 1, 2, 3, 3]))).toBe(null);
    expect(findYak(ids([6, 9, 10, 11, 12, 12]))?.kind).toBe("over60");
    expect(findYak(ids([5, 9, 10, 11, 12, 12]))).toBe(null);
    expect(findYak(ids([12, 1, 2, 3, 4, 5]))).toBe(null);
    expect(findYak(ids([7, 8, 9, 10, 11, 12]))?.kind).toBe("straight");
  });

  it("근거 항목이 채운 자리와 약 이름을 지우면 숫자도 장수·점수 낱말도 남지 않는다", () => {
    expect(`${LESSON.title} ${LESSON.summary}`).not.toMatch(/\d/);
    const names = Object.values(YAK_NAMES).sort((a, b) => b.length - a.length);
    for (const step of LESSON.steps) {
      let rest = stepTexts(step).join("\n");
      for (const fact of YAK_STEP_FACTS.get(step) ?? [])
        rest = rest.replace(toldYak(fact), "");
      for (const name of names) rest = rest.replaceAll(name, "");
      expect(rest, rest).not.toMatch(/\d/);
      expect(rest, rest).not.toMatch(
        /(?<![가-힣])(한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열|둘|셋|넷) ?(장|점|달|묶음|가지)?(?![가-힣])/,
      );
    }
  });

  it("풀이에 보인 숫자로 다시 셈해도 맞는다: 더한 달 숫자, 줄 점수, 합 기준", () => {
    const { under, over } = YAK_LINES();
    for (const { step, data } of QUIZZES) {
      const facts = YAK_STEP_FACTS.get(step) ?? [];
      const sum = facts.find((f) => f.kind === "sum");
      if (sum?.kind === "sum")
        expect(
          sum.terms.split(" + ").reduce((n, t) => n + Number(t), 0),
          step.explain,
        ).toBe(Number(sum.shown));
      const answer = engineVerdict(data.scene);
      if (answer?.kind === "straight") {
        expect(sum?.kind).toBe("sum");
        expect(answer.value).toBe(-Number(sum?.shown));
      }
      if (answer?.kind === "under10")
        expect(Number(sum?.shown)).toBeLessThanOrEqual(under);
      if (answer?.kind === "over60")
        expect(Number(sum?.shown)).toBeGreaterThanOrEqual(over);
      // 마지막 근거 항목이 낼 수 있는 약이고 정답 보기와 같다
      const last = facts.at(-1);
      expect(last?.kind).toBe("verdict");
      expect(last?.shown).toBe(step.options[step.answer]);
    }
  });
});

describe("문제 장면은 실제 판에서 나올 수 있고, 물음·그림과 맞는다", () => {
  /** 실제 첫 판: 선은 여섯 장, 나머지는 다섯 장, 버린 패 없음, 나머지는 더미 */
  const FIRST = (() => {
    const { state } = createMatch(STANDARD_RULES, 1);
    return {
      phase: state.phase,
      hands: state.hands.map((h, s) => (s === state.dealer ? -1 : h.length)),
      dealerHand: state.hands[state.dealer]?.length,
      pile: state.pile.length,
      deck: state.deck.length,
    };
  })();

  /** 장면의 판 상태 장수가 그 때의 꼴인지(엔진은 장수를 보지 않아 이 시험이 본다) */
  function shapeProblems(scene: YakScene): string[] {
    const state = declareState(scene);
    const all = [
      ...state.hands.flat(),
      ...state.melds.flat(2),
      ...state.pile,
      ...state.deck,
    ];
    const problems: string[] = [];
    if (all.length !== HWATU_DECK.length || new Set(all).size !== all.length)
      problems.push(`카드가 ${all.length}장이거나 겹친다`);
    const mine = state.hands[0] ?? [];
    if ([...mine].sort().join() !== [...scene.hand].sort().join())
      problems.push("엔진 상태의 내 손패가 그림과 다르다");
    const others = state.hands.slice(1).map((h) => h.length);
    if (others.some((n) => n !== 5)) problems.push(`남의 손패 ${others}`);
    const myMelds = state.melds[0] ?? [];
    switch (scene.timing) {
      case "dealer":
        if (mine.length !== FIRST.dealerHand) problems.push("선 손패 장수");
        if (
          state.pile.length !== FIRST.pile ||
          state.deck.length !== FIRST.deck
        )
          problems.push("선의 첫 손패인데 버린 패·더미가 첫 판과 다르다");
        if (myMelds.length > 0) problems.push("선의 첫 손패인데 뽕 묶음");
        break;
      case "drawn":
        if (mine.length !== FIRST.dealerHand) problems.push("가져온 뒤 장수");
        if (state.drawn !== scene.hand.at(-1))
          problems.push("방금 가져온 카드가 손패 마지막이 아니다");
        if (state.pile.length < 4)
          problems.push("한 바퀴 돌았는데 버린 패가 적다");
        if (myMelds.length > 0) problems.push("가져와 여섯 장인데 뽕 묶음");
        break;
      case "afterPpong":
        if (mine.length !== 3) problems.push(`뽕한 뒤 손패 ${mine.length}장`);
        if (
          myMelds.length !== 1 ||
          [...(myMelds[0] ?? [])].sort().join() !==
            [...(scene.meld ?? [])].sort().join()
        )
          problems.push("뽕 묶음이 그림과 다르다");
        if (
          scene.hand.some(
            (id) => monthOfId(id) === monthOfId(scene.meld?.[0] ?? ""),
          )
        )
          problems.push("뽕한 달 카드가 손패에 남았다");
        break;
    }
    return problems;
  }

  it("선의 첫 손패 장면은 실제 첫 판과 같은 꼴이다(엔진 createMatch)", () => {
    expect(FIRST.phase).toBe("discard");
    expect(FIRST.hands.filter((n) => n !== -1)).toEqual([5, 5, 5]);
  });

  it("문제와 설명 그림의 판 상태는 실제 판에서 나올 수 있는 장수다", () => {
    for (const { name, data } of QUIZZES)
      expect(shapeProblems(data.scene), name).toEqual([]);
    expect(YAK_EXPLAIN_SCENES.size).toBeGreaterThan(0);
    for (const [step, scene] of YAK_EXPLAIN_SCENES) {
      expect(shapeProblems(scene), step.title).toEqual([]);
      expect(step.scene).toEqual(yakPicture(scene));
    }
  });

  it("장수 판정은 판에서 나올 수 없는 꼴을 잡는다: 뽕한 달 카드가 손패에 남은 장면", () => {
    const bad = sceneOf({ hand: [1, 4, 4], meld: 1, timing: "afterPpong" });
    expect(shapeProblems(bad)).toContain("뽕한 달 카드가 손패에 남았다");
  });

  it("엔진이 받지 않는 장면은 멈춘다: 같은 달 다섯 장", () => {
    expect(() =>
      sceneOf({ hand: [3, 3, 3, 3, 3, 4], timing: "drawn" }),
    ).toThrow("넉 장을 넘는다");
  });

  it("물음은 손패가 된 때를 밝히고, 그림은 내 손패(뽕한 뒤라면 내 뽕 묶음)와 같다", () => {
    for (const { step, data } of QUIZZES) {
      const { timing } = data.scene;
      expect(step.question.includes("더미에서 카드를 가져와")).toBe(
        timing === "drawn",
      );
      expect(step.question.includes("**선**")).toBe(timing === "dealer");
      expect(step.question.includes("**뽕**")).toBe(timing === "afterPpong");
      expect(step.scene).toEqual(yakPicture(data.scene));
      expect(step.scene?.rows.map((r) => r.label)).toEqual(
        timing === "afterPpong" ? ["내 손패", "내 뽕"] : ["내 손패"],
      );
    }
  });

  it("그림 속 글(줄 이름·그림 위 글)에는 숫자도 정답 값도 약 이름도 없다", () => {
    for (const { step } of QUIZZES) {
      const texts = [
        step.scene?.caption ?? "",
        ...(step.scene?.rows ?? []).map((r) => r.label ?? ""),
      ].join(" ");
      expect(texts).not.toMatch(/\d/);
      expect(texts).not.toContain(step.options[step.answer] as string);
      for (const name of Object.values(YAK_NAMES))
        expect(texts).not.toContain(name);
    }
  });
});

/**
 * 개념마다 그 개념을 가르치는 설명 글. 단원은 아무 차례로 시작할 수 있으니(고정 규칙 1절)
 * 문제가 기대는 사실(그 개념을 모르면 답이 바뀌는 개념 모두)은 이 단원의 설명 쪽에 있어야 한다
 */
const TAUGHT_BY: Record<YakConcept, RegExp> = {
  "ttoi-pairs": /\*\*또이또이\*\*는 같은 달 두 장씩 세 묶음/,
  "ttoi-triples": /또는 같은 달 석 장씩 두 묶음, \*\*0점\*\*/,
  "four-pair": /같은 달 \*\*넉 장\*\*을 짝으로 나눠 또이또이로 세지 않아요/,
  "four-needs-four": /같은 달 \*\*석 장\*\*과 짝으로는 네 장 또이가 아니에요/,
  "four-needs-pair": /나머지 \*\*두 장\*\*도 같은 달이어야/,
  straight: /\*\*줄\*\*은 여섯 장의 달이 이어짐/,
  "straight-score": /줄은 \*\*여섯 장\*\* 합만큼 빼는 점수예요/,
  "straight-no-wrap": /\*\*12월과 1월\*\*은 이어지지 않아요/,
  "straight-run": /달이 모두 다르기만 해서는 줄이 아니에요/,
  under10: /\*\*10 부족\*\*은 여섯 장 합이 10 이하/,
  "under10-line":
    /10 부족은 합이 \*\*10\*\* 이하일 때라서, 합이 꼭 \*\*10\*\*인 손패도 10 부족이에요/,
  over60: /\*\*60 이상\*\*은 여섯 장 합이 60 이상/,
  "over60-line":
    /60 이상은 합이 \*\*60\*\* 이상일 때라서, 합이 꼭 \*\*60\*\*인 손패도 60 이상이에요/,
  "sum-all": /약을 볼 때 \*\*여섯 장\*\* 합은 자연뽕인 달까지 모두 더해요/,
  "best-of": /여러 약에 맞으면 그 가운데 점수가 가장 낮은 약 하나를 받아요/,
  "dealer-first": /선은 처음 받은 손패로도 약을 낼 수 있어요/,
  "no-yak-after-ppong": /뽕한 뒤에는 약을 낼 수 없어요/,
};

describe("단원은 아무 차례로 시작할 수 있다", () => {
  const explainText = LESSON.steps
    .flatMap((s) => (s.kind === "explain" ? s.body : []))
    .join("\n");

  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 모르면 답이 바뀌는 개념은 모두 이 단원 설명 쪽에 있다",
    (_name, { data, step }) => {
      const needed = YAK_CONCEPTS.filter(
        (c) => !fittingOptions(data, knowingWithout(c)).includes(step.answer),
      );
      expect(needed).toContain(data.concept);
      for (const c of needed) expect(explainText, c).toMatch(TAUGHT_BY[c]);
    },
  );

  it("설명 쪽은 엔진의 약 다섯 모양과 점수를 모두 보인다", () => {
    for (const info of YAK_INFO)
      expect(explainText).toContain(`**${YAK_NAMES[info.kind as YakKind]}**`);
  });
});

describe("글", () => {
  it("설명·물음·해설은 해요체 마침표·물음표 문장이다", () => {
    const texts = LESSON.steps.flatMap((s) =>
      s.kind === "explain" ? s.body : [s.question, s.explain],
    );
    expect(toneProblems(texts)).toEqual([]);
  });

  it("문제 수는 커리큘럼이 정한 20~30개다", () => {
    expect(QUIZZES.length).toBeGreaterThanOrEqual(20);
    expect(QUIZZES.length).toBeLessThanOrEqual(30);
  });
});
