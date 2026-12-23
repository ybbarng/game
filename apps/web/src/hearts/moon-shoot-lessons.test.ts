// 하트 고급 2 「문 슛 노리기」(moon-shoot-lessons.ts). 정답은 두 길로 구한다: 끝까지 읽는 도구(`HeartsEndReader`)와, 그 도구를 쓰지
// 않고 엔진 `step`으로 낼 수 있는 카드를 모두 내 보는 셈(`canKeep`). 판은 단원이 적어 둔 것을 믿지 않고 받은 13장부터 엔진으로 다시
// 둔다. 풀이와 설명 글이 말하는 카드와 사람은 판과 그 수순에서 하나하나 견준다(`moon-shoot-claims-suite.ts`).
import {
  type HeartsEnd,
  heartsEndOf,
  heartsTurnsLeft,
  isHeartsEndOver,
  playHeartsEnd,
} from "@game/hearts-ai";
import {
  createMatch,
  decisionFor,
  heartsDeck,
  isHeart,
  isPenaltyCard,
  type MatchState,
  pendingSeats,
  pointsOf,
  step,
  WINDOWS_RULES,
} from "@game/hearts-engine";
import { type Card, rankPower, suitOf } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { lessonTexts, toneProblems } from "@/study/tone";
import { lessonQuizOrders } from "@/tutorial/answer-slots";
import {
  asideGroups,
  asideShortcutFaults,
} from "@/tutorial/aside-shortcuts-suite";
import { once } from "@/tutorial/lazy-lesson";
import { repeatedAnswers } from "@/tutorial/neighbor-answers-suite";
import {
  answerSpreadFaults,
  guessMissesEnough,
  optionShortcutFaults,
} from "@/tutorial/option-shortcuts";

import { eatenPoints, playedOut, startOf } from "./endgame-lessons";
import type { EndScene } from "./endgame-scenes";
import { cardsOf, type HeartsGame, ME, replayGame } from "./hearts-record";
import { claimFaults } from "./moon-shoot-claims-suite";
import {
  blindShoot,
  couldShoot,
  readerOf,
  SHOOT_THUMBS,
  SHOOT_WRONGS,
  theirCards,
} from "./moon-shoot-ideas-suite";
import { SHOOT_STEP_DATA } from "./moon-shoot-lessons";
import {
  GOOD_HAND,
  SHOOT_EXAMPLES,
  SHOOT_PROBLEMS,
  type ShootConcept,
} from "./moon-shoot-scenes";
import { turnEnds } from "./moon-stop-ideas-suite";
import { STOP_EXAMPLES, STOP_PROBLEMS } from "./moon-stop-scenes";
import { HEARTS_LESSONS } from "./tutorial";

const LESSON = HEARTS_LESSONS.find((l) => l.id === "hearts-moon-shoot");
const STEPS = LESSON?.steps ?? [];
/** 묻는 때의 판. 시험마다 읽은 것을 함께 쓰도록 판 하나를 한 번만 만든다 */
const states = new WeakMap<HeartsGame, HeartsEnd>();
const stateOf = (game: HeartsGame): HeartsEnd => {
  const state = states.get(game) ?? heartsEndOf(startOf(game));
  states.set(game, state);
  return state;
};
const QUIZZES = STEPS.flatMap((s, i) => {
  const data = SHOOT_STEP_DATA.get(s);
  return s.kind === "quiz" && data
    ? [
        {
          step: s,
          data,
          name: `${i + 1}쪽 ${data.concept} ${data.answer}`,
          state: stateOf(data.game),
        },
      ]
    : [];
});
/** 첫 쪽이 보기 패(`GOOD_HAND`)를 두고 하는 말 */
const GOOD_HAND_TEXT =
  "이 패는 ♠A, ♥A, ♥K, ◆K, ◆Q, ♣A, ♣K로 일곱 장이에요. 처음에는 여섯 장이었는데, ♠3, ♥2, ◆2를 넘기고 ♣A를 받아 일곱 장이 됐어요.";
