// 마이티 초급 5 「간과 흘리기, 점수 싣기」(ruff-lessons.ts). 정답은 단원 셈(ruff-quiz.ts)을 쓰지 않고 구한다: 내게 똑같이 보이는
// 판을 빠짐없이 찾아(void-worlds-suite.ts), 뒤에 남은 사람이 낼 수 있는 카드를 엔진으로 끝까지 두어 어느 편이 가져가는지 본다.
// 나오는 결과가 하나면 확실하고, 둘이면 「아직 알 수 없어요」다. 문제마다 가르치는 개념 때문에 풀리는지와 겉모습 지름길도 본다.
import {
  type Card,
  fullDeck,
  isPointCard,
  type MatchState,
  playableCards,
  type Suit,
  step,
  suitOf,
  trickWinnerIndex,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { cardLabel, SUIT_SYMBOL } from "@/game/terms";
import { lessonTexts, toneProblems } from "@/study/tone";

import { lessonQuizOrders } from "./answer-slots";
import { LESSONS } from "./lessons";
import {
  ME,
  RECORD_RULES,
  type RecordGame,
  replayGame,
  sceneOf,
} from "./mighty-record";
import { answerSpreadFaults, optionShortcutFaults } from "./option-shortcuts";
import {
  beaterText,
  explainRuff,
  RUFF_EXAMPLES,
  RUFF_PROBLEMS,
  RUFF_SHOWN,
  RUFF_STEP_DATA,
} from "./ruff-lessons";
import {
  RUFF_CONCEPTS,
  RUFF_WRONG,
  type RuffAsked,
  type RuffConcept,
  ruffOption,
  ruffValue,
  without,
} from "./ruff-quiz";
import { Worlds } from "./void-worlds-suite";

const LESSON = LESSONS.find((l) => l.id === "ruff-duck");
const QUIZZES = (LESSON?.steps ?? []).flatMap((step, i) => {
  if (step.kind !== "quiz") return [];
  const data = RUFF_STEP_DATA.get(step);
  if (!data) throw new Error(`판정 자료가 없는 퀴즈: ${i + 1}쪽`);
  return [
    { step, data, name: `${i + 1}쪽 ${data.asked.kind} ${data.concept}` },
  ];
});
const EACH = QUIZZES.map((q) => [q.name, q] as const);

/* ---------- 엔진으로 따로 구하는 답 ---------- */

const play = (state: MatchState, card: Card): MatchState => {
  const result = step(state, state.round.turn as number, {
    type: "play",
    card,
  });
  if (!result.ok) throw new Error(result.error);
  return result.state;
};

/** 지금 차례인 사람이 낼 수 있는 카드(엔진 규칙) */
function legal({ round }: MatchState): Card[] {
  const seat = round.turn as number;
  return playableCards(
    {
      rules: RECORD_RULES,
      kiruda: round.goal?.kiruda ?? "NT",
      trickIndex: round.trickIndex,
    },
    round.hands[seat] ?? [],
    {
      cards: (round.trick?.plays ?? []).map((p) => p.card),
      jokerSuit: round.trick?.jokerSuit ?? null,
      jokerCalled: round.trick?.jokerCalled ?? false,
    },
  );
}

/** 이 판을 이번 턴이 끝날 때까지 둘 수 있는 모든 끝 */
function endings(state: MatchState, turn: number): MatchState[] {
  if (state.round.tricks.length > turn) return [state];
  return legal(state).flatMap((c) => endings(play(state, c), turn));
}

/** 이 판의 진짜 편. 프렌드는 프렌드 카드를 처음 받은 사람이다 */
function ruling(world: RecordGame): Set<number> {
  const friend = world.hands.findIndex((h) =>
    h.split(" ").includes(world.friend),
  );
  return new Set([world.declarer, ...(friend < 0 ? [] : [friend])]);
}

/**
 * 내게 똑같이 보이는 판들. 숨은 카드마다 그 카드가 자리마다 놓인 판을 하나씩 찾고, 뒤에 낼 사람은 선 무늬가 하나도 없는 판까지
 * 찾는다. 이번 턴의 결과는 뒤에 낼 사람이 무엇을 낼 수 있는지와 프렌드 카드가 어디 있는지로만 정해진다
 */
function worldsOf(game: RecordGame): RecordGame[] {
  const worlds = new Worlds(game);
  const { round } = worlds.state;
  const plays = round.trick?.plays ?? [];
  const behind = [1, 2, 3, 4].filter((s) => !plays.some((p) => p.seat === s));
  const lead = round.trick?.jokerSuit ?? suitOf(plays[0]?.card as Card);
  const deck = fullDeck();
  const friendAt = (s: number) => (c: Card, seat: number) =>
    c === game.friend && seat !== s;
  const none = () => false;
  const friends = [none, ...[1, 2, 3, 4].map(friendAt)];
  const found = friends.flatMap((friend) => [
    worlds.find(friend),
    ...behind.flatMap((seat) =>
      deck.flatMap((card) => {
        const holds = (c: Card, s: number) => c === card && s !== seat;
        const voidLead = (c: Card, s: number) =>
          s === seat && c !== card && suitOf(c) === lead;
        return [
          worlds.find((c, s) => friend(c, s) || holds(c, s)),
          worlds.find((c, s) => friend(c, s) || holds(c, s) || voidLead(c, s)),
        ];
      }),
    ),
  ]);
  const seen = new Map<string, RecordGame>();
  for (const w of found) if (w) seen.set(JSON.stringify(w), w);
  return [...seen.values()];
}

interface Outcome {
  /** 우리 편이 가져가나 */
  ours: boolean;
  winner: number;
  /** 이 턴에 나온 점수 카드 장수(내 카드까지) */
  points: number;
}

function outcomes(worlds: readonly RecordGame[], card: Card): Outcome[] {
  return worlds.flatMap((world) => {
    const before = replayGame(world);
    const turn = before.round.tricks.length;
    const rule = ruling(world);
    return endings(play(before, card), turn).map((end) => {
      const trick = end.round.tricks[turn];
      if (!trick) throw new Error("턴이 끝나지 않음");
      return {
        ours: rule.has(trick.winner) === rule.has(ME),
        winner: trick.winner,
        points: trick.plays.filter((p) => isPointCard(p.card)).length,
      };
    });
  });
}

/** 내가 그 카드를 낸 바로 뒤에 이기고 있는 카드: 뒤에 낼 사람을 빼고 엔진의 이긴 카드 판정에 넣는다 */
function outcomeWithout(game: RecordGame, card: Card): Card {
  const { round } = replayGame(game);
  const cards = [...(round.trick?.plays ?? []).map((p) => p.card), card];
  const at = trickWinnerIndex(
    {
      rules: RECORD_RULES,
      kiruda: round.goal?.kiruda ?? "NT",
      trickIndex: round.trickIndex,
    },
    {
      cards,
      jokerSuit: round.trick?.jokerSuit ?? null,
      jokerCalled: round.trick?.jokerCalled ?? false,
    },
  );
  return cards[at] as Card;
}

/** 모든 판에서 같은 값. 갈리면 실패한다 */
function sure<T>(values: readonly T[]): T {
  const set = new Set(values);
  expect(set.size, `갈리는 값 ${[...set].join()}`).toBe(1);
  return values[0] as T;
}

function engineAnswer(game: RecordGame, asked: RuffAsked): string {
  const worlds = worldsOf(game);
  const { record } = sceneOf(game);
  for (const w of worlds) expect(sceneOf(w).record).toEqual(record);
  const can = legal(replayGame(game));
  // 표에 보이는 손 차례
  const cards = record.hand.filter((c) => can.includes(c));
  const text = (cs: readonly Card[]) =>
    cs.length === 0 ? "없어요" : cs.map(cardLabel).join("·");
  switch (asked.kind) {
    case "side": {
      const sides = new Set(outcomes(worlds, asked.card).map((o) => o.ours));
      if (sides.size > 1) return "아직 알 수 없어요";
      return sides.has(true) ? "우리 편" : "상대편";
    }
    case "points":
      return `${sure(outcomes(worlds, asked.card).map((o) => (o.ours ? o.points : 0)))}장`;
    case "cheapest": {
      const wins = cards.filter(
        (c) => sure(outcomes(worlds, c).map((o) => o.winner)) === ME,
      );
      const order = "2 3 4 5 6 7 8 9 10 J Q K A".split(" ");
      const rank = (c: Card) => order.indexOf(c.slice(1));
      expect(new Set(wins.map(suitOf)).size).toBe(1);
      return text(wins.toSorted((a, b) => rank(a) - rank(b)).slice(0, 1));
    }
    case "carry":
      return text(
        cards.filter((c) => sure(outcomes(worlds, c).map((o) => o.ours))),
      );
    case "best": {
      const gain = (c: Card) =>
        sure(outcomes(worlds, c).map((o) => (o.ours ? o.points : -o.points)));
      const top = Math.max(...cards.map(gain));
      return text(cards.filter((c) => gain(c) === top));
    }
  }
}

describe("정답과 보기", () => {
  it.each(EACH)("%s: 정답은 엔진으로 따로 구한 답과 같다", (_n, q) => {
    expect(q.step.options[q.step.answer]).toBe(
      engineAnswer(q.data.game, q.data.asked),
    );
  });

  it.each(Object.entries(RUFF_SHOWN) as [keyof typeof RUFF_SHOWN, RuffAsked][])(
    "설명에서 짚는 판 %s도 엔진으로 구한 답과 같다",
    (key, asked) => {
      const game = RUFF_EXAMPLES[key];
      expect(ruffOption(ruffValue(sceneOf(game), asked))).toBe(
        engineAnswer(game, asked),
      );
    },
  );

  // 「마이티·더 높은 기루다 가운데 하나를 내면」이 정말 낼 수 있는 카드인지(이미 나왔거나 내 손에 있는 것을 말하지 않는지)
  const asides = [
    ...QUIZZES.map((q) => [q.name, q.data.game, q.data.asked] as const),
    ...Object.entries(RUFF_SHOWN).map(
      ([key, asked]) =>
        [
          `설명 ${key}`,
          RUFF_EXAMPLES[key as keyof typeof RUFF_SHOWN],
          asked as RuffAsked,
        ] as const,
    ),
  ].flatMap(([name, game, asked]) => {
    const scene = sceneOf(game);
    return asked.kind === "side" && ruffValue(scene, asked) === "unsure"
      ? [{ name, game, scene, card: asked.card }]
      : [];
  });
  const cut = asides.filter(
    (a) => (replayGame(a.game).round.trick?.plays.length ?? 0) < 4,
  );

  it("뒤에 사람이 남아 알 수 없는 판이 셋 있다", () => {
    expect(cut).toHaveLength(3);
  });

  it.each(cut.map((c) => [c.name, c] as const))(
    "%s: 풀이가 말하는 카드는 뒤에 남은 사람이 내면 가져가는 편이 바뀌는 카드와 같다",
    (_n, { game, scene, card }) => {
      const { round } = replayGame(game);
      const kiruda = round.goal?.kiruda;
      const mighty = kiruda === "S" ? "DA" : "SA";
      const lead =
        round.trick?.jokerSuit ?? suitOf(round.trick?.plays[0]?.card as Card);
      const holder = outcomeWithout(game, card);
      const kinds = new Set<string>();
      const kept = new Set<string>();
      for (const world of worldsOf(game)) {
        const before = replayGame(world);
        const turn = before.round.tricks.length;
        const rule = ruling(world);
        for (const end of endings(play(before, card), turn)) {
          const trick = end.round.tricks[turn];
          const won = trick?.plays.find((p) => p.seat === trick.winner)?.card;
          const held = trick?.plays.find((p) => p.card === holder)?.seat;
          if (!trick || !won || held === undefined) throw new Error("없는 턴");
          if (won === holder) continue;
          // 이긴 사람이 바뀌어도 같은 편이면 가져가는 편은 그대로다
          const same = rule.has(trick.winner) === rule.has(held);
          const into = same ? kept : kinds;
          if (won === mighty) into.add("마이티");
          else if (won === "JK") into.add("조커");
          else if (suitOf(won) === kiruda)
            into.add(suitOf(holder) === kiruda ? "더 높은 기루다" : "기루다");
          else {
            expect(suitOf(won)).toBe(lead);
            into.add(`더 높은 ${SUIT_SYMBOL[lead as Suit]}`);
          }
        }
      }
      for (const kind of kinds) kept.delete(kind);
      const names = (which: "turn" | "keep") =>
        new Set(
          beaterText(scene, card, which)
            .replace(/ 가운데 하나를$|[을를]$/, "")
            .split("·")
            .filter(Boolean),
        );
      expect(names("turn")).toEqual(kinds);
      // 이겨도 편이 그대로인 카드는 「그대로」라고 따로 말한다
      expect(names("keep")).toEqual(kept);
      const text = explainRuff(scene, { kind: "side", card });
      expect(text).toContain(`${beaterText(scene, card, "turn")} 내`);
      if (kept.size > 0)
        expect(text).toContain(
          `${beaterText(scene, card, "keep")} 내면 프렌드라서 그대로`,
        );
    },
  );

  it("풀이가 말하는 편은 답과 같다: 이기는 사람이 상대편이면 「상대편이에요」, 우리 편이면 「같은 편이에요」", () => {
    const last = QUIZZES.filter(
      ({ data: { asked, game }, step: { options, answer } }) =>
        asked.kind === "side" &&
        options[answer] !== "아직 알 수 없어요" &&
        replayGame(game).round.trick?.plays.length === 4,
    );
    expect(last.length).toBeGreaterThanOrEqual(5);
    for (const { step: quiz, name } of last) {
      const right = quiz.options[quiz.answer] as string;
      const text = quiz.explain ?? "";
      expect(text.endsWith(`그래서 ${right}이 가져가요.`), name).toBe(true);
      const said = /(상대편|같은 편)이에요\. 그래서/.exec(text)?.[1];
      expect(said, name).toBe(right === "우리 편" ? "같은 편" : "상대편");
    }
  });

  it("흘리기 설명의 판은 무엇을 내도 우리 편이 가져가고 ♣K만 내가 이긴다", () => {
    const game = RUFF_EXAMPLES.mate;
    expect(engineAnswer(game, { kind: "carry" })).toBe("♣K·♣J·♣5");
    expect(engineAnswer(game, { kind: "cheapest" })).toBe("♣K");
  });

  it("볼 것 셋의 판은 내가 마지막이고 같은 편 서연이 ♠10으로 이기고 있다", () => {
    const state = replayGame(RUFF_EXAMPLES.look);
    expect(state.round.trick?.plays).toHaveLength(4);
    const end = play(state, "S5");
    expect(end.round.tricks.at(-1)?.winner).toBe(2);
    expect(engineAnswer(RUFF_EXAMPLES.look, { kind: "side", card: "S5" })).toBe(
      "우리 편",
    );
  });

  it.each(EACH)(
    "%s: 오답은 모두 개념 하나를 모르는 셈이나 이름 붙은 틀린 생각이 낸 답이고, 보기는 셋에서 다섯이다",
    (_n, { step, data }) => {
      const named = [
        ...RUFF_CONCEPTS.map((c) => optionWithout(data, c)),
        ...RUFF_WRONG.flatMap((w) => {
          const v = w.value(data.scene, data.asked);
          return v === null ? [] : [ruffOption(v)];
        }),
      ];
      for (const [i, o] of step.options.entries())
        if (i !== step.answer) expect(named).toContain(o);
      expect(new Set(step.options).size).toBe(step.options.length);
      expect(step.options.length).toBeGreaterThanOrEqual(3);
      expect(step.options.length).toBeLessThanOrEqual(5);
    },
  );
});

function optionWithout(
  {
    scene,
    asked,
    tells,
  }: Pick<(typeof QUIZZES)[number]["data"], "scene" | "asked" | "tells">,
  concept: RuffConcept,
) {
  return ruffOption(ruffValue(scene, asked, without(concept, tells)));
}

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(EACH)(
    "%s: 그 개념만 모르는 셈은 틀린 보기를, 다른 개념 하나만 모르는 셈은 정답을 고른다",
    (_n, { step, data }) => {
      const right = step.options[step.answer];
      for (const c of RUFF_CONCEPTS)
        expect(step.options).toContain(optionWithout(data, c));
      expect(
        RUFF_CONCEPTS.filter((c) => optionWithout(data, c) !== right),
      ).toEqual([data.concept]);
    },
  );

  it.each(EACH.filter(([, q]) => q.data.tells?.length))(
    "%s: 물음이 알려 준 것만 따라 해서는 정답이 나오지 않는다",
    (_n, { step, data: { scene, asked, tells } }) => {
      expect(ruffOption(ruffValue(scene, asked, new Set(tells)))).not.toBe(
        step.options[step.answer],
      );
    },
  );

  it("개념을 모두 묻고, 적어 둔 문제가 모두 단원에 있다", () => {
    expect(new Set(QUIZZES.map((q) => q.data.concept))).toEqual(
      new Set(RUFF_CONCEPTS),
    );
    expect(QUIZZES).toHaveLength(Object.values(RUFF_PROBLEMS).flat().length);
  });

  it("설명에 쓴 판을 문제로 다시 내지 않는다", () => {
    const shown = Object.values(RUFF_EXAMPLES).map((g) => JSON.stringify(g));
    for (const { data } of QUIZZES)
      expect(shown).not.toContain(JSON.stringify(data.game));
  });

  it("가장 좋은 카드를 묻는 문제는 「늘 점수 카드」·「늘 아끼기」·「이길 수 있으면 이기기」 어느 하나로 모두 맞지 않는다", () => {
    const best = QUIZZES.filter((q) => q.data.asked.kind === "best");
    expect(best.length).toBeGreaterThanOrEqual(3);
    for (const w of RUFF_WRONG) {
      const hits = best.filter(({ step, data }) => {
        const v = w.value(data.scene, data.asked);
        return v !== null && ruffOption(v) === step.options[step.answer];
      }).length;
      expect(hits, w.name).toBeLessThan(best.length * (2 / 3));
    }
  });
});

