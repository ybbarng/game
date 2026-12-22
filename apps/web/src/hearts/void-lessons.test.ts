// 하트 중급 2 「없는 무늬와 넘긴 카드로 알아내기」(void-lessons.ts). 정답은 단원의 셈(void-quiz.ts)을 부르지 않고, 내 화면이 똑같은
// 판을 빠짐없이 따져(hearts-exact-suite.ts) 구한다. 설명 쪽이 표를 두고 하는 말도 같은 방법으로 확인한다. 문제마다 가르치는 개념
// 하나 때문에 풀리는지(물음이 알려 준 앞 개념은 빼고), 겉모습 지름길로 풀리지 않는지도 본다.
import { playableCards } from "@game/hearts-engine";
import type { Card, Suit } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { lessonTexts, toneProblems } from "@/study/tone";
import { lessonQuizOrders } from "@/tutorial/answer-slots";
import {
  asideGroups,
  asideShortcutFaults,
} from "@/tutorial/aside-shortcuts-suite";
import {
  answerSpreadFaults,
  optionShortcutFaults,
} from "@/tutorial/option-shortcuts";

import { ExactWorlds } from "./hearts-exact-suite";
import { type HeartsGame, replayGame } from "./hearts-record";
import { HEARTS_LESSONS, HEARTS_TUTORIAL_RULES } from "./tutorial";
import {
  DUMP_TELLS,
  VOID_EXAMPLE,
  VOID_PROBLEMS,
  VOID_STEP_DATA,
} from "./void-lessons";
import {
  VOID_CONCEPTS,
  VOID_WRONG,
  type VoidAsked,
  voidOption,
  voidValue,
  without,
} from "./void-quiz";

const LESSON = HEARTS_LESSONS.find((l) => l.id === "hearts-void");
const QUIZZES = (LESSON?.steps ?? []).flatMap((s, i) => {
  if (s.kind !== "quiz") return [];
  const data = VOID_STEP_DATA.get(s);
  if (!data) throw new Error(`판정 자료가 없는 퀴즈: ${i + 1}쪽`);
  return [
    { step: s, data, name: `${i + 1}쪽 ${data.asked.kind} ${data.concept}` },
  ];
});
const EACH = QUIZZES.map((q) => [q.name, q] as const);

const NAMES = ["나", "민준", "서연", "지호"];
const SUITS: [Suit, string][] = [
  ["C", "♣"],
  ["D", "◆"],
  ["S", "♠"],
  ["H", "♥"],
];
const people = (seats: number[]) =>
  seats.length === 0
    ? "확실한 사람이 없어요"
    : seats.length === 3
      ? "세 사람 모두"
      : seats.map((s) => NAMES[s]).join("·");

/** 내 화면이 똑같은 판을 모두 따져 구한 답 */
function exactAnswer(game: HeartsGame, asked: VoidAsked): string {
  const worlds = new ExactWorlds(game);
  switch (asked.kind) {
    case "who":
      return people([1, 2, 3].filter((s) => worlds.lacks(s, asked.suit)));
    case "what": {
      const none = SUITS.filter(([s]) => worlds.lacks(asked.seat, s));
      return none.length === 0
        ? "확실한 무늬가 없어요"
        : none.map(([, symbol]) => symbol).join("·");
    }
    case "has": {
      const { has, none } = worlds.withSuit(asked.seat, asked.suit);
      if (has && none) return "알 수 없어요";
      return has ? "꼭 있어요" : "꼭 없어요";
    }
    case "card":
      return people(worlds.holders(asked.card));
    case "dump": {
      // 물음이 「내가 넘겨서 ○○ 손에 있어요」라고 하니 정말 그래야 한다
      if (worlds.holders(asked.card).join() !== `${asked.seat}`)
        return "그 사람 손에 없는 카드";
      const can = worlds.canPlay(asked.seat, asked.suit, asked.card);
      if (can.size > 1) return "알 수 없어요";
      return can.has(true) ? "버릴 수 있어요" : "버릴 수 없어요";
    }
  }
}

