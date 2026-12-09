// 화투패 익히기 단원(card-lessons.ts)의 정답·숫자·장면을 카드 자료와 엔진으로 다시 확인하고,
// 퀴즈마다 가르치는 개념 하나만 모르는 풀이로는 정답이 나오지 않는지 본다(고정 규칙 1절 「문제는 그 개념 때문에 풀린다」).
import {
  CHEONGDAN,
  CHODAN,
  cardOf,
  GODORI,
  HONGDAN,
  HWATU_DECK,
  type HwatuCard,
  sameMonth,
} from "@game/hwatu";
import { createNyrongppongScenario, handValue } from "@game/nyrongppong-engine";
import { describe, expect, it } from "vitest";

import { toneProblems } from "@/study/tone";

import {
  answerText,
  type CardLesson,
  type Explain,
  hwatuCardLessons,
  type Quiz,
  STEP_FACTS,
  STEP_QUIZ,
  type Step,
} from "./card-lessons";
import {
  answerIndex,
  CARD_CONCEPTS,
  type CardConcept,
  type CardFact,
  type CardQuiz,
  type CardSet,
  FULL,
  fittingOptions,
  type Judge,
  KIND_LABELS,
  toldCard,
  without,
} from "./card-quiz";
import { nyrongppongCardLessons } from "./hand-lessons";
import type { HandAsk } from "./hand-quiz";
import { HWATU_CARD_IDS, NYRONGPPONG_CARD_IDS } from "./ids";

const HWATU_CARD_LESSONS = hwatuCardLessons();
const NYRONGPPONG_CARD_LESSONS = nyrongppongCardLessons();
/** 모든 화투패 익히기 단원(열두 달은 세 게임이 같은 단원 하나를 쓴다) */
const ALL_CARD_LESSONS = [
  ...new Set([...HWATU_CARD_LESSONS, ...NYRONGPPONG_CARD_LESSONS]),
];

/** 단원마다 퀴즈 단계와 판정 자료·판정 함수(정답을 정한 함수 그대로) */
const QUIZZES = ALL_CARD_LESSONS.flatMap((lesson) =>
  lesson.steps.flatMap((step, i) => {
    if (step.kind !== "quiz") return [];
    const judged = STEP_QUIZ.get(step);
    if (!judged) throw new Error(`판정 자료가 없는 퀴즈: ${lesson.id} ${i}`);
    // 공통 물음(Ask)은 나이롱뽕 물음(HandAsk)에 들어 있다
    const data = judged.data as CardQuiz<HandAsk>;
    const judge = judged.judge as Judge<HandAsk>;
    return [{ lesson, step, data, judge, name: `${lesson.id} ${i + 1}쪽` }];
  }),
);

/* ---------- 카드 자료로 따로 세기(단원 코드의 묶음 함수를 쓰지 않는다) ---------- */

const MEMBERS: Record<CardSet, (c: HwatuCard) => boolean> = {
  gwang: (c) => c.id.endsWith("g"),
  animal: (c) => c.id.endsWith("a"),
  ribbon: (c) => c.id.endsWith("r"),
  pi: (c) => /[pqd]$/.test(c.id),
  ssangpi: (c) => c.id.endsWith("d"),
  bigwang: (c) => c.id === "12g",
  godori: (c) => (GODORI as readonly string[]).includes(c.id),
  gukjin: (c) => c.id === "09a",
  hongdan: (c) => (HONGDAN as readonly string[]).includes(c.id),
  cheongdan: (c) => (CHEONGDAN as readonly string[]).includes(c.id),
  chodan: (c) => (CHODAN as readonly string[]).includes(c.id),
  bitti: (c) => c.id === "12r",
};
const monthsWith = (set: CardSet) =>
  [...new Set(HWATU_DECK.filter(MEMBERS[set]).map((c) => c.month))].sort(
    (a, b) => a - b,
  );
const ALL_MONTHS = [...new Set(HWATU_DECK.map((c) => c.month))].sort(
  (a, b) => a - b,
);
const perMonth = () => {
  const counts = ALL_MONTHS.map(
    (m) => HWATU_DECK.filter((c) => c.month === m).length,
  );
  expect(new Set(counts).size).toBe(1);
  return counts[0] as number;
};

