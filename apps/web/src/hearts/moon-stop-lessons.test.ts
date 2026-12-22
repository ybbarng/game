// 하트 고급 3 「문 슛 막기와 순위 보며 두기」(moon-stop-lessons.ts). 막기의 정답은 두 길로 구한다: 끝까지 읽는 도구
// (`HeartsEndReader`)와, 그 도구를 쓰지 않고 엔진 `step`으로 낼 수 있는 카드를 모두 내 보는 셈(`engineValue`).
// 판과 점수판은 단원이 적어 둔 것을 믿지 않고, 받은 13장이나 게임 첫 판부터 엔진으로 다시 둔다.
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
  decisionFor,
  heartsDeck,
  isPenaltyCard,
  type MatchState,
  pendingSeats,
  pointsOf,
  step,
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
import { repeatedAnswers } from "@/tutorial/neighbor-answers-suite";
import {
  answerSpreadFaults,
  guessMissesEnough,
  optionShortcutFaults,
} from "@/tutorial/option-shortcuts";

import { eatenPoints, playedOut, startOf } from "./endgame-lessons";
import type { EndScene } from "./endgame-scenes";
import { cardsOf, type HeartsGame, ME } from "./hearts-record";
import {
  blindCards,
  isDiscard,
  MOON_POINTS,
  moonDespiteHelp,
  RULES_OF_THUMB,
  shooterOf,
  turnEnds,
  WRONG_IDEAS,
} from "./moon-stop-ideas-suite";
import {
  eatersIn,
  NOBODY,
  NOTICE_STEP_DATA,
  RANK_STEP_DATA,
  STOP_STEP_DATA,
} from "./moon-stop-lessons";
import {
  bestEater,
  EATERS,
  type RankConcept,
  type RankProblem,
  type RankResult,
  restOf,
  resultFor,
  totalsOf,
  worthOf,
} from "./moon-stop-rank";
import {
  NOTICE_EXAMPLE,
  STOP_EXAMPLES,
  STOP_PROBLEMS,
  type StopConcept,
} from "./moon-stop-scenes";
import { END_SCORE } from "./score-quiz";
import { type Origin, reach, settle, takenOf } from "./score-rounds-suite";
import { HEARTS_LESSONS } from "./tutorial";
import { SEAT_NAMES } from "./tutorial-tricks";

const LESSON = HEARTS_LESSONS.find((l) => l.id === "hearts-moon-stop");
const STEPS = LESSON?.steps ?? [];
const quizzesIn = <T>(data: ReadonlyMap<(typeof STEPS)[number], T>) =>
  STEPS.flatMap((s, i) => {
    const found = data.get(s);
    return s.kind === "quiz" && found
      ? [{ step: s, data: found, name: `${i + 1}쪽` }]
      : [];
  });
const NOTICES = quizzesIn(NOTICE_STEP_DATA);
const STOPS = quizzesIn(STOP_STEP_DATA).map((q) => ({
  ...q,
  name: `${q.name} ${q.data.concept} ${q.data.answer}`,
  state: heartsEndOf(startOf(q.data.game)),
}));
const RANKS = quizzesIn(RANK_STEP_DATA);
const QUIZ_STEPS = STEPS.filter((s) => s.kind === "quiz");

const CONCEPTS: StopConcept[] = ["eat", "already", "later", "keep", "give"];
const GROUPS = Object.entries(STOP_PROBLEMS).map(
  ([name, problems]) =>
    [name, STOPS.filter((q) => problems.includes(q.data))] as const,
);
const SCENES: [string, EndScene][] = [
  ...STOPS.map((q) => [q.name, q.data] as [string, EndScene]),
  ...Object.entries(STOP_EXAMPLES).map(
    ([k, g]) => [`설명 ${k}`, g] as [string, EndScene],
  ),
];
const GAMES: [string, HeartsGame][] = [
  ...SCENES.map(([n, s]) => [n, s.game] as [string, HeartsGame]),
  ...NOTICES.map((q) => [q.name, q.data] as [string, HeartsGame]),
  ["설명 알아채기", NOTICE_EXAMPLE],
];

