// 「누가 먹나」·낼 수 있는 카드·아래로 피하기 퀴즈(docs/60-curriculum-hearts.md 3절 차례 1).
// 답과 해설의 사실을 실제 게임이 쓰는 길(장면 → 엔진 step·decisionFor)로 다시 세고,
// 퀴즈 장면을 모으면 그 주제의 경우를 빠짐없이 덮는지 본다.
import {
  createHeartsScenario,
  decisionFor,
  type GameEvent,
  heartsDeck,
  isHeart,
  isPenaltyCard,
  type MatchState,
  QUEEN_OF_SPADES,
  step,
} from "@game/hearts-engine";
import { type Card, rankPower, suitOf } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { cardLabel } from "@/game/terms";
import { subj } from "@/lib/josa";
import {
  asideGroups,
  asideShortcutFaults,
} from "@/tutorial/aside-shortcuts-suite";
import { guessMissesEnough } from "@/tutorial/option-shortcuts";

import {
  LEAD_QUIZZES,
  type LeadConcept,
  type LeadQuiz,
  leadPlayableBy,
} from "./lead-quiz";
import { reach } from "./score-rounds-suite";
import { HEARTS_LESSONS, HEARTS_TUTORIAL_RULES } from "./tutorial";
import {
  DUCK_QUIZZES,
  HEART_LEAD_QUIZ,
  PLAY_QUIZZES,
  POINTS_QUIZZES,
  playCaseOf,
  type SceneQuiz,
  SEAT_NAMES,
  type TrickScene,
  WINNER_QUIZZES,
} from "./tutorial-tricks";

const RULES = HEARTS_TUTORIAL_RULES;
const seatAt = (s: TrickScene, i: number) => (s.leader + i) % 4;

function scenarioState(
  leader: number,
  trick: Card[],
  hands: Card[][],
  heartsBroken = false,
): MatchState {
  return createHeartsScenario({
    rules: RULES,
    phase: "play",
    leader,
    trick,
    hands,
    heartsBroken,
  });
}

/** 차례대로 내고 턴이 끝났을 때 엔진이 알린 먹은 자리와 점수 */
function playOut(state: MatchState, plays: { seat: number; card: Card }[]) {
  let current = state;
  const events: GameEvent[] = [];
  for (const { seat, card } of plays) {
    const result = step(current, seat, { type: "play", card });
    if (!result.ok) throw new Error(`${seat} ${card}: ${result.error}`);
    current = result.state;
    events.push(...result.events);
  }
  const won = events.find((e) => e.type === "trickWon");
  if (won?.type !== "trickWon") throw new Error("턴이 끝나지 않았다");
  return { seat: won.seat, points: won.points };
}

/** 다 낸 턴: 자리마다 낸 카드 한 장을 쥐고 선부터 실제로 낸다 */
function fullTrick(scene: TrickScene) {
  const hands: Card[][] = [[], [], [], []];
  scene.plays.forEach((card, i) => {
    hands[seatAt(scene, i)] = [card];
  });
  return playOut(
    scenarioState(scene.leader, [], hands, scene.heartsBroken ?? false),
    scene.plays.map((card, i) => ({ seat: seatAt(scene, i), card })),
  );
}

/** 내 차례 장면에서 엔진이 내게 허락하는 카드 */
function enginePlayable(scene: TrickScene): Card[] {
  const state = scenarioState(
    scene.leader,
    scene.plays,
    [scene.hand ?? [], [], [], []],
    scene.heartsBroken ?? false,
  );
  if (scene.first) expect(state.round.trickIndex).toBe(0);
  const decision = decisionFor(state, 0);
  if (decision?.kind !== "play") throw new Error("내 차례가 아니다");
  return decision.cards;
}

/** 내가 마지막에 `card`를 내면 엔진이 정한 먹은 자리 */
function lastSeatTake(scene: TrickScene, card: Card) {
  const state = scenarioState(scene.leader, scene.plays, [
    [...(scene.hand ?? [])],
    [],
    [],
    [],
  ]);
  return playOut(state, [{ seat: 0, card }]);
}

const sorted = (cards: readonly Card[]) => [...cards].sort();
const answerCards = (q: SceneQuiz) => q.choices?.[q.quiz.answer] ?? null;

const TRICK_QUIZZES = [...WINNER_QUIZZES, ...POINTS_QUIZZES, HEART_LEAD_QUIZ];
const FOLLOW_QUIZZES = [...TRICK_QUIZZES, ...PLAY_QUIZZES, ...DUCK_QUIZZES];
const ALL = [...FOLLOW_QUIZZES, ...LEAD_QUIZZES];

