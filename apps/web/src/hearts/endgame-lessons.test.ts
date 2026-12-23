// 하트 고급 1 「판 끝 읽기」(endgame-lessons.ts). 정답과 풀이 수순은 단원이 적어 둔 것을 믿지 않고, 나머지 셋이 힘을 합쳐 내 점수를
// 늘린다고 보고 끝까지 읽은 값(`HeartsEndReader`, packages/hearts-ai의 endgame.test.ts가 엔진으로 확인)으로 다시 구한다.
// 판은 받은 13장부터 낸 카드까지 엔진으로 다시 두어, 실제로 나올 수 있는 판인지 본다.
import {
  type HeartsEnd,
  HeartsEndReader,
  heartsEndOf,
  heartsTurnsLeft,
  isHeartsEndOver,
  playHeartsEnd,
} from "@game/hearts-ai";
import {
  createMatch,
  HAND_SIZE,
  heartsDeck,
  isPenaltyCard,
  type MatchState,
  pendingSeats,
  pointsOf,
  step,
  WINDOWS_RULES,
} from "@game/hearts-engine";
import { type Card, rankPower } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { lessonTexts, toneProblems } from "@/study/tone";
import { lessonQuizOrders } from "@/tutorial/answer-slots";
import {
  asideGroups,
  asideShortcutFaults,
} from "@/tutorial/aside-shortcuts-suite";
import { repeatedAnswers } from "@/tutorial/neighbor-answers-suite";
import {
  answerSpreadFaults,
  guessMissesEnough,
  optionShortcutFaults,
} from "@/tutorial/option-shortcuts";

import { blindCards, turnPoints, WRONG_IDEAS } from "./endgame-ideas-suite";
import { ENDGAME_STEP_DATA, playedOut, startOf } from "./endgame-lessons";
import {
  ENDGAME_EXAMPLES,
  ENDGAME_PROBLEMS,
  type EndConcept,
  type EndScene,
} from "./endgame-scenes";
import { cardsOf, ME } from "./hearts-record";
import { startClaims } from "./start-claims-suite";
import { HEARTS_LESSONS } from "./tutorial";
import { SEAT_NAMES } from "./tutorial-tricks";

const LESSON = HEARTS_LESSONS.find((l) => l.id === "hearts-endgame");
const STEPS = LESSON?.steps ?? [];
const CONCEPTS: EndConcept[] = ["exit", "long", "last", "safe", "lead", "hold"];

const QUIZZES = STEPS.flatMap((s, i) => {
  if (s.kind !== "quiz") return [];
  const data = ENDGAME_STEP_DATA.get(s);
  if (!data) throw new Error(`판이 없는 퀴즈: ${i + 1}쪽`);
  const state = heartsEndOf(startOf(data.game));
  return [
    { step: s, data, state, name: `${i + 1}쪽 ${data.concept} ${data.answer}` },
  ];
});
const EACH = QUIZZES.map((q) => [q.name, q] as const);
/** 배우는 것마다 묶은 문제. ♠Q를 버릴 때를 정하는 세 개념은 한 묶음이다 */
const TOPICS: Record<string, readonly EndConcept[]> = {
  "선 넘기기": ["exit"],
  "나만 가진 무늬": ["long"],
  "마지막 턴": ["last"],
  "♠Q": ["safe", "lead", "hold"],
};
const GROUPS = Object.entries(TOPICS).map(
  ([name, concepts]) =>
    [name, QUIZZES.filter((q) => concepts.includes(q.data.concept))] as const,
);
const SCENES: [string, EndScene][] = [
  ...QUIZZES.map((q) => [q.name, q.data] as [string, EndScene]),
  ...Object.entries(ENDGAME_EXAMPLES).map(
    ([k, g]) => [`설명 ${k}`, g] as [string, EndScene],
  ),
];
const nbsp = (text: string) => text.replaceAll(" ", "\u00a0");
const eaten = (state: HeartsEnd) =>
  state.taken.map((cards) => pointsOf(cards, state.rules));

