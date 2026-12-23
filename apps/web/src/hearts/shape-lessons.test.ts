// 하트 초급 5 「낮은 카드와 긴 무늬·빈 무늬」(shape-lessons.ts). 정답과 풀이 수순은 단원이 적어 둔 것을 믿지 않고, 나머지 셋이 힘을
// 합쳐 내 점수를 늘린다고 보고 끝까지 읽은 값(`HeartsEndReader`, packages/hearts-ai의 endgame.test.ts가 엔진으로 확인)으로 다시
// 구한다. 판은 받은 13장부터 낸 카드까지 엔진으로 다시 두어, 실제로 나올 수 있는 판인지 본다.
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
  heartsDeck,
  isPenaltyCard,
  type MatchState,
  pendingSeats,
  pointsOf,
  QUEEN_OF_SPADES,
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
import { repeatedAnswers } from "@/tutorial/neighbor-answers-suite";
import {
  answerSpreadFaults,
  guessMissesEnough,
  optionShortcutFaults,
} from "@/tutorial/option-shortcuts";

import { playedOut, startOf } from "./endgame-lessons";
import {
  ENDGAME_EXAMPLES,
  ENDGAME_PROBLEMS,
  type EndScene,
} from "./endgame-scenes";
import { cardsOf, ME } from "./hearts-record";
import { ruleLeads } from "./lead-ideas-suite";
import { LEAD_EXAMPLES, LEAD_PROBLEMS } from "./lead-scenes";
import {
  isLow,
  ruleShapes,
  SHAPE_IDEAS,
  SHAPE_THUMBS,
  SHAPE_WRONGS,
} from "./shape-ideas-suite";
import { SHAPE_STEP_DATA } from "./shape-lessons";
import { SHAPE_EXAMPLES, SHAPE_PROBLEMS } from "./shape-scenes";
import { HEARTS_LESSONS } from "./tutorial";
import { SEAT_NAMES } from "./tutorial-tricks";

const LESSON = HEARTS_LESSONS.find((l) => l.id === "hearts-shape");
const STEPS = LESSON?.steps ?? [];

const QUIZZES = STEPS.flatMap((s, i) => {
  if (s.kind !== "quiz") return [];
  const data = SHAPE_STEP_DATA.get(s);
  if (!data) throw new Error(`판이 없는 퀴즈: ${i + 1}쪽`);
  const state = heartsEndOf(startOf(data.game));
  return [
    { step: s, data, state, name: `${i + 1}쪽 ${data.concept} ${data.answer}` },
  ];
});
type Quiz = (typeof QUIZZES)[number];
const EACH = QUIZZES.map((q) => [q.name, q] as const);
/** 설명 뒤에 이어 푸는 묶음 */
const GROUPS = Object.entries(SHAPE_PROBLEMS).map(
  ([name, problems]) =>
    [name, QUIZZES.filter((q) => problems.includes(q.data))] as const,
);
const SCENES: [string, EndScene][] = [
  ...QUIZZES.map((q) => [q.name, q.data] as [string, EndScene]),
  ...Object.entries(SHAPE_EXAMPLES).map(
    ([k, g]) => [`설명 ${k}`, g] as [string, EndScene],
  ),
];
/** 적게 먹는 수순을 끝까지 둔 다른 단원의 판. 문 슛 막기는 하트를 일부러 남기는 단원이라 뺀다 */
const OTHER_SCENES: [string, EndScene][] = [
  ...Object.entries<EndScene>(ENDGAME_EXAMPLES),
  ...Object.entries<EndScene>(LEAD_EXAMPLES),
  ...[
    ...Object.entries<readonly EndScene[]>(ENDGAME_PROBLEMS),
    ...Object.entries<readonly EndScene[]>(LEAD_PROBLEMS),
  ].flatMap(([group, list]) =>
    list.map((g, i) => [`${group} ${i + 1}`, g] as [string, EndScene]),
  ),
].map(([name, g], i) => [`다른 단원 판 ${i + 1}(${name})`, g]);
const eaten = (state: HeartsEnd) =>
  state.taken.map((cards) => pointsOf(cards, state.rules));
/** 그 카드를 냈을 때 풀이 끝에 붙어야 하는 점수 문장 */
const pointsLine = (state: HeartsEnd, card: string) => {
  const before = eaten(state)[ME] as number;
  const total = new HeartsEndReader(ME).value(
    playHeartsEnd(state, card as Card),
  );
  return total > before
    ? `나는 ${total - before}점을 더 먹어서 모두 ${total}점이에요.`
    : `나는 더 먹지 않아서 그대로 ${total}점이에요.`;
};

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
      for (const [i, card] of Object.keys(data.lines).entries())
        expect(quiz.outcomes?.[i]?.text, card).toBe(
          [data.why[card], pointsLine(state, card), data.ducked?.[card]]
            .filter(Boolean)
            .join(" "),
        );
      expect(quiz.explain).toBe(quiz.outcomes?.[quiz.answer]?.text);
      const turns = heartsTurnsLeft(state) === 3 ? "세" : "네";
      const lead = state.trick.plays.length === 0 ? " 내가 선이에요." : "";
      expect(quiz.question).toContain(
        `${turns} 턴이 남았고, 나는 ${eaten(state)[ME]}점을 먹었어요.${lead} 다른`,
      );
    }
  });
});

