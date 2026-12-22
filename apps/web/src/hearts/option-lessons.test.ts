// 하트 입문 5 「옵션 규칙」 단원(option-lessons.ts). 문제마다 그 옵션을 켠 게임을 엔진으로 처음부터 두어, 적은 손패·턴·점수가 그
// 게임에서 나오는지와 정답이 그 게임의 엔진 값인지 본다. 문제마다 개념 하나로 풀리는지, 겉모습 지름길이 없는지도 본다.
import {
  step as act,
  decisionFor,
  type HeartsRules,
  isPenaltyCard,
  JACK_OF_DIAMONDS,
  type MatchState,
  playableCards,
  QUEEN_OF_SPADES,
  WINDOWS_RULES,
} from "@game/hearts-engine";
import type { Card } from "@game/mighty-engine";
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
  rankShortcutHits,
} from "@/tutorial/option-shortcuts";

import { HEARTS_OPTION_CHOICES } from "./option-choices";
import {
  OPTION_PROBLEMS,
  OPTION_STEP_DATA,
  type OptionGroup,
  settingText,
} from "./option-lessons";
import {
  type OptionConcept,
  type OptionProblem,
  type OptionValue,
  optionText,
  withoutOption,
} from "./option-quiz";
import { boardFrom } from "./score-quiz";
import {
  type Origin,
  type Reached,
  reach,
  takenOf,
} from "./score-rounds-suite";
import { HEARTS_LESSONS } from "./tutorial";
import { type TrickScene, trickOf } from "./tutorial-tricks";

/** 문제마다 그 장면이 나온 게임. `trick`은 그 판에서 볼 턴(0부터) */
const ORIGINS: Record<OptionGroup, readonly (Origin & { trick?: number })[]> = {
  // 넘기는 방향은 물은 두 판을 모두 둔다(아래 `directions`)
  pass: [
    { seed: 1, before: 0 },
    { seed: 2, before: 0 },
  ],
  break: [
    { seed: 4058, before: 0, tricks: 8 },
    { seed: 6526, before: 0, tricks: 7 },
  ],
  queen: [
    { seed: 1923, before: 0, tricks: 8 },
    { seed: 1053, before: 0, tricks: 8 },
  ],
  first: [
    { seed: 158, before: 0, tricks: 0 },
    { seed: 1679, before: 0, tricks: 0 },
  ],
  moonSelf: [
    { seed: 114, before: 3, grab: 0 },
    { seed: 28, before: 3, grab: 1 },
    { seed: 36, before: 3, grab: 0 },
  ],
  moonOff: [{ seed: 28, before: 3, grab: 1 }],
  jack: [
    { seed: 24, before: 0, trick: 11 },
    { seed: 94, before: 0 },
  ],
  jackMoon: [
    { seed: 141, before: 3, grab: 1 },
    { seed: 4, before: 3, grab: 0 },
  ],
  end: [
    { seed: 5, before: 3 },
    { seed: 10, before: 8 },
  ],
};

const LESSON = HEARTS_LESSONS.find((l) => l.id === "options");
const STEPS = LESSON?.steps ?? [];
const QUIZZES = (Object.keys(OPTION_PROBLEMS) as OptionGroup[]).flatMap(
  (group) =>
    OPTION_PROBLEMS[group].map((data, i) => {
      const step = STEPS.find((s) => OPTION_STEP_DATA.get(s) === data);
      const origin = ORIGINS[group][i];
      if (step?.kind !== "quiz" || !origin)
        throw new Error(`단원이나 출처에 없는 문제: ${group} ${i}`);
      return { step, data, origin };
    }),
);
const EACH = QUIZZES.map((q) => [q.data.concept, q] as const);
const CONCEPTS = QUIZZES.map((q) => q.data.concept);

const rulesOf = ({ rules }: OptionProblem): HeartsRules => ({
  ...WINDOWS_RULES,
  ...rules,
});
const sorted = (cards: readonly Card[]) => [...cards].sort();

function game(rules: HeartsRules, origin: Origin): Reached {
  const reached = reach(rules, origin);
  if (!reached) throw new Error(`게임이 먼저 끝남: ${JSON.stringify(origin)}`);
  return reached;
}

/** 그 판을 시작할 때 엔진이 정한 넘기는 방향 */
const directionIn = (rules: HeartsRules, seed: number, round: number) =>
  game(rules, { seed, before: round - 1 }).state.round.direction;