describe("가르치는 규칙(엔진)", () => {
  const can = (
    hand: Card[],
    led: Card | null,
    { turn = 5, broken = false } = {},
  ) =>
    playableCards(
      HEARTS_TUTORIAL_RULES,
      hand,
      { leader: 1, plays: led ? [{ seat: 1, card: led }] : [] },
      turn - 1,
      broken,
    );

  it("선 무늬가 있으면 따라 내야 하고, 없으면 하트가 깨지기 전에도 하트와 ♠Q를 버릴 수 있다", () => {
    expect(can(["D4", "H3", "SQ"], "DK")).toEqual(["D4"]);
    expect(can(["C4", "H3", "SQ"], "DK")).toEqual(["C4", "H3", "SQ"]);
  });

  it("첫 턴에는 하트와 ♠Q를 버릴 수 없다", () => {
    expect(can(["D4", "H3", "SQ"], "C2", { turn: 1 })).toEqual(["D4"]);
  });

  it("하트가 깨지기 전에는 손에 하트만 남아야 하트로 시작할 수 있고, 깨진 뒤에는 아무나 시작할 수 있다", () => {
    expect(can(["H3", "H9"], null)).toEqual(["H3", "H9"]);
    expect(can(["H3", "D4"], null)).toEqual(["D4"]);
    expect(can(["H3", "SQ"], null)).toEqual(["SQ"]);
    expect(can(["H3", "D4"], null, { broken: true })).toEqual(["H3", "D4"]);
  });

  it("카드를 더 쥐었다고 막히던 수가 풀리지 않는다(빠짐없이 따지는 근거)", () => {
    const deck: Card[] = ["C4", "D4", "S4", "SQ", "H3", "H9"];
    const leads: (Card | null)[] = [null, "CK", "DK", "SK", "HK"];
    for (const turn of [1, 5])
      for (const broken of [false, true])
        for (const led of leads)
          for (let bits = 1; bits < 2 ** deck.length; bits++) {
            const hand = deck.filter((_, i) => bits & (1 << i));
            for (const card of hand) {
              // 손 전체로 낼 수 있다 = 나머지 카드 한 장씩과 짝지어도 모두 낼 수 있다
              const each = hand.every((other) =>
                can([...new Set([card, other])], led, {
                  turn,
                  broken,
                }).includes(card),
              );
              expect(
                can(hand, led, { turn, broken }).includes(card),
                `${turn}턴 ${led} ${hand} ${card}`,
              ).toBe(each);
            }
          }
  });
});

describe("정답과 보기", () => {
  it.each(EACH)("%s: 정답은 가능한 판을 모두 따진 답과 같다", (_n, q) => {
    expect(q.step.options[q.step.answer]).toBe(
      exactAnswer(q.data.game, q.data.asked),
    );
  });

  it.each(EACH)(
    "%s: 오답은 개념 하나를 모르는 셈이나 이름 붙은 틀린 생각이 낸 값이고, 보기는 셋이나 넷이다",
    (_n, { step: s, data: { scene, asked, tells } }) => {
      const named = [
        ...VOID_CONCEPTS.map((c) => voidValue(scene, asked, without(c, tells))),
        ...VOID_WRONG.map((w) => w.value(scene, asked)),
      ].flatMap((v) => (v === null ? [] : [voidOption(asked, v)]));
      for (const [i, o] of s.options.entries())
        if (i !== s.answer) expect(named).toContain(o);
      expect(new Set(s.options).size).toBe(s.options.length);
      expect([3, 4]).toContain(s.options.length);
    },
  );
});

