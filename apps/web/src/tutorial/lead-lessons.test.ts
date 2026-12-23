// 마이티 초급 4 「주공의 첫 턴과 기루다 빼기」(lead-lessons.ts). 다섯 손을 보이는 문제의 정답과 풀이 수순은 단원이 적어 둔 것을
// 믿지 않고 끝까지 읽어(endgame-solver-suite.ts) 다시 구한다. 첫 턴 문제는 규칙만으로 정해지므로 엔진에 두어 확인한다.
import {
  type Action,
  type Card,
  countPoints,
  createMatch,
  createScenario,
  fullDeck,
  type Kiruda,
  type MatchState,
  mightyOf,
  type Suit,
  step,
  suitOf,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { cardLabel } from "@/game/terms";
import { lessonTexts, toneProblems } from "@/study/tone";

import { lessonQuizOrders } from "./answer-slots";
import { asideGroups, asideShortcutFaults } from "./aside-shortcuts-suite";
import type { EndScene } from "./endgame-lessons";
import { exampleRecord, playedOut, rulingTaken } from "./endgame-lessons";
import {
  EndReader,
  type EndState,
  endStateOf,
  type Move,
  movesOf,
  playMove,
} from "./endgame-solver-suite";
import { sideAcesDealt } from "./lead-aces-suite";
import {
  foeTrumps,
  isTrump,
  LEAD_WRONG_IDEAS,
  leadBlindMoves,
} from "./lead-ideas-suite";
import {
  FIRST_MEASURED,
  FIRST_PROBLEMS,
  FIRST_STEP_DATA,
  type FirstProblem,
  LATER_MEASURED,
  LEAD_EXAMPLES,
  LEAD_LESSON_ID,
  LEAD_STEP_DATA,
  type LeadConcept,
} from "./lead-lessons";
import RECORD_A from "./lead-pairs-a.json";
import RECORD_B from "./lead-pairs-b.json";
import {
  leadPairsSourceCount,
  leadPairsSourceHash,
} from "./lead-pairs-hash-suite";
import {
  clearLead,
  findSpot,
  LEAD_PAIRS,
  type Pair,
  pairStats,
  SITUATION_IDS,
  type SituationId,
} from "./lead-pairs-suite";
import { LESSONS } from "./lessons";
import { ME, playAction, RECORD_RULES, replayGame } from "./mighty-record";
import { answerSpreadFaults, optionShortcutFaults } from "./option-shortcuts";

const LESSON = LESSONS.find((l) => l.id === LEAD_LESSON_ID);
const STEPS = LESSON?.steps ?? [];
const CONCEPTS: LeadConcept[] = ["draw", "high", "stop", "ace", "back"];
const key = (m: Move) =>
  `${m.card}${m.jokerSuit ? `>${m.jokerSuit}` : ""}${m.jokerCall ? "!" : ""}`;

const QUIZZES = STEPS.flatMap((s, i) => {
  const data = LEAD_STEP_DATA.get(s);
  if (s.kind !== "quiz" || !data) return [];
  const state = endStateOf(replayGame(data.game));
  return [
    { step: s, data, state, name: `${i + 1}쪽 ${data.concept} ${data.answer}` },
  ];
});
const EACH = QUIZZES.map((q) => [q.name, q] as const);
type Scene = EndScene & { answer: string };
const SCENES: [string, Scene][] = [
  ...QUIZZES.map((q) => [q.name, q.data] as [string, Scene]),
  ...Object.entries(LEAD_EXAMPLES).map(
    ([k, g]) => [`설명 ${k}`, g] as [string, Scene],
  ),
];
const goalOf = (scene: EndScene) =>
  replayGame(scene.game).round.goal?.score as number;

const act = (state: MatchState, action: Action): MatchState => {
  const result = step(state, state.round.turn as number, action);
  if (!result.ok) throw new Error(`${JSON.stringify(action)}: ${result.error}`);
  return result.state;
};
/** 지금 차례인 사람이 그 카드를 낼 수 있는가(조커콜로 내는 것까지) */
const allowed = (state: MatchState, card: Card, jokerCall = false) =>
  step(state, state.round.turn as number, {
    type: "play",
    card,
    ...(jokerCall ? { jokerCall } : {}),
  }).ok;

describe("다섯 손을 보이는 문제의 정답", () => {
  it.each(SCENES)(
    "%s: 주공인 내가 선이고, 공약을 지키는 카드는 하나뿐이며 그것이 답이다",
    (_n, scene) => {
      const state = endStateOf(replayGame(scene.game));
      expect(scene.game.declarer).toBe(ME);
      expect([state.turn, state.trick.plays.length]).toEqual([ME, 0]);
      const values = new EndReader().values(state);
      const good = values.filter((v) => v.value >= goalOf(scene));
      expect(good.map((v) => key(v.move))).toEqual([scene.answer]);
      expect(Object.keys(scene.lines).sort()).toEqual(
        values.map((v) => key(v.move)).sort(),
      );
    },
  );

  it.each(SCENES)(
    "%s: 풀이에 적은 수순은 첫 카드 뒤로 모두가 자기 편에 가장 좋은 카드만 낸다",
    (_n, scene) => {
      const start = endStateOf(replayGame(scene.game));
      const reader = new EndReader();
      const best = new Map(
        reader.values(start).map((v) => [key(v.move), v.value]),
      );
      for (const [first, line] of Object.entries(scene.lines)) {
        const moves = line.replaceAll(" / ", " ").split(" ").map(playAction);
        expect(key(moves[0] as Move)).toBe(first);
        let now: EndState = start;
        for (const move of moves) {
          now = playMove(now, move);
          if (now.trickIndex < 10)
            expect(reader.value(now), `${first}: ${key(move)}`).toBe(
              best.get(first),
            );
        }
        expect(playedOut(scene.game, line).round.result?.rulingPoints).toBe(
          best.get(first),
        );
      }
    },
  );

  it.each(SCENES)(
    "%s: 나눠 준 패부터 선거·바닥 카드·프렌드·낸 카드까지 엔진으로 두어 나오는 판이다",
    (_n, { game }) => {
      const hands = game.hands.map((h) => h.split(" ") as Card[]);
      const kitty = game.kitty.split(" ") as Card[];
      expect([...hands.flat(), ...kitty].sort()).toEqual(fullDeck().sort());
      let { state } = createMatch({
        rules: RECORD_RULES,
        seed: 1,
        firstBeginner: ME,
        presetDeal: { hands, kitty },
      });
      const [, kiruda, score] = /^(\D+)(\d+)$/.exec(game.goal) ?? [];
      const goal = { kiruda: kiruda as Kiruda, score: Number(score) };
      while (state.round.phase === "election")
        state = act(
          state,
          state.round.turn === ME && !state.round.election.goal
            ? { type: "bid", goal }
            : { type: "pass" },
        );
      state = act(state, {
        type: "exchange",
        goal,
        discard: game.buried.split(" ") as Card[],
      });
      state = act(state, {
        type: "friend",
        friend: { kind: "card", card: game.friend as Card },
      });
      for (const text of game.tricks.flatMap((t) => t.split(" ")))
        state = act(state, playAction(text));
      expect(endStateOf(state)).toEqual(endStateOf(replayGame(game)));
    },
  );
});

describe("첫 턴 문제의 정답은 규칙만으로 정해진다", () => {
  const FIRST = STEPS.flatMap((s) => {
    const data = FIRST_STEP_DATA.get(s);
    return s.kind === "quiz" && data ? [{ quiz: s, data }] : [];
  });
  const of = <C extends FirstProblem["concept"]>(concept: C) =>
    FIRST.flatMap(({ quiz, data }) =>
      data.concept === concept
        ? [{ quiz, data: data as Extract<FirstProblem, { concept: C }> }]
        : [],
    );

  /** 손을 정해 준 판. 0번이 주공이고 조커 프렌드 */
  const dealt = (
    kiruda: Suit,
    wanted: Record<number, readonly Card[]>,
    rules = RECORD_RULES,
  ) => {
    const used = new Set(Object.values(wanted).flat());
    const rest = fullDeck().filter((c) => !used.has(c));
    const hands = [0, 1, 2, 3, 4].map((seat) => {
      const own = [...(wanted[seat] ?? [])];
      return [...own, ...rest.splice(0, 10 - own.length)];
    });
    const goal = { kiruda, score: 13 };
    const start = createScenario({
      rules,
      phase: "exchange",
      declarer: ME,
      goal,
      hands,
      kitty: rest,
    });
    return act(act(start, { type: "exchange", goal, discard: rest }), {
      type: "friend",
      friend: { kind: "card", card: "JK" },
    });
  };
  /** 모두 정한 차례로 골라 한 턴을 끝낸 판. `prefer`가 고르지 않으면 낼 수 있는 첫 카드 */
  const playTurn = (
    state: MatchState,
    lead: Card,
    prefer: (cards: readonly Card[]) => Card | undefined = () => undefined,
  ) => {
    let now = act(state, { type: "play", card: lead });
    while (now.round.tricks.length === state.round.tricks.length) {
      const seat = now.round.turn as number;
      const cards = (now.round.hands[seat] ?? []).filter((c) =>
        allowed(now, c),
      );
      now = act(now, {
        type: "play",
        card: prefer(cards) ?? (cards[0] as Card),
      });
    }
    return now;
  };

  it("세 개념을 하나씩 묻는다", () => {
    expect(FIRST.map((f) => f.data.concept)).toEqual([
      "sure",
      "caller",
      "held",
    ]);
    expect(FIRST).toHaveLength(FIRST_PROBLEMS.length);
  });

  it("반드시 이기는 카드: 정답은 마이티이고, 나머지는 첫 턴에 낼 수 없거나 간을 맞아 지는 판이 있다", () => {
    const [{ quiz, data }] = of("sure") as [ReturnType<typeof of<"sure">>[0]];
    const { kiruda, hand, choices } = data;
    expect(quiz.options[quiz.answer]).toBe(
      cardLabel(mightyOf(RECORD_RULES, kiruda)),
    );
    // 민준에게 기루다와 한 무늬만 몰아주어, 그 무늬가 아닌 선에는 간을 치게 한다
    const others = fullDeck().filter((c) => !hand.includes(c) && c !== "JK");
    const trumps = others.filter((c) => suitOf(c) === kiruda);
    for (const card of choices) {
      const plain = others.filter(
        (c) => ![kiruda, suitOf(card)].includes(suitOf(c)),
      );
      const state = dealt(kiruda, {
        0: hand,
        1: [...trumps, ...plain].slice(0, 10),
        4: ["JK"],
      });
      expect(allowed(state, card), card).toBe(suitOf(card) !== kiruda);
      if (!allowed(state, card)) continue;
      const cut = playTurn(state, card, (cards) =>
        cards.find((c) => suitOf(c) === kiruda),
      );
      expect(cut.round.tricks[0]?.winner === ME, card).toBe(
        card === mightyOf(RECORD_RULES, kiruda),
      );
    }
    // 마이티와 다른 무늬 A가 함께 있으면 「A로 시작하는 쪽이 조금 나았다」는 뒤쪽과 부딪혀 보인다
    expect(hand.filter((c) => c[1] === "A" && suitOf(c) !== kiruda)).toEqual([
      mightyOf(RECORD_RULES, kiruda),
    ]);
  });

  it("조커콜을 외칠 수 있는 사람: 첫 턴을 그 사람이 이겼을 때만 둘째 턴에 외칠 수 있다", () => {
    const [{ quiz, data }] = of("caller") as [
      ReturnType<typeof of<"caller">>[0],
    ];
    const ruled: string[] = [];
    for (const [i, name] of quiz.options.entries()) {
      const seat = i + 1;
      // 그 자리에만 ◆A를 주고 내가 ◆2를 낸다
      const wanted: Record<number, Card[]> = {
        0: ["D2", "D4"],
        [data.joker]: ["JK"],
      };
      wanted[data.callCard] = [...(wanted[data.callCard] ?? []), "C3"];
      wanted[data.decoy] = [...(wanted[data.decoy] ?? []), "S3"];
      wanted[seat] = [...(wanted[seat] ?? []), "DA"];
      for (const s of [1, 2, 3, 4])
        if (s !== seat) wanted[s] = [...(wanted[s] ?? []), `D${s + 4}` as Card];
      const next = playTurn(dealt(data.kiruda, wanted), "D2", (cards) =>
        cards.find((c) => c === "DA"),
      );
      expect(next.round.turn).toBe(seat);
      if (
        (["C3", "S3"] as const).some(
          (c) => next.round.hands[seat]?.includes(c) && allowed(next, c, true),
        )
      )
        ruled.push(name);
    }
    // 물음은 어느 것이 조커콜 카드인지 말하지 않는다. ♠3의 주인도 보기에 있다
    expect(quiz.question).not.toContain("조커콜 카드");
    expect(data.decoy).not.toBe(data.callCard);
    expect(quiz.options[data.decoy - 1]).toBeDefined();
    expect(ruled).toEqual([quiz.options[quiz.answer]]);
    expect(quiz.explain).toContain(`♣3을 가진 ${ruled[0]}이 이겨야`);
  });

  it("내가 쥔 조커콜 카드: 그 기루다의 조커콜 카드가 답이다", () => {
    const [{ quiz, data }] = of("held") as [ReturnType<typeof of<"held">>[0]];
    const callers = (rules = RECORD_RULES) => {
      const state = dealt(data.kiruda, { 0: data.choices, 4: ["JK"] }, rules);
      return data.choices
        .filter((card) => allowed(state, card, true))
        .map(cardLabel);
    };
    expect(callers()).toEqual([quiz.options[quiz.answer]]);
    // 조커콜 카드를 바꾸는 방 옵션이면 답도 바뀐다. 그래서 물음이 표준 규칙이라고 말한다
    expect(callers({ ...RECORD_RULES, alterJokerCall: "H3" })).toEqual([
      cardLabel("H3"),
    ]);
  });

  it("물음마다 표준 규칙이라고 말한다(마이티·조커콜 카드는 방 옵션으로 바뀐다)", () => {
    for (const { quiz } of FIRST)
      expect(quiz.question).toMatch(/^표준 규칙으로 두는 판이에요\./);
  });
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(EACH)(
    "%s: 그 개념만 모르는 풀이는 틀리고, 다른 개념 하나만 모르는 풀이는 정답만 고른다",
    (_n, { data, state }) => {
      for (const c of CONCEPTS) {
        const picks = leadBlindMoves(c, state).map(key);
        if (c === data.concept) expect(picks, c).not.toContain(data.answer);
        else expect(picks, c).toEqual([data.answer]);
      }
    },
  );

  it.each(EACH)("%s: 틀린 보기마다 이름 붙은 틀린 생각이 있다", (_n, q) => {
    const named = new Set(
      Object.values(LEAD_WRONG_IDEAS).flatMap((idea) => idea(q.state).map(key)),
    );
    for (const move of Object.keys(q.data.lines))
      if (move !== q.data.answer) expect(named).toContain(move);
  });

  it("틀린 생각이나 외운 답 하나로 묶음의 3분의 2 넘게 맞히지 못한다", () => {
    const rote: typeof LEAD_WRONG_IDEAS = {
      ...LEAD_WRONG_IDEAS,
      "늘 기루다를 낸다": (s) => movesOf(s).filter((m) => isTrump(s, m.card)),
    };
    for (const [name, idea] of Object.entries(rote)) {
      const hits = QUIZZES.reduce((sum, q) => {
        const picks = idea(q.state).map(key);
        return sum + (picks.includes(q.data.answer) ? 1 / picks.length : 0);
      }, 0);
      expect(hits, name).toBeLessThanOrEqual(QUIZZES.length * (2 / 3));
    }
  });

  /** 앞 설명 쪽의 제목이 시키는 대로 고르는 카드 */
  const TITLE_SAYS: Record<LeadConcept, (s: EndState) => Move[]> = {
    draw: (s) => movesOf(s).filter((m) => isTrump(s, m.card)),
    high: LEAD_WRONG_IDEAS["높은 기루다부터 낸다"] as (s: EndState) => Move[],
    stop: (s) => movesOf(s).filter((m) => !isTrump(s, m.card)),
    ace: LEAD_WRONG_IDEAS["낮은 기루다부터 낸다"] as (s: EndState) => Move[],
    back: LEAD_WRONG_IDEAS["낮은 기루다부터 낸다"] as (s: EndState) => Move[],
  };

  it("바로 앞 설명의 제목대로만 고르는 풀이는 단원 문제의 3분의 2를 넘게 맞히지 못한다", () => {
    // 섞인 문제와 첫 턴 문제는 앞 설명이 어느 카드인지 말하지 않아 하나를 찍는다
    const hits = STEPS.reduce((sum, s) => {
      if (s.kind !== "quiz") return sum;
      const data = LEAD_STEP_DATA.get(s);
      if (!data || data.mixed) return sum + 1 / s.options.length;
      const picks = TITLE_SAYS[data.concept](
        endStateOf(replayGame(data.game)),
      ).map(key);
      return sum + (picks.includes(data.answer) ? 1 / picks.length : 0);
    }, 0);
    const total = QUIZZES.length + FIRST_PROBLEMS.length;
    expect(hits).toBeGreaterThan(total / 2);
    expect(hits).toBeLessThanOrEqual(total * (2 / 3));
  });

  it("섞인 문제는 설명 한 쪽 뒤에 이어 나오고, 쓰는 개념이 서로 다르며, 그 쪽은 어느 방법인지 말하지 않는다", () => {
    const at = STEPS.flatMap((s, i) => (LEAD_STEP_DATA.get(s)?.mixed ? i : []));
    const first = at[0] as number;
    expect(at).toEqual(at.map((_, i) => first + i));
    const concepts = at.map(
      (i) => LEAD_STEP_DATA.get(STEPS[i] as (typeof STEPS)[number])?.concept,
    );
    expect(new Set(concepts).size).toBe(at.length);
    expect(at.length).toBeGreaterThanOrEqual(3);
    const intro = STEPS[first - 1];
    if (intro?.kind !== "explain") throw new Error("섞인 문제 앞 설명이 없다");
    expect(intro.body.join(" ")).not.toMatch(/부터 내|멈추|빼|♠|♥|◆|♣/);
    // 개념마다 가르친 쪽 바로 뒤에 푸는 문제도 하나는 남긴다
    for (const c of CONCEPTS)
      expect(
        QUIZZES.some((q) => q.data.concept === c && !q.data.mixed),
        c,
      ).toBe(true);
  });

  it("빼기 문제는 야당에게 기루다가 있고, 멈추기 문제는 야당에게 없고 내게 있다", () => {
    for (const { data, state, name } of QUIZZES) {
      expect(foeTrumps(state).length === 0, name).toBe(data.concept === "stop");
      expect(
        state.hands[ME]?.some((c) => isTrump(state, c)),
        name,
      ).toBe(true);
    }
    expect(new Set(QUIZZES.map((q) => q.data.concept))).toEqual(
      new Set(CONCEPTS),
    );
  });
});

describe("지름길", () => {
  const orders = lessonQuizOrders(LESSONS).get(LEAD_LESSON_ID) ?? [];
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
    expect(shown).toHaveLength(QUIZZES.length + FIRST_PROBLEMS.length);
    expect(optionShortcutFaults(shown)).toEqual([]);
    expect(answerSpreadFaults(shown)).toEqual([]);
  });

  it("물음 앞 문장으로 답을 좁힐 수 없다", () => {
    expect(asideShortcutFaults(asideGroups(STEPS, () => "카드"))).toEqual([]);
  });

  it("이웃한 두 문제의 정답 글이 다르다", () => {
    const right = STEPS.flatMap((s) =>
      s.kind === "quiz" ? [s.options[s.answer]] : [],
    );
    for (const [i, r] of right.entries())
      if (i > 0) expect(r).not.toBe(right[i - 1]);
  });

  it("바로 앞 설명이 권한 카드와 같은 끗수를 고르면 맞는 문제가 없다", () => {
    for (const concept of CONCEPTS) {
      const first = QUIZZES.find((q) => q.data.concept === concept);
      expect(first?.data.answer.slice(1), concept).not.toBe(
        LEAD_EXAMPLES[concept].answer.slice(1),
      );
    }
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
    pairs: Record<SituationId, Pair[]>;
  };
  const [A, B] = [RECORD_A, RECORD_B] as unknown as [PairRecord, PairRecord];
  const both = (id: SituationId) => [...A.pairs[id], ...B.pairs[id]];

  it("기록은 지금 소스 지문으로 만든 것이다(다르면 bench를 GROUP=a·b와 UPDATE=1로 다시 돌린다)", () => {
    expect(leadPairsSourceCount()).toBeGreaterThan(30);
    for (const record of [A, B]) {
      expect(record.source).toBe(leadPairsSourceHash());
      expect(record.rounds).toBe(LEAD_PAIRS.rounds);
      expect(Object.keys(record.pairs)).toEqual(SITUATION_IDS);
      for (const pairs of Object.values(record.pairs))
        expect(pairs).toHaveLength(LEAD_PAIRS.rounds);
    }
  });

  it("첫 턴에 A로 시작하는 쪽이 낫다는 말은 두 묶음에서 모두 뚜렷하고, 글의 숫자는 기록과 같다", () => {
    const id = "firstMightyAce";
    expect(clearLead(A.pairs[id], B.pairs[id])).toBe("back");
    const { n, diff } = pairStats(both(id));
    expect(FIRST_MEASURED.ace).toContain(
      `패 ${n}개에서 여당이 점수 카드를 평균 ${(-diff).toFixed(1)}장 더 얻었어요.`,
    );
  });

  describe("다른 무늬 A가 없는 패", () => {
    const id = "firstMightyLow";
    const bare = (pairs: readonly Pair[]) =>
      pairs.filter(([seed]) => sideAcesDealt(seed).length === 0);

    it("씨앗대로 나눈 패에 다른 무늬 A가 없는 판만 센다", () => {
      for (const { pairs } of [A, B]) {
        // A가 있는 자리만 잰 기록이 같은 씨앗부터 차례로 쟀으니, 거기 있는 씨앗은 모두 빠지고 없는 씨앗은 모두 남아야 한다
        const withAce = new Set(pairs.firstMightyAce.map(([seed]) => seed));
        expect(Math.max(...withAce)).toBeGreaterThan(
          Math.max(...pairs[id].map(([seed]) => seed)),
        );
        expect(bare(pairs[id])).toEqual(
          pairs[id].filter(([seed]) => !withAce.has(seed)),
        );
        // 견준 카드를 낼 자리까지 엔진으로 둔 손에서도 그렇다(고수가 묻는 데 시간이 들어 처음 몇 판만)
        for (const [seed] of pairs[id].slice(0, 6)) {
          const state = findSpot(id, seed)?.state as MatchState;
          const kiruda = state.round.goal?.kiruda as Suit;
          const aces = (state.round.hands[ME] ?? []).filter(
            (c) =>
              c.endsWith("A") &&
              suitOf(c) !== kiruda &&
              c !== mightyOf(RECORD_RULES, kiruda),
          );
          expect(aces.length === 0, String(seed)).toBe(
            sideAcesDealt(seed).length === 0,
          );
        }
      }
    });

    it("한 묶음이 세 배에 못 미쳐 정답을 말하지 않고, 글의 숫자는 기록과 같다", () => {
      const [a, b] = [bare(A.pairs[id]), bare(B.pairs[id])];
      expect(clearLead(a, b)).toBeNull();
      const [x, y] = [pairStats(a), pairStats(b)];
      expect(-x.diff).toBeLessThan(3 * x.se);
      expect(-y.diff).toBeGreaterThan(3 * y.se);
      const { n, diff } = pairStats([...a, ...b]);
      expect(FIRST_MEASURED.low).toContain(`이런 패 ${n}개를`);
      expect(FIRST_MEASURED.low).toContain(
        `점수 카드가 평균 ${(-diff).toFixed(2)}장 더 많았어요.`,
      );
      expect(FIRST_MEASURED.low).toContain(
        "패를 두 묶음으로 나눠 보면 한 묶음은 차이가 뚜렷하지 않았어요.",
      );
      // 「낮은 카드로 시작하면 야당이 첫 턴을 이길 때가 많아요」
      const foe = [...a, ...b].filter((p) => p[4]?.[1] === "야당").length;
      expect(foe).toBeGreaterThan(n * 0.6);
    });
  });

  it("둘째 턴부터의 네 자리는 평균 차가 0.1장이 안 되고, 판마다는 결과가 갈린다", () => {
    const later = SITUATION_IDS.filter((id) => !id.startsWith("first"));
    expect(later).toHaveLength(4);
    for (const id of later) {
      expect(clearLead(A.pairs[id], B.pairs[id]), id).toBeNull();
      const { n, diff, se, split } = pairStats(both(id));
      expect(n).toBe(600);
      expect(Math.abs(diff), id).toBeLessThan(0.1);
      expect(Math.abs(diff) + 2 * se, id).toBeLessThan(0.3);
      expect(split, id).toBeGreaterThan(430);
    }
    expect(LATER_MEASURED).toContain("평균 차이는 0.1장이 안 됐어요.");
    expect(
      STEPS.some(
        (s) =>
          s.kind === "explain" &&
          s.body.some((p) => p.includes("600판 가운데 430판이 넘게")),
      ),
    ).toBe(true);
  });
});