/** 엔진이 같은 달 k장부터 자연뽕으로 세나: 손패 값을 더할 때 그 달이 빠지는 가장 적은 장수 */
function bundleFromHandValue(): number {
  const four = HWATU_DECK.filter((c) => c.month === 4).map((c) => c.id);
  for (let k = 1; k <= four.length; k++)
    if (handValue([...four.slice(0, k), "10p"]) === 10) return k;
  throw new Error("자연뽕이 없다");
}

/** 엔진 장면(뽕 응답 창을 연 장면)이 나에게 묻는 가장 적은 같은 달 장수 */
function needFromOpenCall(): number {
  const same = HWATU_DECK.filter((c) => c.month === 9 && c.id !== "09p").map(
    (c) => c.id,
  );
  for (let k = 1; k <= same.length; k++) {
    const state = createNyrongppongScenario({
      hands: [same.slice(0, k), ["01p", "02p"]],
      openCall: { from: 1, card: "09p" },
    });
    if (state.call?.responses.some((r) => r.seat === 0)) return k;
  }
  throw new Error("뽕 응답 창이 열리지 않는다");
}

const monthText = (ms: readonly number[]) => `${ms.join("·")}월`;

/** 근거 항목의 대상을 따로 세어 보일 값과 같은 꼴로 적는다 */
function computed(fact: CardFact): string {
  switch (fact.kind) {
    case "total":
      return `${HWATU_DECK.length}장`;
    case "span":
      return `${ALL_MONTHS[0]}월부터 ${ALL_MONTHS.at(-1)}월까지`;
    case "perMonth":
      return `${perMonth()}장`;
    case "floorMax":
      return `${perMonth() - 1}장`;
    case "count":
      return `${HWATU_DECK.filter(MEMBERS[fact.set]).length}장`;
    case "monthsOf":
      return monthText(monthsWith(fact.set));
    case "monthsWithout":
      return monthText(
        ALL_MONTHS.filter((m) => !monthsWith(fact.set).includes(m)),
      );
    case "month":
      return `${fact.month}월`;
    case "range":
      return `${fact.from}월부터 ${fact.to}월까지`;
    case "bundle":
      return `${bundleFromHandValue()}장`;
    case "need":
      return `${needFromOpenCall()}장`;
    case "held":
      return `${fact.hand.filter((id) => cardOf(id).month === fact.month).length}장`;
  }
}

/** 단계의 글(제목·본문·물음·해설) */
function stepTexts(step: Step): string[] {
  if (step.kind === "explain") return [step.title, ...step.body];
  if (step.kind === "quiz") return [step.question, step.explain];
  return [];
}

/** 글에서 근거 항목이 채운 자리를 하나씩 지운 나머지 */
function leftover(texts: readonly string[], facts: readonly CardFact[]) {
  let rest = texts.join("\n");
  for (const fact of facts) rest = rest.replace(toldCard(fact), "");
  return rest;
}

/** 굵은 글씨로 적은 숫자 하나(「**5장**」의 5) */
const shownNumber = (fact: CardFact) => Number(fact.shown.replace(/\D/g, ""));

const allFacts = ALL_CARD_LESSONS.flatMap((l) =>
  l.steps.flatMap((s) => STEP_FACTS.get(s) ?? []),
);

/* ---------- 시험 ---------- */

