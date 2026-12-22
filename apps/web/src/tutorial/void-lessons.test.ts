// 마이티 중급 2 「없는 무늬 알아내기」(void-lessons.ts). 단원이 가르치는 규칙을 엔진으로 하나씩 확인하고, 정답은 단원 셈을 쓰지
// 않고 구한다: 「없다」는 실제 손에 없고 있다고 보면 지난 턴이 규칙에 어긋나는지, 「알 수 없다」는 있는 판과 없는 판이 모두 있을 수
// 있는지(void-worlds-suite.ts). 문제마다 가르치는 개념 때문에 풀리는지와 겉모습 지름길도 본다.
import {
  type Card,
  type Kiruda,
  playableCards,
  SUITS,
  type Suit,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { lessonTexts, toneProblems } from "@/study/tone";

import { lessonQuizOrders } from "./answer-slots";
import { LESSONS } from "./lessons";
import {
  RECORD_RULES,
  type RecordGame,
  SEAT_NAMES,
  sceneOf,
} from "./mighty-record";
import { answerSpreadFaults, optionShortcutFaults } from "./option-shortcuts";
import { VOID_EXAMPLES, VOID_PROBLEMS, VOID_STEP_DATA } from "./void-lessons";
import {
  BUILDS_ON,
  VOID_CONCEPTS,
  VOID_WRONG,
  type VoidAsked,
  type VoidConcept,
  voidOption,
  voidValue,
  without,
} from "./void-quiz";
import { isSuit, isTheJoker, type Wanted, Worlds } from "./void-worlds-suite";

const LESSON = LESSONS.find((l) => l.id === "void-read");
const QUIZZES = (LESSON?.steps ?? []).flatMap((step, i) => {
  if (step.kind !== "quiz") return [];
  const data = VOID_STEP_DATA.get(step);
  if (!data) throw new Error(`판정 자료가 없는 퀴즈: ${i + 1}쪽`);
  return [
    { step, data, name: `${i + 1}쪽 ${data.asked.kind} ${data.concept}` },
  ];
});
const EACH = QUIZZES.map((q) => [q.name, q] as const);

describe("가르치는 규칙(엔진 `playableCards`, 표준 5마)", () => {
  /** 지금 낼 수 있는 카드. `lead`가 없으면 내가 선이다. `turn`은 1부터 */
  const playable = (
    hand: string,
    {
      lead,
      kiruda = "H",
      turn = 3,
      called = false,
      jokerSuit = null,
    }: {
      lead?: Card;
      kiruda?: Kiruda;
      turn?: number;
      called?: boolean;
      jokerSuit?: Suit | null;
    },
  ) =>
    playableCards(
      { rules: RECORD_RULES, kiruda, trickIndex: turn - 1 },
      hand.split(" ") as Card[],
      { cards: lead ? [lead] : [], jokerSuit, jokerCalled: called },
    ).join(" ");

  it("선 무늬가 있으면 따라 내고, 기루다로 시작한 턴도 같다", () => {
    expect(playable("C5 H2 D9", { lead: "C7" })).toBe("C5");
    expect(playable("C5 H2 D9", { lead: "H7" })).toBe("H2");
    expect(playable("H2 D9", { lead: "C7" })).toBe("H2 D9");
  });

  it("마이티와 조커는 선 무늬가 있어도 낼 수 있다", () => {
    expect(playable("C5 SA JK D9", { lead: "C7" })).toBe("C5 SA JK");
  });

  it("마이티 무늬가 마이티 한 장뿐이어도 그 무늬로 시작하면 마이티나 조커만 낼 수 있다", () => {
    expect(playable("SA H2 D9", { lead: "S7" })).toBe("SA");
    expect(playable("SA JK H2 D9", { lead: "S7" })).toBe("SA JK");
    expect(playable("DA H2 C9", { lead: "D7", kiruda: "S" })).toBe("DA");
  });

  it("조커로 시작한 턴은 부른 무늬를 따라 낸다", () => {
    expect(playable("C5 H2 D9", { lead: "JK", jokerSuit: "D" })).toBe("D9");
  });

  it("조커콜을 당하면 첫 턴이라도 조커만 낼 수 있고 마이티로 대신할 수 없다. 외치지 않았으면 아니다", () => {
    const hand = "C5 SA JK D9";
    expect(playable(hand, { lead: "C3", called: true })).toBe("JK");
    expect(playable(hand, { lead: "C3", called: true, turn: 1 })).toBe("JK");
    expect(playable(hand, { lead: "C3" })).toBe("C5 SA JK");
    expect(
      playable("S5 JK D9", { lead: "S3", called: true, kiruda: "C" }),
    ).toBe("JK");
  });

  it("조커는 첫 턴과 마지막 턴에 낼 수 없어서, 9턴에는 선이라도 조커만 낼 수 있다", () => {
    expect(playable("C5 JK D9", { lead: "C7", turn: 1 })).toBe("C5");
    expect(playable("C5 JK", { lead: "C7", turn: 8 })).toBe("C5 JK");
    expect(playable("C5 JK", { lead: "C7", turn: 9 })).toBe("JK");
    expect(playable("C5 JK", { turn: 9 })).toBe("JK");
    expect(playable("C5 SA", { lead: "C7", turn: 9 })).toBe("C5 SA");
  });

  it("첫 턴은 다른 카드가 있으면 기루다로 시작할 수 없다(커리큘럼에만 적은 드문 경우)", () => {
    expect(playable("H2 D9", { turn: 1 })).toBe("D9");
    expect(playable("H2 H9 JK", { turn: 1 })).toBe("H2 H9 JK");
  });
});

const names = (seats: readonly number[]) => {
  if (seats.length === 0) return "확실한 사람이 없어요";
  return seats.length === 4
    ? "네 사람 모두"
    : seats.map((s) => SEAT_NAMES[s]).join("·");
};
const SYMBOL: Record<Suit, string> = { S: "♠", D: "◆", H: "♥", C: "♣" };

/** 물은 것을 「누구에게 무엇이」 하나씩으로 나눈다 */
function claims(asked: VoidAsked, mighty: Card) {
  if (asked.kind === "seat")
    return SUITS.map((suit) => ({ seat: asked.seat, suit, has: isSuit(suit) }));
  const has: Wanted =
    asked.kind === "suit"
      ? isSuit(asked.suit)
      : asked.kind === "joker"
        ? isTheJoker
        : (card) => card === mighty;
  return [1, 2, 3, 4].map((seat) => ({ seat, suit: null, has }));
}

/**
 * 단원 셈 없이 구한 답. 없는 것이 확실하지 않으면 있는 판과 없는 판을 하나씩 찾고, 그 판이 내게 똑같이 보이는지 본다.
 * 확실히 있는 사람(없는 판이 없음)도 문제로 내지 않으므로 여기서 실패한다
 */
function engineAnswer(game: RecordGame, asked: VoidAsked): string {
  const worlds = new Worlds(game);
  const { record } = sceneOf(game);
  const sure = claims(asked, worlds.mighty).filter(({ seat, suit, has }) => {
    if (worlds.impossible(seat, has)) return true;
    for (const holds of [true, false]) {
      const world = worlds.find(seat, has, holds);
      const what = `${SEAT_NAMES[seat]} ${suit ?? asked.kind} ${holds}`;
      expect(world, what).not.toBeNull();
      expect(sceneOf(world as RecordGame).record, what).toEqual(record);
    }
    return false;
  });
  if (asked.kind !== "seat") return names(sure.map((c) => c.seat));
  return sure.length === 0
    ? "확실한 무늬가 없어요"
    : sure.map((c) => SYMBOL[c.suit as Suit]).join("·");
}

describe("정답과 보기", () => {
  it.each(EACH)("%s: 정답은 엔진 규칙으로 따로 구한 답과 같다", (_n, q) => {
    expect(q.step.options[q.step.answer]).toBe(
      engineAnswer(q.data.game, q.data.asked),
    );
  });

  it("설명에서 짚는 판도 엔진 규칙으로 구한 답과 같다", () => {
    const shown: [RecordGame, VoidAsked][] = [
      [VOID_EXAMPLES.follow, { kind: "seat", seat: 2 }],
      [VOID_EXAMPLES.follow, { kind: "seat", seat: 3 }],
      [VOID_EXAMPLES.follow, { kind: "seat", seat: 4 }],
      [VOID_EXAMPLES.kiruda, { kind: "suit", suit: "C" }],
      [VOID_EXAMPLES.free, { kind: "suit", suit: "D" }],
      [VOID_EXAMPLES.joker, { kind: "joker" }],
      [VOID_EXAMPLES.mighty, { kind: "mighty" }],
    ];
    for (const [game, asked] of shown)
      expect(voidOption(asked, voidValue(sceneOf(game), asked))).toBe(
        engineAnswer(game, asked),
      );
  });

  it.each(EACH)(
    "%s: 오답은 모두 개념 하나를 모르는 셈이나 이름 붙은 틀린 생각이 낸 답이고, 보기는 셋에서 다섯이다",
    (_n, { step, data }) => {
      const named = [
        ...VOID_CONCEPTS.map((c) => optionWithout(data, c)),
        ...VOID_WRONG.flatMap((w) => {
          const v = w.value(data.scene, data.asked);
          return v === null ? [] : [voidOption(data.asked, v)];
        }),
      ];
      for (const [i, o] of step.options.entries())
        if (i !== step.answer) expect(named).toContain(o);
      expect(new Set(step.options).size).toBe(step.options.length);
      expect(step.options.length).toBeGreaterThanOrEqual(3);
      expect(step.options.length).toBeLessThanOrEqual(5);
    },
  );

  it("조커·마이티 문제에서 그 카드는 프렌드 카드가 아니다(주공에게 없는 까닭이 둘이 되지 않는다)", () => {
    for (const { data } of QUIZZES) {
      const mighty = new Worlds(data.game).mighty;
      if (data.asked.kind === "joker") expect(data.game.friend).not.toBe("JK");
      if (data.asked.kind === "mighty")
        expect(data.game.friend).not.toBe(mighty);
    }
  });
});

function optionWithout(
  { scene, asked }: Pick<(typeof QUIZZES)[number]["data"], "scene" | "asked">,
  concept: VoidConcept,
) {
  return voidOption(asked, voidValue(scene, asked, without(concept)));
}

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(EACH)(
    "%s: 그 개념만 모르는 셈은 틀린 보기를, 바탕 개념이 아닌 다른 개념만 모르는 셈은 정답을 고른다",
    (_n, { step, data }) => {
      const right = step.options[step.answer];
      for (const c of VOID_CONCEPTS) {
        const picked = optionWithout(data, c);
        expect(step.options).toContain(picked);
        if (c === data.concept) expect(picked, c).not.toBe(right);
        else if (!BUILDS_ON[data.concept]?.includes(c))
          expect(picked, c).toBe(right);
      }
    },
  );

  it("개념을 모두 묻고, 기루다·부른 무늬·마이티가 ♠A와 ◆A인 경우를 모두 묻는다", () => {
    expect(new Set(QUIZZES.map((q) => q.data.concept))).toEqual(
      new Set(VOID_CONCEPTS),
    );
    expect(QUIZZES).toHaveLength(Object.values(VOID_PROBLEMS).flat().length);
    for (const { asked, game } of VOID_PROBLEMS.kiruda)
      expect(asked).toEqual({ kind: "suit", suit: game.goal[0] });
    const mighty = QUIZZES.filter((q) => q.data.concept === "mightySuit");
    expect(new Set(mighty.map((q) => new Worlds(q.data.game).mighty))).toEqual(
      new Set(["SA", "DA"]),
    );
  });

  it("마이티를 낸 경우와 조커를 낸 경우를 모두 묻고, 조커콜에 마이티를 낸 사람이 있는 문제가 있다", () => {
    const free = QUIZZES.filter((q) => q.data.concept === "free").map((q) =>
      q.step.explain.includes("마이티라 ") ? "마이티" : "조커",
    );
    expect(new Set(free)).toEqual(new Set(["마이티", "조커"]));
    expect(
      QUIZZES.filter((q) =>
        q.step.explain.includes("조커 대신 마이티를 낼 수도 없어요"),
      ),
    ).toHaveLength(1);
  });
});