/** 장면에 적은 카드를 선부터 차례로 내, 내 차례까지 간다 */
function playTo(state: MatchState, scene: TrickScene): MatchState {
  return scene.plays.reduce((now, card, i) => {
    const result = act(now, (scene.leader + i) % 4, { type: "play", card });
    if (!result.ok) throw new Error(result.error);
    return result.state;
  }, state);
}

/** 물음에 그 게임의 엔진이 준 값. 문제에 적은 장면이 그 게임과 다르면 실패한다 */
function engineValue(
  data: OptionProblem,
  origin: Origin & { trick?: number },
): OptionValue {
  const rules = rulesOf(data);
  const { asked } = data;
  if (asked.kind === "pass")
    return {
      directions: asked.rounds.map((r) => directionIn(rules, origin.seed, r)),
    };
  const { before, taken, state } = game(rules, origin);
  if (asked.kind === "play") {
    const { scene } = asked;
    const played = state.round.tricks.flatMap((t) =>
      t.plays.map((p) => p.card),
    );
    // 물음이 말한 「앞 턴까지 나온 점수 카드」
    expect(played.filter(isPenaltyCard)).toEqual(
      scene.queenOut ? [QUEEN_OF_SPADES] : [],
    );
    expect(state.round.tricks.length === 0).toBe(scene.first ?? false);
    const mine = playTo(state, scene);
    expect(sorted(mine.round.hands[0] ?? [])).toEqual(sorted(scene.hand));
    const decision = decisionFor(mine, 0);
    if (decision?.kind !== "play") throw new Error("내 차례가 아니다");
    return { cards: scene.hand.filter((c) => decision.cards.includes(c)) };
  }
  if (asked.kind === "taker") {
    const trick = state.round.tricks[origin.trick ?? -1];
    expect(trick?.plays).toEqual(
      asked.scene.plays.map((card, i) => ({
        seat: (asked.scene.leader + i) % 4,
        card,
      })),
    );
    return { seat: taken.findIndex((c) => c.includes(JACK_OF_DIAMONDS)) };
  }
  const points = state.history.at(-1) ?? [];
  expect(asked.board).toEqual(
    boardFrom(asked.board, (row, seat) => ({
      ...(row.taken
        ? {
            taken: {
              ...takenOf(taken[seat] ?? []),
              ...(rules.jackOfDiamonds
                ? { jack: (taken[seat] ?? []).includes(JACK_OF_DIAMONDS) }
                : {}),
            },
          }
        : {}),
      ...(row.before === undefined ? {} : { before: before[seat] as number }),
      ...(row.points === undefined ? {} : { points: points[seat] as number }),
      ...(row.after === undefined
        ? {}
        : { after: state.scores[seat] as number }),
    })),
  );
  switch (asked.kind) {
    case "points":
      return { points };
    case "round":
      return { score: points[0] as number };
    case "sum":
      return { score: state.scores[0] as number };
    case "end":
      return { ends: state.round.phase === "gameOver" };
  }
}

describe("정답", () => {
  it.each(EACH)(
    "%s: 그 옵션을 켠 게임에서 나온 장면이고, 정답은 엔진 값이다",
    (_, { step, data, origin }) => {
      expect(step.options[step.answer]).toBe(
        optionText(data.asked, engineValue(data, origin)),
      );
      expect(new Set(step.options).size).toBe(step.options.length);
      expect(step.options.length).toBeGreaterThanOrEqual(3);
    },
  );

  it("옵션 화면에서 고를 수 있는 규칙을 기본값만 빼고 모두 다룬다", () => {
    // 옵션 화면이 쓰는 값 목록. 기본값은 앞 단원들이 가르친다
    const wanted = Object.entries(HEARTS_OPTION_CHOICES).flatMap(
      ([key, choices]) =>
        choices
          .map((c) => c.value)
          .filter((v) => v !== WINDOWS_RULES[key as keyof HeartsRules])
          .map((v) => `${key}=${v}`),
    );
    const taught = QUIZZES.flatMap(({ data }) =>
      Object.entries(data.rules).map(([key, v]) => `${key}=${v}`),
    );
    expect([...new Set(taught)].sort()).toEqual(wanted.sort());
    // 화면에 없는 것은 넘기는 장수 하나뿐이다
    expect(
      Object.keys(WINDOWS_RULES).filter(
        (key) => !(key in HEARTS_OPTION_CHOICES),
      ),
    ).toEqual(["passCount"]);
  });

  it("하트 깨기를 끈 게임에서는 스페이드 Q로 깨는 옵션이 낼 수 있는 카드를 바꾸지 않는다", () => {
    const off = { ...WINDOWS_RULES, heartsBreak: false };
    const scenes = QUIZZES.flatMap(({ data }) =>
      data.asked.kind === "play" ? [data.asked.scene] : [],
    );
    expect(scenes).toHaveLength(6);
    for (const scene of scenes) {
      const played = scene.first ? 0 : 13 - scene.hand.length;
      const cards = (queenBreaksHearts: boolean) =>
        playableCards(
          { ...off, queenBreaksHearts },
          scene.hand,
          trickOf(scene),
          played,
          queenBreaksHearts,
        );
      expect(cards(true)).toEqual(cards(false));
    }
  });
});