/** 엔진만으로 센 값: 내가 낼 때는 가장 적은 쪽, 남이 낼 때는 가장 많은 쪽을 골라 판이 끝났을 때 내 점수 */
function engineValue(
  state: MatchState,
  seen: Map<string, number> = new Map(),
): number {
  const { round } = state;
  if (round.roundPoints) return round.roundPoints[ME] as number;
  const key = JSON.stringify([
    round.hands,
    round.trick?.plays,
    round.trickIndex,
    round.turn,
    round.taken.map((t) => t.filter(isPenaltyCard).length > 0),
    eatenPoints(state)[ME],
  ]);
  const known = seen.get(key);
  if (known !== undefined) return known;
  const seat = pendingSeats(state)[0] as number;
  const values = playable(state, seat).map((c) =>
    engineValue(played(state, seat, c), seen),
  );
  const value = seat === ME ? Math.min(...values) : Math.max(...values);
  seen.set(key, value);
  return value;
}
function playable(state: MatchState, seat: number): readonly Card[] {
  const decision = decisionFor(state, seat);
  if (decision?.kind !== "play") throw new Error("낼 차례가 아니다");
  return decision.cards;
}
function played(state: MatchState, seat: number, card: Card): MatchState {
  const result = step(state, seat, { type: "play", card });
  if (!result.ok) throw new Error(`${card}: ${result.error}`);
  return result.state;
}