describe("풀이 글의 카드", () => {
  const PEOPLE = ["민준", "서연", "지호", "하린"];
  const CARD = "[♠♥◆♣](?:10|[2-9JQKA])";
  const deck = new Map(fullDeck().map((c) => [cardLabel(c), c]));
  const cardsIn = (text: string) =>
    [...text.matchAll(new RegExp(CARD, "g"))].map((m) => {
      const card = deck.get(m[0]);
      if (!card) throw new Error(`없는 카드: ${m[0]}`);
      return card;
    });
  /** 「지호의 ♠J와 ♠5」, 「내 손에는 ♠K와 ♠J」처럼 그 사람이 쥔 카드 */
  const OWNED = new RegExp(
    `(${PEOPLE.join("|")}|내 손에)[의는] (?:마지막 )?(${CARD}(?:[와과,]? ${CARD})*)`,
    "g",
  );
  /** 「하린이 ♥Q로」, 「서연이 조커로」, 「하린이 ◆10을 따라 내고」처럼 그 사람이 낸 카드 */
  const PLAYED = new RegExp(
    `(${PEOPLE.join("|")})[이가] (?:(?!${PEOPLE.join("|")}|조커)[^.♠♥◆♣])*(${CARD}|조커)(?:으로|로|[을를] (?:따라 )?[내버])`,
    "g",
  );

  /** 글이 이 판(과 이 수순들)과 맞는지. 본 자리 수를 돌려준다 */
  const check = (text: string, { game }: EndScene, lines: string[]) => {
    const start = endStateOf(replayGame(game));
    const left = start.hands.flat();
    for (const card of cardsIn(text)) expect(left, text).toContain(card);
    let seen = 0;
    for (const [, who, cards] of text.matchAll(OWNED)) {
      const seat = PEOPLE.indexOf(who as string) + 1;
      for (const card of cardsIn(cards as string))
        expect(start.hands[seat], text).toContain(card);
      seen++;
    }
    const played = lines.flatMap((line) =>
      playedOut(game, line).round.tricks.slice(start.trickIndex),
    );
    for (const [, who, label] of text.matchAll(PLAYED)) {
      const seat = PEOPLE.indexOf(who as string) + 1;
      const card = label === "조커" ? "JK" : cardsIn(label as string)[0];
      expect(
        played.flatMap((t) => t.plays).filter((p) => p.card === card),
        text,
      ).toContainEqual(expect.objectContaining({ seat }));
      seen++;
    }
    return seen;
  };

  it("문제 풀이가 말하는 카드는 남은 손에 있고, 말한 사람이 쥐거나 낸 카드다", () => {
    let seen = 0;
    for (const { data } of QUIZZES)
      for (const [move, why] of Object.entries(data.why))
        seen += check(why, data, [data.lines[move] as string]);
    expect(seen).toBeGreaterThan(QUIZZES.length);
  });

  it.each(CONCEPTS)("%s 설명이 말하는 카드도 그렇다", (concept) => {
    const scene = LEAD_EXAMPLES[concept];
    const line = scene.lines[scene.answer] as string;
    const page = STEPS.find(
      (s) =>
        s.kind === "explain" &&
        s.record?.tricks.length === 3 &&
        JSON.stringify(s.record.tricks) ===
          JSON.stringify(exampleRecord(scene, true).tricks),
    );
    if (page?.kind !== "explain") throw new Error("설명 쪽이 없다");
    const seen = page.body.map((p) =>
      check(p, scene, [line, ...Object.values(scene.lines)]),
    );
    expect(seen.reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
  });

  it("따라가기 쪽의 ♣Q 수순: 지호가 간을 쳐 8턴을 이기고, 남은 점수 카드가 필요한 수와 같아 공약을 지키지 못한다", () => {
    const scene = LEAD_EXAMPLES.draw;
    const line = scene.lines.CQ as string;
    const start = endStateOf(replayGame(scene.game));
    const points = start.hands.flat().filter((c) => countPoints([c]) > 0);
    const need = goalOf(scene) - rulingTaken(replayGame(scene.game));
    const bodyOf = (title: string) => {
      const s = STEPS.find((x) => x.kind === "explain" && x.title === title);
      return s?.kind === "explain" ? s.body.join(" ") : "";
    };
    expect(points).toHaveLength(need);
    expect(bodyOf("다섯 손을 보고 끝까지 따지기")).toContain(
      `다섯 손에 남은 점수 카드가 꼭 ${points.length}장`,
    );
    const page = bodyOf("카드 한 장씩 따라가기");
    check(page, scene, [line]);
    const names = (keep: (hand: readonly Card[]) => boolean) =>
      PEOPLE.filter((_, i) => keep(start.hands[i + 1] ?? []));
    const [lacksOne, lacksTwo] = names(
      (hand) => !hand.some((c) => suitOf(c) === "C"),
    );
    expect(page).toContain(`♣가 없는 사람은 ${lacksOne}과 ${lacksTwo}예요.`);
    const eighth = playedOut(scene.game, line).round.tricks[start.trickIndex];
    expect(page).toContain(
      `8턴을 ${PEOPLE[(eighth?.winner ?? 0) - 1]}가 이겨서`,
    );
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
});