describe("개념", () => {
  it.each(EACH)(
    "%s: 그 개념만 모르면 틀리고, 그 오답이 보기에 있다",
    (concept, { step, data }) => {
      const wrong = optionText(data.asked, withoutOption(data, concept));
      expect(wrong).not.toBe(step.options[step.answer]);
      expect(step.options).toContain(wrong);
    },
  );

  it.each(EACH)(
    "%s: 물음이 알려 주지 않은 다른 개념은 몰라도 맞는다",
    (concept, { step, data }) => {
      const needed = CONCEPTS.filter(
        (c) =>
          c !== concept &&
          !data.tells?.includes(c) &&
          optionText(data.asked, withoutOption(data, c)) !==
            step.options[step.answer],
      );
      expect(needed).toEqual([]);
    },
  );

  it("개념마다 문제가 하나씩 있다", () => {
    const all: Record<OptionConcept, true> = {
      passLeft: true,
      passNone: true,
      breakOff: true,
      breakFollow: true,
      queenOut: true,
      queenWait: true,
      firstAny: true,
      firstFollow: true,
      moonSelf: true,
      moonSelfOther: true,
      belowZero: true,
      moonOff: true,
      jackTaker: true,
      jack: true,
      jackMoonMine: true,
      jackMoonOther: true,
      endShort: true,
      endLong: true,
    };
    expect([...CONCEPTS].sort()).toEqual(Object.keys(all).sort());
  });
});

describe("지름길: 보기 겉모습만 보는 풀이", () => {
  const orders = lessonQuizOrders(HEARTS_LESSONS).get("options") ?? [];
  const problems = STEPS.flatMap((step, i) => {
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

  it("정답 순위(가장 작은 수·가운데·가장 큰 수)만으로 3분의 2 넘게 맞히지 못한다", () => {
    const ranked = STEPS.flatMap((s) =>
      s.kind === "quiz" && s.ordered
        ? [{ rank: s.answer, count: s.options.length }]
        : [],
    );
    expect(ranked).toHaveLength(6);
    for (const s of rankShortcutHits(ranked))
      expect(s.hits, s.name).toBeLessThan(ranked.length * (2 / 3));
  });

  it("물음 앞 도움 문장만 보고는 답을 좁히지 못한다", () => {
    // 바꾼 옵션을 알리는 첫 문장은 도움 문장이 아니라 문제의 조건이라 떼고 본다
    const steps = STEPS.map((step) => {
      const data = OPTION_STEP_DATA.get(step);
      return step.kind === "quiz" && data
        ? {
            ...step,
            question: step.question.replace(`${settingText(data)} `, ""),
            data,
          }
        : step;
    });
    const groups = asideGroups(steps, (step) =>
      "data" in step ? step.data.asked.kind : undefined,
    );
    expect(asideShortcutFaults(groups)).toEqual([]);
  });
});

describe("글", () => {
  it("설명은 한 쪽에 다섯 문단을 넘지 않는다", () => {
    for (const step of STEPS)
      if (step.kind === "explain")
        expect(step.body.length, step.title).toBeLessThanOrEqual(5);
  });

  it("설명·물음·풀이는 해요체 마침표 문장이다", () => {
    // 단원 요약은 마침표 없는 꼬리표다
    const texts = lessonTexts(LESSON ? [LESSON] : []).slice(1);
    expect(texts.length).toBeGreaterThan(QUIZZES.length);
    expect(toneProblems(texts)).toEqual([]);
  });
});