const CONCEPTS: ShootConcept[] = ["top", "bare", "lose", "stop"];
const GROUPS = Object.entries(SHOOT_PROBLEMS).map(
  ([name, problems]) =>
    [name, QUIZZES.filter((q) => problems.includes(q.data))] as const,
);
/** 설명 판이 보여 주는 개념. 하트로 시작할 때와 따라 낼 때는 같은 개념의 두 쪽이다 */
const EXAMPLE_CONCEPTS = {
  top: "top",
  follow: "top",
  bare: "bare",
  lose: "lose",
  stop: "stop",
} as const satisfies Record<keyof typeof SHOOT_EXAMPLES, ShootConcept>;
const SCENES: [string, EndScene, ShootConcept][] = [
  ...QUIZZES.map(
    (q) => [q.name, q.data, q.data.concept] as [string, EndScene, ShootConcept],
  ),
  ...Object.entries(SHOOT_EXAMPLES).map(
    ([k, scene]) =>
      [
        `설명 ${k}`,
        scene,
        EXAMPLE_CONCEPTS[k as keyof typeof EXAMPLE_CONCEPTS],
      ] as [string, EndScene, ShootConcept],
  ),
];

const playable = (state: MatchState, seat: number): readonly Card[] => {
  const decision = decisionFor(state, seat);
  if (decision?.kind !== "play") throw new Error("낼 차례가 아니다");
  return decision.cards;
};
const played = (state: MatchState, seat: number, card: Card): MatchState => {
  const result = step(state, seat, { type: "play", card });
  if (!result.ok) throw new Error(`${card}: ${result.error}`);
  return result.state;
};
/**
 * 엔진만으로 셈한다: 세 사람이 어떻게 내도 내가 `most`점 이하로 받게 낼 수 있는가. 남이 점수 카드를 먹어 문 슛이 막힌 뒤에는 내 점수가
 * 줄지 않으니, 이미 넘었거나 남은 것을 다 먹어도 넘지 않으면 더 두지 않는다
 */
function canKeep(
  state: MatchState,
  most: number,
  seen: Map<string, boolean>,
): boolean {
  const { round, rules } = state;
  if (round.roundPoints) return (round.roundPoints[ME] as number) <= most;
  const [mine = 0, ...others] = eatenPoints(state);
  if (others.some((n) => n > 0)) {
    const left = pointsOf(
      [...round.hands.flat(), ...(round.trick?.plays ?? []).map((p) => p.card)],
      rules,
    );
    if (mine > most) return false;
    if (mine + left <= most) return true;
  }
  const seat = pendingSeats(state)[0] as number;
  const key = `${round.hands.join("/")}|${round.trick?.plays.map((p) => p.card)}|${seat}|${mine}|${others.map((n) => n > 0)}`;
  const known = seen.get(key);
  if (known !== undefined) return known;
  const keeps = (c: Card) => canKeep(played(state, seat, c), most, seen);
  const cards = playable(state, seat);
  const value = seat === ME ? cards.some(keeps) : cards.every(keeps);
  seen.set(key, value);
  return value;
}

