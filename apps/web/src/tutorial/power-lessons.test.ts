// 마이티 초급 6 「마이티·조커·조커콜 쓰는 때」(power-lessons.ts). 다섯 손을 보이는 문제의 정답과 풀이 수순은 단원이 적어 둔 것을 믿지
// 않고 끝까지 읽어(end-scenes-suite.ts) 다시 구한다. 규칙 문제는 엔진에 두어 확인한다.
import {
  type Card,
  countPoints,
  isJoker,
  type Kiruda,
  mightyOf,
  playableCards,
  presetRules,
  suitOf,
  trickWinnerIndex,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { cardLabel } from "@/game/terms";
import { lessonTexts, toneProblems } from "@/study/tone";

import { lessonQuizOrders } from "./answer-slots";
import { asideGroups, asideShortcutFaults } from "./aside-shortcuts-suite";
import {
  type AnsweredScene,
  CARD,
  cardsIn,
  checkCards,
  countTaken,
  expectBestLines,
  expectDealt,
  expectOneAnswer,
  followExample,
  followTurns,
  moveKey as key,
  PEOPLE_RE,
  seatOf,
  winningSeat,
} from "./end-scenes-suite";
import { exampleRecord, moveLabel } from "./endgame-lessons";
import {
  type EndState,
  endStateOf,
  type Move,
  movesOf,
} from "./endgame-solver-suite";
import { clearLead, pairStats } from "./lead-pairs-suite";
import { LESSONS } from "./lessons";
import { ME, replayGame } from "./mighty-record";
import { answerSpreadFaults, optionShortcutFaults } from "./option-shortcuts";
import {
  POWER_EXAMPLES,
  POWER_MIXED,
  type PowerConcept,
  type PowerPage,
} from "./power-boards";
import {
  callCardIn,
  canSpend,
  mightyAlone,
  mightyGuarded,
  mightyIn,
  POWER_WRONG_IDEAS,
  powerBlindMoves,
  seatWith,
} from "./power-ideas-suite";
import {
  CALL_RESULTS,
  POWER_LESSON_ID,
  POWER_MEASURED,
  POWER_RULE_DATA,
  POWER_STEP_DATA,
  type PowerRuleProblem,
} from "./power-lessons";
import RECORD_A from "./power-pairs-a.json";
import RECORD_B from "./power-pairs-b.json";
import {
  powerPairsSourceCount,
  powerPairsSourceHash,
} from "./power-pairs-hash-suite";
import {
  POWER_IDS,
  POWER_PAIRS,
  POWER_SITUATIONS,
  type PowerId,
  type PowerPair,
} from "./power-pairs-suite";

const LESSON = LESSONS.find((l) => l.id === POWER_LESSON_ID);
const STEPS = LESSON?.steps ?? [];
const CONCEPTS: PowerConcept[] = [
  "call",
  "hold",
  "pull",
  "guarded",
  "spend",
  "save",
];
const PAGES = Object.keys(POWER_EXAMPLES) as PowerPage[];

const QUIZZES = STEPS.flatMap((s, i) => {
  const data = POWER_STEP_DATA.get(s);
  if (s.kind !== "quiz" || !data) return [];
  const { problem, page } = data;
  const state = endStateOf(replayGame(problem.game));
  const name = `${i + 1}쪽 ${page} ${problem.answer}`;
  return [{ step: s, problem, page, state, name }];
});
const EACH = QUIZZES.map((q) => [q.name, q] as const);
const SCENES: (readonly [string, AnsweredScene])[] = [
  ...QUIZZES.map((q) => [q.name, q.problem] as const),
  ...PAGES.map((k) => [`설명 ${k}`, POWER_EXAMPLES[k]] as const),
];

describe("다섯 손을 보이는 문제의 정답", () => {
  it.each(SCENES)(
    "%s: 내 차례이고, 공약을 지키거나 막는 카드는 하나뿐이며 그것이 답이다",
    (_n, scene) => expectOneAnswer(scene),
  );

  it.each(SCENES)(
    "%s: 풀이에 적은 수순은 첫 카드 뒤로 모두가 자기 편에 가장 좋은 카드만 낸다",
    (_n, scene) => expectBestLines(scene),
  );

  it.each(SCENES)(
    "%s: 나눠 준 패부터 선거·바닥 카드·프렌드·낸 카드까지 엔진으로 두어 나오는 판이다",
    (_n, scene) => expectDealt(scene),
  );
});

describe("쪽이 말하는 자리와 판이 같다", () => {
  const scenesOf = (page: PowerPage): [string, EndState][] => [
    [`설명 ${page}`, endStateOf(replayGame(POWER_EXAMPLES[page].game))],
    ...QUIZZES.filter((q) => q.page === page).map(
      (q) => [q.name, q.state] as [string, EndState],
    ),
  ];
  const points = (s: EndState) => countPoints(s.trick.plays.map((p) => p.card));

  it("조커콜 쪽: 선인 내게 조커콜 카드가 있고, 조커는 상대편(외치기)이나 우리 편(외치지 않기)에게 있다", () => {
    for (const page of ["call", "hold"] as const)
      for (const [name, s] of scenesOf(page)) {
        expect(s.trick.plays, name).toHaveLength(0);
        expect(s.hands[ME], name).toContain(callCardIn(s));
        expect(s.ruling[seatWith(s, "JK")] === s.ruling[ME], name).toBe(
          page === "hold",
        );
      }
  });

  it("마이티가 나오게 하기 쪽: 상대편에게 남은 마이티 무늬가 마이티뿐일 때만 답이 그 무늬이고, 두 경우가 모두 있다", () => {
    const answers = [
      POWER_EXAMPLES.pull,
      ...QUIZZES.filter((q) => q.page === "pull").map((q) => q.problem),
    ].map(({ answer, game }) => {
      const s = endStateOf(replayGame(game));
      const mine = suitOf(answer as Card) === suitOf(mightyIn(s));
      expect(mine, answer).toBe(mightyAlone(s));
      expect(!mine, answer).toBe(mightyGuarded(s));
      return mine;
    });
    expect(answers[0]).toBe(true);
    expect(new Set(answers.slice(1))).toEqual(new Set([true, false]));
  });

  it("마이티 무늬가 더 있는 문제: 어떤 마이티 무늬를 내도 그 턴에 마이티가 나오지 않는다", () => {
    const guarded = QUIZZES.filter((q) => q.problem.concept === "guarded");
    expect(guarded.length).toBeGreaterThan(0);
    for (const { problem, state } of guarded) {
      const mighty = mightyIn(state);
      const leads = Object.keys(problem.lines).filter(
        (c) => suitOf(c as Card) === suitOf(mighty),
      );
      expect(leads.length).toBeGreaterThan(0);
      for (const lead of leads)
        expect(
          problem.lines[lead]?.split(" / ")[0]?.split(" "),
          lead,
        ).not.toContain(mighty);
    }
  });

  it("프렌드의 마이티 쪽: 마이티를 부른 프렌드인 내가 마이티를 쥐었고, 야당이 이기고 있다", () => {
    for (const page of ["mightySpend", "mightySave"] as const)
      for (const [name, s] of scenesOf(page)) {
        expect(s.ruling[ME], name).toBe(true);
        expect(s.hands[ME], name).toContain(mightyIn(s));
        expect(s.ruling[winningSeat(s)], name).toBe(false);
        expect(points(s) >= 2, name).toBe(page === "mightySpend");
      }
  });

  it("야당의 조커 쪽: 마이티를 부른 판이고 야당인 내가 조커를 쥐었으며, 주공이 이기고 있다", () => {
    for (const page of ["jokerSpend", "jokerSave"] as const)
      for (const [name, s] of scenesOf(page)) {
        const game =
          name === `설명 ${page}`
            ? POWER_EXAMPLES[page].game
            : QUIZZES.find((q) => q.name === name)?.problem.game;
        expect(s.ruling[ME], name).toBe(false);
        expect(s.hands[ME], name).toContain("JK");
        expect(game?.friend, name).toBe(mightyIn(s));
        expect(winningSeat(s), name).toBe(game?.declarer);
        expect(points(s) >= 2, name).toBe(page === "jokerSpend");
      }
  });

  it("쓰기·아끼기 문제는 센 카드로만 이 턴을 이길 수 있다", () => {
    for (const { problem, state, name } of QUIZZES)
      if (["spend", "save"].includes(problem.concept))
        expect(canSpend(state), name).toBe(true);
  });
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(EACH)(
    "%s: 그 개념만 모르는 풀이는 틀리고, 다른 개념 하나만 모르는 풀이는 정답만 고른다",
    (_n, { problem, state }) => {
      // 외칠 수 있는 자리에서 「늘 외친다」와 「외칠 줄 모른다」는 서로 반대라, 하나가 틀리면 다른 하나는 맞는다
      for (const c of CONCEPTS) {
        const picks = powerBlindMoves(c, state).map(key);
        if (c === problem.concept)
          expect(picks, c).not.toContain(problem.answer);
        else expect(picks, c).toEqual([problem.answer]);
      }
    },
  );

  it.each(EACH)("%s: 틀린 보기마다 이름 붙은 틀린 생각이 있다", (_n, q) => {
    const named = new Set(
      Object.values(POWER_WRONG_IDEAS).flatMap((idea) =>
        idea(q.state).map(key),
      ),
    );
    for (const move of Object.keys(q.problem.lines))
      if (move !== q.problem.answer) expect(named).toContain(move);
  });

  it("틀린 생각이나 외운 답 하나로 묶음의 3분의 2 넘게 맞히지 못한다", () => {
    for (const [name, idea] of Object.entries(POWER_WRONG_IDEAS)) {
      const hits = QUIZZES.reduce((sum, q) => {
        const picks = idea(q.state).map(key);
        return sum + (picks.includes(q.problem.answer) ? 1 / picks.length : 0);
      }, 0);
      expect(hits, name).toBeLessThanOrEqual(QUIZZES.length * (2 / 3));
    }
  });

  /** 바로 앞 설명 쪽의 제목이 시키는 대로 고르는 카드 */
  const strong = (s: EndState, c: Card) => isJoker(c) || c === mightyIn(s);
  const spend = (s: EndState) => movesOf(s).filter((m) => strong(s, m.card));
  const save = (s: EndState) => movesOf(s).filter((m) => !strong(s, m.card));
  const TITLE_SAYS: Record<PowerPage, (s: EndState) => Move[]> = {
    call: (s) => movesOf(s).filter((m) => m.jokerCall),
    hold: (s) => movesOf(s).filter((m) => !m.jokerCall),
    pull: (s) =>
      movesOf(s).filter((m) => suitOf(m.card) === suitOf(mightyIn(s))),
    mightySpend: spend,
    mightySave: save,
    jokerSpend: spend,
    jokerSave: save,
  };
  const pageOf = new Map(
    PAGES.map((p) => [
      JSON.stringify(exampleRecord(POWER_EXAMPLES[p], true)),
      p,
    ]),
  );

  it("바로 앞 설명의 제목대로만 고르는 풀이는 단원 문제의 3분의 2를 넘게 맞히지 못한다", () => {
    let last: PowerPage | null = null;
    let hits = 0;
    let total = 0;
    for (const s of STEPS) {
      if (s.kind === "explain")
        last = pageOf.get(JSON.stringify(s.record)) ?? null;
      if (s.kind !== "quiz") continue;
      total++;
      const data = POWER_STEP_DATA.get(s);
      if (!data || !last) {
        hits += 1 / s.options.length;
        continue;
      }
      const picks = TITLE_SAYS[last](
        endStateOf(replayGame(data.problem.game)),
      ).map(key);
      if (picks.includes(data.problem.answer)) hits += 1 / picks.length;
    }
    expect(hits).toBeGreaterThan(total / 3);
    expect(hits).toBeLessThanOrEqual(total * (2 / 3));
  });

  it("섞인 문제는 설명 한 쪽 뒤에 이어 나오고, 쓰는 개념이 서로 다르며, 그 쪽은 어느 방법인지 말하지 않는다", () => {
    const at = STEPS.flatMap((s, i) =>
      POWER_STEP_DATA.get(s)?.page === "mixed" ? i : [],
    );
    const first = at[0] as number;
    expect(at).toEqual(at.map((_, i) => first + i));
    expect(new Set(POWER_MIXED.map((p) => p.concept)).size).toBe(at.length);
    expect(at.length).toBeGreaterThanOrEqual(3);
    const intro = STEPS[first - 1];
    if (intro?.kind !== "explain") throw new Error("섞인 문제 앞 설명이 없다");
    expect(intro.body.join(" ")).not.toMatch(/외치|아끼|♠|♥|◆|♣/);
    for (const c of CONCEPTS)
      expect(
        QUIZZES.some((q) => q.problem.concept === c && q.page !== "mixed"),
        c,
      ).toBe(true);
  });
});

describe("규칙 문제의 정답은 엔진이 정한다", () => {
  const RULES = STEPS.flatMap((s) => {
    const data = POWER_RULE_DATA.get(s);
    return s.kind === "quiz" && data ? [{ quiz: s, data }] : [];
  });
  const of = <C extends PowerRuleProblem["concept"]>(concept: C) =>
    RULES.flatMap(({ quiz, data }) =>
      data.concept === concept
        ? [{ quiz, data: data as Extract<PowerRuleProblem, { concept: C }> }]
        : [],
    );
  const STANDARD = presetRules("standard5");
  /** 그 턴에 선이 ♦Q를 낸 뒤 이 손으로 낼 수 있는 카드 */
  const playable = (turn: number, hand: readonly Card[]) =>
    playableCards(
      { rules: STANDARD, kiruda: "H", trickIndex: turn - 1 },
      hand,
      { cards: ["DQ"], jokerSuit: null, jokerCalled: false },
    );

  it("조커를 고를 수 있는 마지막 턴: 여덟째 턴까지는 조커와 다른 카드를 모두 낼 수 있고, 아홉째는 조커만, 열째는 낼 수 없다", () => {
    const [{ quiz, data }] = of("deadline") as [
      ReturnType<typeof of<"deadline">>[0],
    ];
    const hand = data.hand;
    const free = [8, 9, 10].filter((turn) => {
      const cards = playable(turn, hand.slice(0, 11 - turn));
      return cards.includes("JK") && cards.length > 1;
    });
    expect(free).toEqual([8]);
    expect(playable(9, hand.slice(0, 2))).toEqual(["JK"]);
    expect(quiz.options[quiz.answer]).toBe("여덟째 턴");
    // 여덟째 턴에 남은 카드는 11 − 8장
    expect(hand).toHaveLength(11 - 8);
    expect(quiz.explain).toContain("여덟째 턴에는 세 장이 남아서");
  });

  it("마이티와 조커만 남으면 아홉째 턴에 조커만 낼 수 있다", () => {
    const [{ quiz, data }] = of("order") as [ReturnType<typeof of<"order">>[0]];
    expect(data.hand).toContain(mightyOf(STANDARD, "H"));
    expect(playable(9, data.hand)).toEqual(["JK"]);
    expect(quiz.options[quiz.answer]).toMatch(/^조커를 먼저/);
  });

  it("조커콜 문제 셋: 조커를 쥔 편과 그 턴을 이긴 편으로 답이 정해진다", () => {
    const right = of("called").map(({ quiz, data }) => {
      const { cards, kiruda, ruling } = data;
      expect(cards[ME]).toBe(
        callCardIn({ rules: STANDARD, kiruda } as EndState),
      );
      const winner = trickWinnerIndex(
        { rules: STANDARD, kiruda, trickIndex: 4 },
        { cards, jokerSuit: null, jokerCalled: true },
      );
      const ours = (seat: number) =>
        ruling.includes(seat) === ruling.includes(ME);
      const expected = ours(cards.indexOf("JK"))
        ? "own"
        : ours(winner)
          ? "both"
          : "killed";
      expect(quiz.options[quiz.answer]).toBe(CALL_RESULTS[expected]);
      expect(new Set(cards).size).toBe(5);
      return expected;
    });
    expect([...right].sort()).toEqual(["both", "killed", "own"]);
  });

  it("첫 턴에 버린 조커: 옵션을 켜야 낼 수 있고, 그때도 힘이 없다", () => {
    for (const { quiz, data } of of("dropped")) {
      const changed = { ...STANDARD, jokerInFirstTrick: true };
      const { cards } = data;
      const hand: Card[] = ["JK", "S5", "C8"];
      const trick = {
        cards: ["D10"] as Card[],
        jokerSuit: null,
        jokerCalled: false,
      };
      const allow = (rules: typeof STANDARD) =>
        playableCards({ rules, kiruda: "H", trickIndex: 0 }, hand, trick);
      expect(allow(STANDARD)).not.toContain("JK");
      expect(allow(changed)).toContain("JK");
      const winner = trickWinnerIndex(
        { rules: changed, kiruda: "H", trickIndex: 0 },
        { cards, jokerSuit: null, jokerCalled: false },
      );
      expect(quiz.options[quiz.answer]).toBe(cardLabel(cards[winner] as Card));
      expect(quiz.question).toMatch(
        /^첫 턴에 조커를 낼 수는 있지만 힘은 없는 방이에요\./,
      );
    }
  });
});

describe("지름길", () => {
  const orders = lessonQuizOrders(LESSONS).get(POWER_LESSON_ID) ?? [];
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
    expect(shown.length).toBeGreaterThan(QUIZZES.length);
    expect(optionShortcutFaults(shown)).toEqual([]);
    expect(answerSpreadFaults(shown)).toEqual([]);
  });

  it("물음 앞 문장으로 답을 좁힐 수 없다", () => {
    const kindOf = (s: (typeof STEPS)[number]) =>
      POWER_RULE_DATA.get(s)?.concept ?? "카드";
    expect(asideShortcutFaults(asideGroups(STEPS, kindOf))).toEqual([]);
  });

  it("이웃한 두 문제의 정답 글이 다르다", () => {
    const right = STEPS.flatMap((s) =>
      s.kind === "quiz" ? [s.options[s.answer]] : [],
    );
    for (const [i, r] of right.entries())
      if (i > 0) expect(r).not.toBe(right[i - 1]);
  });

  it("한 문제 안의 보기 글은 서로 다르다(조커콜과 그냥 내기를 구별한다)", () => {
    for (const s of STEPS)
      if (s.kind === "quiz")
        expect(new Set(s.options).size).toBe(s.options.length);
    expect(moveLabel("C3!")).not.toBe(moveLabel("C3"));
  });

  it("설명에 쓴 판을 문제로 다시 내지 않는다", () => {
    const used = SCENES.map(([, s]) => JSON.stringify(s.game));
    expect(new Set(used).size).toBe(used.length);
  });
});