describe("실제로 나올 수 있는 판", () => {
  it.each(SCENES)(
    "%s: 52장을 나눠 처음부터 두면 내 차례가 되고, 두 사람 이상이 점수 카드를 먹었다",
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
      const start = heartsEndOf(startOf(game));
      expect(start).toMatchObject(played);
      expect(state.round.turn).toBe(ME);
      expect([3, 4]).toContain(heartsTurnsLeft(start));
      expect(
        start.taken.filter((t) => t.some(isPenaltyCard)).length,
      ).toBeGreaterThanOrEqual(2);
    },
  );
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(SCENES)(
    "%s: 뒤 턴을 읽지 않고 단원의 규칙만 써도 답이 하나로 정해진다",
    (_n, scene) => {
      const state = heartsEndOf(startOf(scene.game));
      expect(ruleShapes(state)).toEqual([scene.answer]);
      // 앞 단원 「선을 잡을 때」의 규칙과도 어긋나지 않는다
      if (state.trick.plays.length === 0)
        expect(ruleLeads(state)).toContain(scene.answer);
    },
  );

  it.each(SCENES)(
    "%s: 정답 풀이는 뒤 턴에 버릴 때도 단원의 규칙이 고르는 카드를 버린다",
    (_n, scene) => {
      let now = heartsEndOf(startOf(scene.game));
      const line = scene.lines[scene.answer] as string;
      for (const card of cardsOf(line.replaceAll(" / ", " "))) {
        const led = now.trick.plays[0]?.card;
        if (now.turn === ME && led && suitOf(led) !== suitOf(card))
          expect(ruleShapes(now)).toContain(card);
        now = playHeartsEnd(now, card);
      }
    },
  );

  // 앞뒤 단원의 풀이가 거꾸로 버리면 여기서 배운 것과 어긋나 읽히니 함께 본다
  it.each([...SCENES, ...OTHER_SCENES])(
    "%s: 정답 풀이는 처음에 높았던 카드를 모두 버린 뒤에 낮은 카드를 버린다",
    (_n, scene) => {
      const start = heartsEndOf(startOf(scene.game));
      let now = start;
      const line = scene.lines[scene.answer] as string;
      for (const card of cardsOf(line.replaceAll(" / ", " "))) {
        const led = now.trick.plays[0]?.card;
        if (now.turn === ME && led && suitOf(led) !== suitOf(card))
          if (isLow(start, card))
            expect(
              (now.hands[ME] ?? []).filter((c) => !isLow(start, c)),
              `${card}를 버릴 때 남은 높은 카드`,
            ).toEqual([]);
        now = playHeartsEnd(now, card);
      }
    },
  );

  it("낮은 카드만 쥐고 버릴 때는 무엇을 버려도 더 먹지 않는다", () => {
    const reader = new HeartsEndReader(ME);
    let checked = 0;
    for (const [name, scene] of SCENES)
      for (const line of Object.values(scene.lines)) {
        let now = heartsEndOf(startOf(scene.game));
        for (const card of cardsOf(line.replaceAll(" / ", " "))) {
          const mine = now.hands[ME] ?? [];
          const led = now.trick.plays[0]?.card;
          if (
            now.turn === ME &&
            led &&
            mine.length > 1 &&
            mine.every((c) => suitOf(c) !== suitOf(led) && isLow(now, c))
          ) {
            checked += 1;
            expect(ruleShapes(now).sort(), name).toEqual([...mine].sort());
            for (const c of mine)
              expect(reader.value(playHeartsEnd(now, c)), name).toBe(
                eaten(now)[ME],
              );
          }
          now = playHeartsEnd(now, card);
        }
      }
    expect(checked).toBeGreaterThan(5);
  });

  it.each(EACH)(
    "%s: 그 개념만 모르면 정답 하나를 고르지 못하고, 다른 개념 하나만 모르면 정답만 고른다",
    (_n, { data, state }) => {
      const solvedWithout = SHAPE_IDEAS.filter(
        (c) => `${ruleShapes(state, c)}` === data.answer,
      );
      expect(solvedWithout).toEqual(
        SHAPE_IDEAS.filter((c) => c !== data.concept),
      );
    },
  );

  it.each(SCENES)(
    "%s: 뒤 단원이나 다른 규칙이 있어야 풀리는 카드가 내 손에 없다",
    (_n, scene) => {
      const { hands, taken } = heartsEndOf(startOf(scene.game));
      const [mine = [], ...others] = hands;
      const suits = others.flat().map(suitOf);
      // 나만 가진 무늬는 「판 끝 읽기」가 가르친다
      for (const card of mine) expect(suits, card).toContain(suitOf(card));
      expect(mine).not.toContain(QUEEN_OF_SPADES);
      if (!taken.flat().includes(QUEEN_OF_SPADES))
        expect(mine.filter((c) => c === "SA" || c === "SK")).toEqual([]);
    },
  );

  it.each(EACH)("%s: 틀린 보기마다 이름 붙은 틀린 생각이 있다", (_n, q) => {
    const named = new Set(
      Object.values(SHAPE_WRONGS).flatMap((idea) => idea(q.state)),
    );
    for (const card of Object.keys(q.data.lines))
      if (card !== q.data.answer) expect(named).toContain(card);
  });

  it("개념을 모두 묻고, 묶음마다 세 문제가 넘는다", () => {
    expect(QUIZZES).toHaveLength(Object.values(SHAPE_PROBLEMS).flat().length);
    expect(new Set(QUIZZES.map((q) => q.data.concept))).toEqual(
      new Set(SHAPE_IDEAS),
    );
    for (const [name, group] of GROUPS)
      expect(group.length, name).toBeGreaterThan(3);
  });
});