describe("정답", () => {
  it.each(SCENES)(
    "%s: 가장 적게 먹는 카드는 하나뿐이고 그것이 답이다",
    (_n, scene) => {
      const values = new HeartsEndReader(ME).values(
        heartsEndOf(startOf(scene.game)),
      );
      const least = Math.min(...values.map((v) => v.value));
      expect(
        values.filter((v) => v.value === least).map((v) => v.card),
      ).toEqual([scene.answer]);
      // 낼 수 있는 카드가 보기와 빠짐없이 같다
      expect(Object.keys(scene.lines).sort()).toEqual(
        values.map((v) => v.card).sort(),
      );
    },
  );

  it.each(SCENES)(
    "%s: 풀이에 적은 수순은 첫 카드 뒤로 나는 가장 적게, 셋은 가장 많이 먹이는 카드만 낸다",
    (_n, scene) => {
      const start = heartsEndOf(startOf(scene.game));
      const reader = new HeartsEndReader(ME);
      for (const { card: first, value } of reader.values(start)) {
        const line = scene.lines[first] as string;
        const cards = cardsOf(line.replaceAll(" / ", " "));
        expect(cards[0]).toBe(first);
        let now = start;
        for (const card of cards) {
          now = playHeartsEnd(now, card);
          expect(reader.value(now), `${first}: ${card}`).toBe(value);
        }
        expect(isHeartsEndOver(now)).toBe(true);
        expect(playedOut(scene.game, line).round.roundPoints?.[ME]).toBe(value);
      }
    },
  );

  it("풀이의 점수는 끝까지 읽은 값이고, 정답 풀이는 고른 보기의 풀이와 같다", () => {
    for (const { step: quiz, data, state } of QUIZZES) {
      const before = eaten(state)[ME] as number;
      const values = new HeartsEndReader(ME).values(state);
      for (const [i, card] of Object.keys(data.lines).entries()) {
        const total = values.find((v) => v.card === card)?.value as number;
        expect(quiz.outcomes?.[i]?.text, card).toContain(
          total > before
            ? `나는 ${total - before}점을 더 먹어서 모두 ${total}점이에요.`
            : `나는 더 먹지 않아서 그대로 ${total}점이에요.`,
        );
      }
      expect(quiz.explain).toBe(quiz.outcomes?.[quiz.answer]?.text);
      expect(quiz.question).toContain(`나는 ${before}점을 먹었어요.`);
    }
  });

  it("풀이 표는 턴마다 먹은 사람과 점수를 적고, 표의 첫 턴 번호가 맞다", () => {
    for (const { step: quiz, data, state } of QUIZZES)
      for (const [i, line] of Object.values(data.lines).entries()) {
        const record = quiz.outcomes?.[i]?.record;
        const { tricks } = playedOut(data.game, line).round;
        expect(record?.from).toBe(state.trickIndex + 1);
        expect(record?.facts).toEqual(
          tricks.slice(state.trickIndex).map((t, n) => {
            const points = pointsOf(
              t.plays.map((p) => p.card),
              state.rules,
            );
            return nbsp(
              `${state.trickIndex + 1 + n}턴 ${SEAT_NAMES[t.winner]} ${points}점`,
            );
          }),
        );
        expect(record?.tricks).toHaveLength(HAND_SIZE - state.trickIndex);
      }
  });

  it("물음 표는 네 손과 먹은 점수, 하트가 깨졌는지를 엔진 그대로 보인다", () => {
    for (const { step: quiz, state } of QUIZZES) {
      expect(quiz.record?.open?.map((h) => [...h].sort())).toEqual(
        state.hands.map((h) => [...h].sort()),
      );
      expect(quiz.record?.facts).toEqual([
        ...eaten(state).map((n, s) => nbsp(`${SEAT_NAMES[s]} ${n}점`)),
        ...(state.heartsBroken ? [nbsp("하트 깨짐")] : []),
      ]);
    }
  });
});

