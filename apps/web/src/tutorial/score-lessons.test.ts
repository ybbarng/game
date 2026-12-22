// 마이티 입문 8 「점수 계산」(score-lessons.ts). 정답은 단원 셈(score-quiz.ts)을 쓰지 않고 엔진 `scoreRound`로 구해 견주고,
// 문제마다 가르치는 개념 하나로 풀리는지, 물음과 설명에 적은 수가 엔진 값인지, 겉모습 지름길이 없는지 본다.
import {
  type Card,
  createScenario,
  decisionFor,
  deckFor,
  isJoker,
  isValidBid,
  presetRules,
  STARTING_MONEY,
  scoreRound,
  step,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { lessonTexts, toneProblems } from "@/study/tone";

import { lessonQuizOrders } from "./answer-slots";
import { asideGroups, asideShortcutFaults } from "./aside-shortcuts-suite";
import { LESSONS } from "./lessons";
import {
  answerSpreadFaults,
  optionShortcutFaults,
  rankShortcutHits,
} from "./option-shortcuts";
import {
  SCORE_EXAMPLES,
  SCORE_PROBLEMS,
  SCORE_STEP_DATA,
} from "./score-lessons";
import {
  COIN,
  type ScoreAsked,
  type ScoreConcept,
  type ScoreScene,
  type ScoreValue,
  SEATS,
  START,
  scoreOption,
  scoreValue,
  without,
} from "./score-quiz";

const RULES = presetRules("standard5");
const LESSON = LESSONS.find((l) => l.id === "score");
const QUIZZES = (LESSON?.steps ?? []).flatMap((step, i) => {
  if (step.kind !== "quiz") return [];
  const data = SCORE_STEP_DATA.get(step);
  if (!data) throw new Error(`판정 자료가 없는 퀴즈: ${i + 1}쪽`);
  return [
    { step, data, name: `${i + 1}쪽 ${data.asked.kind} ${data.concept}` },
  ];
});
const EACH = QUIZZES.map((q) => [q.name, q] as const);
const CONCEPTS = [...new Set(QUIZZES.map((q) => q.data.concept))];

/* ---------- 엔진으로 따로 구하는 답 ---------- */

const moneyOf = (scene: ScoreScene) => scene.money ?? SEATS.map(() => 100);
/** 같은 판을 아무도 돈이 모자라지 않게 */
const rich = (scene: ScoreScene): ScoreScene => ({
  ...scene,
  money: SEATS.map(() => 10_000),
});
/** 모자라지 않을 때 그 자리가 내거나 받는 점수 */
const dueOf = (scene: ScoreScene, seat: number) =>
  Math.abs((engine(rich(scene)).money[seat] as number) - 10_000);

function engine(scene: ScoreScene, rules = RULES) {
  // 여당이 딴 점수 카드는 모두 주공이, 나머지는 야당 한 사람이 딴 것으로 둔다(편마다 더한 값만 쓴다)
  const other = SEATS.findIndex(
    (_, s) => s !== scene.declarer && s !== scene.friend,
  );
  return scoreRound({
    rules,
    goal: scene.goal,
    players: SEATS.map((_, s) => s),
    declarer: scene.declarer,
    friend: scene.friend,
    noFriendDeclared: scene.friend === null,
    scoredBySeat: SEATS.map((_, s) =>
      s === scene.declarer ? scene.points : s === other ? 20 - scene.points : 0,
    ),
    discardedPoints: 0,
    money: moneyOf(scene),
  });
}

function engineValue(scene: ScoreScene, asked: ScoreAsked): ScoreValue {
  const result = engine(scene);
  const change = (seat: number, from: ScoreScene) =>
    (engine(from).money[seat] as number) - (moneyOf(from)[seat] as number);
  switch (asked.kind) {
    case "winner":
      return result.rulingWon;
    case "base":
      return result.base;
    case "each":
      return result.moved;
    case "pay":
      return dueOf(scene, asked.seat);
    case "coin":
      return result.moved * 10;
    case "over":
      return result.money.some((m) => m <= 0);
    case "left":
      return (result.money[asked.seat] as number) * 10;
    case "gain":
      return change(asked.seat, scene) * 10;
    case "friend":
      return declarerTakesFirstTrick().friend === null;
    case "last": {
      const foes = SEATS.map((_, s) => s).filter(
        (s) => s !== scene.declarer && s !== scene.friend,
      );
      const least = Math.min(...foes.map((s) => change(s, scene)));
      const lowest = foes.filter((s) => change(s, scene) === least);
      if (lowest.length !== 1) throw new Error("가장 덜 받는 야당이 여럿");
      return lowest[0] as number;
    }
  }
}

/** 초구 프렌드를 고른 주공(서연)이 ♣A로 첫 턴을 이기는 판을 엔진으로 끝까지 둔다 */
function declarerTakesFirstTrick() {
  const declarer = 2;
  const rest = deckFor(RULES).filter((c) => c !== "CA");
  const hands = SEATS.map((_, s) =>
    s === declarer ? (["CA"] as Card[]) : ([] as Card[]),
  );
  const discarded: Card[] = [];
  let at = 0;
  for (const card of rest) {
    let tries = 0;
    while (tries < 5 && (hands[at % 5] as Card[]).length === 10) {
      at++;
      tries++;
    }
    (tries === 5 ? discarded : (hands[at % 5] as Card[])).push(card);
    at++;
  }
  let state = createScenario({
    rules: RULES,
    phase: "play",
    declarer,
    goal: { kiruda: "D", score: 16 },
    friend: { kind: "firstTrick" },
    trickIndex: 0,
    hands,
    discarded,
  });
  const played = (card: Card) => {
    const seat = state.round.turn as number;
    const result = step(state, seat, {
      type: "play",
      card,
      ...(isJoker(card) ? { jokerSuit: "S" as const } : {}),
    });
    if (!result.ok) throw new Error(result.error);
    state = result.state;
  };
  played("CA");
  let first: { winner: number; friend: number | null } | null = null;
  while (state.round.phase === "play") {
    const decision = decisionFor(state, state.round.turn as number);
    if (decision?.kind !== "play") throw new Error("낼 차례가 아니다");
    // 첫 턴은 ♣A가 이기게 마이티와 기루다를 뺀 카드를 낸다
    const plain = decision.cards.filter(
      (c) => c !== "SA" && !c.startsWith("D") && !isJoker(c),
    );
    played((plain[0] ?? decision.cards[0]) as Card);
    const trick = state.round.tricks[0];
    if (trick && !first)
      first = { winner: trick.winner, friend: state.round.friend };
  }
  return {
    winner: first?.winner,
    friend: first ? first.friend : undefined,
    round: state.round,
    money: state.money,
  };
}

describe("정답", () => {
  it("시작 돈은 엔진과 같다", () => {
    expect(START).toBe(STARTING_MONEY);
  });

  it.each(EACH)("%s: 엔진 점수 셈과 같다", (_, { step, data }) => {
    expect(step.options[step.answer]).toBe(
      scoreOption(data.asked, engineValue(data.scene, data.asked)),
    );
    expect(new Set(step.options).size).toBe(step.options.length);
    expect(step.options.length).toBeGreaterThanOrEqual(3);
  });

  it("단원 셈은 공약·득점·노프렌드·모자란 돈을 바꿔도 엔진과 같다", () => {
    const monies = [
      undefined,
      [120, 4, 156, 130, 90],
      [1, 1, 5, 492, 1],
      [160, 145, 6, 4, 185],
      [166, 166, 1, 1, 166],
    ];
    let checked = 0;
    // 판이 3천 개가 넘어 하나씩 `expect`하지 않고 어긋난 판만 모아 견준다
    const wrong: { scene: ScoreScene; got: number[]; right: unknown }[] = [];
    for (const kiruda of ["H", "NT"] as const)
      for (let score = 13; score <= 20; score++)
        for (let points = 0; points <= 20; points++)
          for (const friend of [3, null])
            for (const money of monies) {
              const scene: ScoreScene = {
                goal: { kiruda, score },
                points,
                declarer: 2,
                friend,
                ...(money ? { money } : {}),
              };
              const got = SEATS.map(
                (_, seat) =>
                  (scoreValue(scene, { kind: "left", seat }) as number) / COIN,
              );
              const right = engine(scene).money;
              if (got.some((m, s) => m !== right[s]))
                wrong.push({ scene, got, right });
              checked++;
            }
    expect(wrong.slice(0, 3)).toEqual([]);
    expect(checked).toBe(2 * 8 * 21 * 2 * 5);
  });

  it("이긴 야당의 돈은 프렌드가 있는 판에서는 줄지 않고, 노프렌드 판에서는 맨 뒤 야당이 줄기도 한다", () => {
    // docs/60 5절에 적은 값. 판을 시작할 때 돈은 저마다 1 이상이다(0이 된 사람이 있으면 앞 판에서 게임이 끝난다)
    let least = Number.POSITIVE_INFINITY;
    for (let short = 1; short <= 20; short++)
      for (const [mine, friends] of [
        [1, 1],
        [1, 2],
        [2, 1],
        [3, 5],
      ] as const) {
        const money = [496 - mine - friends, 1, mine, friends, 3];
        const after = engine({
          goal: { kiruda: "S", score: 20 },
          points: 20 - short,
          declarer: 2,
          friend: 3,
          money,
        }).money;
        for (const s of [0, 1, 4])
          least = Math.min(least, (after[s] as number) - (money[s] as number));
      }
    expect(least).toBe(0);
    expect(
      engine({
        goal: { kiruda: "S", score: 20 },
        points: 10,
        declarer: 2,
        friend: null,
        money: [200, 200, 1, 98, 1],
      }).money,
    ).toEqual([201, 201, 0, 99, -1]);
  });

  it("초구 프렌드를 골랐는데 주공이 첫 턴을 이기면 프렌드가 없고, 돈은 노프렌드처럼 센다", () => {
    const { winner, friend, round, money } = declarerTakesFirstTrick();
    expect(winner).toBe(2);
    expect(friend).toBeNull();
    const result = round.result;
    if (!result) throw new Error("판이 끝나지 않았다");
    const scene: ScoreScene = {
      goal: { kiruda: "D", score: 16 },
      points: result.rulingPoints,
      declarer: 2,
      friend: null,
    };
    expect(result.moved).toBeGreaterThan(0);
    expect(
      SEATS.map(
        (_, seat) =>
          (scoreValue(scene, { kind: "left", seat }) as number) / COIN,
      ),
    ).toEqual(money);
  });

  it("부를 수 있는 공약이고, 판을 시작할 때의 돈은 모두 100점에서 판을 이어 실제로 될 수 있다", () => {
    const scenes = [
      ...QUIZZES.map((q) => q.data.scene),
      ...Object.values(SCORE_EXAMPLES),
    ];
    for (const scene of scenes) {
      expect(isValidBid(RULES, null, scene.goal)).toBe(true);
      const money = [...moneyOf(scene)];
      expect(moneyAfterRounds(money)).toEqual(money);
    }
  });
});

/** 모두 100점에서 시작해 `target`에 닿을 때까지 엔진으로 판을 잇는다. 사이에 0이 된 사람이 나오면 게임이 끝나므로 실패다 */
function moneyAfterRounds(target: number[]): number[] {
  let money = SEATS.map(() => START);
  const play = (win: boolean, declarer: number, friend: number) => {
    // 이긴 판(공약 13에 14장)과 진 판(공약 14에 13장) 모두 기본 점수가 1이다
    money = engine({
      goal: { kiruda: "S", score: win ? 13 : 14 },
      points: win ? 14 : 13,
      declarer,
      friend,
      money,
    }).money;
    if (money.some((m) => m <= 0)) throw new Error(`게임이 끝남: ${money}`);
  };
  // 1점이 둘 이상이면 그 바로 앞 판(주공 +2, 프렌드 +1, 나머지 −1)까지 간 뒤 마지막 판을 둔다
  const [rich, next] = SEATS.map((_, s) => s).sort(
    (a, b) => (target[b] as number) - (target[a] as number),
  ) as [number, number];
  const crowded = target.filter((m) => m === 1).length > 1;
  const goal = crowded
    ? target.map((m, s) => m - (s === rich ? 2 : s === next ? 1 : -1))
    : target;
  // 두 판에 한 사람에게서 다른 사람으로 1점씩 옮긴다: 받을 사람이 주공으로 이기고, 줄 사람이 주공으로 진다
  for (;;) {
    const gap = (s: number) => (goal[s] as number) - (money[s] as number);
    const to = SEATS.findIndex((_, s) => gap(s) > 0);
    // 돈이 가장 적게 남을 사람은 맨 나중에 줄인다. 먼저 줄이면 그 뒤 판에서 1점을 내다가 0이 된다
    const from = SEATS.map((_, s) => s)
      .filter((s) => gap(s) < 0)
      .sort((a, b) => (goal[b] as number) - (goal[a] as number))[0];
    if (to < 0 || from === undefined) break;
    play(true, to, from);
    play(false, from, to);
  }
  if (crowded) play(true, rich, next);
  return money;
}

describe("개념", () => {
  it.each(EACH)(
    "%s: 그 개념만 모르면 틀리고, 그 오답이 보기에 있다",
    (_, { step, data }) => {
      const wrong = scoreOption(
        data.asked,
        without(data.concept)(data.scene, data.asked),
      );
      expect(wrong).not.toBe(step.options[step.answer]);
      expect(step.options).toContain(wrong);
    },
  );

  it.each(EACH)(
    "%s: 물음이 알려 주지 않은 다른 개념은 몰라도 맞는다",
    (_, { step, data }) => {
      const needed = CONCEPTS.filter(
        (c) =>
          c !== data.concept &&
          !data.tells.includes(c) &&
          scoreOption(data.asked, without(c)(data.scene, data.asked)) !==
            step.options[step.answer],
      );
      expect(needed).toEqual([]);
    },
  );

  it("가르치는 개념마다 문제가 있다", () => {
    const all: Record<ScoreConcept, true> = {
      even: true,
      win: true,
      lose: true,
      declarer: true,
      friend: true,
      alone: true,
      run: true,
      noKiruda: true,
      both: true,
      plainLoss: true,
      reverse: true,
      coin: true,
      over: true,
      stop: true,
      absorb: true,
      friendKeeps: true,
      below: true,
      split: true,
      remainder: true,
      firstTrick: true,
      last: true,
      lastDown: true,
    };
    expect(new Set(CONCEPTS)).toEqual(new Set(Object.keys(all)));
  });
});

/* ---------- 글에 적은 수 ---------- */

const numbersIn = (text: string) =>
  (text.replace(/−/g, "-").match(/-?\d+/g) ?? []).map(Number);

describe("물음과 설명의 수", () => {
  it.each(EACH)(
    "%s: 물음에 적은 수는 판과 엔진 값이다",
    (_, { step, data }) => {
      const { scene } = data;
      const r = engine(scene);
      const due = SEATS.map((_, s) => dueOf(scene, s));
      const losers = SEATS.map((_, s) => s).filter(
        (s) => (s === scene.declarer || s === scene.friend) !== r.rulingWon,
      );
      const short = losers.reduce(
        (n, s) =>
          n + Math.max(0, (due[s] as number) - (moneyOf(scene)[s] as number)),
        0,
      );
      const known = new Set([
        scene.goal.score,
        scene.points,
        r.base,
        r.moved,
        r.moved * 10,
        short * 10,
        2, // 「2배」
        0, // 「돈이 0이 됐어요」
        ...(data.concept === "lastDown" ? [10] : []), // 「10보다 작은 돈은 버리고」
        // 물은 자리가 받을 차례인 돈과 판을 시작할 때 가진 돈
        ...("seat" in data.asked
          ? [
              (due[data.asked.seat] as number) * 10,
              (moneyOf(scene)[data.asked.seat] as number) * 10,
            ]
          : []),
      ]);
      // 공약 글(「♥15」)의 무늬는 수가 아니다
      const unknown = numbersIn(step.question).filter((n) => !known.has(n));
      expect(unknown).toEqual([]);
    },
  );

  it("설명 예의 점수와 돈은 엔진 값이다", () => {
    const { low, high, lost, poor, poorRuling, uneven } = SCORE_EXAMPLES;
    // 110을 셋이 나누면 앞의 둘이 30씩, 마지막이 50을 덜 받는다. 가까운 10으로 맞추면 40·40·30이라 예가 규칙을 가른다
    const due = dueOf(uneven, 0) * 10;
    expect(
      [0, 1, 4].map(
        (s) => due - (engineValue(uneven, { kind: "gain", seat: s }) as number),
      ),
    ).toEqual([30, 30, 50]);
    expect([low, high, lost].map((s) => engine(s).base)).toEqual([7, 10, 2]);
    const gain = (scene: ScoreScene, seat: number) =>
      engineValue(scene, { kind: "gain", seat });
    expect(gain(poor, 2)).toBe(100);
    expect(gain(poor, 3)).toBe(70);
    expect([0, 1, 4].map((s) => gain(poorRuling, s))).toEqual([30, 30, 30]);
    const alone = { ...low, friend: null };
    expect(engineValue(alone, { kind: "pay", seat: 2 })).toBe(28);
    const text = (LESSON?.steps ?? [])
      .flatMap((s) => (s.kind === "explain" ? s.body : []))
      .join(" ");
    for (const said of [
      "= 7점",
      "= 10점",
      "= 2점",
      "140이 아니라 100을 받고 프렌드는 70을",
      "40씩 덜 받아서 30을",
      "못 낸 돈이 110이면 셋으로 나눈 몫은 36이 조금",
      "두 사람은 30씩 덜 받고, 마지막 야당은 남은 50을",
      "7점을 내면 주공이 28점을 받고, 한 사람마다 7점을 받으면 주공이 28점을",
    ])
      expect(text).toContain(said);
  });

  it("백런이라고 부른 예와 문제는 백런을 2배로 하는 옵션에서 2배가 되는 판이다", () => {
    const rules = { ...RULES, doubleForReverseRun: true };
    const scenes = [
      SCORE_EXAMPLES.reverse,
      ...QUIZZES.filter((q) => q.data.concept === "reverse").map(
        (q) => q.data.scene,
      ),
    ];
    expect(scenes).toHaveLength(2);
    for (const scene of scenes) {
      expect(engine(scene).moved).toBe(engine(scene).base);
      expect(engine(scene, rules).moved).toBe(engine(scene).base * 2);
    }
  });

  it("이웃한 두 문제의 정답 글은 다르다", () => {
    const answers = QUIZZES.map((q) => q.step.options[q.step.answer] as string);
    const same = answers.flatMap((a, i) =>
      i > 0 && answers[i - 1] === a ? [`${QUIZZES[i]?.name}: ${a}`] : [],
    );
    expect(same).toEqual([]);
  });

  it("바로 앞 설명 예의 답을 베껴서는 맞지 않는다", () => {
    const steps = LESSON?.steps ?? [];
    let said: string[] = [];
    const copied: string[] = [];
    for (const step of steps) {
      if (step.kind === "explain") {
        const before = steps[steps.indexOf(step) - 1];
        if (before?.kind === "quiz") said = [];
        // 예의 결과: 「= 7점」, 「100을 받고」, 「14점을 내고」처럼 셈이 끝난 값
        said.push(
          ...step.body.flatMap((b) =>
            [
              ...b.matchAll(
                /= (\d+점)|(\d+점?)(?:씩|[을를]) (?:덜 )?(?:받|내)|돈이 (\d+) 줄/g,
              ),
            ].map((m) => (m[1] ?? m[2] ?? m[3]) as string),
          ),
        );
      } else if (step.kind === "quiz") {
        const right = step.options[step.answer] as string;
        if (said.includes(right)) copied.push(`${step.question} → ${right}`);
      }
    }
    expect(said.length).toBeGreaterThan(0);
    expect(copied).toEqual([]);
  });
});

/* ---------- 지름길과 글 ---------- */

describe("지름길: 보기 겉모습만 보는 풀이", () => {
  const orders = lessonQuizOrders(LESSONS).get("score") ?? [];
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
      (step) => SCORE_STEP_DATA.get(step)?.asked.kind,
    );
    expect(asideShortcutFaults(groups)).toEqual([]);
  });

  it("셋 넘는 묶음마다 정답 순위(가장 작은 수·가운데·가장 큰 수)만으로 3분의 2 넘게 맞히지 못한다", () => {
    for (const [group, list] of Object.entries(SCORE_PROBLEMS)) {
      const ranked = QUIZZES.filter(
        (q) => list.includes(q.data) && q.step.ordered,
      ).map((q) => ({ rank: q.step.answer, count: q.step.options.length }));
      if (ranked.length < 3) continue;
      for (const s of rankShortcutHits(ranked))
        expect(s.hits, `${group} ${s.name}`).toBeLessThan(
          ranked.length * (2 / 3),
        );
    }
  });

  it("2배 묶음은 2배인 판과 아닌 판이 섞여, 쪽 제목만 보고 고를 수 없다", () => {
    const times = SCORE_PROBLEMS.double.map(
      (p) => engine(p.scene).moved / engine(p.scene).base,
    );
    expect(times).toEqual([2, 1, 2, 1, 4]);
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
    const texts = lessonTexts(LESSON ? [LESSON] : []).slice(1);
    expect(toneProblems(texts)).toEqual([]);
  });
});
