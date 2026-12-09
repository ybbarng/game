// 나이롱뽕 「판 끝 점수」 단원(endscore-lessons.ts)의 정답·숫자·장면을 엔진으로 판을 끝내 다시 확인하고,
// 문제마다 가르치는 개념 하나만 모르는 셈으로는 정답이 나오지 않는지 본다(고정 규칙 1절 「문제는 그 개념 때문에 풀린다」).
import { HWATU_DECK, type Month } from "@game/hwatu";
import {
  findYak,
  handValue,
  STANDARD_RULES,
  STOP_PENALTY,
  YAK_INFO,
  YAK_NAMES,
} from "@game/nyrongppong-engine";
import { describe, expect, it } from "vitest";

import { toneProblems } from "@/study/tone";

import { useNyrongppongSettings } from "../settings";
import { NYRONGPPONG_TUTORIAL_RULES } from "../tutorial";
import {
  END_STEP_FACTS,
  END_STEP_QUIZ,
  EXPLAIN_SCENES,
  endPicture,
  endscoreLesson,
} from "./endscore-lessons";
import {
  END_CONCEPTS,
  ENDSCORE_RULES,
  type EndConcept,
  type EndFact,
  type EndScene,
  engineScores,
  FULL,
  fittingOptions,
  knowingWithout,
  points,
  type SceneSpec,
  sceneOf,
  scoresWith,
  stopAllowed,
  stopLimitOf,
  toldEnd,
} from "./endscore-quiz";

const LESSON = endscoreLesson();
const QUIZZES = LESSON.steps.flatMap((step, i) => {
  if (step.kind !== "quiz") return [];
  const data = END_STEP_QUIZ.get(step);
  if (!data) throw new Error(`판정 자료가 없는 퀴즈: ${i}`);
  return [{ step, data, name: `${i + 1}쪽` }];
});

/* ---------- 카드 id 글자로 따로 세기(단원 코드의 셈 함수를 쓰지 않는다) ---------- */

const monthOfId = (id: string) => Number(id.slice(0, 2));
/** 손패 합: 같은 달 석 장 이상은 뺀다(카드 id로 따로 셈) */
function plainValue(hand: readonly string[]): {
  natural: number[];
  terms: number[];
  value: number;
} {
  const counts = new Map<number, number>();
  for (const id of hand)
    counts.set(monthOfId(id), (counts.get(monthOfId(id)) ?? 0) + 1);
  const natural = [...counts]
    .filter(([, n]) => n >= 3)
    .map(([m]) => m)
    .sort((a, b) => a - b);
  const terms = hand
    .map(monthOfId)
    .filter((m) => !natural.includes(m))
    .sort((a, b) => a - b);
  return { natural, terms, value: terms.reduce((a, b) => a + b, 0) };
}
const sameMonthCards = (m: number) =>
  HWATU_DECK.filter((c) => c.month === m).map((c) => c.id);
const num = (s: string) => Number(s.replace("−", "-").replace(/[^\d-]/g, ""));

/** 근거 항목의 대상을 따로 세어 보일 값과 같은 꼴로 적는다 */
function computed(fact: EndFact): string {
  switch (fact.kind) {
    case "bundle": {
      const four = sameMonthCards(4);
      const k = four.findIndex((_, i) => handValue(four.slice(0, i + 1)) === 0);
      return `${k + 1}장`;
    }
    case "pair": {
      const four = sameMonthCards(4);
      let k = 0;
      for (let i = 1; i <= four.length; i++)
        if (handValue(four.slice(0, i)) > 0) k = i;
      return `${k}장`;
    }
    case "stopLimit":
      return `${STANDARD_RULES.stopLimit}`;
    case "stopBagaji":
      return `${STOP_PENALTY}점`;
    case "outBagaji":
      return `${STANDARD_RULES.bagaji}점`;
    case "win":
      return "0점";
    case "yakRule":
      return YAK_INFO.find((y) => y.kind === fact.yak)?.text ?? "";
    case "yakName": {
      const y = findYak(fact.hand);
      return y ? YAK_NAMES[y.kind] : "";
    }
    case "yak": {
      const y = findYak(fact.sample);
      const months = [...new Set(fact.sample.map(monthOfId))].sort(
        (a, b) => a - b,
      );
      return `${y?.kind === "straight" ? `${months.join("·")}월 ` : ""}${y ? points(y.value) : ""}`;
    }
    case "sum": {
      const v = plainValue(fact.hand);
      return `${v.natural.length > 0 ? `${v.natural.join("·")}월 ` : ""}${v.terms.length > 1 ? v.terms.join(" + ") : ""}|${v.value}`;
    }
    case "add":
      return points(Number(fact.base) + Number(fact.plus));
    case "score":
      return fact.shown;
  }
}
const shownOf = (fact: EndFact) =>
  fact.kind === "yak"
    ? `${fact.months ? `${fact.months} ` : ""}${fact.shown}`
    : fact.kind === "sum"
      ? `${fact.natural ? `${fact.natural} ` : ""}${fact.terms}|${fact.shown}`
      : fact.shown;