describe("정답은 카드 자료와 엔진으로 정한 하나다", () => {
  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 모든 개념을 아는 풀이와 맞는 보기는 단원 정답 하나뿐이다",
    (_name, { step, data, judge }) => {
      expect(fittingOptions(data, FULL, judge)).toEqual([step.answer]);
      expect(answerIndex(data, judge)).toBe(step.answer);
    },
  );

  it("보기 글은 판정 자료에서 만든 글과 같고 서로 다르다", () => {
    for (const { step, data } of QUIZZES) {
      expect(step.options).toEqual(
        data.options.map((o) => answerText(data.ask, o)),
      );
      expect(new Set(step.options).size).toBe(step.options.length);
    }
  });

  it("짝 고르기 정답은 손패 카드와 같은 달(sameMonth)인 카드 모두다", () => {
    for (const { step, data } of QUIZZES) {
      if (data.ask.kind !== "pick" || data.ask.what.kind !== "pair") continue;
      const { cards, what } = data.ask;
      const tags = cards.flatMap((id, i) =>
        sameMonth(id, what.hand) ? ["가나다라마바"[i]] : [],
      );
      expect(step.options[step.answer]).toBe(
        tags.length > 0 ? tags.join("·") : "짝 없음",
      );
    }
  });

  it("정답 자리가 한쪽으로 몰리지 않는다(늘 첫 보기를 골라서는 반도 못 맞힌다)", () => {
    const first = QUIZZES.filter((q) => q.step.answer === 0).length;
    expect(first).toBeLessThan(QUIZZES.length / 2 + 4);
  });
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(QUIZZES.map((q) => [q.name, q.data.concept, q] as const))(
    "%s(%s): 그 개념만 모르는 풀이로는 정답 하나가 나오지 않는다",
    (_name, concept, { step, data, judge }) => {
      expect(fittingOptions(data, without(concept), judge)).not.toEqual([
        step.answer,
      ]);
    },
  );

  it("개념마다 퀴즈가 있다", () => {
    const taught = new Set(QUIZZES.map((q) => q.data.concept));
    expect(CARD_CONCEPTS.filter((c) => !taught.has(c))).toEqual([]);
  });

  it("종류를 모르는 풀이는 실제로 틀린 보기를 고른다(학이 그려진 광을 열끗으로)", () => {
    const quiz = QUIZZES.find((q) => q.data.concept === "gwang-mark");
    if (!quiz) throw new Error("광 표시 퀴즈가 없다");
    const picked = fittingOptions(
      quiz.data,
      without("gwang-mark"),
      quiz.judge,
    ).map((i) => quiz.step.options[i]);
    expect(picked).toEqual(["열끗"]);
  });
});

/**
 * 단원 글이 세운 종류의 포함 관계: 광·열끗·띠·피 네 갈래이고, 쌍피는 피 가운데 「쌍」 도장이 찍힌 카드다.
 * 판정 모델과 따로, 카드 자료 글자(g·a·r·p/q/d)로 「이 이름이 이 카드에 맞나」를 센다
 */
const DEFINED: Record<string, (id: string) => boolean> = {
  광: (id) => id.endsWith("g"),
  열끗: (id) => id.endsWith("a"),
  띠: (id) => id.endsWith("r"),
  피: (id) => /[pqd]$/.test(id),
  쌍피: (id) => id.endsWith("d"),
};

describe("종류의 포함 관계는 단원 글과 판정이 같다", () => {
  it("단원 글은 「쌍」 도장 카드도 피라고 말하고, 판정의 종류 이름은 그 네 갈래뿐이다", () => {
    const kinds = HWATU_CARD_LESSONS.find((l) => l.id === "hwatu-kinds");
    const text = (kinds?.steps ?? [])
      .flatMap((s) => (s.kind === "explain" ? s.body : []))
      .join("\n");
    expect(text).toContain("「쌍」 도장이 찍힌 카드도 피예요");
    expect(text).toContain(
      "피 가운데 오른쪽 위에 금테 두른 검은 도장 「쌍」이 찍힌 카드를 **쌍피**라고 해요",
    );
    expect([...KIND_LABELS]).toEqual(["광", "열끗", "띠", "피"]);
    // 쌍피는 모두 피이고(포함), 판정도 쌍피 카드의 종류를 피로 본다
    for (const card of HWATU_DECK.filter((c) => DEFINED.쌍피?.(c.id)))
      expect(DEFINED.피?.(card.id)).toBe(true);
  });

  it("종류를 묻는 퀴즈는 보기 가운데 단원 정의로 맞는 것이 꼭 하나다(정답의 상위 갈래가 보기에 없다)", () => {
    for (const { step, data } of QUIZZES) {
      if (data.ask.kind !== "kind") continue;
      const card = data.ask.card;
      const right = step.options.filter((o) => DEFINED[o]?.(card) === true);
      expect(right, `${card} ${step.options}`).toEqual([
        step.options[step.answer],
      ]);
    }
  });

  it("쌍피 고르기 퀴즈의 정답은 단원 정의로 쌍피인 카드 모두다", () => {
    const pick = QUIZZES.find(
      (q) =>
        q.data.ask.kind === "pick" &&
        q.data.ask.what.kind === "set" &&
        q.data.ask.what.set === "ssangpi",
    );
    if (pick?.data.ask.kind !== "pick") throw new Error("쌍피 고르기가 없다");
    const want = pick.data.ask.cards.flatMap((id, i) =>
      DEFINED.쌍피?.(id) ? ["가나다라마바"[i]] : [],
    );
    expect(pick.step.options[pick.step.answer]).toBe(want.join("·"));
  });
});