describe("실제로 나올 수 있는 판", () => {
  it.each(SCENES)(
    "%s: 52장을 나눠 처음부터 두면 같은 손·먹은 카드·선·하트 깨짐이 나온다",
    (_n, { game }) => {
      const hands = game.hands.map(cardsOf);
      expect(hands.flat().sort()).toEqual(heartsDeck().sort());
      let { state }: { state: MatchState } = createMatch({
        rules: { ...WINDOWS_RULES, passing: "none" },
        seed: 1,
        presetHands: hands,
      });
      for (const card of game.tricks.flatMap(cardsOf)) {
        const result = step(state, pendingSeats(state)[0] as number, {
          type: "play",
          card,
        });
        if (!result.ok) throw new Error(`${card}: ${result.error}`);
        state = result.state;
      }
      const { rules: _, ...played } = heartsEndOf(state);
      expect(heartsEndOf(startOf(game))).toMatchObject(played);
      expect(state.round.turn).toBe(ME);
    },
  );

  it.each(SCENES)(
    "%s: 서너 턴이 남았고, 두 사람 이상이 점수 카드를 먹어 문 슛이 없다",
    (_n, { game }) => {
      const state = heartsEndOf(startOf(game));
      expect([3, 4]).toContain(heartsTurnsLeft(state));
      expect(
        state.taken.filter((t) => t.some(isPenaltyCard)).length,
      ).toBeGreaterThanOrEqual(2);
    },
  );
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(EACH)(
    "%s: 그 개념만 모르는 풀이는 답을 하나로 정하지 못하고, 다른 개념 하나만 모르는 풀이는 정답만 고른다",
    (_n, { data, state }) => {
      const solvedWithout = CONCEPTS.filter(
        (c) => `${blindCards(c, state)}` === data.answer,
      );
      expect(solvedWithout).toEqual(CONCEPTS.filter((c) => c !== data.concept));
    },
  );

  it.each(EACH)("%s: 틀린 보기마다 이름 붙은 틀린 생각이 있다", (_n, q) => {
    const named = new Set(
      Object.values(WRONG_IDEAS).flatMap((idea) => idea(q.state)),
    );
    for (const card of Object.keys(q.data.lines))
      if (card !== q.data.answer) expect(named).toContain(card);
  });

  it.each(EACH)("%s: 이번 턴만 봐서는 답이 하나로 정해지지 않는다", (_n, q) => {
    const cards = Object.keys(q.data.lines) as Card[];
    const now = cards.map((c) => turnPoints(q.state, c));
    const least = Math.min(...now);
    expect(cards.filter((_, i) => now[i] === least)).not.toEqual([
      q.data.answer,
    ]);
  });

  it("개념을 모두 묻고, 내가 선인 판과 남이 시작한 판, 네 턴 남은 판이 있다", () => {
    expect(QUIZZES).toHaveLength(Object.values(ENDGAME_PROBLEMS).flat().length);
    for (const [name, group] of GROUPS)
      expect(group.length, name).toBeGreaterThanOrEqual(3);
    expect(new Set(QUIZZES.map((q) => q.data.concept))).toEqual(
      new Set(CONCEPTS),
    );
    const leads = QUIZZES.filter((q) => q.state.trick.plays.length === 0);
    expect(leads.length).toBeGreaterThanOrEqual(3);
    expect(QUIZZES.length - leads.length).toBeGreaterThanOrEqual(3);
    expect(QUIZZES.some((q) => heartsTurnsLeft(q.state) === 4)).toBe(true);
  });

  it("마지막 턴 문제는 따라 낼 때 일부러 먹는 판과 아래로 피하는 판을 모두 묻는다", () => {
    // 설명이 「먼저 먹는 것이 늘 좋지는 않아요」라고 하므로 두 쪽을 모두 묻는다
    const following = ENDGAME_PROBLEMS.last.filter(
      ({ game, answer }) => game.tricks.at(-1)?.[0] === answer[0],
    );
    const eaters = following.map(({ game, answer, lines }) => [
      answer,
      playedOut(game, lines[answer] as string).round.tricks[
        startOf(game).round.trickIndex
      ]?.winner === ME,
    ]);
    expect(eaters).toEqual([
      ["D2", false],
      ["CK", true],
      ["S10", false],
    ]);
  });
});

/** 끝까지 읽지 않고 고르는 한 줄짜리 요령. 고를 것이 여럿이면 그 가운데 아무거나 낸다고 보고 기대값으로 센다 */
const plain = (cards: Card[]) => cards.filter((c) => !isPenaltyCard(c));
const top = (cards: Card[]) => Math.max(...cards.map(rankPower));
const low = (cards: Card[]) => Math.min(...cards.map(rankPower));
/** 낼 수 있는 카드가 두 장 이상인 무늬의 카드. 낮은 카드부터 */
const twins = (cards: Card[]) =>
  cards
    .filter((c) => cards.filter((o) => o[0] === c[0]).length >= 2)
    .sort((a, b) => rankPower(a) - rankPower(b));