describe("정답", () => {
  it.each(SCENES)(
    "%s: 가장 적게 받는 카드는 하나뿐이고, 엔진으로 모두 내 봐도 그 점수를 지키는 카드는 그것뿐이다. 틀림없는 문 슛이면 0점이다",
    (_n, { game, answer, lines }, concept) => {
      const start = startOf(game);
      const state = stateOf(game);
      const values = readerOf(state).values(state);
      expect(values.map((v) => v.card).sort()).toEqual(
        [...playable(start, ME)].sort(),
      );
      const least = Math.min(...values.map((v) => v.value));
      expect(
        values.filter((v) => v.value === least).map((v) => v.card),
      ).toEqual([answer]);
      const kept = (most: number) => {
        const seen = new Map<string, boolean>();
        return values
          .map((v) => v.card)
          .filter((c) => canKeep(played(start, ME, c), most, seen));
      };
      expect(kept(least)).toEqual([answer]);
      if (least > 0) expect(kept(least - 1)).toEqual([]);
      expect(least === 0).toBe(concept !== "stop");
      expect(Object.keys(lines).sort()).toEqual(
        values.map((v) => v.card).sort(),
      );
    },
  );

  it.each(SCENES)(
    "%s: 풀이에 적은 수순은 첫 카드 뒤로 나는 가장 적게 받게, 셋은 가장 많이 받게 내는 카드만 낸다",
    (_n, scene) => {
      const start = stateOf(scene.game);
      const reader = readerOf(start);
      for (const { card: first, value } of reader.values(start)) {
        const line = scene.lines[first] as string;
        let now = start;
        for (const card of cardsOf(line.replaceAll(" / ", " "))) {
          now = playHeartsEnd(now, card);
          expect(reader.value(now), `${first}: ${card}`).toBe(value);
        }
        expect(line.split(" ")[0]).toBe(first);
        expect(isHeartsEndOver(now)).toBe(true);
        expect(playedOut(scene.game, line).round.roundPoints?.[ME]).toBe(value);
      }
    },
  );

  it("풀이는 내 문 슛이면 모두의 점수를, 아니면 더 먹은 점수와 모두 몇 점인지를 엔진 값 그대로 말한다", () => {
    for (const { step: quiz, data, state } of QUIZZES) {
      const before = pointsOf(state.taken[ME] as Card[], state.rules);
      for (const [i, line] of Object.values(data.lines).entries()) {
        const points = playedOut(data.game, line).round.roundPoints ?? [];
        const total = points[ME] as number;
        const text = quiz.outcomes?.[i]?.text ?? "";
        if (total === 0) expect(points).toEqual([0, 26, 26, 26]);
        expect(
          text.endsWith(
            total === 0
              ? "문 슛이에요. 나는 0점, 다른 세 사람은 26점씩 받아요."
              : total > before
                ? `나는 ${total - before}점을 더 먹어서 모두 ${total}점이에요.`
                : `나는 더 먹지 않아서 그대로 ${total}점이에요.`,
          ),
          text,
        ).toBe(true);
      }
      expect(quiz.explain).toBe(quiz.outcomes?.[quiz.answer]?.text);
    }
  });
});