const stepTexts = (step: (typeof LESSON.steps)[number]) =>
  step.kind === "explain"
    ? [step.title, ...step.body]
    : [step.question, step.explain];

/* ---------- 고정 씨앗으로 뽑은 판 끝 장면 ---------- */

function randomScenes(count: number): EndScene[] {
  let seed = 20261209;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const month = () => (1 + Math.floor(next() * 12)) as Month;
  const hand = (n: number) => {
    const h = Array.from({ length: n }, month);
    // 자연뽕이 자주 나오게 셋에 하나는 한 달을 석 장으로
    if (n === 5 && next() < 0.35) {
      const m = month();
      h.splice(0, 3, m, m, m);
    }
    return h;
  };
  const rest = (): { h: Month[]; m: Month[][] } =>
    next() < 0.7
      ? { h: hand(5), m: [] }
      : { h: hand(2), m: [[month(), 0 as never, 0 as never]] };
  const triple = (m: Month): Month[] => [m, m, m];
  const yakHand = (): Month[] => {
    const a = month();
    const b = month();
    const c = month();
    const s = 1 + Math.floor(next() * 7);
    const shapes: Month[][] = [
      [a, a, b, b, c, c],
      [a, a, a, a, b, b],
      [0, 1, 2, 3, 4, 5].map((i) => (s + i) as Month),
      [12, 12, 11, 11, month(), month()],
    ];
    return shapes[Math.floor(next() * shapes.length)] as Month[];
  };
  const out: EndScene[] = [];
  const kinds = ["stop", "out", "yak", "deckOut"] as const;
  for (let i = 0; out.length < count && i < count * 20; i++) {
    const kind = kinds[i % 4] as (typeof kinds)[number];
    const actor = Math.floor(next() * 4);
    const others = Array.from({ length: 4 }, rest).map(({ h, m }) => ({
      h,
      m: m.map((g) => triple(g[0] as Month)),
    }));
    const spec: SceneSpec = {
      hands: others.map((o) => o.h),
      melds: others.map((o) => o.m),
      ending: { kind: "deckOut" },
    };
    if (kind === "stop") {
      spec.hands[actor] = [month(), month()];
      (spec.melds as Month[][][])[actor] = [triple(month())];
      spec.ending = { kind: "stop", seat: actor };
    } else if (kind === "out") {
      spec.hands[actor] = [];
      (spec.melds as Month[][][])[actor] = [triple(month()), triple(month())];
      spec.ending = { kind: "out", seat: actor, from: (actor + 1) % 4 };
    } else if (kind === "yak") {
      spec.hands[actor] = yakHand();
      (spec.melds as Month[][][])[actor] = [];
      spec.ending = { kind: "yak", seat: actor };
    }
    try {
      const scene = sceneOf(spec);
      if (kind === "yak" && !findYak(scene.hands[actor] ?? [])) continue;
      engineScores(scene);
      out.push(scene);
    } catch {
      // 넉 장을 넘는 달, 엔진이 받지 않는 장면(스톱 한도 넘음 등)은 건너뛴다
    }
  }
  return out;
}

/* ---------- 시험 ---------- */