describe("퀴즈 모양", () => {
  it("퀴즈는 모두 22개이고, 답은 보기 안에 하나, 보기 글은 서로 다르다", () => {
    expect(ALL).toHaveLength(22);
    for (const { quiz } of ALL) {
      expect(quiz.answer, quiz.question).toBeGreaterThanOrEqual(0);
      expect(quiz.answer).toBeLessThan(quiz.options.length);
      expect(new Set(quiz.options).size).toBe(quiz.options.length);
    }
  });

  it("카드 묶음 보기는 서로 다른 묶음이고, 정답 묶음과 같은 보기는 하나뿐이다", () => {
    for (const q of ALL) {
      if (!q.choices) continue;
      const keys = q.choices.map((c) => sorted(c).join(","));
      expect(new Set(keys).size, q.quiz.question).toBe(keys.length);
    }
  });

  it("「누가 먹나」·점수·낼 수 있는 카드는 1단원, 하트 턴 점수·아래로 피하기는 3단원에 있다", () => {
    const quizzesOf = (id: string) =>
      HEARTS_LESSONS.find((l) => l.id === id)?.steps ?? [];
    const goal = quizzesOf("goal");
    for (const q of [...WINNER_QUIZZES, ...POINTS_QUIZZES, ...PLAY_QUIZZES])
      expect(goal).toContain(q.quiz);
    const queen = quizzesOf("queen");
    for (const q of [...LEAD_QUIZZES, HEART_LEAD_QUIZ, ...DUCK_QUIZZES])
      expect(queen).toContain(q.quiz);
  });
});

describe("윈도우 하트 규칙으로 손으로 센 답", () => {
  // 엔진이 바뀌면 퀴즈 답도 따라 바뀌므로, 규칙대로 손으로 센 답과 한 번 더 맞춘다
  it("누가 먹나 넷은 서연·지호·서연·나, 점수 넷은 2·13·14·4점", () => {
    expect(WINNER_QUIZZES.map((q) => q.quiz.options[q.quiz.answer])).toEqual([
      "서연",
      "지호",
      "서연",
      "나",
    ]);
    expect(
      [...POINTS_QUIZZES, HEART_LEAD_QUIZ].map(
        (q) => q.quiz.options[q.quiz.answer],
      ),
    ).toEqual(["2점", "13점", "14점", "4점"]);
  });
});

describe("답과 해설의 사실을 엔진으로 다시 센다", () => {
  it.each(WINNER_QUIZZES.map((q) => [q.quiz.question, q] as const))(
    "누가 먹나: %s",
    (_q, { scene, quiz }) => {
      const won = fullTrick(scene);
      const name = SEAT_NAMES[won.seat] as string;
      expect(quiz.options[quiz.answer]).toBe(name);
      expect(quiz.explain).toContain(`${subj(name)} 먹어요.`);
      expect(quiz.explain).toContain(`${won.points}점이에요.`);
    },
  );

  it.each(
    [...POINTS_QUIZZES, HEART_LEAD_QUIZ].map(
      (q) => [q.quiz.question, q] as const,
    ),
  )("몇 점: %s", (_q, { scene, quiz }) => {
    const won = fullTrick(scene);
    expect(quiz.options[quiz.answer]).toBe(`${won.points}점`);
    expect(quiz.explain).toContain(
      `${subj(SEAT_NAMES[won.seat] as string)} 먹어요.`,
    );
    expect(quiz.explain).toContain(`${won.points}점이에요.`);
  });

  it.each(
    [...PLAY_QUIZZES, ...LEAD_QUIZZES].map(
      (q) => [q.quiz.question, q] as const,
    ),
  )("낼 수 있는 카드: %s", (_q, q) => {
    const playable = enginePlayable(q.scene);
    expect(sorted(answerCards(q) ?? [])).toEqual(sorted(playable));
    const hand = q.scene.hand ?? [];
    expect(q.quiz.explain).toContain(
      playable.length === hand.length
        ? `${hand.length}장 모두 낼 수 있어요.`
        : `${playable.map(cardLabel).join("·")}`,
    );
  });

  const lastSeat = DUCK_QUIZZES.filter((q) => q.scene.plays.length === 3);

  it.each(
    lastSeat.filter((q) => q.choices).map((q) => [q.quiz.question, q] as const),
  )("마지막 자리 아래로 피하기: %s", (_q, q) => {
    const safe = enginePlayable(q.scene).filter(
      (c) => lastSeatTake(q.scene, c).seat !== 0,
    );
    expect(sorted(answerCards(q) ?? [])).toEqual(sorted(safe));
    if (safe.length > 0)
      expect(q.quiz.explain).toContain(safe.map(cardLabel).join("·"));
    else expect(q.quiz.explain).toContain("무엇을 내도 먹어요.");
  });

  it("점수 없는 턴을 마지막 자리 ♣A로 먹으면 엔진도 내가 0점을 먹는다", () => {
    const q = lastSeat.find((d) => !d.choices) as SceneQuiz;
    const won = lastSeatTake(q.scene, "CA");
    expect(won).toEqual({ seat: 0, points: 0 });
    expect(q.quiz.options[q.quiz.answer]).toBe("0점");
    expect(q.quiz.explain).toContain("0점이에요.");
  });

  it("뒤에 두 사람이 남은 자리: 아직 안 나온 카드 두 장의 모든 경우를 엔진으로 내 보면 답 묶음만 늘 피한다", () => {
    const q = DUCK_QUIZZES.find((d) => d.scene.plays.length === 1) as SceneQuiz;
    const { scene } = q;
    const seen = new Set([...scene.plays, ...(scene.hand ?? [])]);
    const unseen = heartsDeck().filter((c) => !seen.has(c));
    const outcomes = new Map<Card, Set<boolean>>();
    for (const mine of scene.hand ?? []) {
      const took = new Set<boolean>();
      for (const x of unseen)
        for (const y of unseen) {
          if (x === y) continue;
          const state = scenarioState(scene.leader, scene.plays, [
            [mine],
            [x],
            [y],
            [],
          ]);
          const won = playOut(state, [
            { seat: 0, card: mine },
            { seat: 1, card: x },
            { seat: 2, card: y },
          ]);
          took.add(won.seat === 0);
        }
      outcomes.set(mine, took);
    }
    const safe = [...outcomes].flatMap(([c, took]) =>
      took.has(true) ? [] : [c],
    );
    expect(sorted(answerCards(q) ?? [])).toEqual(sorted(safe));
    // 답이 아닌 카드는 먹을 때도 피할 때도 있다(해설 「피하고, 안 나오면 먹어요」)
    const unsure = [...outcomes].filter(([c]) => !safe.includes(c));
    expect(unsure.length).toBeGreaterThan(0);
    for (const [, took] of unsure)
      expect([...took].sort()).toEqual([false, true]);
  });
});