describe("막기의 정답", () => {
  it.each(SCENES)(
    "%s: 끝까지 읽은 값과 엔진으로 모두 내 본 값이 같고, 가장 적게 받는 카드는 하나뿐이며 그 카드로는 문 슛이 되지 않는다",
    (_n, { game, answer, lines }) => {
      const start = startOf(game);
      const values = new HeartsEndReader(ME).values(heartsEndOf(start));
      const byEngine = playable(start, ME).map((card) => ({
        card,
        value: engineValue(played(start, ME, card)),
      }));
      const sorted = (list: { card: Card; value: number }[]) =>
        [...list].sort((a, b) => a.card.localeCompare(b.card));
      expect(sorted(values)).toEqual(sorted(byEngine));
      const least = Math.min(...values.map((v) => v.value));
      expect(
        values.filter((v) => v.value === least).map((v) => v.card),
      ).toEqual([answer]);
      expect(least).toBeLessThan(MOON_POINTS);
      expect(Object.keys(lines).sort()).toEqual(
        values.map((v) => v.card).sort(),
      );
    },
  );

  it.each(SCENES)(
    "%s: 풀이에 적은 수순은 첫 카드 뒤로 나는 가장 적게 받게, 셋은 가장 많이 받게 내는 카드만 낸다",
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

  it("풀이는 문 슛이면 누가 했는지와 26점을, 아니면 더 먹은 점수와 모두 몇 점인지를 엔진 값 그대로 말한다", () => {
    for (const { step: quiz, data, state } of STOPS) {
      const before = pointsOf(state.taken[ME] as Card[], state.rules);
      for (const [i, line] of Object.values(data.lines).entries()) {
        const { roundPoints, moonShooter } = playedOut(data.game, line).round;
        const total = roundPoints?.[ME] as number;
        expect(quiz.outcomes?.[i]?.text).toContain(
          moonShooter !== null
            ? `${SEAT_NAMES[moonShooter]}`
            : total > before
              ? `나는 ${total - before}점을 더 먹어서 모두 ${total}점이에요.`
              : `나는 더 먹지 않아서 그대로 ${total}점이에요.`,
        );
        expect(
          quiz.outcomes?.[i]?.text.endsWith("문 슛을 해서 나는 26점을 받아요."),
        ).toBe(moonShooter !== null);
      }
      expect(quiz.explain).toBe(quiz.outcomes?.[quiz.answer]?.text);
    }
  });
});

describe("실제로 나올 수 있는 판", () => {
  it.each(GAMES)(
    "%s: 52장을 나눠 처음부터 두면 같은 손·먹은 카드·선이 나온다",
    (_n, game) => {
      const hands = game.hands.map(cardsOf);
      expect(hands.flat().sort()).toEqual(heartsDeck().sort());
      let { state } = createMatch({
        rules: { ...WINDOWS_RULES, passing: "none" },
        seed: 1,
        presetHands: hands,
      });
      for (const card of game.tricks.flatMap(cardsOf))
        state = played(state, pendingSeats(state)[0] as number, card);
      const { rules: _, ...reached } = heartsEndOf(state);
      expect(heartsEndOf(startOf(game))).toMatchObject(reached);
    },
  );

  it("같은 판을 두 번 쓰지 않는다", () => {
    const used = GAMES.map(([, g]) => g.hands.join());
    expect(new Set(used).size).toBe(used.length);
  });

  it("막기 판은 서너 턴이 남았고 내 차례다. 문 슛을 할 수 있는 사람은 「이미 막혔다」 판에만 없다", () => {
    for (const [name, { game }] of SCENES) {
      const state = heartsEndOf(startOf(game));
      expect([3, 4], name).toContain(heartsTurnsLeft(state));
      expect(state.turn, name).toBe(ME);
      expect(shooterOf(state) === null, name).toBe(name.includes("already"));
    }
  });
});

describe("막기 문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(SCENES)(
    "%s: 그 개념만 모르는 풀이는 답을 하나로 정하지 못하고, 다른 개념 하나만 모르는 풀이는 정답만 고른다",
    (name, { game, answer }) => {
      const state = heartsEndOf(startOf(game));
      expect(
        CONCEPTS.filter((c) => `${blindCards(c, state)}` !== answer),
      ).toEqual(CONCEPTS.filter((c) => name.includes(c)));
    },
  );

  it.each(STOPS.map((q) => [q.name, q] as const))(
    "%s: 틀린 보기마다 이름 붙은 틀린 생각이 있다",
    (_n, { data, state }) => {
      const named = new Set(
        Object.values(WRONG_IDEAS).flatMap((idea) => idea(state)),
      );
      for (const card of Object.keys(data.lines))
        if (card !== data.answer) expect(named).toContain(card);
    },
  );

  it("내가 먹거나 하트를 남겨야 막는 판에서 문 슛이 되는 카드는, 나머지 두 사람이 함께 막으려 해도 문 슛이 된다", () => {
    // 단원은 두 사람이 막아 주지 않을 때까지 따진다. 이 두 갈래는 두 사람을 어떻게 보든 답이 같다
    for (const [name, { game }] of SCENES) {
      if (!/eat|keep/.test(name)) continue;
      const state = heartsEndOf(startOf(game));
      const lost = new HeartsEndReader(ME)
        .values(state)
        .filter((v) => v.value === MOON_POINTS);
      expect(lost.length, name).toBeGreaterThan(0);
      for (const { card } of lost)
        expect(
          moonDespiteHelp(
            playHeartsEnd(state, card),
            shooterOf(state) as number,
          ),
          `${name} ${card}`,
        ).toBe(true);
    }
  });

  it("개념 다섯을 모두 묻고, 버리는 문제는 모두 무늬가 없는 자리다", () => {
    expect(new Set(STOPS.map((q) => q.data.concept))).toEqual(
      new Set(CONCEPTS),
    );
    const [turn, discard] = GROUPS.map(([, group]) => group);
    expect(turn?.map((q) => isDiscard(q.state))).not.toContain(true);
    expect(discard?.map((q) => isDiscard(q.state))).not.toContain(false);
  });

  it("하트를 남기는 문제는 노리는 사람이, 버려서 막는 문제는 다른 사람이 어떻게 내도 이번 턴을 먹는다", () => {
    for (const [name, { game, answer }] of SCENES) {
      const concept = CONCEPTS.find((c) => name.includes(c));
      if (concept !== "keep" && concept !== "give") continue;
      const state = heartsEndOf(startOf(game));
      const winners = new Set(
        turnEnds(state, answer as Card).map((e) => e.winner),
      );
      if (concept === "keep")
        expect([...winners], name).toEqual([shooterOf(state)]);
      else expect(winners, name).not.toContain(shooterOf(state));
    }
  });
});

/** 요령이 맞히는 문제 수(기대값). 고를 것이 없으면 보기 가운데 아무거나 고른다 */
const hits = <T>(picked: readonly T[], all: readonly T[], answer: T) => {
  const from = picked.length ? picked : all;
  return from.includes(answer) ? 1 / from.length : 0;
};
const sumOf = <Q>(quizzes: readonly Q[], score: (q: Q) => number) =>
  quizzes.reduce((sum, q) => sum + score(q), 0);
const stopHits = (quizzes: typeof STOPS, rule: (state: HeartsEnd) => Card[]) =>
  sumOf(quizzes, (q) =>
    hits(
      rule(q.state),
      Object.keys(q.data.lines) as Card[],
      q.data.answer as Card,
    ),
  );