describe("문제가 가르치는 개념", () => {
  it.each(EACH)(
    "%s: 그 개념만 모르면 틀리고, 다른 개념만 모르면 맞는다",
    (_n, { step: s, data: { scene, asked, tells, concept } }) => {
      expect(
        VOID_CONCEPTS.filter(
          (c) =>
            voidOption(asked, voidValue(scene, asked, without(c, tells))) !==
            s.options[s.answer],
        ),
      ).toEqual([concept]);
    },
  );

  it.each(EACH.filter(([, q]) => q.data.tells.length > 0))(
    "%s: 물음이 알려 주는 앞 개념은 정말 필요한 것이고, 가르치는 개념이 아니다",
    (_n, { step: s, data: { scene, asked, tells, concept } }) => {
      expect(tells).not.toContain(concept);
      for (const c of tells)
        expect(voidOption(asked, voidValue(scene, asked, without(c)))).not.toBe(
          s.options[s.answer],
        );
    },
  );

  it.each(
    EACH.filter(
      ([, { data }]) =>
        (data.tells.length > 0 || data.asked.kind === "dump") &&
        !(data.asked.kind === "has" && data.asked.won),
    ),
  )(
    "%s: 물음이 알려 준 규칙만 따라 해서는 정답이 나오지 않는다",
    (_n, { step: s, data: { scene, asked, tells, concept } }) => {
      // 틀린 생각은 하지 않지만(없다고 넘겨짚지 않는다) 가르치는 규칙은 물음의 것만 아는 사람. 이 문제가 가르치는 개념은 모른다
      const told = new Set([
        ...(asked.kind === "dump" ? DUMP_TELLS : tells),
        ...(["stays", "more", "choice", "broken"] as const),
      ]);
      told.delete(concept);
      expect(voidOption(asked, voidValue(scene, asked, told))).not.toBe(
        s.options[s.answer],
      );
    },
  );

  it("먹은 카드가 손에 들어오는지 묻는 문제는 물음이 먹은 턴을 말한다", () => {
    const stays = QUIZZES.filter((q) => q.data.concept === "stays");
    expect(stays).toHaveLength(1);
    for (const { step: s, data } of stays) {
      if (data.asked.kind !== "has" || !data.asked.won)
        throw new Error("먹은 턴을 말하지 않는 물음");
      const { suit, seat, won } = data.asked;
      const trick = data.scene.record.tricks[won - 1];
      expect(trick?.winner).toBe(seat);
      expect(trick?.plays.some((p) => p.card.startsWith(suit))).toBe(true);
      expect(s.question).toMatch(
        new RegExp(`${won}턴에는 .+ 든 턴을 먹었어요`),
      );
    }
  });

  it("있는지 묻는 문제의 정답에 있다·없다·모른다가 모두 두 번 넘게 나오고, 한 묶음이 같은 답만 되풀이하지 않는다", () => {
    const has = QUIZZES.filter((q) => q.data.asked.kind === "has");
    for (const answer of ["꼭 있어요", "꼭 없어요", "알 수 없어요"])
      expect(
        has.filter((q) => q.step.options[q.step.answer] === answer).length,
        answer,
      ).toBeGreaterThanOrEqual(2);
    for (const [group, problems] of Object.entries(VOID_PROBLEMS))
      for (const kind of ["has", "dump"]) {
        const answers = problems
          .filter((p) => p.asked.kind === kind)
          .map((p) => exactAnswer(p.game, p.asked));
        if (answers.length > 1)
          expect(new Set(answers).size, `${group} ${kind}`).toBeGreaterThan(1);
      }
  });

  it("개념을 모두 묻고, 한 판은 한 문제에만 쓴다", () => {
    expect(new Set(QUIZZES.map((q) => q.data.concept))).toEqual(
      new Set(VOID_CONCEPTS),
    );
    expect(QUIZZES).toHaveLength(Object.values(VOID_PROBLEMS).flat().length);
    expect(new Set(QUIZZES.map((q) => q.data.game.hands[0])).size).toBe(
      QUIZZES.length,
    );
  });

  it("버릴 수 있는지 묻는 문제에는 있다·없다·모른다가 모두 있고, 내가 그 무늬로 시작할 수 있다", () => {
    const dumps = QUIZZES.filter((q) => q.data.asked.kind === "dump");
    expect(new Set(dumps.map((q) => q.step.options[q.step.answer])).size).toBe(
      3,
    );
    for (const { data } of dumps) {
      const { decision } = data.scene.view;
      if (decision?.kind !== "play" || data.asked.kind !== "dump")
        throw new Error("낼 차례가 아니다");
      expect(decision.leading).toBe(true);
      const { suit } = data.asked;
      expect(decision.cards.some((c) => c.startsWith(suit))).toBe(true);
    }
  });

  it("하트가 깨지기 전에 하트를 버리는 경우와, 첫 턴에 버린 카드를 읽는 경우를 묻는다", () => {
    const early = QUIZZES.filter(
      ({ data }) =>
        data.concept === "dump" &&
        data.asked.kind === "dump" &&
        data.asked.card.startsWith("H") &&
        !data.scene.view.heartsBroken,
    );
    expect(early).toHaveLength(1);
    expect(
      QUIZZES.filter((q) => q.step.explain.includes("첫 턴에는")),
    ).toHaveLength(1);
  });

  it("못 본 카드를 쥘 수 있는 사람이 하나·둘·셋 남는 경우와, 받은 사람이 따라 내지 않은 경우를 모두 묻는다", () => {
    const cards = QUIZZES.flatMap(({ data }) =>
      data.asked.kind === "card"
        ? [new ExactWorlds(data.game).holders(data.asked.card).length]
        : [],
    );
    expect(new Set(cards)).toEqual(new Set([1, 2, 3]));
    const receiver = { left: 1, across: 2, right: 3, none: -1 };
    expect(
      QUIZZES.filter(({ data }) => {
        if (data.asked.kind !== "card") return false;
        const suit = data.asked.card[0] as Suit;
        const to = receiver[data.game.direction];
        const passed = replayGame(data.game).round.passes[0] ?? [];
        return (
          passed.some((c) => c.startsWith(suit)) &&
          new ExactWorlds(data.game).lacks(to, suit)
        );
      }),
    ).toHaveLength(1);
  });
});

