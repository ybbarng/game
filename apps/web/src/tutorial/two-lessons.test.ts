// 「둘이 하는 판」: 정답을 표준 2마 규칙으로 엔진에 다시 묻고, 문제마다 가르치는 것 하나로 답이 갈리는지와 글의 사실을 본다.
import {
  type Card,
  countPoints,
  createMatch,
  createScenario,
  deckFor,
  discardCountFor,
  handSizeFor,
  lastTrickIndex,
  maxGoal,
  playableCards,
  presetRules,
  type RuleSet,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { cardLabel, SUIT_SYMBOL } from "@/game/terms";

import { guessMissesEnough } from "./option-shortcuts";
import {
  act,
  picked,
  playable,
  settledTwo,
  twoAnswer,
} from "./two-answers-suite";
import {
  TWO_PROBLEMS,
  TWO_ROWS,
  type TwoConcept,
  type TwoProblem,
  twoLesson,
} from "./two-lessons";

const TWO = presetRules("standard2");
const FIVE = presetRules("standard5");
const ALL = Object.values(TWO_PROBLEMS).flat();
const EACH = ALL.map((p) => [`${p.concept} ${p.setting}`, p] as const);
const steps = twoLesson().steps;
const said = JSON.stringify(steps);

const rightOf = (p: TwoProblem) =>
  String("right" in p ? p.right : p.choices[0]);
const wrongsOf = (p: TwoProblem) =>
  p.choices.map(String).filter((c) => c !== rightOf(p));

/* ---------- 틀린 생각 ---------- */

type Thought = (p: TwoProblem) => unknown;
/** 그 물음에만 답하는 풀이 */
const only =
  <A extends TwoProblem["ask"]>(
    ask: A,
    think: (p: Extract<TwoProblem, { ask: A }>) => unknown,
  ): Thought =>
  (p) =>
    p.ask === ask ? think(p as Extract<TwoProblem, { ask: A }>) : null;

/** 그 개념만 모르는 풀이 */
const MISSED: Record<TwoConcept, Record<string, Thought>> = {
  gone: {
    "고르지 않은 카드는 상대가 가진다": only("where", (p) =>
      p.seen ? "opponent" : null,
    ),
  },
  unseen: {
    "내가 못 본 카드는 상대가 들고 있다": only("where", (p) =>
      p.seen ? null : "opponent",
    ),
  },
  tricks: {
    "점수 카드 장수를 센다": only("tricks", (p) => countPoints(p.won.flat())),
  },
  lowest: {
    "다섯 명 판의 최소 공약부터 부른다": only("lowest", (p) =>
      p.before ? null : twoAnswer(p, FIVE),
    ),
  },
  above: {
    "상대가 불렀어도 최소 공약부터 부른다": only("lowest", (p) =>
      twoAnswer({ ...p, before: null }, TWO),
    ),
  },
  total: {
    "득점은 모두 20이다": only("end", (p) =>
      p.buried ? null : 20 - p.lost - p.goal,
    ),
    "턴은 모두 열이다": only("end", (p) =>
      p.buried ? null : 10 - p.lost - p.goal,
    ),
  },
  buried: {
    "묻은 점수 카드도 득점에 넣는다": only("end", (p) =>
      p.buried ? 13 - p.lost + countPoints([p.buried]) - p.goal : null,
    ),
  },
  base: {
    "최소 공약을 넘은 만큼은 세지 않는다": only("base", (p) => p.won - p.goal),
  },
  share: {
    "다섯 명 판의 주공처럼 두 몫을 받는다": only("share", (p) => p.each * 2),
  },
  run: {
    "모두 이겨도 2배로 하지 않는다": only(
      "gain",
      (p) => settledTwo(TWO, p.goal, p.won).result.base,
    ),
  },
  jokerTurn: {
    "다섯 명 판처럼 열째 턴이 마지막이다": only("play", (p) =>
      playable(p, FIVE),
    ),
  },
};

const OTHERS: Record<string, Thought> = {
  "보인 카드가 어디로 갔는지는 모른다": only("where", (p) =>
    p.seen ? "unknown" : null,
  ),
  "내가 못 본 카드는 모두 빠졌다": only("where", (p) =>
    p.seen ? null : "gone",
  ),
  "가져온 카드 장수를 센다": only("tricks", (p) => p.won.flat().length),
  "최소 공약보다 하나 높게 불러야 한다": only("lowest", () => TWO.minGoal + 1),
  "상대와 같은 수도 부를 수 있다": only("lowest", (p) => p.before),
  "묻은 카드가 있어도 득점은 모두 20이다": only(
    "end",
    (p) => 20 - p.lost - p.goal,
  ),
  "최소 공약을 넘은 수를 2배로 하지 않는다": only(
    "base",
    (p) => p.won - TWO.minGoal,
  ),
  "다섯 명 판에서 혼자 한 주공처럼 네 몫을 받는다": only(
    "share",
    (p) => p.each * 4,
  ),
  "2배에 다섯 명 판의 주공 몫 2배를 더 곱한다": only(
    "gain",
    (p) => settledTwo(TWO, p.goal, p.won).gain * 2,
  ),
  "조커가 있으면 언제나 조커를 내야 한다": only("play", () => "joker"),
  "선 무늬가 있으면 조커를 낼 수 없다": only("play", () => "suit"),
  "조커는 언제나 낼지 고를 수 있다": only("play", () => "both"),
};

/* ---------- 시험 ---------- */

describe("정답과 오답", () => {
  it.each(EACH)("%s: 정답은 표준 2마 규칙으로 구한 엔진 값이다", (_, p) => {
    expect(String(twoAnswer(p, TWO))).toBe(rightOf(p));
  });

  it.each(EACH)(
    "%s: 가르치는 것만 모르면 오답, 다른 것만 모르면 정답이 나온다",
    (_, p) => {
      const mine = Object.values(MISSED[p.concept]).map((t) => String(t(p)));
      expect(wrongsOf(p).some((w) => mine.includes(w))).toBe(true);
      const others = Object.entries(MISSED)
        .filter(([concept]) => concept !== p.concept)
        .flatMap(([, thoughts]) => Object.values(thoughts).map((t) => t(p)))
        .filter((answer) => answer !== null)
        .map(String);
      expect(others.filter((answer) => answer !== rightOf(p))).toEqual([]);
    },
  );

  it.each(EACH)("%s: 오답은 모두 이름 붙은 틀린 생각에서 나온다", (_, p) => {
    const thoughts = [
      ...Object.values(MISSED[p.concept]),
      ...Object.values(OTHERS),
    ].map((think) => String(think(p)));
    expect(wrongsOf(p).filter((w) => !thoughts.includes(w))).toEqual([]);
  });

  it("틀린 생각은 모두 어느 문제의 오답으로 쓰인다", () => {
    const unused = [...Object.values(MISSED), OTHERS]
      .flatMap((thoughts) => Object.entries(thoughts))
      .filter(
        ([, think]) => !ALL.some((p) => wrongsOf(p).includes(String(think(p)))),
      );
    expect(unused.map(([name]) => name)).toEqual([]);
  });

  it("물음이 같으면 답이 갈려, 물음 꼴만 보고는 풀 수 없다", () => {
    const answers = new Map<string, string[]>();
    for (const p of ALL)
      answers.set(p.ask, [...(answers.get(p.ask) ?? []), rightOf(p)]);
    const same = [...answers].filter(
      ([, a]) => a.length > 1 && new Set(a).size === 1,
    );
    expect(same).toEqual([]);
  });

  it("조커 문제를 늘 같은 답으로 고르면 3분의 2를 넘게 맞히지 못한다", () => {
    const play = ALL.filter((p) => p.ask === "play");
    for (const guess of ["both", "joker", "suit"]) {
      const hits = play.filter((p) => rightOf(p) === guess).length;
      expect(guessMissesEnough(hits, play.length)).toBe(true);
    }
  });
});

describe("장면", () => {
  const COUNT =
    "영 한 두 세 네 다섯 여섯 일곱 여덟 아홉 열 열한 열두 열세".split(" ");

  /** 자료대로라면 장면에 있어야 하는 글 */
  function told(p: TwoProblem): string[] {
    switch (p.ask) {
      case "where":
        return [cardLabel(p.card)];
      case "tricks":
        return [`${COUNT[p.won.length]} 턴`, ...p.won.flat().map(cardLabel)];
      case "lowest":
        return p.before ? [`상대가 ♥ ${p.before}`] : ["아직"];
      case "end":
        return [
          ` ${p.goal}을 약속`,
          `상대가 ${COUNT[p.lost]} 턴을 이겼`,
          ...(p.buried ? [`${cardLabel(p.buried)}을 묻었`] : []),
        ];
      case "base":
      case "gain":
        return [`♥ ${p.goal}`, `${COUNT[p.won]} 턴을`];
      case "share":
        return [`기본 점수는 ${p.each}점`];
      case "play":
        return [
          `${COUNT[p.turn]}째 턴`,
          `기루다는 ${SUIT_SYMBOL[p.kiruda]}`,
          `상대가 ${cardLabel(p.lead)}`,
        ];
    }
  }

  it.each(EACH)("%s: 장면이 말하는 카드와 수는 자료와 같다", (_, p) => {
    expect(told(p).filter((part) => !p.setting.includes(part))).toEqual([]);
  });

  it("낼 카드를 묻는 장면의 손은 그 턴에 남은 장수이고, 나온 카드와 겹치지 않는다", () => {
    for (const p of ALL) {
      if (p.ask !== "play") continue;
      expect(p.hand).toHaveLength(14 - p.turn);
      const cards = [...p.hand, p.lead];
      expect(new Set(cards).size).toBe(cards.length);
      expect(deckFor(TWO)).toEqual(expect.arrayContaining(cards));
    }
  });
});

describe("글", () => {
  it("설명은 열 쪽 이내이고, 물음은 둘이 한다고 먼저 말한다", () => {
    const pages = steps.filter((s) => s.kind === "explain");
    expect(pages.length).toBeLessThanOrEqual(10);
    for (const s of steps)
      if (s.kind === "quiz") expect(s.question).toMatch(/^둘이 해요\. /);
  });

  it("다섯 명 판과 다른 옵션은 최소 공약과 프렌드뿐이다", () => {
    const differs = (Object.keys(FIVE) as (keyof RuleSet)[]).filter(
      (k) =>
        // 마지막 턴 조커의 힘도 다르지만, 두 판 모두 마지막 턴에 조커를 낼 수 없어 쓰이지 않는다
        k !== "jokerEffectInLastTrick" &&
        JSON.stringify(TWO[k]) !== JSON.stringify(FIVE[k]),
    );
    const last = [TWO, FIVE].map((rules) => rules.jokerInLastTrick);
    expect(last).toEqual([false, false]);
    expect(differs.sort()).toEqual([
      "friend",
      "jokerFriend",
      "minGoal",
      "playerCount",
    ]);
  });

  it("열세 번씩 골라 13장이 되고, 바닥 카드 한 장이 남고, 26장이 빠진다", () => {
    const { round } = picked(TWO, 1).state;
    expect(round.hands.map((h) => h.length)).toEqual([13, 13]);
    expect(round.deck).toHaveLength(1);
    expect(deckFor(TWO).length - 26 - 1).toBe(26);
    expect(said).toContain("나머지 26장은 이번 판에 나오지 않아요.");
  });

  it("마이티와 조커도 빠지는 판이 있다", () => {
    const rounds = Array.from(
      { length: 20 },
      (_, i) => picked(TWO, i + 1).state.round,
    );
    const gone = (card: Card) =>
      rounds.some((r) => ![...r.hands.flat(), ...r.deck].includes(card));
    expect([gone("SA"), gone("JK")]).toEqual([true, true]);
  });

  it("2배가 되는 판은 노기루다로 이긴 판과 모두 이긴 판이다", () => {
    expect([TWO.doubleForNoKiruda, TWO.doubleForRun]).toEqual([true, true]);
    expect([TWO.doubleForReverseRun, TWO.staticRun]).toEqual([false, false]);
    const times = (kiruda: "H" | "NT", won: number) => {
      const { base, moved } = settledTwo(TWO, 8, won, null, kiruda).result;
      return moved / base;
    };
    expect(times("H", 12)).toBe(1);
    expect(times("NT", 12)).toBe(2);
    expect(times("H", 13)).toBe(2);
    expect(times("NT", 13)).toBe(4);
  });

  it("지면 공약에서 모자란 만큼을 상대 한 사람에게 낸다", () => {
    expect(settledTwo(TWO, 10, 7).gain).toBe(-3);
  });

  it("정리 표의 줄은 엔진과 같다", () => {
    const column = (rules: RuleSet, n: number) => [
      `${handSizeFor(n)}장`,
      `${discardCountFor(n)}장`,
      n === 2 ? "이길 턴 수" : "점수 카드 수",
      `${rules.minGoal}`,
      `${maxGoal(rules)}`,
      rules.friend ? "있음" : "없음",
      `첫째, ${n === 2 ? "열셋째" : "열째"}`,
    ];
    expect(TWO_ROWS.map((r) => r[1])).toEqual(column(FIVE, 5));
    expect(TWO_ROWS.map((r) => r[2])).toEqual(column(TWO, 2));
    // 조커를 못 내는 턴: 첫째와 열째, 첫째와 열셋째
    const leading = { cards: [], jokerSuit: null, jokerCalled: false };
    const banned = (rules: RuleSet) =>
      Array.from({ length: lastTrickIndex(rules) + 1 }, (_, i) => i + 1).filter(
        (turn) => {
          const at = { rules, kiruda: "S" as const, trickIndex: turn - 1 };
          return !playableCards(at, ["JK", "H4"], leading).includes("JK");
        },
      );
    expect([banned(FIVE), banned(TWO)]).toEqual([
      [1, 10],
      [1, 13],
    ]);
  });

  it("판을 시작하는 사람이 먼저 고르고, 번갈아 고른 뒤 공약도 먼저 부른다", () => {
    let { state } = createMatch({ rules: TWO, seed: 1, firstBeginner: 1 });
    const turns: unknown[] = [];
    while (state.round.phase === "pick") {
      turns.push(state.round.turn);
      state = act(state, state.round.turn as number, {
        type: "pick",
        index: 0,
      });
    }
    expect(turns).toEqual(Array.from({ length: 26 }, (_, i) => (i + 1) % 2));
    expect([state.round.phase, state.round.turn]).toEqual(["election", 1]);
  });

  it("다음 판은 주공이 시작한다", () => {
    let state = createScenario({
      rules: TWO,
      phase: "play",
      declarer: 1,
      goal: { kiruda: "H", score: 8 },
      trickIndex: 12,
      leader: 0,
      hands: [["C4"], ["C5"]],
    });
    state = act(state, 0, { type: "play", card: "C4" });
    state = act(state, 1, { type: "play", card: "C5" });
    state = act(state, 0, { type: "continue" });
    state = act(state, 1, { type: "continue" });
    expect([state.round.phase, state.round.turn]).toEqual(["pick", 1]);
  });

  it("13을 부르면 상대에게 묻지 않고 바로 주공이 된다. 12는 상대의 차례로 넘어간다", () => {
    const bid = (score: number) => {
      const { state } = picked(TWO, 1);
      const after = act(state, 0, {
        type: "bid",
        goal: { kiruda: "H", score },
      });
      return [after.round.phase, after.round.declarer, after.round.turn];
    };
    expect(bid(13)).toEqual(["exchange", 0, 0]);
    expect(bid(12)).toEqual(["election", null, 1]);
  });
});