describe("막기의 지름길", () => {
  it.each([["모두", STOPS] as const, ...GROUPS])(
    "「%s」: 어느 요령이나 틀린 생각으로도 3분의 2를 맞히지 못한다",
    (_n, group) => {
      // 개념 하나만 모르고 끝까지 읽는 풀이는 다른 개념의 문제를 맞히는 것이 옳다. 그 풀이는 위 개념 짝 시험이 본다
      const ideas = Object.entries(WRONG_IDEAS).filter(
        ([, idea]) =>
          !CONCEPTS.some((c) =>
            STOPS.every(
              (q) => `${idea(q.state)}` === `${blindCards(c, q.state)}`,
            ),
          ),
      );
      const passing = [...Object.entries(RULES_OF_THUMB), ...ideas].flatMap(
        ([name, rule]) => {
          const n = stopHits(group, rule);
          return guessMissesEnough(n, group.length)
            ? []
            : [`${name}: ${n}/${group.length}`];
        },
      );
      expect(passing).toEqual([]);
    },
  );

  it("설명 바로 뒤 문제는 그 설명들이 권한 카드와 끗수도, 보기 무늬 구성과 답의 무늬도 다르다", () => {
    const { eat, already, later, keep, give } = STOP_EXAMPLES;
    const before = { turn: [eat, already, later], discard: [keep, give] };
    const suits = ({ lines, answer }: EndScene) =>
      `${Object.keys(lines)
        .map((c) => c[0])
        .sort()
        .join("")} → ${answer[0]}`;
    for (const [part, examples] of Object.entries(before)) {
      const first = STOP_PROBLEMS[part as keyof typeof before][0] as EndScene;
      expect(
        examples.map((e) => e.answer.slice(1)),
        part,
      ).not.toContain(first.answer.slice(1));
      expect(examples.map(suits), part).not.toContain(suits(first));
    }
  });
});

describe("알아채기", () => {
  /** 자리마다 먹은 점수와 먹은 턴 수 */
  const facts = (game: HeartsGame) => {
    const state = startOf(game);
    return {
      points: eatenPoints(state),
      wins: SEAT_NAMES.map(
        (_, s) => state.round.tricks.filter((t) => t.winner === s).length,
      ),
      last: state.round.tricks.at(-1)?.winner as number,
    };
  };
  const most = (list: number[]) =>
    EATERS.filter((s) => list[s] === Math.max(...list));

  it("혼자 점수 카드를 먹은 사람이 답이고, 두 사람 이상이 먹었으면 아무도 아니다. 엔진으로 남은 점수 카드를 모두 줘도 같다", () => {
    for (const { step: quiz, data, name } of NOTICES) {
      const { round, rules } = startOf(data);
      const left = heartsDeck().filter(
        (c) => isPenaltyCard(c) && !round.taken.flat().includes(c),
      );
      const can = EATERS.filter((s) => {
        const taken = round.taken.map((t, seat) =>
          takenOf([...t, ...(seat === s ? left : [])]),
        );
        return settle(rules, taken).moonShooter === s;
      });
      expect(quiz.options[quiz.answer], name).toBe(
        can.length ? SEAT_NAMES[can[0] as number] : NOBODY,
      );
    }
  });

  it("네 문제 가운데 혼자 먹은 판과 나눠 먹은 판이 둘씩이다", () => {
    expect(NOTICES.map((q) => eatersIn(q.data).length).sort()).toEqual([
      1, 1, 2, 2,
    ]);
  });

  it("점수·턴·마지막 턴만 보는 요령으로는 3분의 2를 맞히지 못한다", () => {
    const rules: Record<string, (g: HeartsGame) => string[]> = {
      "점수를 가장 많이 먹은 사람": (g) =>
        most(facts(g).points).map((s) => SEAT_NAMES[s] as string),
      "턴을 가장 많이 먹은 사람": (g) =>
        most(facts(g).wins).map((s) => SEAT_NAMES[s] as string),
      "마지막 턴을 먹은 사람": (g) => [SEAT_NAMES[facts(g).last] as string],
      "점수를 먹지 않은 사람": (g) =>
        EATERS.filter((s) => facts(g).points[s] === 0).map(
          (s) => SEAT_NAMES[s] as string,
        ),
      "점수를 먹은 사람": (g) =>
        eatersIn(g).map((s) => SEAT_NAMES[s] as string),
      "아무도 할 수 없다": () => [NOBODY],
    };
    for (const [name, rule] of Object.entries(rules)) {
      const n = sumOf(NOTICES, (q) =>
        hits(
          rule(q.data),
          q.step.options,
          q.step.options[q.step.answer] as string,
        ),
      );
      expect(guessMissesEnough(n, NOTICES.length), `${name} ${n}`).toBe(true);
    }
  });

  it("설명이 민준이 혼자 먹었다고 한 턴과 점수가 표와 같다", () => {
    const { points } = facts(NOTICE_EXAMPLE);
    expect(points).toEqual([0, 15, 0, 0]);
    const turns = startOf(NOTICE_EXAMPLE).round.tricks.flatMap((t, i) => {
      const cards = t.plays.map((p) => p.card).filter(isPenaltyCard);
      return cards.length ? [[i + 1, t.winner, cards.sort().join(" ")]] : [];
    });
    expect(turns).toEqual([
      [4, 1, "HJ SQ"],
      [6, 1, "HK"],
    ]);
  });
});