/** 장면이 실제 판에서 나올 수 없는 까닭(없으면 빈 목록) */
function impossibilities(scene: TrickScene): string[] {
  const problems: string[] = [];
  const hand = scene.hand ?? [];
  const cards = [...scene.plays, ...hand];
  if (new Set(cards).size !== cards.length) problems.push("카드가 겹친다");
  const lead = scene.plays[0] as Card;
  if (scene.first) {
    if (lead !== "C2") problems.push("첫 턴의 첫 카드가 ♣2가 아니다");
    if (scene.plays.some(isPenaltyCard))
      problems.push("첫 턴에 점수 카드가 나왔다");
  } else if (cards.includes("C2"))
    problems.push("첫 턴이 아닌데 ♣2가 남아 있다");
  if (isHeart(lead) && !scene.heartsBroken)
    problems.push("하트가 깨지기 전에 하트로 선을 잡았다");
  if (scene.heartsBroken && scene.first)
    problems.push("첫 턴인데 하트가 깨졌다");
  // 내 손패 장 수와 턴 차례: 한 판 13턴, 첫 턴이면 13장(이번 턴에 낸 카드 포함)
  if (scene.hand) {
    const mine = scene.plays.findIndex((_, i) => seatAt(scene, i) === 0);
    const atStart = hand.length + (mine >= 0 ? 1 : 0);
    if (scene.first ? atStart !== 13 : atStart < 1 || atStart > 12)
      problems.push(`손패 ${atStart}장이 턴 차례와 맞지 않는다`);
    // 내가 이미 냈다면 그 카드를 낼 수 있었어야 한다
    if (mine >= 0 && suitOf(scene.plays[mine] as Card) !== suitOf(lead)) {
      if (hand.some((c) => suitOf(c) === suitOf(lead)))
        problems.push("선 무늬가 있는데 내가 버렸다");
    }
  }
  return problems;
}

describe("장면이 실제 판에서 나올 수 있다", () => {
  it.each(FOLLOW_QUIZZES.map((q) => [q.quiz.question, q] as const))(
    "%s",
    (_q, { scene }) => {
      expect(impossibilities(scene)).toEqual([]);
    },
  );

  it("판별이 나올 수 없는 장면을 잡는다", () => {
    expect(impossibilities({ leader: 1, plays: ["C10", "C2"] })).toEqual([
      "첫 턴이 아닌데 ♣2가 남아 있다",
    ]);
    expect(
      impossibilities({ leader: 1, plays: ["C2", "H3"], first: true }),
    ).toEqual(["첫 턴에 점수 카드가 나왔다"]);
    expect(impossibilities({ leader: 1, plays: ["H2"] })).toEqual([
      "하트가 깨지기 전에 하트로 선을 잡았다",
    ]);
    expect(
      impossibilities({ leader: 1, plays: ["D2"], hand: ["D2", "D3"] }),
    ).toEqual(["카드가 겹친다"]);
  });
});