describe("지름길: 보기 겉모습만 보는 풀이", () => {
  // 화면(LessonPlayer)과 같은 셈으로 정한 보기 차례
  const orders = lessonQuizOrders(LESSONS).get("void-read") ?? [];
  const problems = (LESSON?.steps ?? []).flatMap((step, i) => {
    const order = orders[i];
    return step.kind === "quiz" && order
      ? [
          {
            options: order.map((o) => step.options[o] as string),
            answer: order.indexOf(step.answer),
          },
        ]
      : [];
  });

  it("보기 글로 고르거나 빼는 풀이와 정답 쏠림이 기준 안이다", () => {
    expect(problems).toHaveLength(QUIZZES.length);
    expect(optionShortcutFaults(problems)).toEqual([]);
    expect(answerSpreadFaults(problems)).toEqual([]);
  });

  it("「알 수 없다」가 정답인 문제와 아닌 문제가 섞여 있다", () => {
    const unsure = QUIZZES.filter((q) =>
      q.step.options[q.step.answer]?.startsWith("확실한"),
    ).length;
    expect(unsure).toBeGreaterThanOrEqual(4);
    expect(unsure).toBeLessThan(QUIZZES.length / 2);
  });
});

describe("글", () => {
  it("설명·물음·풀이는 해요체 마침표 문장이다", () => {
    expect(LESSON).toBeDefined();
    // 단원 요약은 목록의 이름표라 문장이 아니다
    const texts = lessonTexts(LESSON ? [LESSON] : []).slice(1);
    expect(toneProblems(texts)).toEqual([]);
  });

  it.each(EACH)(
    "%s: 풀이는 틀린 보기에 든 사람과 무늬가 왜 아닌지까지 말한다",
    (_n, { step }) => {
      const wrong = step.options.filter(
        (o, i) => i !== step.answer && !/^(확실한|네 사람)/.test(o),
      );
      for (const part of wrong.flatMap((o) => o.split("·")))
        expect(step.explain).toContain(part);
    },
  );
});