/** 점수판이 나온 곳: 씨앗, 앞서 끝난 판 수, 이번 판에서 둔 턴 수 */
const ORIGINS: readonly Origin[] = [
  { seed: 617, before: 10, tricks: 9 },
  { seed: 110, before: 10, tricks: 9 },
  { seed: 118, before: 10, tricks: 10 },
  { seed: 36, before: 10, tricks: 9 },
];

/** 순위 개념 하나를 모르는 풀이: 결과의 값을 매기는 눈 하나만 틀린다 */
const RANK_BLIND: Record<
  RankConcept,
  (result: RankResult, problem: RankProblem) => number
> = {
  // 이기며 끝나는 것과 이어지는 것을 같게 본다
  win: (r) => Math.min(worthOf(r), 1),
  // 지며 끝나는 것과 이어지는 것을 같게 본다
  delay: (r) => Math.max(worthOf(r), 1),
  // 지금 가장 낮은 사람이 그대로 이긴다고 본다
  pass: (r, p) =>
    worthOf({
      ...r,
      first: totalsOf(p).indexOf(Math.min(...totalsOf(p))),
    }),
};
const RANK_CONCEPTS = Object.keys(RANK_BLIND) as RankConcept[];
const bestBy = (score: (seat: number) => number) => {
  const top = Math.max(...EATERS.map(score));
  return EATERS.filter((s) => score(s) === top);
};