describe("선일 때 낼 수 있는 카드", () => {
  /** 장면마다 그 손패가 나온 첫 판: 씨앗과 끝낸 턴 수, 물음에 적은 앞 턴까지의 점수 카드 */
  const LEAD_ORIGINS = [
    { seed: 898, tricks: 8, hearts: 0, queen: false },
    { seed: 666, tricks: 9, hearts: 2, queen: false },
    { seed: 428, tricks: 8, hearts: 0, queen: false },
    { seed: 3175, tricks: 8, hearts: 0, queen: false },
    { seed: 1445, tricks: 8, hearts: 0, queen: true },
  ];
  const CASES = LEAD_QUIZZES.map(
    (q, i) => [q.quiz.question, q, LEAD_ORIGINS[i]] as const,
  );
  const saidPenalty = ({
    hearts,
    queen,
  }: {
    hearts: number;
    queen: boolean;
  }) =>
    queen
      ? "스페이드 Q만 나왔어요"
      : hearts > 0
        ? "하트 두 장만 나왔어요"
        : "한 장도 나오지 않았어요";

  it.each(CASES)("%s: 엔진으로 둔 판에서 나온 장면이다", (_q, q, origin) => {
    if (!origin) throw new Error("출처가 없는 장면");
    const { seed, tricks } = origin;
    const reached = reach(RULES, { seed, before: 0, tricks });
    if (!reached) throw new Error("판이 먼저 끝났다");
    const { round } = reached.state;
    const played = round.tricks.flatMap((t) => t.plays.map((p) => p.card));
    expect({
      turn: round.turn,
      hand: sorted(round.hands[0] ?? []),
      broken: round.heartsBroken,
      hearts: played.filter(isHeart).length,
      queen: played.includes(QUEEN_OF_SPADES),
    }).toEqual({
      turn: 0,
      hand: sorted(q.scene.hand ?? []),
      broken: q.scene.heartsBroken ?? false,
      hearts: origin.hearts,
      queen: q.scene.queenOut ?? false,
    });
    expect(origin.queen).toBe(q.scene.queenOut ?? false);
    expect(q.quiz.question).toContain(saidPenalty(origin));
    // 그 판의 엔진이 허락한 카드가 답이다
    const decision = decisionFor(reached.state, 0);
    if (decision?.kind !== "play") throw new Error("내 차례가 아니다");
    expect(sorted(answerCards(q) ?? [])).toEqual(sorted(decision.cards));
  });

  it("깨지기 전·깨진 뒤·하트뿐·하트와 스페이드 Q뿐·스페이드 Q만 나온 뒤, 다섯 경우가 모두 있다", () => {
    expect(LEAD_QUIZZES.map((q) => playCaseOf(q.scene))).toEqual([
      "leadClosed",
      "leadBroken",
      "leadOnlyHearts",
      "leadHeartsAndQueen",
      "leadClosed",
    ]);
  });

  it("「모두 낼 수 있다」는 답은 앞 문제와 같게도 반대로도 찍어 맞힐 수 없다", () => {
    const all = LEAD_QUIZZES.map(
      (q) => answerCards(q)?.length === q.scene.hand?.length,
    );
    const same = all.filter((a, i) => i > 0 && a === all[i - 1]).length;
    expect(guessMissesEnough(same, all.length - 1)).toBe(true);
    expect(guessMissesEnough(all.length - 1 - same, all.length - 1)).toBe(true);
  });

  const lacking = (q: LeadQuiz, concept: LeadConcept) =>
    sorted(leadPlayableBy(q.scene, (c) => c !== concept));
  const LEADS = LEAD_QUIZZES.map((q) => [q.concept, q] as const);

  it.each(LEADS)(
    "%s: 그 개념만 모르면 틀리고, 물음이 알려 주지 않은 다른 개념은 몰라도 맞는다",
    (concept, q) => {
      const answer = sorted(enginePlayable(q.scene));
      expect(sorted(leadPlayableBy(q.scene, () => true))).toEqual(answer);
      expect(lacking(q, concept)).not.toEqual(answer);
      const needed = LEAD_QUIZZES.map((other) => other.concept).filter(
        (c) =>
          c !== concept &&
          !q.tells.includes(c) &&
          String(lacking(q, c)) !== String(answer),
      );
      expect(needed).toEqual([]);
    },
  );

  it.each(LEADS)(
    "%s: 틀린 보기는 그 개념을 모르는 셈이거나 이름 붙은 틀린 생각이다",
    (concept, q) => {
      const wrong = (q.choices ?? [])
        .filter((_, i) => i !== q.quiz.answer)
        .map((c) => String(sorted(c)));
      expect(new Set(wrong)).toEqual(
        new Set([
          String(lacking(q, concept)),
          ...Object.values(q.wrongs).map((c) => String(sorted(c))),
        ]),
      );
    },
  );

  it("다섯 문제가 서로 다른 개념을 하나씩 가르치고, 물음 앞 도움 문장은 답을 좁히지 않는다", () => {
    expect(new Set(LEAD_QUIZZES.map((q) => q.concept)).size).toBe(5);
    const groups = asideGroups(
      LEAD_QUIZZES.map((q) => q.quiz),
      () => "선일 때",
    );
    expect(asideShortcutFaults(groups)).toEqual([]);
  });
});