describe("글 속 숫자는 근거 항목이 채우고, 그 값을 다시 센다", () => {
  it.each(allFacts.map((f) => [toldCard(f), f] as const))(
    "%s",
    (_told, fact) => {
      expect(computed(fact)).toBe(fact.shown);
    },
  );

  it("근거 항목이 채운 자리를 지우면 숫자도 장수 낱말도 남지 않는다", () => {
    for (const lesson of ALL_CARD_LESSONS)
      for (const step of lesson.steps) {
        const rest = leftover(stepTexts(step), STEP_FACTS.get(step) ?? []);
        expect(rest, rest).not.toMatch(/\d/);
        expect(rest, rest).not.toMatch(
          /(한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열|열두) ?(장|달|가지)/,
        );
      }
    for (const lesson of ALL_CARD_LESSONS)
      expect(`${lesson.title} ${lesson.summary}`).not.toMatch(/\d/);
  });

  it("글에 보인 장수로 다시 셈해도 맞는다: 광·열끗·띠·피를 더하면 전체, 달 수 × 달마다 장수 = 전체", () => {
    const count = (set: CardSet) => {
      const f = allFacts.find((x) => x.kind === "count" && x.set === set);
      if (!f) throw new Error(`글에 ${set} 장수가 없다`);
      return shownNumber(f);
    };
    const total = allFacts.find((f) => f.kind === "total");
    const each = allFacts.find((f) => f.kind === "perMonth");
    const span = allFacts.find((f) => f.kind === "span");
    if (!total || !each || !span) throw new Error("전체·달 장수 글이 없다");
    const [from, to] = (span.shown.match(/\d+/g) ?? []).map(Number);
    expect(
      count("gwang") + count("animal") + count("ribbon") + count("pi"),
    ).toBe(shownNumber(total));
    expect(((to as number) - (from as number) + 1) * shownNumber(each)).toBe(
      shownNumber(total),
    );
    const floor = allFacts.find((f) => f.kind === "floorMax");
    if (!floor) throw new Error("바닥 장수 글이 없다");
    expect(shownNumber(floor)).toBe(shownNumber(each) - 1);
  });

  it("달 범위 제목은 그 쪽 그림의 달 줄과 같다", () => {
    for (const lesson of ALL_CARD_LESSONS)
      for (const step of lesson.steps) {
        const range = (STEP_FACTS.get(step) ?? []).find(
          (f) => f.kind === "range",
        );
        if (range?.kind !== "range" || step.kind !== "explain") continue;
        const months = (step.scene?.rows ?? []).map(
          (r) => cardOf(r.cards[0]?.id ?? "").month,
        );
        expect(months).toEqual(
          ALL_MONTHS.filter((m) => m >= range.from && m <= range.to),
        );
      }
  });
});