describe("실제로 나올 수 있는 판", () => {
  it.each(SCENES)(
    "%s: 52장을 나눠 처음부터 두면 서너 턴을 남기고 내 차례가 되고, 점수 카드를 먹은 사람은 나뿐이다",
    (_n, { game }) => {
      const hands = game.hands.map(cardsOf);
      expect(hands.flat().sort()).toEqual(heartsDeck().sort());
      let { state } = createMatch({
        rules: { ...WINDOWS_RULES, passing: "none" },
        seed: 1,
        presetHands: hands,
      });
      for (const card of game.tricks.flatMap(cardsOf))
        state = played(state, pendingSeats(state)[0] as number, card);
      const reached = heartsEndOf(state);
      const { rules: _, ...same } = reached;
      expect(heartsEndOf(startOf(game))).toMatchObject(same);
      expect(reached.turn).toBe(ME);
      expect([3, 4]).toContain(heartsTurnsLeft(reached));
      expect(reached.taken.map((t) => t.some(isPenaltyCard))).toEqual([
        true,
        false,
        false,
        false,
      ]);
    },
  );

  it("같은 판을 두 번 쓰지 않고, 「문 슛 막기」의 판도 쓰지 않는다", () => {
    const others = [
      ...Object.values(STOP_EXAMPLES),
      ...Object.values(STOP_PROBLEMS).flat(),
    ];
    const used = [...SCENES.map(([, s]) => s), ...others].map((s) =>
      (s.game as HeartsGame).hands.join(),
    );
    expect(new Set(used).size).toBe(used.length);
  });

  it("노릴 패 보기는 처음에 A·K·Q가 여섯 장이고, 가장 낮은 세 장을 넘긴 뒤 일곱 장이며, 글이 그 카드를 그대로 말한다", () => {
    const highOf = (hand: readonly Card[]) =>
      hand.filter((c) => rankPower(c) >= rankPower("SQ" as Card)).sort();
    const dealt = cardsOf(GOOD_HAND.hands[ME] as string);
    const before = highOf(dealt);
    expect(before).toHaveLength(6);
    expect(before).toContain("HA");
    const passed = cardsOf(GOOD_HAND.passes?.[ME] as string);
    const kept = dealt.filter((c) => !passed.includes(c));
    expect(Math.max(...passed.map(rankPower))).toBeLessThan(
      Math.min(...kept.map(rankPower)),
    );
    expect([...passed].sort()).toEqual(cardsOf("D2 H2 S3").sort());
    const after = highOf(replayGame(GOOD_HAND).round.hands[ME] as Card[]);
    expect(after).toEqual(cardsOf("CA CK DK DQ HA HK SA").sort());
    expect(after.filter((c) => !before.includes(c))).toEqual(["CA"]);
    const page = STEPS[0];
    expect(page?.kind === "explain" && page.body.join(" ")).toContain(
      GOOD_HAND_TEXT,
    );
  });
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(SCENES)(
    "%s: 그 개념만 모르면 답을 하나로 정하지 못하고, 다른 개념 하나만 모르면 정답만 고른다",
    (_n, { game, answer }, concept) => {
      const state = stateOf(game);
      expect(
        CONCEPTS.filter((c) => `${blindShoot(c, state)}` !== answer),
      ).toEqual([concept]);
    },
  );

  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 틀린 보기마다 이름 붙은 틀린 생각이 있다",
    (_n, { data, state }) => {
      const named = new Set(
        Object.values(SHOOT_WRONGS).flatMap((idea) => idea(state)),
      );
      for (const card of Object.keys(data.lines))
        if (card !== data.answer) expect(named).toContain(card);
    },
  );

  it("개념 넷을 모두 묻고, 그만두는 문제는 남이 도와주면 문 슛이 되는 카드가 따로 있다", () => {
    expect(new Set(QUIZZES.map((q) => q.data.concept))).toEqual(
      new Set(CONCEPTS),
    );
    for (const { data, state, name } of QUIZZES) {
      if (data.concept !== "stop") continue;
      const lures = Object.keys(data.lines).filter((c) =>
        couldShoot(playHeartsEnd(state, c as Card)),
      );
      expect(lures.length, name).toBeGreaterThan(0);
      expect(lures, name).not.toContain(data.answer);
    }
  });

  it("「져도 되는 턴」의 굵은 글만 따르면 그 개념의 문제는 모두 풀고 다른 문 슛 문제에서는 낼 카드가 없다. 둘째 조건(진 뒤에도 모두 먹을 수 있다)을 빼면 다섯 문제에서 틀린 카드를 낸다", () => {
    /** 질 수 있고, 뒤에 낼 사람 가운데 점수 카드를 가진 사람 모두에게 그 턴을 시작한 무늬가 있는 카드(첫째 조건) */
    const followed = (state: HeartsEnd): Card[] => {
      const led = state.trick.plays[0]?.card;
      const acted = state.trick.plays.map((p) => p.seat);
      const holders = state.hands.filter(
        (hand, seat) =>
          seat !== ME && !acted.includes(seat) && hand.some(isPenaltyCard),
      );
      return Object.values(readerOf(state).values(state))
        .map((v) => v.card)
        .filter(
          (c) =>
            !isPenaltyCard(c) &&
            turnEnds(state, c).some((end) => end.winner !== ME) &&
            holders.every((hand) =>
              hand.some((h) => suitOf(h) === suitOf(led ?? c)),
            ),
        );
    };
    const stillAll = (state: HeartsEnd) => (c: Card) =>
      turnEnds(state, c).every((end) => readerOf(state).value(end.after) === 0);
    const missed: number[] = [];
    for (const [i, { name, state, data }] of QUIZZES.entries()) {
      if (data.concept === "stop") continue;
      const told = followed(state).filter(stillAll(state));
      if (data.concept === "lose") expect(told, name).toEqual([data.answer]);
      else expect(told, name).toEqual([]);
      if (followed(state).some((c) => c !== data.answer)) missed.push(i + 1);
    }
    expect(missed).toEqual([3, 5, 7, 11, 13]);
  });

  it("설명 바로 뒤에는 그 개념의 문제가 오고, 끗수도 보기 무늬 구성과 답의 무늬도 다르다", () => {
    const suits = ({ lines, answer }: EndScene) =>
      `${Object.keys(lines)
        .map((c) => c[0])
        .sort()
        .join("")} → ${answer[0]}`;
    const pages: [string, keyof typeof SHOOT_EXAMPLES][] = [
      ["하트로 시작할 때는 높은 것부터", "top"],
      ["따라 낼 때는 이길 만큼만", "follow"],
      ["낮은 카드로도 이길 때", "bare"],
      ["져도 되는 턴", "lose"],
      ["틀림없지 않으면 가장 적게", "stop"],
    ];
    for (const [title, key] of pages) {
      const at = STEPS.findIndex((s) => "title" in s && s.title === title);
      const next = SHOOT_STEP_DATA.get(STEPS[at + 1] as (typeof STEPS)[number]);
      const example: EndScene = SHOOT_EXAMPLES[key];
      expect(next?.concept, title).toBe(EXAMPLE_CONCEPTS[key]);
      expect(next?.answer.slice(1), title).not.toBe(example.answer.slice(1));
      expect(suits(next as EndScene), title).not.toBe(suits(example));
    }
  });
});

