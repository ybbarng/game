// 마이티 중급 2 「없는 무늬 알아내기」(void-lessons.ts). 단원이 가르치는 규칙을 엔진으로 하나씩 확인하고, 정답은 단원 셈을 쓰지
// 않고 구한다: 「없다」는 그것을 쥔 판이 하나도 없는지, 「알 수 없다」는 쥔 판과 쥐지 않은 판이 모두 있을 수
// 있는지(void-worlds-suite.ts). 문제마다 가르치는 개념 때문에 풀리는지와 겉모습 지름길도 본다.
import {
  type Card,
  createScenario,
  decisionFor,
  fullDeck,
  type Kiruda,
  playableCards,
  SUITS,
  type Suit,
  step,
  suitOf,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { lessonTexts, toneProblems } from "@/study/tone";

import { lessonQuizOrders } from "./answer-slots";
import { asideGroups, asideShortcutFaults } from "./aside-shortcuts-suite";
import { LESSONS } from "./lessons";
import {
  RECORD_RULES,
  type RecordGame,
  SEAT_NAMES,
  sceneOf,
} from "./mighty-record";
import { answerSpreadFaults, optionShortcutFaults } from "./option-shortcuts";
import {
  explainVoid,
  VOID_EXAMPLES,
  VOID_PROBLEMS,
  VOID_STEP_DATA,
} from "./void-lessons";
import {
  callCardIn,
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

  it("첫 턴은 마이티까지 다른 무늬가 하나라도 있으면 기루다로 시작할 수 없고, 기루다와 조커뿐이면 할 수 있다", () => {
    expect(playable("H2 D9", { turn: 1 })).toBe("D9");
    expect(playable("H2 SA", { turn: 1 })).toBe("SA");
    expect(playable("S2 DA", { turn: 1, kiruda: "S" })).toBe("DA");
    expect(playable("H2 H9 JK", { turn: 1 })).toBe("H2 H9 JK");
    expect(playable("H2 D9", { turn: 2 })).toBe("H2 D9");
  });

  it("마이티로 시작한 턴은 마이티의 무늬를 따라 내거나 조커를 낸다", () => {
    expect(playable("S5 H2 D9", { lead: "SA" })).toBe("S5");
    expect(playable("S5 JK D9", { lead: "SA" })).toBe("S5 JK");
    expect(playable("D5 H2 C9", { lead: "DA", kiruda: "S" })).toBe("D5");
  });

  it("주공은 자기 손에 있거나 묻은 카드를 프렌드로 부를 수 없고, 그 밖의 카드는 조커와 마이티까지 부를 수 있다", () => {
    const callable = (hand: string, buried: string) => {
      const cards = hand.split(" ") as Card[];
      const taken = new Set<Card>([...cards, ...(buried.split(" ") as Card[])]);
      const rest = fullDeck().filter((c) => !taken.has(c));
      const goal = { kiruda: "H" as const, score: 13 };
      const scenario = createScenario({
        rules: RECORD_RULES,
        phase: "exchange",
        declarer: 0,
        goal,
        hands: [
          cards,
          ...[0, 1, 2, 3].map((i) => rest.slice(i * 10, i * 10 + 10)),
        ],
        kitty: buried.split(" ") as Card[],
      });
      const next = step(scenario, 0, {
        type: "exchange",
        goal,
        discard: buried.split(" ") as Card[],
      });
      if (!next.ok) throw new Error(next.error);
      const decision = decisionFor(next.state, 0);
      if (decision?.kind !== "friend") throw new Error("프렌드 차례가 아님");
      const options = decision.options.flatMap((o) =>
        o.kind === "card" ? [o.card] : [],
      );
      expect(new Set(options)).toEqual(new Set(rest));
      return options;
    };
    const rest = "H2 H3 H4 H5 H6 H7 H8 H9 H10";
    expect(callable(`JK ${rest}`, "C2 D2 S2")).not.toContain("JK");
    expect(callable(`SA ${rest}`, "C2 D2 S2")).not.toContain("SA");
    expect(callable(`HA ${rest}`, "C2 D2 S2")).toEqual(
      expect.arrayContaining(["JK", "SA"]),
    );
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
 * 단원 셈 없이 구한 답. 손 장수까지 맞춰 될 수 있는 판을 빠짐없이 따져, 있는 판이 하나도 없으면 없는 것이 확실하다. 찾은 판은 내게
 * 똑같이 보이는지 본다. 확실히 있는 사람(없는 판이 없음)도 문제로 내지 않으므로 여기서 실패한다
 */
function engineAnswer(game: RecordGame, asked: VoidAsked): string {
  const worlds = new Worlds(game);
  const { record } = sceneOf(game);
  const sure = claims(asked, worlds.mighty).filter(({ seat, suit, has }) => {
    const found = worlds.either(seat, has);
    const what = `${SEAT_NAMES[seat]} ${suit ?? asked.kind}`;
    expect(found.none, `${what} 없는 판`).not.toBeNull();
    for (const world of [found.has, found.none])
      if (world) expect(sceneOf(world).record, what).toEqual(record);
    return found.has === null;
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
      [VOID_EXAMPLES.follow, { kind: "seat", seat: 4 }],
      [VOID_EXAMPLES.lead, { kind: "suit", suit: "D" }],
      [VOID_EXAMPLES.lead, { kind: "seat", seat: 3 }],
      [VOID_EXAMPLES.kiruda, { kind: "suit", suit: "C" }],
      [VOID_EXAMPLES.free, { kind: "suit", suit: "D" }],
      [VOID_EXAMPLES.joker, { kind: "joker" }],
      [VOID_EXAMPLES.ninth, { kind: "joker" }],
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

  it("조커·마이티 문제에서 그 카드는, 부른 카드로 푸는 문제가 아니면 프렌드 카드가 아니다(주공에게 없는 까닭이 둘이 되지 않는다)", () => {
    for (const { data } of QUIZZES) {
      const { kind } = data.asked;
      if (kind !== "joker" && kind !== "mighty") continue;
      const card = kind === "joker" ? "JK" : new Worlds(data.game).mighty;
      expect(data.game.friend === card).toBe(data.concept === "friendCard");
    }
  });

  it("9턴에 조커콜을 외친 선에게도 조커가 없다(조커가 있으면 9턴에는 조커를 내야 한다)", () => {
    // 9턴 예시 판에서 ♣3과 ♣5의 자리를 바꿔, 하린이 9턴에 조커콜을 외치게 한다
    const swap = (text: string) =>
      text.replace(/\bC[35]\b/g, (c) => (c === "C3" ? "C5" : "C3"));
    const { ninth } = VOID_EXAMPLES;
    const game: RecordGame = {
      ...ninth,
      hands: ninth.hands.map(swap),
      tricks: ninth.tricks.map((t, i) => (i === 8 ? "C3!" : swap(t))),
    };
    const scene = sceneOf(game);
    expect(scene.record.tricks[8]).toMatchObject({ leader: 4, called: true });
    const asked: VoidAsked = { kind: "joker" };
    // 민준은 조커를 프렌드로 부른 주공이다
    expect(voidOption(asked, voidValue(scene, asked))).toBe("민준·하린");
    expect(engineAnswer(game, asked)).toBe("민준·하린");
    expect(explainVoid(scene, asked)).toContain("하린에게는 조커가 없어요.");
    expect(explainVoid(scene, asked)).not.toContain("외친 하린은");
  });

  it("이미 나왔거나 내 손에 있는 조커와 마이티는 다른 네 사람 모두에게 없다", () => {
    const seen: [RecordGame, VoidAsked][] = [
      // 조커가 나왔고 마이티는 내 손에 있다
      [VOID_EXAMPLES.follow, { kind: "joker" }],
      [VOID_EXAMPLES.lead, { kind: "joker" }],
      // 마이티가 나왔다
      [VOID_EXAMPLES.free, { kind: "mighty" }],
      [VOID_EXAMPLES.lead, { kind: "mighty" }],
    ];
    for (const [game, asked] of seen) {
      expect(voidOption(asked, voidValue(sceneOf(game), asked))).toBe(
        "네 사람 모두",
      );
      expect(engineAnswer(game, asked)).toBe("네 사람 모두");
    }
  });
});

function optionWithout(
  {
    scene,
    asked,
    tells,
  }: Pick<(typeof QUIZZES)[number]["data"], "scene" | "asked" | "tells">,
  concept: VoidConcept,
) {
  return voidOption(asked, voidValue(scene, asked, without(concept, tells)));
}

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(EACH)(
    "%s: 그 개념만 모르는 셈은 틀린 보기를, 다른 개념 하나만 모르는 셈은 정답을 고른다",
    (_n, { step, data }) => {
      const right = step.options[step.answer];
      for (const c of VOID_CONCEPTS)
        expect(step.options).toContain(optionWithout(data, c));
      expect(
        VOID_CONCEPTS.filter((c) => optionWithout(data, c) !== right),
      ).toEqual([data.concept]);
    },
  );

  it.each(EACH.filter(([, q]) => q.data.tells?.length))(
    "%s: 물음이 알려 준 것만 따라 해서는 정답이 나오지 않는다",
    (_n, { step, data: { scene, asked, tells } }) => {
      expect(
        voidOption(asked, voidValue(scene, asked, new Set(tells))),
      ).not.toBe(step.options[step.answer]);
    },
  );

  it("마이티 무늬를 묻는 문제는 「아무 무늬나 따라 내지 않았으면 마이티도 없다」는 생각으로 맞지 않는다", () => {
    const wrong = VOID_WRONG.find((w) =>
      w.name.startsWith("선 무늬를 한 번이라도"),
    );
    const asked = QUIZZES.filter((q) => q.data.concept === "mightySuit");
    expect(asked.length).toBeGreaterThan(0);
    for (const { step, data, name } of asked) {
      const value = wrong?.value(data.scene, data.asked);
      if (!value) throw new Error("틀린 생각을 찾지 못함");
      expect(voidOption(data.asked, value), name).not.toBe(
        step.options[step.answer],
      );
    }
  });

  it("조커를 낸 사람이 그 무늬를 뒤에 다시 내서 저절로 드러나는 문제가 없다", () => {
    for (const { data, name } of QUIZZES) {
      if (data.concept !== "free" || data.asked.kind !== "suit") continue;
      const { suit } = data.asked;
      const { tricks } = data.scene.record;
      for (const [i, t] of tricks.entries())
        for (const { seat, card } of t.plays)
          if (card === "JK")
            expect(
              tricks
                .slice(i + 1)
                .flatMap((later) => later.plays)
                .filter((p) => p.seat === seat && suitOf(p.card) === suit),
              name,
            ).toEqual([]);
    }
  });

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

  it("외치지 않은 조커콜 카드는 조커를 낼 수 있는 턴(2~8턴)에 나온다(첫 턴 규칙으로 풀리지 않게)", () => {
    const quiet = QUIZZES.filter((q) => q.data.concept === "declared");
    expect(quiet.length).toBeGreaterThan(0);
    for (const { data } of quiet) {
      const turns = data.scene.record.tricks.flatMap((t, i) =>
        t.plays[0]?.card === callCardIn(data.scene) && !t.called ? [i + 1] : [],
      );
      expect(turns).toHaveLength(1);
      expect(turns[0]).toBeGreaterThanOrEqual(2);
      expect(turns[0]).toBeLessThanOrEqual(8);
    }
  });

  it("마이티 무늬 턴에 조커를 낸 사람이 있는 문제는 확실한 사람이 있는 판과 없는 판을 모두 묻는다", () => {
    const free = QUIZZES.filter(
      (q) => q.data.concept === "free" && q.data.asked.kind === "mighty",
    );
    expect(free.map((q) => q.step.options[q.step.answer])).toEqual([
      "민준",
      "확실한 사람이 없어요",
    ]);
  });

  it("마이티가 이미 나온 판에서 모두에게 없는 것을 묻는다", () => {
    const shown = QUIZZES.filter(
      (q) => q.data.concept === "counted" && q.data.asked.kind === "mighty",
    );
    expect(shown.map((q) => q.step.options[q.step.answer])).toEqual([
      "네 사람 모두",
    ]);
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

  it("물음 앞 도움 문장만 보고는 답을 좁히지 못한다", () => {
    const groups = asideGroups(
      LESSON?.steps ?? [],
      (step) => VOID_STEP_DATA.get(step)?.asked.kind,
    );
    expect(asideShortcutFaults(groups)).toEqual([]);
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
  it("설명은 한 쪽에 다섯 문단을 넘지 않는다", () => {
    for (const step of LESSON?.steps ?? [])
      if (step.kind === "explain")
        expect(step.body.length, step.title).toBeLessThanOrEqual(5);
  });

  it("설명·물음·풀이는 해요체 마침표 문장이다", () => {
    expect(LESSON).toBeDefined();
    // 단원 요약은 목록의 이름표라 문장이 아니다
    const texts = lessonTexts(LESSON ? [LESSON] : []).slice(1);
    expect(toneProblems(texts)).toEqual([]);
  });

  it("풀이는 그 무늬를 마지막으로 낸 턴을 말한다", () => {
    const explains = QUIZZES.map((q) => q.step.explain).join("\n");
    // 처음 낸 1턴 ♥2가 아니라 다른 무늬를 따라 내지 않은 2턴
    expect(explains).toContain(
      "민준은 2턴에 ♣를 따라 내지 않고 ♥4를 냈어요. 없는 무늬는 ♣이고, ♥가 더 있는지는 알 수 없어요.",
    );
  });

  it("마이티 풀이는 마이티 무늬가 선인 턴이 아예 없을 때와 모두 따라 냈을 때를 갈라 말한다", () => {
    const keep = QUIZZES.filter((q) => q.data.concept === "keep");
    expect(keep.length).toBeGreaterThan(0);
    for (const { step, data } of keep) {
      const suit = suitOf(new Worlds(data.game).mighty);
      const led = data.scene.record.tricks.some((t) => t.leadSuit === suit);
      expect(step.explain.includes("선 무늬인 턴이 없어서")).toBe(!led);
    }
  });

  it("조커를 내서 마이티 무늬를 따라 내지 않은 사람이 있으면, 따라 내지 않은 사람이 없다고 하지 않는다", () => {
    const said = QUIZZES.filter((q) =>
      q.step.explain.includes("따라 내지 않았지만 조커를 냈어요"),
    );
    expect(said.length).toBeGreaterThan(0);
    for (const { step, name } of said)
      expect(step.explain, name).not.toContain("내지 않은 사람도 아직 없어요");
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