describe("두 갈래 비교 기록", () => {
  type PairRecord = {
    source: string;
    rounds: number;
    pairs: Record<PowerId, PowerPair[]>;
  };
  const [A, B] = [RECORD_A, RECORD_B] as unknown as [PairRecord, PairRecord];
  const both = (id: PowerId) => [...A.pairs[id], ...B.pairs[id]];
  const until = (id: PowerId, turn: number) =>
    both(id).filter((p) => p[1] <= turn).length / both(id).length;

  it("기록은 지금 소스 지문으로 만든 것이다(다르면 power-pairs.strength.ts를 GROUP=a·b와 UPDATE=1로 다시 돌린다. 수가 그대로면 restamp.strength.ts)", () => {
    expect(powerPairsSourceCount()).toBeGreaterThan(30);
    for (const record of [A, B]) {
      expect(record.source).toBe(powerPairsSourceHash());
      expect(record.rounds).toBe(POWER_PAIRS.rounds);
      expect(Object.keys(record.pairs)).toEqual(POWER_IDS);
      for (const pairs of Object.values(record.pairs))
        expect(pairs).toHaveLength(POWER_PAIRS.rounds);
    }
  });

  /** 앞 수는 조커콜을 외치기, 센 카드 쓰기, 조커 버리기. 여당 득점이 많은 쪽과 그것을 말하는 문장 */
  const CLEAR: [
    PowerId,
    "front" | "back",
    keyof typeof POWER_MEASURED,
    RegExp,
  ][] = [
    [
      "callFriendJoker",
      "back",
      "callFriendJoker",
      /야당은 외치는 쪽이 나았어요.*평균 ([\d.]+)장 적었어요/,
    ],
    [
      "callOwnJoker",
      "back",
      "callOwnJoker",
      /주공은 외치지 않는 쪽이 나았어요.*평균 ([\d.]+)장 많았어요/,
    ],
    [
      "friendMightyRich",
      "front",
      "friendMighty",
      /두 장 이상 나왔으면 쓰는 쪽이 나았어요.*평균 ([\d.]+)장 많았어요/,
    ],
    [
      "foeJokerRich",
      "back",
      "foeJokerRich",
      /두 장 이상 나왔으면 쓰는 쪽이 나았어요.*평균 ([\d.]+)장 적었어요/,
    ],
    [
      "foeJokerPoor",
      "front",
      "foeJokerPoor",
      /한 장 이하면 야당은 조커를 아끼는 쪽이 나았어요.*평균 ([\d.]+)장 적었어요/,
    ],
    [
      "dropFoeJoker",
      "front",
      "dropFoeJoker",
      /야당은 조커를 버리지 않는 쪽이 나았어요.*평균 ([\d.]+)장 많았어요/,
    ],
  ];

  it.each(CLEAR)(
    "%s: 어느 쪽이 낫다는 말은 두 묶음에서 모두 뚜렷하고, 글의 숫자는 기록과 같다",
    (id, more, text, says) => {
      expect(clearLead(A.pairs[id], B.pairs[id])).toBe(more);
      const said = says.exec(POWER_MEASURED[text])?.[1];
      expect(said).toBe(Math.abs(pairStats(both(id)).diff).toFixed(1));
    },
  );

  it("나머지 자리는 뚜렷하지 않고, 글도 어느 쪽이 낫다고 하지 않는다. 차이가 작다는 말은 0.35장이 안 될 때만 쓴다", () => {
    const small = POWER_IDS.filter((id) => !CLEAR.some(([c]) => c === id));
    expect(small).toEqual([
      "callUnknownJoker",
      "pullMighty",
      "friendMightyPoor",
      "dropFriendJoker",
    ]);
    for (const id of small) {
      expect(clearLead(A.pairs[id], B.pairs[id]), id).toBeNull();
      const text = id === "friendMightyPoor" ? "friendMighty" : id;
      const isSmall = Math.abs(pairStats(both(id)).diff) < 0.35;
      expect(POWER_MEASURED[text as keyof typeof POWER_MEASURED]).toMatch(
        isSmall
          ? /차이가 작았어요\.$/
          : /어느 쪽이 나은지 뚜렷하지 않았어요\.$/,
      );
    }
  });

  it("어느 턴에서 비교했는지 말한 것이 기록과 같다", () => {
    for (const id of [
      "callFriendJoker",
      "callOwnJoker",
      "callUnknownJoker",
    ] as const)
      expect(until(id, 2), id).toBeGreaterThan(0.5);
    expect(POWER_MEASURED.callOwnJoker).toContain("거의 모두 넷째 턴까지");
    expect(until("callOwnJoker", 4)).toBeGreaterThan(0.95);
    for (const id of ["foeJokerPoor", "pullMighty"] as const) {
      expect(POWER_MEASURED[id], id).toContain("대부분 넷째 턴까지");
      expect(until(id, 4), id).toBeGreaterThan(0.75);
    }
  });

  it("조건을 말하는 글과 정리 쪽도 위에서 확인한 방향과 같다", () => {
    const all = STEPS.flatMap((s) => (s.kind === "explain" ? s.body : []));
    const text = all.join("\n");
    expect(text).toContain("절반이 넘는 판이 둘째 턴이었어요.");
    // 재기의 갈래는 「나온 점수 카드 두 장 이상」과 「한 장 이하」다
    expect(POWER_MEASURED.friendMighty).toContain(
      "한 장 이하면 차이가 작았어요.",
    );
    expect(text).toContain("같은 판에서 카드 한 장만 다르게 내고");
    expect(text).toContain("상대편에게 그 무늬가 마이티 한 장만 남았다면");
    expect(text).toContain(
      "프렌드 카드가 조커인 판에서는 야당은 외치고 주공은 외치지 않는 쪽이 나았어요.",
    );
    for (const id of [
      "friendMightyRich",
      "friendMightyPoor",
      "foeJokerRich",
      "foeJokerPoor",
    ] as const)
      expect(POWER_SITUATIONS[id].friend, id).toBe("mighty");
    expect(text).toContain(
      "프렌드 카드가 마이티인 판에서 비교했어요. 다른 카드로는 이길 수 없는 턴에 점수 카드가 두 장 이상 나왔을 때 쓰는 쪽이 나았어요. 프렌드는 야당이 이기고 있을 때, 야당은 주공이 이기고 있을 때를 비교했어요. 판의 앞쪽에서 한 장 이하면 야당은 조커를 아끼는 쪽이 나았어요.",
    );
  });

  it("비교한 결과는 모두 단원에 한 번씩 나온다", () => {
    const texts = STEPS.flatMap((s) => (s.kind === "explain" ? s.body : []));
    for (const text of Object.values(POWER_MEASURED))
      expect(texts.filter((t) => t === text)).toHaveLength(1);
  });
});