describe("질문이 말하는 장면은 그림과 맞는다", () => {
  const sceneOf = (step: Quiz) => step.scene?.rows ?? [];
  const tagsOf = (step: Quiz) =>
    sceneOf(step).flatMap((r) => r.cards.flatMap((c) => (c.tag ? [c] : [])));

  it("보기 글자가 가리키는 카드는 판정 자료의 카드와 같은 차례다", () => {
    for (const { step, data } of QUIZZES) {
      const cards =
        data.ask.kind === "pick" || data.ask.kind === "months"
          ? data.ask.cards
          : [];
      expect(tagsOf(step).map((c) => c.id)).toEqual([...cards]);
      expect(tagsOf(step).map((c) => c.tag)).toEqual(
        cards.map((_, i) => "가나다라마바"[i]),
      );
    }
  });

  it("보기에 나오는 글자는 모두 그림에 있다", () => {
    for (const { step } of QUIZZES) {
      const shown = new Set(tagsOf(step).map((c) => c.tag));
      for (const option of step.options)
        for (const tag of option.match(
          /(?<![가-힣])[가나다라마바](?![가-힣])/g,
        ) ?? [])
          expect(shown, `${step.question} ${option}`).toContain(tag);
    }
  });

  it("「숫자를 가린」 달 퀴즈는 숫자를 가리고 카드 이름을 화면 읽기에 넣지 않는다", () => {
    for (const { step, data } of QUIZZES) {
      if (data.ask.kind !== "months") continue;
      expect(step.question).toContain("숫자를 가린");
      expect(tagsOf(step).every((c) => c.hideMonth)).toBe(true);
      expect(step.scene?.secret).toBe(true);
    }
  });

  it("종류·이름을 묻는 퀴즈는 카드 이름(답)을 화면 읽기에 넣지 않는다", () => {
    for (const { step, data } of QUIZZES)
      if (
        data.ask.kind === "kind" ||
        (data.ask.kind === "pick" && data.ask.what.kind === "set")
      )
        expect(step.scene?.secret).toBe(true);
  });

  it("「모두 광」·「모두 열끗」이라고 말한 그림은 정말 모두 그 종류다", () => {
    for (const { step } of QUIZZES) {
      const kind = step.question.match(/모두 (광|열끗)이에요/)?.[1];
      if (!kind) continue;
      const letter = kind === "광" ? "g" : "a";
      expect(
        sceneOf(step).flatMap((r) => r.cards.map((c) => c.id.at(-1))),
      ).toEqual(sceneOf(step).flatMap((r) => r.cards.map(() => letter)));
    }
  });

  it("손패·바닥·버린 카드 그림은 판정 자료와 같다", () => {
    for (const { step, data } of QUIZZES) {
      const rows = Object.fromEntries(
        sceneOf(step).map((r) => [r.label, r.cards.map((c) => c.id)]),
      );
      if (data.ask.kind === "pick" && data.ask.what.kind === "pair") {
        const hand = rows["손패"] ?? rows["고른 카드"];
        expect(hand).toEqual([data.ask.what.hand]);
      }
      if (data.ask.kind === "call") {
        expect(rows["버린 카드"]).toEqual([data.ask.discard]);
        expect(rows["내 손패"]).toEqual([...data.ask.hand]);
      }
      if (data.ask.kind === "bundle")
        expect(rows["손패"]).toEqual([...data.ask.hand]);
    }
  });
});

/**
 * 개념마다 그 개념을 가르치는 설명 글. 단원은 아무 차례로 시작할 수 있으니(고정 규칙 1절)
 * 퀴즈가 기대는 사실은 그 퀴즈가 든 단원의 설명 쪽에 있어야 한다
 */
const TAUGHT_BY: Record<CardConcept, RegExp> = {
  picture: /같은 달 카드는 같은 꽃이나 나무를 바탕으로/,
  ssari:
    /검은 잎이 위에서 늘어지면 흑싸리, 붉은 잎이 휘어진 가지에 붙으면 홍싸리/,
  "odd-picture":
    /11월 오동\*\*에는 오동잎이 \*\*붉은\*\* 카드가, \*\*12월 비\*\*에는 버들 대신 \*\*번개와 북/,
  "gwang-mark": /「光」 표시가 있으면 광이에요/,
  animal: /\*\*열끗\*\*은 「光」 표시 없이 동물이나 물건/,
  ribbon: /\*\*띠\*\*는 긴 끈/,
  "ssang-mark": /도장 「쌍」이 찍힌 카드를 \*\*쌍피\*\*/,
  pi: /\*\*피\*\*는 꽃이나 나무 바탕만/,
  "gwang-months": /광이 있는 달은 \*\*1·3·8·11·12월/,
  "ribbon-months": /띠가 없는 달은 \*\*8·11월/,
  bigwang: /\*\*12월 비\*\*의 광을 \*\*비광\*\*/,
  godori: /고도리 새가 있는 달은 \*\*2·4·8월[\s\S]*도 새지만 고도리가 아니에요/,
  gukjin: /\*\*9월 국화\*\*의 열끗을 \*\*국진\*\*/,
  bitti:
    /\*\*비띠\*\*\)도 글씨 없는 붉은 끈이지만 홍단·청단·초단 어디에도 들지 않아요/,
  cheongdan: /\*\*청단\*\*은 푸른 끈에 「청단」/,
  "chodan-months": /초단이 있는 달은 \*\*4·5·7월/,
  "same-month":
    /둘 다 「光」 표시가 있거나, 둘 다 동물이 그려졌거나, 둘 다 바탕만 있는 카드\)라도 달이 다르면 짝이 아니에요/,
  "all-pairs": /여럿이면 모두 짝이에요/,
  bundle: /같은 달 \*\*3장\*\* 이상 모인 달은 \*\*자연뽕\*\*/,
  "need-two":
    /같은 달 카드를 \*\*2장\*\* 이상 손패에 들고 있으면 \*\*뽕\*\*을 부를 수 있어요/,
};