describe("판정은 엔진과 같다", () => {
  it("모든 개념을 아는 셈은 엔진으로 판을 끝낸 점수와 같다: 문제 장면 모두와 고정 씨앗으로 뽑은 판 끝 장면", () => {
    const random = randomScenes(800);
    for (const kind of ["stop", "out", "yak", "deckOut"])
      expect(
        random.filter((s) => s.ending.kind === kind).length,
        kind,
      ).toBeGreaterThan(50);
    // 스톱 실패·성공, 자연뽕이 든 장면이 모두 들어 있다
    const stops = random.filter((s) => s.ending.kind === "stop");
    const failed = stops.filter(
      (s) =>
        s.ending.kind === "stop" && (engineScores(s)[s.ending.seat] ?? 0) > 0,
    );
    expect(failed.length).toBeGreaterThan(10);
    expect(stops.length - failed.length).toBeGreaterThan(10);
    for (const scene of [...QUIZZES.map((q) => q.data.scene), ...random])
      expect(scoresWith(scene, FULL), JSON.stringify(scene)).toEqual(
        engineScores(scene),
      );
  });

  it("단원이 세는 규칙은 이 사이트 기본값이고, 배우기 판 규칙·옵션 화면 첫 값과 같다", () => {
    expect(ENDSCORE_RULES).toEqual(STANDARD_RULES);
    expect(NYRONGPPONG_TUTORIAL_RULES.bagaji).toBe(ENDSCORE_RULES.bagaji);
    expect(NYRONGPPONG_TUTORIAL_RULES.stopLimit).toBe(ENDSCORE_RULES.stopLimit);
    const settings = useNyrongppongSettings.getInitialState();
    expect(settings.bagaji).toBe(ENDSCORE_RULES.bagaji);
    expect(settings.stopLimit).toBe(ENDSCORE_RULES.stopLimit);
    expect(stopLimitOf()).toBe(ENDSCORE_RULES.stopLimit);
    expect(ENDSCORE_RULES.bagaji).not.toBe(STOP_PENALTY);
  });
});