describe("순위", () => {
  it("점수판은 실제 게임에서 나온 것이다", () => {
    const reached = ORIGINS.map((o) => {
      const r = reach(WINDOWS_RULES, o);
      return r && { before: r.before, taken: r.taken.map(takenOf) };
    });
    expect(reached).toEqual(
      RANKS.map(({ data }) => ({ before: data.before, taken: data.taken })),
    );
  });

  it("두 사람 이상이 점수 카드를 먹어 문 슛이 없고, 남은 점수를 누가 먹든 엔진이 센 점수와 같다", () => {
    for (const { data, name } of RANKS) {
      const ate = data.taken.filter((t) => t.hearts > 0 || t.queen);
      expect(ate.length, name).toBeGreaterThanOrEqual(2);
      const hearts = 13 - data.taken.reduce((n, t) => n + t.hearts, 0);
      const queen = !data.taken.some((t) => t.queen);
      for (const eater of EATERS) {
        const { points, moonShooter } = settle(
          WINDOWS_RULES,
          data.taken.map((t, s) =>
            s === eater
              ? { hearts: t.hearts + hearts, queen: t.queen || queen }
              : t,
          ),
        );
        expect(moonShooter).toBeNull();
        expect(resultFor(data, eater).after).toEqual(
          data.before.map((b, s) => b + (points[s] as number)),
        );
      }
    }
  });

  it("남은 점수를 누가 먹든 가장 낮은 사람은 하나이고, 나에게 가장 좋은 사람도 하나다", () => {
    for (const { step: quiz, data, name } of RANKS) {
      for (const eater of EATERS) {
        const { after } = resultFor(data, eater);
        expect(after.filter((n) => n === Math.min(...after))).toHaveLength(1);
      }
      expect(
        bestBy((s) => worthOf(resultFor(data, s))),
        name,
      ).toEqual([bestEater(data)]);
      expect(quiz.options[quiz.answer]).toBe(SEAT_NAMES[bestEater(data)]);
      expect(quiz.question).toContain(`아직 ${restOf(data)}점이 남았어요.`);
    }
  });

  it("그 개념만 모르는 풀이는 답을 하나로 정하지 못하고, 다른 개념 하나만 모르는 풀이는 정답만 고른다", () => {
    for (const { data, name } of RANKS)
      expect(
        RANK_CONCEPTS.filter(
          (c) =>
            `${bestBy((s) => RANK_BLIND[c](resultFor(data, s), data))}` !==
            `${bestEater(data)}`,
        ),
        name,
      ).toEqual([data.concept]);
    expect(new Set(RANKS.map((q) => q.data.concept))).toEqual(
      new Set(RANK_CONCEPTS),
    );
  });

  it("점수만 훑는 요령으로는 3분의 2를 맞히지 못하고, 틀린 보기마다 그것을 고르는 요령이 있다", () => {
    const eatenNow = (p: RankProblem) =>
      totalsOf(p).map((n, s) => n - (p.before[s] as number));
    const rules: Record<string, (p: RankProblem) => (s: number) => number> = {
      "지난 판까지 가장 높은 사람": (p) => (s) => p.before[s] as number,
      "지금 가장 높은 사람": (p) => (s) => totalsOf(p)[s] as number,
      "지금 가장 낮은 사람": (p) => (s) => -(totalsOf(p)[s] as number),
      "이 판에서 가장 많이 먹은 사람": (p) => (s) => eatenNow(p)[s] as number,
      "이 판에서 가장 적게 먹은 사람": (p) => (s) =>
        -(eatenNow(p)[s] as number),
    };
    for (const [name, rule] of Object.entries(rules)) {
      const n = sumOf(RANKS, ({ data }) =>
        hits(bestBy(rule(data)), [...EATERS], bestEater(data) as 1),
      );
      expect(guessMissesEnough(n, RANKS.length), `${name} ${n}`).toBe(true);
    }
    for (const { data, name } of RANKS)
      expect(
        new Set([
          bestEater(data),
          ...Object.values(rules).flatMap((r) => bestBy(r(data))),
        ]).size,
        name,
      ).toBe(EATERS.length);
  });

  it("설명에 든 두 점수의 셈이 맞다", () => {
    const eat = (now: number[], rest: number, eater: number) =>
      now.map((n, s) => n + (s === eater ? rest : 0));
    const ends = (list: number[]) => list.some((n) => n >= END_SCORE);
    const mine = [49, 81, 54, 94];
    expect(EATERS.map((s) => ends(eat(mine, 8, s)))).toEqual([
      false,
      false,
      true,
    ]);
    const behind = [53, 91, 92, 39];
    expect(EATERS.map((s) => ends(eat(behind, 11, s)))).toEqual([
      true,
      true,
      false,
    ]);
  });
});

describe("보기와 글", () => {
  const orders = lessonQuizOrders(HEARTS_LESSONS).get("hearts-moon-stop") ?? [];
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
    expect(shown).toHaveLength(QUIZ_STEPS.length);
    expect(shown).toHaveLength(NOTICES.length + STOPS.length + RANKS.length);
    expect(optionShortcutFaults(shown)).toEqual([]);
    expect(answerSpreadFaults(shown)).toEqual([]);
  });

  it("물음 앞 문장으로 답을 좁힐 수 없다", () => {
    const kindOf = (s: (typeof STEPS)[number]) =>
      NOTICE_STEP_DATA.has(s)
        ? "사람"
        : STOP_STEP_DATA.has(s)
          ? "카드"
          : "순위";
    expect(asideShortcutFaults(asideGroups(STEPS, kindOf))).toEqual([]);
  });

  it("이웃한 두 문제의 정답 글이 다르다", () => {
    expect(
      repeatedAnswers(QUIZ_STEPS as { options: string[]; answer: number }[]),
    ).toEqual([]);
  });

  it("설명·물음·풀이는 해요체 마침표 문장이다", () => {
    expect(LESSON).toBeDefined();
    // 단원 요약은 목록의 이름표라 문장이 아니다
    const texts = lessonTexts(LESSON ? [LESSON] : []).slice(1);
    expect(toneProblems(texts)).toEqual([]);
  });
});