describe("풀이 글의 카드", () => {
  it("문제 풀이가 말하는 카드는 그 판에 있고, 말한 사람이 쥐거나 낸 카드다", () => {
    let seen = 0;
    for (const { problem } of QUIZZES)
      for (const [move, why] of Object.entries(problem.why))
        seen += checkCards(why, problem, [problem.lines[move] as string]);
    expect(seen).toBeGreaterThan(QUIZZES.length);
  });

  it("문제 풀이가 말하는 카드는 말한 턴에 나왔고, 이긴 사람도 맞다", () => {
    let seen = 0;
    for (const { problem } of QUIZZES)
      for (const [move, why] of Object.entries(problem.why))
        seen += followTurns(why, problem, problem.lines[move] as string);
    expect(seen).toBeGreaterThan(QUIZZES.length);
  });

  it("문제 풀이가 말하는 장수는 그 턴의 점수 카드 수이거나 공약·정답과 견준 득점의 차다", () => {
    let seen = 0;
    for (const { problem } of QUIZZES)
      for (const [move, why] of Object.entries(problem.why))
        seen += countTaken(why, problem, problem.lines[move] as string);
    expect(seen).toBeGreaterThan(QUIZZES.length);
  });

  it("규칙 문제 풀이가 말하는 사람과 카드는 문제의 카드와 같다", () => {
    let seen = 0;
    for (const s of STEPS) {
      const data = POWER_RULE_DATA.get(s);
      if (s.kind !== "quiz" || !data || !("cards" in data)) continue;
      const text = `${data.concept === "dropped" ? s.question : ""} ${s.explain}`;
      for (const card of cardsIn(text))
        expect(data.cards, text).toContain(card);
      const says = new RegExp(
        `(${PEOPLE_RE})(?:의|이|가) (?:기루다 )?(${CARD}|조커)`,
        "g",
      );
      for (const [, who, label] of text.matchAll(says)) {
        const card = label === "조커" ? "JK" : cardsIn(label as string)[0];
        expect(data.cards[seatOf(who as string)], text).toBe(card);
        seen++;
      }
      if (data.concept === "called") {
        const side = (seat: number) =>
          data.ruling.includes(seat) === data.ruling.includes(ME)
            ? "우리 편"
            : "상대편";
        for (const [, word, who] of text.matchAll(
          new RegExp(`(우리 편|상대편) (${PEOPLE_RE})`, "g"),
        ))
          expect(word, text).toBe(side(seatOf(who as string)));
      }
    }
    expect(seen).toBeGreaterThan(5);
  });

  it("마이티와 조커콜 카드가 무엇인지 말하는 글은 엔진과 같다", () => {
    const all = JSON.stringify(STEPS);
    const rules = presetRules("standard5");
    const name = (card: Card) => cardLabel(card);
    expect(all).toContain(
      `마이티는 ${name(mightyOf(rules, "H"))}이고, 기루다가 ♠이면 ${name(mightyOf(rules, "S"))}예요.`,
    );
    const call = (kiruda: Kiruda) =>
      name(callCardIn({ rules, kiruda } as EndState));
    expect(all).toContain(
      `조커콜 카드는 ${call("H")}이고, 기루다가 ♣이면 ${call("C")}이에요.`,
    );
    expect(all).toContain(
      `조커콜 카드인 ${call("H")}을 쥔 주공이 ♣A를 프렌드로 불렀다면, 첫 턴을 이긴 뒤 둘째 턴에 ${call("H")}을 내며`,
    );
    expect(all).toContain("그 턴은 프렌드의 ♣A가 이기기 쉬워요.");
    expect(POWER_MEASURED.dropFoeJoker).toContain(
      `${call("H")}과 마이티를 쥔 주공이 ♣A를 부른 판`,
    );
    expect(POWER_MEASURED.dropFriendJoker).toContain("조커와 ♣A를 함께 쥔");
    expect(all).toMatch(
      /하린이 (♣Q)로 이기고 있어요\. 나온 점수 카드는 \1 한 장/,
    );
    expect(all).toContain(`내가 ${call("H")}을 내며 조커콜을 외쳤고`);
  });

  it.each(PAGES)("%s 설명이 말하는 카드도 그렇다", (page) => {
    const scene = POWER_EXAMPLES[page];
    const record = JSON.stringify(exampleRecord(scene, true));
    const at = STEPS.find(
      (s) => s.kind === "explain" && JSON.stringify(s.record) === record,
    );
    if (at?.kind !== "explain") throw new Error("설명 쪽이 없다");
    expect(followExample(at.body, scene)).toBeGreaterThanOrEqual(2);
  });

  it("표를 읽는 법에 적은 장수는 그 표와 같다", () => {
    const at = STEPS.find(
      (s) => s.kind === "explain" && s.title === "상대편의 조커라면 외치기",
    );
    if (at?.kind !== "explain") throw new Error("설명 쪽이 없다");
    const [, taken] = /「(여당 \d+장)」/.exec(at.body.join(" ")) ?? [];
    expect(exampleRecord(POWER_EXAMPLES.call, true).facts).toContain(taken);
    // 이미 카드를 낸 사람은 두 장, 아직 내지 않은 사람은 세 장
    expect(at.body.join(" ")).toContain(
      "이 턴에 이미 카드를 낸 사람은 두 장만 보여요.",
    );
    for (const [name, scene] of SCENES) {
      const { hands, trick } = endStateOf(replayGame(scene.game));
      for (const [seat, hand] of hands.entries())
        expect(hand.length, name).toBe(
          trick.plays.some((p) => p.seat === seat) ? 2 : 3,
        );
    }
  });
});

describe("글", () => {
  it("설명은 한 쪽에 다섯 문단을 넘지 않는다", () => {
    for (const s of STEPS)
      if (s.kind === "explain")
        expect(s.body.length, s.title).toBeLessThanOrEqual(5);
  });

  it("설명·물음·풀이는 해요체 마침표 문장이다", () => {
    expect(LESSON).toBeDefined();
    // 단원 요약은 목록의 이름표라 문장이 아니다
    const texts = lessonTexts(LESSON ? [LESSON] : []).slice(1);
    expect(toneProblems(texts)).toEqual([]);
  });

  it("컴퓨터 코드에서 쓰는 옛 이름 「조커 자살」은 화면에 쓰지 않는다", () => {
    expect(JSON.stringify(LESSON)).not.toContain("자살");
  });
});