describe("정답은 엔진으로 센 하나다", () => {
  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 엔진 점수와 같은 보기는 단원 정답 하나뿐이다",
    (_name, q) => {
      expect(fittingOptions(q.data, FULL)).toEqual([q.step.answer]);
      expect(q.step.options[q.step.answer]).toBe(
        points(engineScores(q.data.scene)[q.data.ask] as number),
      );
      expect(new Set(q.step.options).size).toBe(q.step.options.length);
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
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(QUIZZES.map((q) => [q.name, q.data.concept, q] as const))(
    "%s(%s): 그 개념만 모르는 셈은 틀린 보기 하나를 고른다",
    (_name, concept, q) => {
      const picked = fittingOptions(q.data, knowingWithout(concept));
      expect(picked).toHaveLength(1);
      expect(picked).not.toEqual([q.step.answer]);
    },
  );

  it("개념마다 문제가 있다", () => {
    const taught = new Set(QUIZZES.map((q) => q.data.concept));
    expect(END_CONCEPTS.filter((c) => !taught.has(c))).toEqual([]);
  });

  it("단원의 중심 개념(끝난 길마다 받는 점수와 자연뽕)을 모르는 셈은 문제의 반 넘게 틀린다", () => {
    const naive = knowingWithout(...END_CONCEPTS);
    const wrong = QUIZZES.filter(
      (q) => !fittingOptions(q.data, naive).includes(q.step.answer),
    );
    expect(wrong.length).toBeGreaterThan(QUIZZES.length / 2);
  });

  it("끝난 길 넷(스톱·박·약·더미 끝)이 모두 문제로 나오고, 길마다 자연뽕이 든 장면이 있다", () => {
    for (const kind of ["stop", "out", "yak", "deckOut"]) {
      const mine = QUIZZES.filter((q) => q.data.scene.ending.kind === kind);
      expect(mine.length, kind).toBeGreaterThanOrEqual(3);
      expect(
        mine.some((q) =>
          q.data.scene.hands.some((h) => plainValue(h).natural.length > 0),
        ),
        kind,
      ).toBe(true);
    }
  });
});

describe("판정 기준에 기대지 않는 문제는 기준에서 떨어져 있다", () => {
  it("스톱 문제는 「같은 사람이 있으면 실패」를 가르칠 때만 스톱한 사람과 같은 손패 합인 자리가 있다(자연뽕을 빼든 안 빼든)", () => {
    for (const { data } of QUIZZES) {
      const e = data.scene.ending;
      if (e.kind !== "stop") continue;
      const hands = data.scene.hands;
      const mine = plainValue(hands[e.seat] ?? []).value;
      const tie = hands.some(
        (h, s) =>
          s !== e.seat &&
          (plainValue(h).value === mine ||
            h.reduce((n, id) => n + monthOfId(id), 0) === mine),
      );
      expect(tie, data.concept).toBe(data.concept === "stop-alone");
      expect(stopAllowed(data.scene)).toBe(true);
    }
  });

  it("약 문제의 여섯 장 합은 「10 이하」·「60 이상」 기준에서 셋 넘게 떨어져 있다", () => {
    for (const { data } of QUIZZES) {
      const e = data.scene.ending;
      if (e.kind !== "yak") continue;
      const sum = (data.scene.hands[e.seat] ?? []).reduce(
        (n, id) => n + monthOfId(id),
        0,
      );
      expect(Math.abs(sum - 10)).toBeGreaterThan(3);
      expect(Math.abs(sum - 60)).toBeGreaterThan(3);
    }
  });
});

describe("글 속 숫자는 근거 항목이 채우고, 그 값을 엔진으로 다시 센다", () => {
  const allFacts = LESSON.steps.flatMap((s) => END_STEP_FACTS.get(s) ?? []);

  it.each(allFacts.map((f) => [toldEnd(f), f] as const))("%s", (_t, fact) => {
    expect(computed(fact)).toBe(shownOf(fact));
  });

  it("근거 항목이 채운 자리를 지우면 숫자도 장수·점수 낱말도 남지 않는다", () => {
    expect(`${LESSON.title} ${LESSON.summary}`).not.toMatch(/\d/);
    for (const step of LESSON.steps) {
      let rest = stepTexts(step).join("\n");
      for (const fact of END_STEP_FACTS.get(step) ?? [])
        rest = rest.replace(toldEnd(fact), "");
      expect(rest, rest).not.toMatch(/\d/);
      expect(rest, rest).not.toMatch(
        /(?<![가-힣])(한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열) ?(장|점)/,
      );
    }
  });

  it("풀이에 보인 숫자로 다시 셈해도 맞는다: 더한 달 숫자, 바가지 더하기, 스톱 성공·실패, 물은 자리 점수", () => {
    const lessonFacts = LESSON.steps.flatMap(
      (s) => (s.kind === "explain" && END_STEP_FACTS.get(s)) || [],
    );
    const ruleOf = (kind: EndFact["kind"]) => {
      const f = lessonFacts.find((x) => x.kind === kind);
      if (!f) throw new Error(`설명 쪽에 ${kind} 규칙이 없다`);
      return num(f.shown);
    };
    for (const { step, data } of QUIZZES) {
      const facts = END_STEP_FACTS.get(step) ?? [];
      const sums = facts.filter((f) => f.kind === "sum");
      for (const f of sums)
        if (f.kind === "sum" && f.terms)
          expect(
            f.terms.split(" + ").reduce((n, t) => n + Number(t), 0),
            step.explain,
          ).toBe(Number(f.shown));
      const e = data.scene.ending;
      if (e.kind === "stop") {
        // 보인 손패 합 넷으로 스톱 성공·실패를 다시 가린다
        const shown = sums.map((f) => (f.kind === "sum" ? Number(f.shown) : 0));
        expect(shown).toHaveLength(4);
        const mine = shown[e.seat] as number;
        const success = shown.every((v, s) => s === e.seat || v > mine);
        expect(step.explain.includes("스톱 성공이에요")).toBe(success);
      }
      for (const f of facts)
        if (f.kind === "add") {
          const base = sums.find((x) => x.kind === "sum" && x.who === f.who);
          expect(base?.shown ?? f.base).toBe(f.base);
          const rule =
            e.kind === "stop" ? ruleOf("stopBagaji") : ruleOf("outBagaji");
          expect(Number(f.plus)).toBe(rule);
        }
      // 마지막 근거 항목이 물은 자리의 점수이고 정답과 같다
      const last = facts.at(-1);
      expect(last && (last.kind === "score" || last.kind === "add")).toBe(true);
      expect(last?.shown).toBe(step.options[step.answer]);
      if (last?.kind === "score" || last?.kind === "add")
        expect(last.who).toBe(data.ask);
    }
  });
});

describe("질문이 말하는 장면은 그림과 맞는다", () => {
  const NAMES = ["나", "민수", "지은", "현우"];
  it("그림은 자리마다 손패 줄과 뽕 묶음 줄이고, 카드는 장면의 손패·뽕 묶음과 같다", () => {
    for (const { step, data } of QUIZZES) {
      const rows = step.scene?.rows ?? [];
      const want = NAMES.flatMap((name, s) => [
        ...((data.scene.hands[s] ?? []).length > 0
          ? [{ label: name, cards: data.scene.hands[s] }]
          : []),
        ...((data.scene.melds[s] ?? []).length > 0
          ? [{ label: `${name} 뽕`, cards: data.scene.melds[s]?.flat() }]
          : []),
      ]);
      expect(
        rows.map((r) => ({ label: r.label, cards: r.cards.map((c) => c.id) })),
      ).toEqual(want);
    }
  });

  it("그림 속 글(줄 이름·그림 위 글)에는 숫자도 정답 값도 끝난 길 이름도 없다", () => {
    for (const { step } of QUIZZES) {
      const texts = [
        step.scene?.caption ?? "",
        ...(step.scene?.rows ?? []).map((r) => r.label ?? ""),
      ].join(" ");
      expect(texts).not.toMatch(/\d/);
      expect(texts).not.toContain(step.options[step.answer] as string);
      expect(texts).not.toMatch(/스톱|박|약|더미|바가지|자연뽕/);
    }
  });

  /**
   * 엔진 장면 함수는 손패·뽕 묶음 장수를 보지 않는다(엔진이 받지 않는 것은 스톱 조건·뽕 짝·약 모양·끝난 길뿐).
   * 그래서 장수는 이 시험이 본다: 문제 장면과 설명 쪽 그림 장면 모두
   */
  function handShapeProblems(scene: EndScene, all: boolean): string[] {
    const e = scene.ending;
    return scene.hands.flatMap((h, s) => {
      const shape = [h.length, scene.melds[s]?.length ?? 0];
      // 설명 그림은 그리지 않은 자리(손패·뽕 묶음이 모두 없는 자리)를 건너뛴다
      if (!all && shape[0] === 0 && shape[1] === 0) return [];
      const ok =
        e.kind === "yak" && e.seat === s
          ? shape.join() === "6,0"
          : e.kind === "out" && e.seat === s
            ? shape.join() === "0,2"
            : shape.join() === "5,0" || shape.join() === "2,1";
      return ok ? [] : [`${s}번 자리 손패 ${shape[0]}장·뽕 ${shape[1]}번`];
    });
  }

  it("손패 장수는 판에서 나올 수 있는 꼴이다(문제와 설명 그림 모두): 뽕을 안 했으면 다섯 장, 한 번 했으면 두 장, 박한 사람은 두 번 해 없음, 약을 낸 사람은 여섯 장", () => {
    for (const { name, data } of QUIZZES)
      expect(handShapeProblems(data.scene, true), name).toEqual([]);
    const pictured = LESSON.steps.filter(
      (s) => s.kind === "explain" && s.scene,
    );
    expect(pictured.length).toBeGreaterThan(0);
    for (const step of pictured) {
      if (step.kind !== "explain") continue;
      const scene = EXPLAIN_SCENES.get(step);
      if (!scene)
        throw new Error(`장면을 남기지 않은 설명 그림: ${step.title}`);
      expect(handShapeProblems(scene, false), step.title).toEqual([]);
      expect(step.scene?.rows.flatMap((r) => r.cards.map((c) => c.id))).toEqual(
        endPicture(scene).rows.flatMap((r) => r.cards.map((c) => c.id)),
      );
    }
  });

  it("장수 판정은 판에서 나올 수 없는 꼴을 잡는다: 다섯 장인데 뽕을 한 번 한 그림", () => {
    const bad = sceneOf({
      hands: [[4, 4, 4, 2, 9], [], [], []],
      melds: [[[6, 6, 6]]],
      ending: { kind: "deckOut" },
    });
    expect(handShapeProblems(bad, false)).toEqual(["0번 자리 손패 5장·뽕 1번"]);
  });

  it("물음은 끝난 길과 그 자리 이름을 밝힌다", () => {
    for (const { step, data } of QUIZZES) {
      const e = data.scene.ending;
      const text = step.question;
      if (e.kind === "stop") expect(text).toContain("스톱했어요");
      if (e.kind === "out") expect(text).toContain("모두 털어 박했어요");
      if (e.kind === "yak") expect(text).toContain("약 **");
      if (e.kind === "deckOut") expect(text).toContain("더미가 다 떨어져");
      expect(text).toContain(
        data.ask === 0
          ? "내 이번 판 점수"
          : `${NAMES[data.ask]}의 이번 판 점수`,
      );
    }
  });
});

/**
 * 개념마다 그 개념을 가르치는 설명 글. 단원은 아무 차례로 시작할 수 있으니(고정 규칙 1절)
 * 문제가 기대는 사실(그 개념을 모르면 답이 바뀌는 개념 모두)은 이 단원의 설명 쪽에 있어야 한다
 */
const TAUGHT_BY: Record<EndConcept, RegExp> = {
  natural:
    /같은 달 \*\*3장\*\* 이상 모인 달은 \*\*자연뽕\*\*이라고 하고, 자연뽕인 달 카드는 손패 합에 세지 않아요/,
  "natural-three": /같은 달 \*\*2장\*\*\(짝\)은 자연뽕이 아니라 그대로 더해요/,
  "meld-free": /내려놓은 뽕 카드는 손패가 아니라서 손패 합에 세지 않아요/,
  "natural-stop": /누가 더 낮은지 볼 때도 자연뽕을 뺀 손패 합으로 봐요/,
  "stop-alone":
    /스톱한 사람보다 손패 합이 낮거나 같은 사람이 한 명이라도 있으면 스톱 실패예요/,
  "stop-zero": /스톱 성공은 \*\*0점\*\*이에요/,
  "stop-bagaji": /스톱 바가지는 \*\*30점\*\*이에요/,
  "out-bagaji":
    /박 바가지는 \*\*20점\*\*이에요\. 나머지 사람은 손패 합만 받아요/,
  "out-who":
    /마지막 뽕에 쓰인 카드를 버린 사람은 손패 합에 바가지를 더 받아요\.[\s\S]*나머지 사람은 손패 합만 받아요/,
  "yak-score": /약을 낸 사람은 손패 합 대신 약 점수를 받고/,
  "deck-out":
    /더미가 다 떨어졌으면 판이 끝나요\. 이때는 모두 자기 손패 합을 받아요/,
};

describe("단원은 아무 차례로 시작할 수 있다", () => {
  const explainText = LESSON.steps
    .flatMap((s) => (s.kind === "explain" ? s.body : []))
    .join("\n");

  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 모르면 답이 바뀌는 개념은 모두 이 단원 설명 쪽에 있다",
    (_name, { data, step }) => {
      const needed = END_CONCEPTS.filter(
        (c) => !fittingOptions(data, knowingWithout(c)).includes(step.answer),
      );
      expect(needed).toContain(data.concept);
      for (const c of needed) expect(explainText, c).toMatch(TAUGHT_BY[c]);
    },
  );

  it("설명 쪽은 엔진의 약 다섯 모양과 점수를 모두 보이고, 약을 낸 사람을 묻는 문제의 점수는 그 글로 셀 수 있다", () => {
    for (const info of YAK_INFO)
      expect(explainText).toContain(`**${YAK_NAMES[info.kind]}**`);
    for (const { data } of QUIZZES) {
      const e = data.scene.ending;
      if (e.kind !== "yak" || e.seat !== data.ask) continue;
      const yak = findYak(data.scene.hands[e.seat] ?? []);
      if (!yak) throw new Error("약이 아니다");
      const text = YAK_INFO.find((y) => y.kind === yak.kind)?.text ?? "";
      if (yak.kind === "straight")
        expect(text).toContain("여섯 장 합만큼 빼기");
      else expect(text.endsWith(points(yak.value))).toBe(true);
    }
  });
});

describe("글", () => {
  it("설명·물음·해설은 해요체 마침표·물음표 문장이다", () => {
    const texts = LESSON.steps.flatMap((s) =>
      s.kind === "explain" ? s.body : [s.question, s.explain],
    );
    expect(toneProblems(texts)).toEqual([]);
  });

  it("문제 수는 커리큘럼이 정한 15~20개다", () => {
    expect(QUIZZES.length).toBeGreaterThanOrEqual(15);
    expect(QUIZZES.length).toBeLessThanOrEqual(20);
  });
});