const RULES_OF_THUMB: Record<string, (cards: Card[]) => Card[]> = {
  "같은 무늬가 두 장 이상이면 그 가운데 높은 것": (cs) => twins(cs).slice(-1),
  "같은 무늬가 두 장 이상이면 그 가운데 낮은 것": (cs) => twins(cs).slice(0, 1),
  "같은 무늬가 두 장 이상이면 나머지 한 장": (cs) =>
    twins(cs).length > 0 ? cs.filter((c) => !twins(cs).includes(c)) : [],
  "가장 낮은 카드": (cs) => cs.filter((c) => rankPower(c) === low(cs)),
  "가장 높은 카드": (cs) => cs.filter((c) => rankPower(c) === top(cs)),
  "가운데 카드": (cs) =>
    cs.filter((c) => rankPower(c) !== low(cs) && rankPower(c) !== top(cs)),
  "점수 카드": (cs) => cs.filter(isPenaltyCard),
  "점수 카드가 아닌 카드": plain,
  "점수 카드가 아닌 가장 낮은 카드": (cs) =>
    plain(cs).filter((c) => rankPower(c) === low(plain(cs))),
  "점수 카드가 아닌 가장 높은 카드": (cs) =>
    plain(cs).filter((c) => rankPower(c) === top(plain(cs))),
  "점수 카드도 가장 높은 카드도 아닌 것": (cs) =>
    plain(cs).filter((c) => rankPower(c) !== top(cs)),
  "가장 낮은 카드만 빼고": (cs) => cs.filter((c) => rankPower(c) !== low(cs)),
  "가장 높은 카드만 빼고": (cs) => cs.filter((c) => rankPower(c) !== top(cs)),
  "♠Q가 있으면 ♠Q, 없으면 가장 높은 카드": (cs) =>
    cs.includes("SQ") ? ["SQ"] : cs.filter((c) => rankPower(c) === top(cs)),
  "♠Q가 있으면 ♠Q, 없으면 가장 낮은 카드": (cs) =>
    cs.includes("SQ") ? ["SQ"] : cs.filter((c) => rankPower(c) === low(cs)),
};

/** 요령이 맞히는 문제 수(기대값). 고를 것이 없으면 낼 수 있는 카드 가운데 아무거나 낸다 */
const hitsOf = (
  quizzes: typeof QUIZZES,
  pick: (q: (typeof QUIZZES)[number]) => Card[],
) =>
  quizzes.reduce((sum, q) => {
    const picked = pick(q);
    const from = picked.length ? picked : Object.keys(q.data.lines);
    return sum + (from.includes(q.data.answer) ? 1 / from.length : 0);
  }, 0);
const optionsOf = (q: (typeof QUIZZES)[number]) =>
  Object.keys(q.data.lines) as Card[];