/** 요령이 맞히는 문제 수(기대값). 고를 것이 없으면 낼 수 있는 카드 가운데 아무거나 낸다 */
const hitsOf = (quizzes: Quiz[], pick: (state: HeartsEnd) => Card[]) =>
  quizzes.reduce((sum, q) => {
    const picked = pick(q.state);
    const from = picked.length ? picked : Object.keys(q.data.lines);
    return sum + (from.includes(q.data.answer) ? 1 / from.length : 0);
  }, 0);

describe("지름길", () => {
  it.each([["단원 전체", QUIZZES] as const, ...GROUPS])(
    "「%s」: 어느 한 줄 요령으로도 3분의 2를 맞히지 못한다",
    (_n, group) => {
      const passing = Object.entries(SHAPE_THUMBS).flatMap(([name, rule]) => {
        const hits = hitsOf([...group], rule);
        return guessMissesEnough(hits, group.length)
          ? []
          : [`${name}: ${hits}/${group.length}`];
      });
      expect(passing).toEqual([]);
    },
  );

  const orders = lessonQuizOrders(HEARTS_LESSONS).get("hearts-shape") ?? [];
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
    const { low, exit, heart, empty, lead, long, mixed } = SHAPE_EXAMPLES;
    const before: Record<keyof typeof SHAPE_PROBLEMS, EndScene[]> = {
      low: [low],
      heart: [exit, heart],
      empty: [empty, lead],
      mixed: [long, mixed],
    };
    const suits = ({ lines, answer }: EndScene) =>
      `${Object.keys(lines)
        .map((c) => c[0])
        .sort()
        .join("")} → ${answer[0]}`;
    for (const [part, examples] of Object.entries(before)) {
      const [first] = SHAPE_PROBLEMS[part as keyof typeof before];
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

/* ---------- 풀이 글 ---------- */

/** 풀이 하나: 글과 그 수순의 턴 */
const reasonOf = (name: string, scene: EndScene, card: string, text = "") => {
  const state = heartsEndOf(startOf(scene.game));
  const { round } = playedOut(scene.game, scene.lines[card] as string);
  return {
    name: `${name}의 ${card}`,
    card: card as Card,
    text,
    turns: round.tricks.slice(state.trickIndex),
    state,
    /** 고른 카드를 내고 남은 내 손 */
    left: (state.hands[ME] ?? []).filter((c) => c !== card),
    line: cardsOf((scene.lines[card] as string).replaceAll(" / ", " ")),
  };
};
type Reason = ReturnType<typeof reasonOf>;
type Turn = Reason["turns"][number];

/** 설명 쪽마다: 판과, 문단 차례로 내 보는 카드 */
const EXPLAINED: Record<string, [keyof typeof SHAPE_EXAMPLES, string[]]> = {
  "낮은 카드는 남겨요": ["low", ["D9", "C3"]],
  "마지막까지 남길 낮은 카드": ["exit", ["H3", "CK"]],
  "낮은 하트도 남겨요": ["heart", ["D9", "H5"]],
  "빈 무늬는 버릴 기회": ["empty", ["D8", "H9"]],
  "선일 때 무늬 비우기": ["lead", ["D3", "C4"]],
  "긴 무늬의 위험": ["long", ["D2", "CK"]],
  "긴 무늬에 낮은 카드만 남기기": ["mixed", ["C8", "SJ"]],
};
const bodyOf = (title: string) =>
  STEPS.flatMap((s) =>
    s.kind === "explain" && s.title === title ? s.body : [],
  );
/** 설명 쪽에서 「모두 몇 점이에요」로 끝나는 문단 */
const toldOn = (title: string) =>
  bodyOf(title).filter((p) => /점이에요\.$/.test(p));
const EXPLAINED_REASONS = Object.entries(EXPLAINED).flatMap(
  ([title, [key, cards]]) =>
    cards.map((card, i) =>
      reasonOf(
        `설명 「${title}」`,
        SHAPE_EXAMPLES[key],
        card,
        toldOn(title)[i],
      ),
    ),
);
const REASONS: Reason[] = [
  ...QUIZZES.flatMap((q) =>
    Object.entries(q.data.why).map(([card, text]) =>
      reasonOf(
        q.name,
        q.data,
        card,
        [text, q.data.ducked?.[card]].filter(Boolean).join(" "),
      ),
    ),
  ),
  // 끝 문장(더 먹은 점수와 모두 몇 점)은 「설명」 시험이 끝까지 읽은 값과 견준다
  ...EXPLAINED_REASONS.map((r) => ({
    ...r,
    text: r.text.replace(/ 나는 [^.]*점이에요\.(?=$| 그 턴을)/, ""),
  })),
  reasonOf(
    "설명 첫 쪽",
    SHAPE_EXAMPLES.low,
    "D9",
    bodyOf("무엇을 버리고 무엇을 남길까").find((p) => p.startsWith("이 판")),
  ),
];

const SUIT_OF: Record<string, string> = {
  "♠": "S",
  "◆": "D",
  "♥": "H",
  "♣": "C",
  하트: "H",
};
const C = "[♠◆♥♣](?:10|[2-9JQKA])";
const N = "(?:민준|서연|지호)";
const SUIT = "(?:♠|◆|♣|하트)";
const RO = "(?:으로|로)";

/** 맞은 글에서 뽑은 것: 카드 차례대로, 사람(자리), 무늬 이름 */
interface Said {
  text: string;
  cards: Card[];
  seat: number;
  suit: string;
}
const saidIn = (text: string): Said => ({
  text,
  cards: [...text.matchAll(new RegExp(C, "g"))].map(
    ([c]) => `${SUIT_OF[c[0] as string]}${c.slice(1)}` as Card,
  ),
  seat: SEAT_NAMES.indexOf(text.match(new RegExp(N))?.[0] ?? ""),
  suit: SUIT_OF[text.match(/(♠|◆|♣)(?!\d|[JQKA])|하트/)?.[0] ?? ""] ?? "",
});

const cardBy = (turn: Turn | undefined, seat: number) =>
  turn?.plays.find((p) => p.seat === seat)?.card;
/** 그 자리가 그 턴에 선 무늬가 아닌 그 카드를 냈나(버렸나) */
const dropped = (turn: Turn | undefined, seat: number, card?: Card) =>
  turn !== undefined &&
  cardBy(turn, seat) === card &&
  suitOf(card as Card) !== suitOf(turn.plays[0]?.card as Card);
const inSuit = (cards: readonly Card[], suit: string) =>
  cards.filter((c) => suitOf(c) === suit);
const same = (a: readonly Card[], b: readonly Card[]) =>
  [...a].sort().join() === [...b].sort().join();
const firstMine = ({ turns }: Reason) => turns.find((t) => t.winner === ME);
const theirsOf = ({ state }: Reason) => state.hands.slice(1).flat();

/** 풀이에 쓰는 말마다: 그 말이 판에서 참인지. 글의 카드는 모두 이 가운데 하나에 들어야 한다 */
const CLAIMS: Record<string, [RegExp, (s: Said, r: Reason) => boolean]> = {
  "남의 카드보다 높다·낮다": [
    new RegExp(`${C}[은는도] ${N}의 ${C}보다[^.]*?(높은|낮은) 카드`, "g"),
    ({ text, cards: [a, b], seat }, r) => {
      const low = text.endsWith("낮은 카드");
      return (
        r.state.hands[ME]?.includes(a as Card) === true &&
        r.state.hands[seat]?.includes(b as Card) === true &&
        suitOf(a as Card) === suitOf(b as Card) &&
        rankPower(a as Card) < rankPower(b as Card) === low &&
        isLow(r.state, a as Card) === low
      );
    },
  ],
  "남의 카드 두 장보다 높다": [
    new RegExp(`${C}[은는] ${N}의 ${C}[와과] ${C}보다 높은 카드`, "g"),
    ({ cards: [a, ...under], seat }, r) =>
      r.state.hands[ME]?.includes(a as Card) === true &&
      // 말한 두 장이 그 아래에 있는 남의 카드 전부다
      same(
        under,
        inSuit(theirsOf(r), suitOf(a as Card) as string).filter(
          (c) => rankPower(c) < rankPower(a as Card),
        ),
      ) &&
      under.every((c) => r.state.hands[seat]?.includes(c)),
  ],
  "하트 두 장이 모두 낮다": [
    new RegExp(`하트 두 장은 모두 ${N}의 ${C}보다 낮`, "g"),
    ({ cards: [b], seat }, r) => {
      const mine = inSuit(r.state.hands[ME] ?? [], "H");
      return (
        mine.length === 2 &&
        r.state.hands[seat]?.includes(b as Card) === true &&
        suitOf(b as Card) === "H" &&
        mine.every(
          (c) => isLow(r.state, c) && rankPower(c) < rankPower(b as Card),
        )
      );
    },
  ],
  "남은 것 가운데 가장 높다": [
    new RegExp(`${C}[은는] 남은 ${SUIT} 가운데 가장 높은 카드`, "g"),
    ({ cards: [a], suit }, r) =>
      suitOf(a as Card) === suit &&
      r.state.hands[ME]?.includes(a as Card) === true &&
      inSuit(theirsOf(r), suit).every(
        (c) => rankPower(c) < rankPower(a as Card),
      ),
  ],
  "남은 것보다 모두 낮다": [
    new RegExp(`${C}[은는] 남은 ${SUIT}보다 모두 낮은 카드`, "g"),
    ({ cards: [a], suit }, r) =>
      suitOf(a as Card) === suit &&
      r.state.hands[ME]?.includes(a as Card) === true &&
      isLow(r.state, a as Card),
  ],
  "이어서 견준 내 카드가 낮다": [
    new RegExp(`, 내 ${C}[은는] ${N}의 ${C}보다 낮은 카드`, "g"),
    ({ cards: [a, b], seat }, r) =>
      r.state.hands[ME]?.includes(a as Card) === true &&
      r.state.hands[seat]?.includes(b as Card) === true &&
      suitOf(a as Card) === suitOf(b as Card) &&
      rankPower(a as Card) < rankPower(b as Card) &&
      isLow(r.state, a as Card),
  ],
  "두 장이 모두 높다·낮다": [
    new RegExp(
      `${C}[와과] ${C}[은는] 모두 (?:남이 먹을 )?(높은|낮은) 카드`,
      "g",
    ),
    ({ text, cards }, r) =>
      new Set(cards).size === 2 &&
      cards.every(
        (c) =>
          r.state.hands[ME]?.includes(c) === true &&
          isLow(r.state, c) === text.endsWith("낮은 카드"),
      ),
  ],
  "세 장이 모두 높다": [
    /세 장은 모두 높은 카드/g,
    (_, r) =>
      r.state.hands[ME]?.length === 3 &&
      r.state.hands[ME].every((c) => !isLow(r.state, c)),
  ],
  "높은 ○·낮은 ○": [
    new RegExp(`(높은|낮은) ${C}`, "g"),
    ({ text, cards: [a] }, r) =>
      r.state.hands[ME]?.includes(a as Card) === true &&
      isLow(r.state, a as Card) === text.startsWith("낮은"),
  ],
  "○도 높은 카드지만": [
    new RegExp(`^${C}도 높은 카드지만`, "g"),
    ({ cards: [a] }, r) => a === r.card && !isLow(r.state, a),
  ],
  "낮은 두 장만 남는다": [
    new RegExp(`낮은 ${C}[와과] ${C}만 남아`, "g"),
    ({ cards }, r) =>
      same(cards, r.left) && r.left.every((c) => isLow(r.state, c)),
  ],
  "무늬에 낮은 한 장만 남는다": [
    new RegExp(`${SUIT}에는 낮은 ${C}만 남아`, "g"),
    ({ cards, suit }, r) => same(cards, inSuit(r.left, suit)),
  ],
  "○가 남는다": [
    new RegExp(`${C}[이가] 남(?:아|고)`, "g"),
    ({ cards: [a] }, r) => r.left.includes(a as Card),
  ],
  "높은·낮은 카드만 남는다": [
    /(높은|낮은) 카드만 남아/g,
    ({ text }, r) =>
      r.left.every((c) => isLow(r.state, c) === text.startsWith("낮은")),
  ],
  "무늬 두 장이 남는다": [
    new RegExp(`${SUIT} 두 장이 남아요`, "g"),
    ({ suit }, r) => r.left.length === 2 && inSuit(r.left, suit).length === 2,
  ],
  "그 무늬는 한 장뿐이다": [
    new RegExp(`${SUIT}[은는] ${C} 한 장뿐`, "g"),
    ({ cards, suit }, r) => same(cards, inSuit(r.state.hands[ME] ?? [], suit)),
  ],
  "무늬에 높은 두 장만 있다": [
    new RegExp(`${SUIT}에는 높은 ${C}[와과] 높은 ${C}만 있어요`, "g"),
    ({ cards, suit }, r) => same(cards, inSuit(r.state.hands[ME] ?? [], suit)),
  ],
  "빈 무늬가 된다": [
    new RegExp(`${SUIT}[이가은는] 빈 무늬가 (?:돼|되지만)`, "g"),
    ({ suit }, r) =>
      suitOf(r.card) === suit && inSuit(r.left, suit).length === 0,
  ],
  "빈 무늬가 되지 않는다": [
    /빈 무늬가 되지 않아요/g,
    (_, r) => inSuit(r.left, suitOf(r.card) as string).length > 0,
  ],
  "그 카드를 버린다": [
    new RegExp(`${C}[을를] (?:버리면|버려도)`, "g"),
    ({ cards: [a] }, r) => a === r.card && r.state.trick.plays.length > 0,
  ],
  "그 카드로 시작한다": [
    new RegExp(`${C}${RO} 시작(?:하면|해도)`, "g"),
    ({ cards: [a] }, r) => a === r.card && r.state.trick.plays.length === 0,
  ],
  "시작하면 남이 먹는다": [
    new RegExp(`시작(?:하면|해도) ${N}[이가] (?:${C}${RO} )?먹`, "g"),
    ({ cards: [b], seat }, { turns: [now] }) =>
      now?.winner === seat && (b === undefined || cardBy(now, seat) === b),
  ],
  "시작하면 내가 먹는다": [
    new RegExp(`시작하면 (?:${N}[이가] ${C}${RO} 피해서 )?내가 먹`, "g"),
    ({ cards: [b], seat }, { turns: [now] }) =>
      now?.winner === ME && (b === undefined || cardBy(now, seat) === b),
  ],
  "남이 시작한 턴을 먹는다·피한다": [
    new RegExp(
      `${N}[이가] ${C}${RO} 시작한 (?:마지막 )?턴[을은도만] ${C}${RO} (?:먹|피)`,
      "g",
    ),
    ({ text, cards: [a, b], seat }, { turns }) => {
      const turn = turns
        .slice(1)
        .find((t) => t.plays[0]?.seat === seat && t.plays[0].card === a);
      return (
        turn !== undefined &&
        cardBy(turn, ME) === b &&
        (turn.winner === ME) === text.endsWith("먹") &&
        // 피한다는 것은 그 무늬를 따라 내서 먹지 않는 것이다
        (text.endsWith("먹") || suitOf(a as Card) === suitOf(b as Card)) &&
        (!text.includes("마지막") || turn === turns.at(-1)) &&
        (!text.includes("턴만") ||
          turns.filter((t) => t.winner === ME).length === 1)
      );
    },
  ],
  "남이 시작한 턴에 버린다": [
    new RegExp(`${N}[이가] ${C}${RO} 시작한 턴에 ${C}[을를] 버리`, "g"),
    ({ cards: [a, b], seat }, { turns }) =>
      turns.some(
        (t) =>
          t.plays[0]?.seat === seat &&
          t.plays[0].card === a &&
          dropped(t, ME, b),
      ),
  ],
  "마지막 턴도 피한다": [
    new RegExp(`마지막 턴도 ${C}${RO} 피해요`, "g"),
    ({ cards: [a] }, { turns }) => {
      const last = turns.at(-1);
      return (
        last?.winner !== ME &&
        cardBy(last, ME) === a &&
        !dropped(last, ME, a) &&
        last?.plays[0]?.seat !== ME
      );
    },
  ],
  "피했다면 더 많이 먹는다": [
    new RegExp(`그 턴을 ${C}${RO} 피했다면 모두 \\d+점이에요`, "g"),
    ({ text, cards: [a] }, r) => {
      const reader = new HeartsEndReader(ME);
      const mine = cardBy(firstMine(r), ME) as Card;
      let now = r.state;
      for (const card of r.line.slice(0, r.line.indexOf(mine)))
        now = playHeartsEnd(now, card);
      const ducked = reader.value(playHeartsEnd(now, a as Card));
      return (
        text.includes(` ${ducked}점`) &&
        ducked > reader.value(playHeartsEnd(now, mine))
      );
    },
  ],
  "낮은 카드는 하나뿐이다": [
    new RegExp(`낮은 카드는 ${C}뿐`, "g"),
    ({ cards }, r) =>
      same(
        cards,
        (r.state.hands[ME] ?? []).filter((c) => isLow(r.state, c)),
      ),
  ],
  "그다음 턴에 버린다": [
    new RegExp(`그다음 턴에 ${C}[을를] 버려요`, "g"),
    ({ cards: [a] }, { turns }) => dropped(turns[2], ME, a),
  ],
  "그다음 턴도 먹는다": [
    new RegExp(`그다음 턴도 ${C}${RO} 먹`, "g"),
    ({ cards: [a] }, { turns }) =>
      turns[2]?.winner === ME && cardBy(turns[2], ME) === a,
  ],
  "마지막 턴을 먹는다": [
    new RegExp(`마지막 턴(?:[도만] ${C}${RO}|의 ${C}까지) 먹`, "g"),
    ({ text, cards: [a] }, { turns }) =>
      turns.at(-1)?.winner === ME &&
      cardBy(turns.at(-1), ME) === a &&
      (!text.includes("턴만") ||
        turns.filter((t) => t.winner === ME).length === 1),
  ],
  "뒤 턴에 차례로 낸다": [
    new RegExp(
      `(?:그 )?뒤 [두세] 턴에 ${C}(?:[와과] ${C})+[을를] (?:차례로 )?(?:버려요|버리고|내요)`,
      "g",
    ),
    ({ text, cards }, { turns }) => {
      const from = text.startsWith("그 뒤") ? turns.length - cards.length : 1;
      return (
        cards.length === (text.includes("세 턴") ? 3 : 2) &&
        cards.every((c, i) => {
          const turn = turns[from + i];
          return (
            turn?.winner !== ME &&
            (text.endsWith("내요")
              ? cardBy(turn, ME) === c
              : dropped(turn, ME, c))
          );
        })
      );
    },
  ],
  "남이 그 무늬로 시작하는 뒤 두 턴": [
    new RegExp(`${N}[이가] ${SUIT}${RO} 시작하는 뒤 두 턴`, "g"),
    ({ seat, suit }, { turns }) =>
      turns.length === 3 &&
      turns
        .slice(1)
        .every(
          (t) => t.plays[0]?.seat === seat && suitOf(t.plays[0].card) === suit,
        ),
  ],
  "뒤 두 턴도 내가 먹는다": [
    /뒤 두 턴도 내가 시작해서 모두 먹어요/g,
    (_, { turns }) =>
      turns.slice(-2).every((t) => t.winner === ME && t.plays[0]?.seat === ME),
  ],
  "마지막 턴에는 버린다": [
    new RegExp(`마지막 턴에는 ${C}[을를] 버려`, "g"),
    ({ cards: [a] }, { turns }) => dropped(turns.at(-1), ME, a),
  ],
  "남이 내가 먹은 턴에 버린다": [
    new RegExp(`${N}[이가] (?:거기에|그 턴에) ${C}[을를] 버려`, "g"),
    ({ cards: [a], seat }, r) => dropped(firstMine(r), seat, a),
  ],
  "남이 이번 턴에 버린다": [
    new RegExp(`지금 턴에 ${N}도 ${C}[을를] 버려`, "g"),
    ({ cards: [a], seat }, { turns }) => dropped(turns[0], seat, a),
  ],
  "그때까지 그 무늬를 모두 버린다": [
    new RegExp(`그때까지 ${N}[이가] ${SUIT}[을를] 모두 버려서`, "g"),
    ({ seat, suit }, { state, turns }) => {
      const had = inSuit(state.hands[seat] ?? [], suit);
      return (
        had.length > 0 &&
        had.every((c) => turns.slice(0, -1).some((t) => dropped(t, seat, c)))
      );
    },
  ],
  "마지막 턴에 ♠Q가 버려진다": [
    /마지막 턴[^.]*먹고 거기에 ♠Q가 버려져요/g,
    (_, { turns }) =>
      turns.at(-1)?.winner === ME &&
      turns.at(-1)?.plays.some((p) => p.card === QUEEN_OF_SPADES) === true,
  ],
  "♠Q를 먹는 사람": [
    new RegExp(`♠Q는 (?:${N}[이가]|내가) 먹어요`, "g"),
    ({ text, seat }, { turns }) =>
      turns.find((t) => t.plays.some((p) => p.card === QUEEN_OF_SPADES))
        ?.winner === (text.includes("내가") ? ME : seat),
  ],
};

describe("풀이 글이 판과 맞다", () => {
  /** 말마다 몇 번 견줬는지. 한 번도 맞지 않는 말은 시험이 비어 있다는 뜻이다 */
  const seen = new Map<string, number>();
  const wrong: string[] = [];
  const unread: string[] = [];
  for (const r of REASONS) {
    const covered = new Set<number>();
    for (const [claim, [pattern, holds]] of Object.entries(CLAIMS))
      for (const match of r.text.matchAll(pattern)) {
        seen.set(claim, (seen.get(claim) ?? 0) + 1);
        for (let i = 0; i < match[0].length; i += 1)
          covered.add((match.index ?? 0) + i);
        if (!holds(saidIn(match[0]), r))
          wrong.push(`${r.name} | ${claim} | ${match[0]}`);
      }
    for (const match of r.text.matchAll(new RegExp(C, "g")))
      if (!covered.has(match.index ?? -1))
        unread.push(`${r.name} | ${match[0]} | ${r.text}`);
    // 문장마다 견준 말이 하나는 있다
    let at = 0;
    for (const sentence of r.text.split(/(?<=\.) /)) {
      const from = at;
      at += sentence.length + 1;
      if (![...sentence].some((_, i) => covered.has(from + i)))
        unread.push(`${r.name} | ${sentence}`);
    }
  }

  it("글이 말하는 카드·사람·턴이 수순과 같다", () => {
    expect(wrong).toEqual([]);
  });

  it("더 낮은 카드로 피할 수 있는데 먹은 턴이 있으면, 피했을 때의 점수를 말한다", () => {
    const reader = new HeartsEndReader(ME);
    const silent = REASONS.filter(({ state, line, text }) => {
      let now = state;
      return line.some((card, i) => {
        const before = now;
        now = playHeartsEnd(now, card);
        const led = before.trick.plays[0]?.card;
        return (
          i > 0 &&
          before.turn === ME &&
          led !== undefined &&
          suitOf(led) === suitOf(card) &&
          rankPower(card) > rankPower(led) &&
          inSuit(before.hands[ME] ?? [], suitOf(card) as string).some(
            (c) =>
              rankPower(c) < rankPower(led) &&
              reader.value(playHeartsEnd(before, c)) > reader.value(now),
          ) &&
          !text.includes("피했다면")
        );
      });
    });
    expect(silent.map((r) => r.name)).toEqual([]);
  });

  it("보기의 풀이는 고른 그 카드 이야기로 시작한다", () => {
    for (const { data, name } of QUIZZES)
      for (const [card, text] of Object.entries(data.why))
        expect(saidIn(text).cards[0], name).toBe(card);
  });

  it("글에 나온 카드와 문장은 모두 위에서 견준다", () => {
    // 표를 읽는 법과 내가 선이라는 말은 수순과 견줄 것이 없다
    const plain = /\| (이 판은 내가 선이에요|왼쪽 숫자는 [^.]*)\.$/;
    expect(unread.filter((t) => !plain.test(t))).toEqual([]);
    expect(Object.keys(CLAIMS).filter((claim) => !seen.has(claim))).toEqual([]);
    expect(REASONS.map((r) => r.text.length > 20)).not.toContain(false);
  });
});

describe("설명", () => {
  it("설명 판에서 말한 카드의 점수는 끝까지 읽은 값이다", () => {
    expect(EXPLAINED_REASONS).toHaveLength(14);
    for (const { name, text, card, state } of EXPLAINED_REASONS)
      expect(
        text
          .replace(/ 그 턴을 [^.]*점이에요\.$/, "")
          .endsWith(` ${pointsLine(state, card)}`),
        name,
      ).toBe(true);
    for (const [title, [, cards]] of Object.entries(EXPLAINED))
      expect(toldOn(title), title).toHaveLength(cards.length);
  });

  it("1단원의 버리는 차례대로 ♠Q와, ♠Q가 나오기 전의 ♠A·♠K를 먼저 버리라고 한다", () => {
    expect(bodyOf("낮은 카드는 남겨요").join(" ")).toContain(
      "손에 ♠Q가 있거나, ♠Q가 아직 나오지 않았는데 ♠A나 ♠K가 있으면",
    );
  });

  it("정리 쪽은 버리는 차례를 한 문단에 처음부터 끝까지 보인다", () => {
    const steps = [
      "맨 먼저 ♠Q",
      "♠Q가 아직 나오지 않았으면 ♠A와 ♠K도",
      "한 장뿐인 높은 카드,",
      "높은 하트,",
      "섞인 무늬의 높은 카드,",
      "가장 높은 카드 차례",
      "한 장뿐인 높은 카드가 여럿이면 하트부터",
      "하트가 없으면 남에게 더 높은 카드가 적게 남은 것부터",
      "손에 낮은 카드만 있으면 아무거나",
    ];
    const order = bodyOf("한눈에 정리").find((p) => p.includes(steps[0] ?? ""));
    const places = steps.map((s) => order?.indexOf(s) ?? -1);
    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
    // 한 장뿐인 높은 카드끼리의 차례는 가르치는 쪽과 말이 같다
    expect(bodyOf("빈 무늬는 버릴 기회").join(" ")).toContain(
      steps.slice(-3, -1).join(", "),
    );
  });
});

describe("글", () => {
  it("설명·물음·풀이는 해요체 마침표 문장이다", () => {
    expect(LESSON).toBeDefined();
    const glued = STEPS.flatMap((s) =>
      s.kind === "explain" ? s.body : s.kind === "quiz" ? [s.explain] : [],
    ).filter((t) => /[.?](\*\*)?[가-힣♠◆♥♣]/.test(t));
    expect(glued, "마침표 뒤 빈칸").toEqual([]);
    // 단원 요약은 목록의 이름표라 문장이 아니다
    expect(toneProblems(lessonTexts(LESSON ? [LESSON] : []).slice(1))).toEqual(
      [],
    );
  });

  it("설명은 한 쪽에 다섯 문단까지다", () => {
    for (const s of STEPS)
      if (s.kind === "explain")
        expect(s.body.length, s.title).toBeLessThanOrEqual(5);
  });
});