/** 요령이 맞히는 문제 수(기대값). 고를 것이 없으면 보기 가운데 아무거나 고른다 */
const hits = (picked: readonly Card[], all: readonly Card[], answer: Card) => {
  const from = picked.length ? picked : all;
  return from.includes(answer) ? 1 / from.length : 0;
};
/** 개념 하나만 모르고 끝까지 읽는 풀이는 다른 개념의 문제를 맞히는 것이 옳아 뺀다(위 개념 짝 시험이 본다) */
const thumbPicks = once(() => {
  const picks = (rule: (state: HeartsEnd) => Card[]) =>
    new Map(QUIZZES.map((q) => [q, rule(q.state)]));
  const blind = CONCEPTS.map((c) =>
    [...picks((s) => blindShoot(c, s)).values()].join("|"),
  );
  return Object.entries({ ...SHOOT_THUMBS, ...SHOOT_WRONGS })
    .map(([name, rule]) => [name, picks(rule)] as const)
    .filter(([, p]) => !blind.includes([...p.values()].join("|")));
});

describe("지름길", () => {
  // 그만두는 문제만 모으면 「문 슛을 잊고 먹는 점수만 센다」가 다 맞고, 문 슛 문제만 모으면 다 틀린다. 그래서 묶음마다 섞는다
  it.each([["모두", QUIZZES] as const, ...GROUPS])(
    "「%s」: 어느 요령이나 틀린 생각으로도 3분의 2를 맞히지 못한다",
    (_n, group) => {
      const passing = thumbPicks().flatMap(([name, picks]) => {
        const n = group.reduce(
          (sum, q) =>
            sum +
            hits(
              picks.get(q) ?? [],
              Object.keys(q.data.lines) as Card[],
              q.data.answer as Card,
            ),
          0,
        );
        return guessMissesEnough(n, group.length)
          ? []
          : [`${name}: ${n}/${group.length}`];
      });
      expect(passing).toEqual([]);
    },
  );

  it("보기 겉모습·화면 자리·앞 문제 정답 자리로 맞힐 수 없다", () => {
    const orders =
      lessonQuizOrders(HEARTS_LESSONS).get("hearts-moon-shoot") ?? [];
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
    expect(shown).toHaveLength(QUIZZES.length);
    expect(optionShortcutFaults(shown)).toEqual([]);
    expect(answerSpreadFaults(shown)).toEqual([]);
  });

  it("물음 앞 문장으로 답을 좁힐 수 없다", () => {
    expect(asideShortcutFaults(asideGroups(STEPS, () => "카드"))).toEqual([]);
  });

  it("이웃한 두 문제의 정답 글이 다르다", () => {
    expect(
      repeatedAnswers(
        QUIZZES.map((q) => q.step) as { options: string[]; answer: number }[],
      ),
    ).toEqual([]);
  });
});