describe("지름길", () => {
  it.each(Object.entries(RULES_OF_THUMB))(
    "「%s」로는 3분의 2를 맞히지 못한다",
    (_n, rule) => {
      const hits = hitsOf(QUIZZES, (q) => rule(optionsOf(q)));
      expect(guessMissesEnough(hits, QUIZZES.length), `${hits}`).toBe(true);
    },
  );

  it.each(Object.entries(WRONG_IDEAS))(
    "틀린 생각 「%s」로는 3분의 2를 맞히지 못한다",
    (_n, idea) => {
      // 개념 하나만 모르고 끝까지 읽는 풀이는 다른 개념의 문제를 맞히는 것이 옳다. 그 개념의 문제는 위 개념 짝 시험이 본다
      const blind = CONCEPTS.find((c) =>
        QUIZZES.every(
          (q) => `${idea(q.state)}` === `${blindCards(c, q.state)}`,
        ),
      );
      if (blind) return;
      const hits = hitsOf(QUIZZES, (q) => idea(q.state));
      expect(guessMissesEnough(hits, QUIZZES.length), `${hits}`).toBe(true);
    },
  );

  it.each(GROUPS)(
    "「%s」 문제만 모아도 어느 요령으로든 3분의 2를 맞히지 못한다",
    (_n, group) => {
      const passing = Object.entries(RULES_OF_THUMB).flatMap(([name, rule]) => {
        const hits = hitsOf(group, (q) => rule(optionsOf(q)));
        return guessMissesEnough(hits, group.length)
          ? []
          : [`${name}: ${hits}/${group.length}`];
      });
      expect(passing).toEqual([]);
    },
  );

  const orders = lessonQuizOrders(HEARTS_LESSONS).get("hearts-endgame") ?? [];
  const shown = STEPS.flatMap((s, i) => {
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

  it("보기 겉모습·화면 자리·앞 문제 정답 자리로 맞힐 수 없다", () => {
    expect(shown).toHaveLength(QUIZZES.length);
    expect(optionShortcutFaults(shown)).toEqual([]);
    expect(answerSpreadFaults(shown)).toEqual([]);
  });

  it("물음 앞 문장으로 답을 좁힐 수 없다", () => {
    expect(asideShortcutFaults(asideGroups(STEPS, () => "카드"))).toEqual([]);
  });

  it("이웃한 두 문제의 정답 글이 다르다", () => {
    expect(repeatedAnswers(QUIZZES.map((q) => q.step))).toEqual([]);
  });

  it("설명 바로 뒤 문제는 그 설명들이 권한 카드와 끗수도, 보기 무늬 구성과 답의 무늬도 다르다", () => {
    const { back, long, last, take, dump, pass, keep } = ENDGAME_EXAMPLES;
    const before: Record<keyof typeof ENDGAME_PROBLEMS, EndScene[]> = {
      exit: [back],
      long: [long],
      last: [last, take],
      queen: [dump, pass],
      keep: [keep],
    };
    const suits = ({ lines, answer }: EndScene) =>
      `${Object.keys(lines)
        .map((c) => c[0])
        .sort()
        .join("")} → ${answer[0]}`;
    for (const [part, examples] of Object.entries(before)) {
      const [first] = ENDGAME_PROBLEMS[part as keyof typeof before];
      if (!first) throw new Error(`문제가 없는 묶음: ${part}`);
      expect(
        examples.map((e) => e.answer.slice(1)),
        part,
      ).not.toContain(first.answer.slice(1));
      expect(examples.map(suits), part).not.toContain(suits(first));
    }
  });

  it("같은 판을 두 번 쓰지 않는다", () => {
    const used = SCENES.map(([, s]) => s.game.hands.join());
    expect(new Set(used).size).toBe(used.length);
  });
});

describe("글", () => {
  it("설명·물음·풀이는 해요체 마침표 문장이다", () => {
    expect(LESSON).toBeDefined();
    // 단원 요약은 목록의 이름표라 문장이 아니다
    const texts = lessonTexts(LESSON ? [LESSON] : []).slice(1);
    expect(toneProblems(texts)).toEqual([]);
  });

  it("풀이가 말하는 선은 수순에서 그 카드로 시작한 사람이다", () => {
    const told = QUIZZES.flatMap(({ data }) =>
      Object.entries(data.why).map(([first, text]) =>
        startClaims(data, first, text),
      ),
    );
    expect(told.flatMap((t) => t.wrong)).toEqual([]);
    expect(told.filter((t) => t.said > 0).length).toBeGreaterThan(20);
  });

  it("설명이 말하는 선도 설명 판의 어느 수순과 같다", () => {
    const lines = Object.values<EndScene>(ENDGAME_EXAMPLES).flatMap((scene) =>
      Object.keys(scene.lines).map((first) => ({ scene, first })),
    );
    const wrong = STEPS.flatMap((s) => (s.kind === "explain" ? s.body : []))
      .filter((text) => /^(이 판|[♠◆♥♣가])/.test(text))
      .filter(
        (text) =>
          !lines.some(
            ({ scene, first }) =>
              startClaims(scene, first, text).wrong.length === 0,
          ),
      );
    expect(wrong).toEqual([]);
  });

  it("「나만 가진 무늬」라고 말한 카드는 정말 남에게 그 무늬가 없다", () => {
    // 풀이의 「나만 가진 ♣8」은 그 카드로 시작하는 턴에 따라 낸 사람이 없어야 한다
    for (const { data } of QUIZZES)
      for (const [first, text] of Object.entries(data.why))
        for (const [, symbol, rank] of text.matchAll(
          /나만 가진 ([♠◆♥♣])(\d+|[JQKA])로 시작해서/g,
        )) {
          const suit = { "♠": "S", "◆": "D", "♥": "H", "♣": "C" }[
            symbol as "♠"
          ];
          const turn = (data.lines[first] as string)
            .split(" / ")
            .find((t) => t.startsWith(`${suit}${rank} `));
          expect(turn, text).toBeDefined();
          expect(
            turn
              ?.split(" ")
              .slice(1)
              .filter((c) => c[0] === suit),
            text,
          ).toEqual([]);
        }
  });
});