describe("설명 쪽이 표를 두고 하는 말", () => {
  const early = new ExactWorlds(VOID_EXAMPLE.early);
  const late = new ExactWorlds(VOID_EXAMPLE.late);
  const unsure = (w: ExactWorlds, seat: number, suit: Suit) => {
    const { has, none } = w.withSuit(seat, suit);
    return has !== null && none !== null;
  };

  it("8턴 표: 없다고 한 무늬는 어느 판에서도 없다", () => {
    expect(late.lacks(3, "S")).toBe(true);
    expect([1, 2, 3].filter((s) => late.lacks(s, "C"))).toEqual([1, 2, 3]);
    expect(SUITS.filter(([s]) => late.lacks(3, s)).map(([s]) => s)).toEqual([
      "C",
      "D",
      "S",
    ]);
    expect(late.lacks(2, "H")).toBe(true);
  });

  it("5턴 표: 알 수 없다고 한 서연의 ♣, 지호의 ◆와 하트는 있는 판도 없는 판도 있다", () => {
    expect(unsure(early, 2, "C")).toBe(true);
    expect(unsure(early, 3, "D")).toBe(true);
    expect(unsure(early, 3, "H")).toBe(true);
  });

  it("8턴 표: ♥K는 민준이나 지호가 쥐고, 서연에게는 ◆가 꼭 있고 ♠는 모른다", () => {
    expect(late.holders("HK")).toEqual([1, 3]);
    expect(late.holders("D10")).toEqual([2]);
    expect(late.withSuit(2, "D").none).toBeNull();
    expect(unsure(late, 2, "S")).toBe(true);
  });

  it("8턴 표: 내가 ◆4로 시작하면 서연은 하트를 버릴 수 없고, 지호는 하트만 낼 수 있다", () => {
    const { hands } = replayGame(VOID_EXAMPLE.late).round;
    expect(hands[0]).toContain("D4");
    const heart = hands[3]?.find((c) => c.startsWith("H")) as Card;
    expect(late.canPlay(3, "D", heart)).toEqual(new Set([true]));
    expect(late.canPlay(2, "D", heart)).toEqual(new Set([false]));
  });
});

describe("지름길: 보기 겉모습만 보는 풀이", () => {
  it("보기 글로 고르거나 빼는 풀이와 정답 쏠림이 기준 안이다", () => {
    // 화면(LessonPlayer)과 같은 셈으로 정한 보기 차례
    const orders = lessonQuizOrders(HEARTS_LESSONS).get("hearts-void") ?? [];
    const problems = (LESSON?.steps ?? []).flatMap((s, i) => {
      const order = orders[i];
      return s.kind === "quiz" && order
        ? [
            {
              options: order.map((o) => s.options[o] as string),
              answer: order.indexOf(s.answer),
            },
          ]
        : [];
    });
    expect(problems).toHaveLength(QUIZZES.length);
    expect(optionShortcutFaults(problems)).toEqual([]);
    expect(answerSpreadFaults(problems)).toEqual([]);
  });

  it("물음 앞 도움 문장만 보고는 답을 좁히지 못한다", () => {
    const groups = asideGroups(
      LESSON?.steps ?? [],
      (s) => VOID_STEP_DATA.get(s)?.asked.kind,
    );
    expect(asideShortcutFaults(groups)).toEqual([]);
  });
});

describe("글", () => {
  it("설명은 한 쪽에 다섯 문단을 넘지 않는다", () => {
    for (const s of LESSON?.steps ?? [])
      if (s.kind === "explain")
        expect(s.body.length, s.title).toBeLessThanOrEqual(5);
  });

  it("설명·물음·풀이는 해요체 마침표 문장이고, 빠진 값이 없다", () => {
    expect(LESSON).toBeDefined();
    // 단원 요약은 목록의 이름표라 문장이 아니다
    expect(toneProblems(lessonTexts(LESSON ? [LESSON] : []).slice(1))).toEqual(
      [],
    );
    expect(JSON.stringify(LESSON?.steps)).not.toMatch(
      /undefined|null턴|0턴|\(으\)|\(이\)|이\(가\)/,
    );
    expect(QUIZZES.filter((q) => q.step.explain.length < 20)).toEqual([]);
  });
});