describe("단원은 아무 차례로 시작할 수 있다", () => {
  const explainText = (lesson: CardLesson) =>
    lesson.steps
      .filter((s): s is Explain => s.kind === "explain")
      .flatMap((s) => s.body)
      .join("\n");

  it.each(QUIZZES.map((q) => [q.name, q.data.concept, q] as const))(
    "%s(%s): 정답에 필요한 사실이 같은 단원 설명 쪽에 있다",
    (_name, concept, { lesson }) => {
      expect(explainText(lesson)).toMatch(TAUGHT_BY[concept]);
    },
  );

  it("숫자를 가린 달 퀴즈의 카드는 같은 단원 설명 그림에 같은 달·같은 바탕으로 나온다", () => {
    const odd = (id: string) => /d$/.test(id);
    for (const { lesson, data } of QUIZZES) {
      if (data.ask.kind !== "months") continue;
      const shown = lesson.steps.flatMap((s) =>
        s.kind === "explain"
          ? (s.scene?.rows ?? []).flatMap((r) => r.cards.map((c) => c.id))
          : [],
      );
      for (const id of data.ask.cards)
        expect(
          shown.some((s) => sameMonth(s, id) && odd(s) === odd(id)),
          id,
        ).toBe(true);
    }
  });
});

describe("나이롱뽕 규칙을 말하는 글은 엔진과 같다", () => {
  it("자연뽕 설명 그림의 손패: 판 끝 셈(handValue)은 자연뽕인 달을 빼고 나머지 달 숫자만 더한다", () => {
    const page = NYRONGPPONG_CARD_LESSONS.flatMap((l) => l.steps).find(
      (s): s is Explain => s.kind === "explain" && s.title === "손패 안의 짝",
    );
    if (!page) throw new Error("손패 안의 짝 쪽이 없다");
    expect(page.body.join(" ")).toContain("자연뽕인 달은 더하지 않아요");
    const hand = page.scene?.rows[0]?.cards.map((c) => c.id) ?? [];
    // 4월 석 장(자연뽕)은 빼고 10월 두 장과 2월 한 장만 더한다
    expect(handValue(hand)).toBe(10 + 10 + 2);
  });
});

describe("세 게임이 여는 단원", () => {
  it("고스톱·민화투는 열두 달·종류·이름·바닥 짝, 나이롱뽕은 열두 달·손패 짝(진도·단원 수가 보는 id 목록과 같다)", () => {
    expect(HWATU_CARD_LESSONS.map((l) => l.id)).toEqual([
      "hwatu-months",
      "hwatu-kinds",
      "hwatu-named",
      "hwatu-pairs",
    ]);
    expect(NYRONGPPONG_CARD_LESSONS.map((l) => l.id)).toEqual([
      "hwatu-months",
      "hwatu-hand-pairs",
    ]);
    expect(HWATU_CARD_LESSONS.map((l) => l.id)).toEqual([...HWATU_CARD_IDS]);
    expect(NYRONGPPONG_CARD_LESSONS.map((l) => l.id)).toEqual([
      ...NYRONGPPONG_CARD_IDS,
    ]);
  });

  it("같은 id 열두 달은 세 게임이 같은 단원 하나를 쓰고, 나이롱뽕 카드 값은 손패 짝 단원 첫 쪽이다", () => {
    expect(NYRONGPPONG_CARD_LESSONS[0]).toBe(HWATU_CARD_LESSONS[0]);
    expect(NYRONGPPONG_CARD_LESSONS[1]?.steps[0]).toMatchObject({
      kind: "explain",
      title: "달 숫자가 곧 카드 값",
    });
  });
});

describe("글", () => {
  it("설명·물음·해설은 해요체 마침표·물음표 문장이다", () => {
    const texts = ALL_CARD_LESSONS.flatMap((l) =>
      l.steps.flatMap((s) =>
        s.kind === "explain"
          ? s.body
          : s.kind === "quiz"
            ? [s.question, s.explain]
            : [],
      ),
    );
    expect(toneProblems(texts)).toEqual([]);
  });
});