describe("글이 판과 맞다", () => {
  it.each(QUIZZES.map((q) => [q.name, q] as const))(
    "%s: 풀이가 말하는 카드와 사람은 모두 그 판과 수순에 있는 그대로다",
    (_n, { data }) => {
      for (const [card, text] of Object.entries(data.why))
        expect(claimFaults(data, card, text), `${card}: ${text}`).toEqual([]);
    },
  );

  it("설명이 판을 두고 말하는 카드와 사람도 그 판과 수순에 있는 그대로다", () => {
    const talks: [string, keyof typeof SHOOT_EXAMPLES, string[]][] = [
      ["하트로 시작할 때는 높은 것부터", "top", ["H7", "H4"]],
      ["따라 낼 때는 이길 만큼만", "follow", ["H10", "HA"]],
      ["낮은 카드로도 이길 때", "bare", ["H2", "S9"]],
      ["져도 되는 턴", "lose", ["D5", "C7"]],
      ["틀림없지 않으면 가장 적게", "stop", ["S3", "D4"]],
    ];
    for (const [title, key, cards] of talks) {
      const page = STEPS.find((s) => "title" in s && s.title === title);
      const told = page?.kind === "explain" ? page.body : [];
      const scene: EndScene = SHOOT_EXAMPLES[key];
      const paragraphs = told.filter((p) => /받아요\.$|이에요\.$/.test(p));
      const boards = paragraphs.filter((p) => /[♠♥◆♣](\d+|[AKQJ])/.test(p));
      expect(boards, title).toHaveLength(cards.length);
      for (const [i, card] of cards.entries())
        expect(
          claimFaults(scene, card, boards[i] as string),
          `${title}: ${boards[i]}`,
        ).toEqual([]);
    }
  });

  it("「아무도 막지 못하는 문 슛」이 말하는 남은 턴과 먹은 점수, 남은 점수 카드 수가 그 판과 같다", () => {
    const state = stateOf(SHOOT_EXAMPLES.top.game);
    const page = STEPS.find(
      (s) => "title" in s && s.title === "아무도 막지 못하는 문 슛",
    );
    const left = state.hands.flat().filter(isPenaltyCard).length;
    expect(page?.kind === "explain" && page.body.join(" ")).toContain(
      `이 판은 ${["", "한", "두", "세", "네"][heartsTurnsLeft(state)]} 턴이 남았고, 지금까지 나온 점수 카드를 모두 내가 먹어서 ${pointsOf(state.taken[ME] as Card[], state.rules)}점이에요. 남은 점수 카드 ${["", "한", "두", "세", "네", "다섯"][left]} 장까지`,
    );
  });

  it("하트를 따라 내는 판마다 답은 틀림없이 이기는 하트 가운데 가장 낮은 것이고, 하트로 시작하라는 판의 답은 남의 하트보다 높은 내 가장 높은 하트다", () => {
    const rank = (c: Card) => rankPower(c);
    const follows: string[] = [];
    const leads: string[] = [];
    for (const [name, { game, answer }, concept] of SCENES) {
      const state = stateOf(game);
      const hearts = (state.hands[ME] as Card[]).filter(isHeart);
      const led = state.trick.plays[0]?.card;
      if (led && isHeart(led) && hearts.length > 0) {
        const sure = hearts.filter((c) =>
          turnEnds(state, c).every((end) => end.winner === ME),
        );
        expect(sure.length, name).toBeGreaterThan(1);
        expect(sure.sort((a, b) => rank(a) - rank(b))[0], name).toBe(answer);
        follows.push(name);
      }
      if (!led && concept === "top") {
        const top = hearts.sort((a, b) => rank(b) - rank(a))[0] as Card;
        expect(top, name).toBe(answer);
        for (const c of theirCards(state).filter(isHeart))
          expect(rank(c), name).toBeLessThan(rank(top));
        leads.push(name);
      }
    }
    expect(follows).toHaveLength(3);
    expect(leads).toHaveLength(4);
  });

  it("판 없이 규칙을 말하는 쪽이 짚는 카드는 잰 조건에 있는 ♥A뿐이다", () => {
    for (const title of [
      "문 슛을 노릴 패",
      "실패해도 노리는 까닭",
      "♥A의 무게",
      "그만둘 때",
      "한눈에 정리",
    ]) {
      const page = STEPS.find((s) => "title" in s && s.title === title);
      const told = page?.kind === "explain" ? page.body.join(" ") : "";
      const cards =
        told.replace(GOOD_HAND_TEXT, "").match(/[♠♥◆♣](\d+|[AKQJ])/g) ?? [];
      expect(new Set(cards), title).toEqual(new Set(["♥A"]));
    }
  });

  it("설명·물음·풀이는 해요체 마침표 문장이고, 설명은 한 쪽에 다섯 문단까지다", () => {
    expect(LESSON).toBeDefined();
    // 단원 요약은 목록의 이름표라 문장이 아니다
    const texts = lessonTexts(LESSON ? [LESSON] : []).slice(1);
    expect(toneProblems(texts)).toEqual([]);
    for (const s of STEPS)
      if (s.kind === "explain")
        expect(s.body.length, s.title).toBeLessThanOrEqual(5);
  });
});