describe("모든 경우를 덮는다", () => {
  it("다 낸 턴: 따라 낸 사람·선·나가 먹는 경우, 버린 높은 카드, 점수 다섯 갈래(없음·하트만·스페이드 Q만·둘 다·하트 턴)", () => {
    const cases = new Set<string>();
    for (const { scene } of TRICK_QUIZZES) {
      const won = fullTrick(scene);
      const lead = suitOf(scene.plays[0] as Card);
      const winCard = scene.plays.find(
        (_, i) => seatAt(scene, i) === won.seat,
      ) as Card;
      cases.add(
        won.seat === scene.leader ? "선이 먹음" : "따라 낸 사람이 먹음",
      );
      if (won.seat === 0) cases.add("내가 먹음");
      if (
        scene.plays.some(
          (c) => suitOf(c) !== lead && rankPower(c) > rankPower(winCard),
        )
      )
        cases.add("버린 높은 카드는 못 이김");
      const hearts = scene.plays.some(isHeart);
      const queen = scene.plays.includes(QUEEN_OF_SPADES);
      cases.add(
        lead === "H"
          ? "하트 턴"
          : hearts && queen
            ? "하트와 스페이드 Q"
            : hearts
              ? "하트만"
              : queen
                ? "스페이드 Q만"
                : "점수 없음",
      );
    }
    expect([...cases].sort()).toEqual(
      [
        "선이 먹음",
        "따라 낸 사람이 먹음",
        "내가 먹음",
        "버린 높은 카드는 못 이김",
        "점수 없음",
        "하트만",
        "스페이드 Q만",
        "하트와 스페이드 Q",
        "하트 턴",
      ].sort(),
    );
  });

  it("낼 수 있는 카드: 따라 내기·무늬 없음·첫 턴 무늬 없음·첫 턴 점수 카드뿐 네 갈래", () => {
    const cases = PLAY_QUIZZES.map(({ scene }) => {
      const hand = scene.hand ?? [];
      const lead = suitOf(scene.plays[0] as Card);
      if (hand.some((c) => suitOf(c) === lead)) return "따라 내기";
      if (!scene.first) return "무늬 없음";
      return hand.every(isPenaltyCard)
        ? "첫 턴 점수 카드뿐"
        : "첫 턴 무늬 없음";
    });
    expect(cases.sort()).toEqual(
      ["따라 내기", "무늬 없음", "첫 턴 무늬 없음", "첫 턴 점수 카드뿐"].sort(),
    );
  });

  it("아래로 피하기: 마지막 자리(피할 카드 여럿·한 장·없음, 점수 없는 턴), 뒤에 낼 사람이 남은 자리", () => {
    const cases = DUCK_QUIZZES.map(({ scene }) => {
      if (scene.plays.length < 3) return "뒤에 낼 사람이 남음";
      const safe = enginePlayable(scene).filter(
        (c) => lastSeatTake(scene, c).seat !== 0,
      );
      if (scene.plays.every((c) => !isPenaltyCard(c))) return "점수 없는 턴";
      return safe.length === 0
        ? "피할 카드 없음"
        : safe.length === 1
          ? "피할 카드 한 장"
          : "피할 카드 여럿";
    });
    expect(cases.sort()).toEqual(
      [
        "뒤에 낼 사람이 남음",
        "점수 없는 턴",
        "피할 카드 없음",
        "피할 카드 한 장",
        "피할 카드 여럿",
      ].sort(),
    );
  });
});