describe("지름길: 보기 겉모습만 보는 풀이", () => {
  // 화면(LessonPlayer)과 같은 셈으로 정한 보기 차례
  const orders = lessonQuizOrders(LESSONS).get("ruff-duck") ?? [];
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

  it("어느 편인지 묻는 문제는 세 답이 고르게 섞이고, 한 답을 고르면 절반을 넘게 맞히지 못한다", () => {
    const sides = problems.filter((p) =>
      p.options.includes("아직 알 수 없어요"),
    );
    const count = new Map<string, number>();
    for (const p of sides) {
      const right = p.options[p.answer] as string;
      count.set(right, (count.get(right) ?? 0) + 1);
    }
    expect(count.size).toBe(3);
    for (const n of count.values()) {
      expect(n).toBeGreaterThanOrEqual(2);
      expect(n).toBeLessThanOrEqual(sides.length / 2);
    }
  });

  /** 물음 앞 도움 문장. 물음 문장(「내가 …」, 「이 턴에 …」)은 뺀다 */
  const asides = (question: string) => question.split(/(?<=\.) /).slice(0, -1);
  const inGroups = (...groups: (keyof typeof RUFF_PROBLEMS)[]) =>
    QUIZZES.filter((q) =>
      groups.some((g) => RUFF_PROBLEMS[g].some((p) => p.game === q.data.game)),
    );
  const rightOf = (q: (typeof QUIZZES)[number]) =>
    q.step.options[q.step.answer] as string;
  const isSide = (q: (typeof QUIZZES)[number]) => q.data.asked.kind === "side";

  it("도움 문장이 있는지만 보고는 어느 편인지 맞히지 못한다", () => {
    const groups = {
      모두: QUIZZES.filter(isSide),
      "편을 아는지": inGroups("hidden"),
      "뒤에 남은 사람": inGroups("behind", "ten").filter(isSide),
    };
    for (const [name, group] of Object.entries(groups)) {
      const sentences = new Set(group.flatMap((q) => asides(q.step.question)));
      expect(sentences.size, name).toBeGreaterThan(0);
      for (const sentence of sentences) {
        const halves = [true, false].map((shown) =>
          group
            .filter((q) => asides(q.step.question).includes(sentence) === shown)
            .map(rightOf),
        );
        let hits = 0;
        for (const answers of halves) {
          if (answers.length === 0) continue;
          // 「있으면 우리 편」처럼 있고 없음이 답 하나를 가리키지 않는다
          expect(new Set(answers).size, `${name}: ${sentence}`).toBeGreaterThan(
            1,
          );
          hits += Math.max(
            ...answers.map((a) => answers.filter((b) => b === a).length),
          );
        }
        // 있을 때와 없을 때 가장 잦은 답을 고르는 풀이
        expect(hits, `${name}: ${sentence}`).toBeLessThanOrEqual(
          group.length * (2 / 3),
        );
      }
    }
  });

  it("편을 아는지 묻는 문제와 가장 좋은 카드를 묻는 문제는 묶음 안에서 도움 문장이 모두 같다", () => {
    const same = [
      inGroups("hidden"),
      QUIZZES.filter((q) => q.data.asked.kind === "best"),
    ];
    for (const group of same)
      expect(
        new Set(group.map((q) => asides(q.step.question).join(" "))).size,
      ).toBe(1);
  });

  it("바로 앞 설명의 답을 그대로 베껴서는 맞지 않는다", () => {
    // 무늬가 달라도 끗수가 같으면 베낀 것으로 본다(「J로 치면 된다」)
    const plain = (answer: string) => answer.replace(/[♠◆♥♣]/g, "");
    const steps = LESSON?.steps ?? [];
    const shown = Object.entries(RUFF_SHOWN).map(([key, asked]) => {
      const scene = sceneOf(RUFF_EXAMPLES[key as keyof typeof RUFF_SHOWN]);
      return {
        record: JSON.stringify(scene.record),
        kind: asked.kind,
        answer: plain(ruffOption(ruffValue(scene, asked))),
      };
    });
    const pairs = QUIZZES.flatMap((q) => {
      const before = steps[steps.indexOf(q.step) - 1];
      if (before?.kind !== "explain") return [];
      const record = JSON.stringify(before.record);
      return shown
        .filter((s) => s.record === record && s.kind === q.data.asked.kind)
        .map((s) => ({ name: q.name, copied: s.answer === plain(rightOf(q)) }));
    });
    expect(pairs).toHaveLength(6);
    expect(pairs.filter((p) => p.copied)).toEqual([]);
  });

  it("프렌드가 드러나기 전과 뒤에 사람이 남은 문제는 묶음마다 답이 섞여 있다", () => {
    for (const group of ["hidden", "behind"] as const) {
      const answers = QUIZZES.filter((q) =>
        RUFF_PROBLEMS[group].some((p) => p.game === q.data.game),
      ).map((q) => q.step.options[q.step.answer]);
      expect(new Set(answers), group).toEqual(
        new Set(["우리 편", "상대편", "아직 알 수 없어요"]),
      );
    }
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
});
