// 하트 초급 4 「선을 잡을 때」(lead-lessons.ts). 정답과 풀이 수순은 단원이 적어 둔 것을 믿지 않고, 나머지 셋이 힘을 합쳐 내 점수를
// 늘린다고 보고 끝까지 읽은 값(`HeartsEndReader`, packages/hearts-ai의 endgame.test.ts가 엔진으로 확인)으로 다시 구한다.
// 판은 받은 13장부터 낸 카드까지 엔진으로 다시 두어, 실제로 나올 수 있는 판인지 본다.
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
  step,
  WINDOWS_RULES,
} from "@game/hearts-engine";
import { type Card, rankPower } from "@game/mighty-engine";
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
import type { EndScene } from "./endgame-scenes";
import { cardsOf, ME } from "./hearts-record";
import {
  blindLeads,
  LEAD_IDEAS,
  LEAD_THUMBS,
  LEAD_WRONGS,
  ruleLeads,
} from "./lead-ideas-suite";
import { LEAD_STEP_DATA } from "./lead-lessons";
import { LEAD_EXAMPLES, LEAD_PROBLEMS } from "./lead-scenes";
import { ruleShapes } from "./shape-ideas-suite";
import { startClaims } from "./start-claims-suite";
import { HEARTS_LESSONS } from "./tutorial";
import { SEAT_NAMES } from "./tutorial-tricks";

const LESSON = HEARTS_LESSONS.find((l) => l.id === "hearts-lead");
const STEPS = LESSON?.steps ?? [];

const QUIZZES = STEPS.flatMap((s, i) => {
  if (s.kind !== "quiz") return [];
  const data = LEAD_STEP_DATA.get(s);
  if (!data) throw new Error(`판이 없는 퀴즈: ${i + 1}쪽`);
  const state = heartsEndOf(startOf(data.game));
  return [
    { step: s, data, state, name: `${i + 1}쪽 ${data.concept} ${data.answer}` },
  ];
});
type Quiz = (typeof QUIZZES)[number];
const EACH = QUIZZES.map((q) => [q.name, q] as const);
/** 설명 뒤에 이어 푸는 묶음 */
const GROUPS = Object.entries(LEAD_PROBLEMS).map(
  ([name, problems]) =>
    [name, QUIZZES.filter((q) => problems.includes(q.data))] as const,
);
const SCENES: [string, EndScene][] = [
  ...QUIZZES.map((q) => [q.name, q.data] as [string, EndScene]),
  ...Object.entries(LEAD_EXAMPLES).map(
    ([k, g]) => [`설명 ${k}`, g] as [string, EndScene],
  ),
];
const eaten = (state: HeartsEnd) =>
  state.taken.map((cards) => pointsOf(cards, state.rules));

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
      const before = eaten(state)[ME] as number;
      const values = new HeartsEndReader(ME).values(state);
      for (const [i, card] of Object.keys(data.lines).entries()) {
        const total = values.find((v) => v.card === card)?.value as number;
        expect(quiz.outcomes?.[i]?.text, card).toContain(
          total > before
            ? `나는 ${total - before}점을 더 먹어서 모두 ${total}점이에요.`
            : `나는 더 먹지 않아서 그대로 ${total}점이에요.`,
        );
      }
      expect(quiz.explain).toBe(quiz.outcomes?.[quiz.answer]?.text);
      expect(quiz.question).toContain(
        `세 턴이 남았고, 나는 ${before}점을 먹었어요. 내가 선이에요.`,
      );
    }
  });
});

describe("실제로 나올 수 있는 판", () => {
  it.each(SCENES)(
    "%s: 52장을 나눠 처음부터 두면 내가 선이 되고, 두 사람 이상이 점수 카드를 먹었다",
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
      expect(start.trick.plays).toEqual([]);
      expect(heartsTurnsLeft(start)).toBe(3);
      expect(
        start.taken.filter((t) => t.some(isPenaltyCard)).length,
      ).toBeGreaterThanOrEqual(2);
    },
  );
});

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it.each(EACH)(
    "%s: 그 개념만 모르는 풀이는 답을 하나로 정하지 못하고, 다른 개념 하나만 모르는 풀이는 정답만 고른다",
    (_n, { data, state }) => {
      const solvedWithout = LEAD_IDEAS.filter(
        (c) => `${blindLeads(c, state)}` === data.answer,
      );
      expect(solvedWithout).toEqual(
        LEAD_IDEAS.filter((c) => c !== data.concept),
      );
    },
  );

  it.each(SCENES)(
    "%s: 뒤 턴을 읽지 않고 단원의 규칙만 써도 답이 하나로 정해진다",
    (_n, scene) => {
      expect(ruleLeads(heartsEndOf(startOf(scene.game)))).toEqual([
        scene.answer,
      ]);
    },
  );

  it.each(SCENES)(
    "%s: 뒤 단원 「낮은 카드와 긴 무늬·빈 무늬」의 시작하는 규칙도 이 답을 고른다",
    (_n, scene) => {
      expect(ruleShapes(heartsEndOf(startOf(scene.game)))).toContain(
        scene.answer,
      );
    },
  );

  it.each([
    // 내 손, 이 단원이 고르는 카드, 뒤 단원이 고르는 카드
    ["하트도 다른 무늬도 한 장이다", "H3 C4 DQ DK", "H3", "H3"],
    ["하트만 한 장이다", "H3 C4 C5 DK", "H3", "H3"],
    ["하트만 여러 장이다", "H3 H4 C4 DK", "C4", "C4"],
    ["하트도 다른 무늬도 여러 장이다", "H3 H4 C4 C5", "C4 C5", "C4 C5"],
    ["하트 없이 한 장과 여러 장이다", "C4 D3 D4 SK", "C4 D3 D4", "C4"],
    [
      "한 장뿐인 하트가 서연의 하트보다는 높고 지호의 하트보다는 낮다",
      "H6 C4 DK",
      "H6",
      "H6",
      "D8 C8 D9 / H3 C9 D10 / H10 CJ DJ",
    ],
    [
      "♠Q를 쥔 사람의 ♠가 ♠Q뿐이다",
      "H3 S4 DK",
      "S4",
      "S4",
      "SQ D8 H8 / S9 D9 H9 / S10 D10 H10",
    ],
    [
      "♠Q를 쥔 사람이 버틸 수 있고 내 ♠가 한 장이다",
      "C4 S4 DK",
      "S4",
      "S4",
      "SQ S8 C8 / S9 D9 C9 / S10 D10 C10",
    ],
    [
      "♠Q를 쥔 사람이 버틸 수 있고 내 ♠가 여러 장이다",
      "C4 S4 S5",
      "C4",
      "C4",
      "SQ S8 C8 / S9 D9 C9 / S10 D10 C10",
    ],
  ])(
    "%s: 두 단원이 같은 무늬로 시작하라고 한다",
    (_n, mine, here, later, rest = "H8 H9 C8 D9 / H10 C9 C10 D10 / HJ CJ DJ S9") => {
      const state = {
        ...heartsEndOf(startOf(LEAD_EXAMPLES.hearts.game)),
        hands: [mine, ...rest.split(" / ")].map(cardsOf),
      };
      expect(ruleLeads(state)).toEqual(cardsOf(here));
      expect(ruleShapes(state)).toEqual(cardsOf(later));
    },
  );

  it.each(EACH)("%s: 틀린 보기마다 이름 붙은 틀린 생각이 있다", (_n, q) => {
    const named = new Set(
      Object.values(LEAD_WRONGS).flatMap((idea) => idea(q.state)),
    );
    for (const card of Object.keys(q.data.lines))
      if (card !== q.data.answer) expect(named).toContain(card);
  });

  it("개념을 모두 묻고, 묶음마다 세 문제가 넘는다", () => {
    expect(QUIZZES).toHaveLength(Object.values(LEAD_PROBLEMS).flat().length);
    expect(new Set(QUIZZES.map((q) => q.data.concept))).toEqual(
      new Set(LEAD_IDEAS),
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
      const passing = Object.entries(LEAD_THUMBS).flatMap(([name, rule]) => {
        const hits = hitsOf([...group], rule);
        return guessMissesEnough(hits, group.length)
          ? []
          : [`${name}: ${hits}/${group.length}`];
      });
      expect(passing).toEqual([]);
    },
  );

  const orders = lessonQuizOrders(HEARTS_LESSONS).get("hearts-lead") ?? [];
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
    const { low, void: gone, hearts, hunt, keep, high } = LEAD_EXAMPLES;
    const before: Record<keyof typeof LEAD_PROBLEMS, EndScene[]> = {
      low: [low],
      void: [gone],
      hearts: [hearts],
      hunt: [hunt, keep],
      high: [high],
    };
    const suits = ({ lines, answer }: EndScene) =>
      `${Object.keys(lines)
        .map((c) => c[0])
        .sort()
        .join("")} → ${answer[0]}`;
    for (const [part, examples] of Object.entries(before)) {
      const [first] = LEAD_PROBLEMS[part as keyof typeof before];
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

const SUIT_OF: Record<string, string> = {
  "♠": "S",
  "◆": "D",
  "♥": "H",
  "♣": "C",
};
const cardOf = (symbol = "", rank = "") => `${SUIT_OF[symbol]}${rank}`;
const CARD = "([♠◆♥♣])(\\d+|[JQKA])";
const NAME = "(민준|서연|지호)";

/** 보기마다: 풀이 글과 그 수순의 턴(자리 번호와 낸 카드, 그 턴의 점수) */
const reasonOf = (name: string, scene: EndScene, card: string, text = "") => {
  const state = heartsEndOf(startOf(scene.game));
  const { round, rules } = playedOut(scene.game, scene.lines[card] as string);
  const turns = round.tricks.slice(state.trickIndex).map((t) => ({
    winner: t.winner,
    plays: t.plays,
    points: pointsOf(
      t.plays.map((p) => p.card),
      rules,
    ),
  }));
  return { name: `${name}의 ${card}`, card, text, turns, state };
};
const PROBLEM_REASONS = QUIZZES.flatMap((q) =>
  Object.entries(q.data.why).map(([card, text]) =>
    reasonOf(q.name, q.data, card, text),
  ),
);
/** 설명 쪽마다: 판과, 문단 차례로 시작해 보는 카드 */
const EXPLAINED: Record<string, [keyof typeof LEAD_EXAMPLES, string[]]> = {
  "낮은 카드로 시작하기": ["low", ["C8", "D8"]],
  "남에게 없는 무늬": ["void", ["D3", "C3"]],
  "하트로 시작할 때": ["hearts", ["C4", "HQ"]],
  "낮은 스페이드로 ♠Q 끌어내기": ["hunt", ["S3", "D8"]],
  "♠Q를 쥔 사람이 버틸 때": ["keep", ["S6", "CQ"]],
  "♠A나 ♠K가 있을 때": ["high", ["SA", "D4"]],
};
/** 설명 쪽에서 「모두 몇 점이에요」로 끝나는 문단 */
const toldOn = (title: string) =>
  STEPS.flatMap((s) =>
    s.kind === "explain" && s.title === title
      ? s.body.filter((p) => /점이에요\.$/.test(p))
      : [],
  );
const REASONS = [
  ...PROBLEM_REASONS,
  // 끝 문장(더 먹은 점수와 모두 몇 점)은 「설명」 시험이 끝까지 읽은 값과 견준다
  ...Object.entries(EXPLAINED).flatMap(([title, [key, cards]]) =>
    cards.map((card, i) =>
      reasonOf(
        `설명 「${title}」`,
        LEAD_EXAMPLES[key],
        card,
        toldOn(title)[i]?.replace(/나는 [^.]*점이에요\.$/, ""),
      ),
    ),
  ),
];
type Turn = (typeof REASONS)[number]["turns"][number];
/** 그 자리가 그 턴에 선 무늬가 아닌 카드로 냈나(버렸나) */
const dropped = (turn: Turn | undefined, seat: number, card: string) =>
  turn?.plays.some((p) => p.seat === seat && p.card === card) === true &&
  turn.plays[0]?.card[0] !== card[0];

describe("풀이 글이 판과 맞다", () => {
  it("「○○의 카드」는 그 사람 손에 있다", () => {
    for (const { name, text, state } of REASONS)
      for (const [said, who, ...parts] of text.matchAll(
        new RegExp(`${NAME}의 ${CARD}(?:[와과] ${CARD})?`, "g"),
      )) {
        const hand = state.hands[SEAT_NAMES.indexOf(who as string)];
        expect(hand, `${name}: ${said}`).toContain(cardOf(parts[0], parts[1]));
        if (parts[2])
          expect(hand, `${name}: ${said}`).toContain(
            cardOf(parts[2], parts[3]),
          );
      }
  });

  it("글에 나온 카드는 바로 앞에 말한 사람이나 내 손에 있다", () => {
    // 임자를 뒤에 말하거나 말하지 않는 꼴. 네 손 가운데 어딘가에는 있어야 한다
    const ownerLater =
      /^(까지|[을를] (든|먹고)|만 남은|뿐인|보다|가 ♠)|^.{0,8}버려져서/;
    const wrong: string[] = [];
    let checked = 0;
    for (const { name, text, state } of REASONS)
      for (const sentence of text.split(/(?<=\.) /))
        for (const said of sentence.matchAll(new RegExp(CARD, "g"))) {
          checked += 1;
          const card = cardOf(said[1], said[2]) as Card;
          const before = sentence.slice(0, said.index);
          const after = sentence.slice((said.index ?? 0) + said[0].length);
          const who = [...before.matchAll(/민준|서연|지호/g)].at(-1)?.[0];
          const near = [ME, SEAT_NAMES.indexOf(who ?? "")];
          const holder = state.hands.findIndex((hand) => hand.includes(card));
          const right = after.startsWith("는 이미 나왔")
            ? holder < 0
            : holder >= 0 && (near.includes(holder) || ownerLater.test(after));
          if (!right) wrong.push(`${name}: ${card} | ${sentence}`);
        }
    expect(wrong).toEqual([]);
    expect(checked).toBeGreaterThan(200);
  });

  it("「○○가 카드로 피해서·먹고·내고」는 수순에서 그 사람이 낸 카드다", () => {
    let checked = 0;
    for (const { name, text, turns } of REASONS)
      for (const [said, who, symbol, rank] of text.matchAll(
        new RegExp(
          `${NAME}[은는이가도] ${CARD}(?:으로|로|을|를) (?:피|먹|내)`,
          "g",
        ),
      )) {
        checked += 1;
        const seat = SEAT_NAMES.indexOf(who as string);
        const played = turns.flatMap((t) =>
          t.plays.filter((p) => p.seat === seat).map((p) => p.card),
        );
        expect(played, `${name}: ${said}`).toContain(cardOf(symbol, rank));
      }
    expect(checked).toBeGreaterThan(15);
  });

  it("「○○가 이 카드 대신 저 카드를」은 이번 턴에 그 사람이 둘 다 쥐고 뒤 카드를 냈다", () => {
    let checked = 0;
    for (const { name, text, turns, state } of REASONS)
      for (const [said, who, a, b, c, d] of text.matchAll(
        new RegExp(`${NAME}[이가] ${CARD} 대신 ${CARD}[을를]`, "g"),
      )) {
        checked += 1;
        const seat = SEAT_NAMES.indexOf(who as string);
        expect(state.hands[seat], `${name}: ${said}`).toContain(cardOf(a, b));
        expect(
          turns[0]?.plays.find((p) => p.seat === seat)?.card,
          `${name}: ${said}`,
        ).toBe(cardOf(c, d));
        expect(cardOf(a, b), `${name}: ${said}`).not.toBe(cardOf(c, d));
      }
    expect(checked).toBeGreaterThan(5);
  });

  it("첫머리의 「카드는」과 「카드보다 높은·높아서」의 카드는 시작한 카드다", () => {
    let checked = 0;
    for (const { name, card, text } of REASONS)
      for (const [said, a, b, c, d] of text.matchAll(
        new RegExp(`^${CARD}[은는] |${CARD}보다 높`, "g"),
      )) {
        checked += 1;
        expect(cardOf(a ?? c, b ?? d), `${name}: ${said}`).toBe(card);
      }
    expect(checked).toBeGreaterThan(20);
  });

  it("「○○는 카드를 버려요」는 수순에서 정말 버린다", () => {
    let checked = 0;
    for (const { name, text, turns } of REASONS)
      for (const [said, who, symbol, rank] of text.matchAll(
        new RegExp(
          `${NAME}[은는이가] (?:그 턴에 |거기에 )?${CARD}[을를](?:,| 버려요| 버려서)`,
          "g",
        ),
      )) {
        checked += 1;
        const seat = SEAT_NAMES.indexOf(who as string);
        expect(
          turns.some((t) => dropped(t, seat, cardOf(symbol, rank))),
          `${name}: ${said}`,
        ).toBe(true);
      }
    expect(checked).toBeGreaterThan(20);
  });

  it("풀이가 말하는 선은 수순에서 그 카드로 시작한 사람이다", () => {
    const told = QUIZZES.flatMap(({ data }) =>
      Object.entries(data.why).map(([first, text]) =>
        startClaims(data, first, text),
      ),
    );
    expect(told.flatMap((t) => t.wrong)).toEqual([]);
    expect(told.filter((t) => t.said > 0).length).toBeGreaterThan(20);
  });

  it("「뒤 두 턴에 …를 버려요」는 내가 그 차례로 버린다", () => {
    let checked = 0;
    for (const { name, text, turns } of REASONS)
      for (const [said, ...parts] of text.matchAll(
        new RegExp(
          `뒤 두 턴[은에][^.]*?${CARD}[와과] ${CARD}[을를] 버려요`,
          "g",
        ),
      )) {
        checked += 1;
        expect(
          dropped(turns[1], ME, cardOf(parts[0], parts[1])) &&
            dropped(turns[2], ME, cardOf(parts[2], parts[3])),
          `${name}: ${said}`,
        ).toBe(true);
      }
    expect(checked).toBeGreaterThan(12);
  });

  it("「○는 나만 가지고 있어서」로 여는 풀이는 남에게 그 무늬가 없다", () => {
    let checked = 0;
    for (const { name, text, state } of REASONS)
      for (const [said, symbol] of text.matchAll(
        /^([♠◆♥♣])는 나만 가지고 있어서/g,
      )) {
        checked += 1;
        expect(
          state.hands
            .slice(1)
            .flat()
            .filter((c) => c[0] === SUIT_OF[symbol as string]),
          `${name}: ${said}`,
        ).toEqual([]);
      }
    expect(checked).toBeGreaterThan(5);
  });

  it("「○가 있는 다른 사람은 ○○뿐」이면 그 무늬는 그 사람만 가지고 있다", () => {
    let checked = 0;
    for (const { name, text, state } of REASONS)
      for (const [said, symbol, , , who] of text.matchAll(
        new RegExp(
          `([♠◆♥♣])가 있는 다른 사람은 (?:${CARD}[을를] 든 )?${NAME}뿐`,
          "g",
        ),
      )) {
        checked += 1;
        expect(
          SEAT_NAMES.filter(
            (_, seat) =>
              seat !== ME &&
              state.hands[seat]?.some((c) => c[0] === SUIT_OF[symbol ?? ""]),
          ),
          `${name}: ${said}`,
        ).toEqual([who]);
      }
    expect(checked).toBeGreaterThan(3);
  });

  it("「모두 카드보다 높아서 ○○가 먹어요」는 이번 턴을 그 사람이 먹는다", () => {
    let checked = 0;
    for (const { name, text, turns } of REASONS)
      for (const [said, , , who] of text.matchAll(
        new RegExp(`모두 ${CARD}보다 높아서 ${NAME}[이가] 먹어요`, "g"),
      )) {
        checked += 1;
        expect(SEAT_NAMES[turns[0]?.winner ?? -1], `${name}: ${said}`).toBe(
          who,
        );
      }
    expect(checked).toBeGreaterThan(2);
  });

  it("「○○는 카드보다 높은 카드밖에 없어서」는 그 사람의 그 무늬가 그 카드 한 장뿐이고 수의 높낮이가 맞다", () => {
    let checked = 0;
    // 이름이 바로 앞에 없는 문장도 찾아, 누구 말인지 확인하지 못하면 실패하게 한다
    for (const { name, text, state } of REASONS)
      for (const [
        said,
        who,
        symbol,
        mine,
        way,
        theirSymbol,
        theirs,
      ] of text.matchAll(
        new RegExp(
          `(?:${NAME}[은는] )?${CARD}보다 (높은|낮은) ${CARD}밖에 없어서`,
          "g",
        ),
      )) {
        checked += 1;
        const suit = SUIT_OF[symbol ?? ""];
        expect(
          state.hands[SEAT_NAMES.indexOf(who as string)]?.filter(
            (c) => c[0] === suit,
          ),
          `${name}: ${said}`,
        ).toEqual([cardOf(theirSymbol, theirs)]);
        const higher =
          rankPower(`C${theirs}` as Card) > rankPower(`C${mine}` as Card);
        expect(way, `${name}: ${said}`).toBe(higher ? "높은" : "낮은");
      }
    expect(checked).toBeGreaterThan(5);
  });

  it("「카드보다 높은 카드밖에 없어서」는 앞에 적은 사람 모두 그 무늬가 있고 그보다 높은 카드뿐이다", () => {
    let checked = 0;
    for (const { name, text, state } of REASONS)
      for (const [said, first, second, symbol, rank] of text.matchAll(
        new RegExp(
          `(?:${NAME}[와과] )?${NAME}[은는] ${CARD}보다 높은 카드밖에 없어서`,
          "g",
        ),
      ))
        for (const who of [first, second]) {
          if (!who) continue;
          checked += 1;
          const card = cardOf(symbol, rank) as Card;
          const follow =
            state.hands[SEAT_NAMES.indexOf(who)]?.filter(
              (c) => c[0] === card[0],
            ) ?? [];
          expect(follow.length, `${name}: ${said}`).toBeGreaterThan(0);
          expect(
            follow.filter((c) => rankPower(c) < rankPower(card)),
            `${name}: ${said}`,
          ).toEqual([]);
        }
    expect(checked).toBeGreaterThan(1);
  });

  it("글에 적은 점수는 그 수순의 어느 턴에 나온 점수다", () => {
    let checked = 0;
    for (const { name, text, turns } of REASONS)
      for (const [said, points] of text.matchAll(/(\d+)점/g)) {
        checked += 1;
        const seen = turns.map((t) => t.points);
        // 「그 13점」은 ♠Q 한 장의 점수다
        if (points === "13")
          expect(
            turns.some((t) => t.points >= 13),
            name,
          ).toBe(true);
        else expect(seen, `${name}: ${said}`).toContain(Number(points));
      }
    expect(checked).toBeGreaterThan(8);
  });

  it("첫 문장이 「내가 먹는다」면 이번 턴을 내가, 「내가 먹지 않는다」·「○○가 먹는다」면 남이 먹는다", () => {
    let checked = 0;
    for (const { name, text, turns } of REASONS) {
      const [first = ""] = text.split(". ");
      // 다음 턴까지 이어 말하는 문장은 어느 턴 이야기인지 글만으로 가리지 못한다
      if (first.includes("다음 턴")) continue;
      const mine = /내가 먹(어요|고|어도|지만)/.test(first);
      const others =
        /내가 먹지 않아요/.test(first) ||
        /(민준|서연|지호)[이가은는] [^,]*먹어요/.test(first);
      if (mine === others) continue;
      checked += 1;
      expect(turns[0]?.winner === ME, `${name}: ${first}`).toBe(mine);
    }
    expect(checked).toBeGreaterThan(30);
  });
});

describe("설명", () => {
  it("설명 판에 적은 카드는 네 손에 있고, 점수는 끝까지 읽은 값이다", () => {
    for (const [title, [key, cards]] of Object.entries(EXPLAINED)) {
      const { game } = LEAD_EXAMPLES[key];
      const state = heartsEndOf(startOf(game));
      const before = eaten(state)[ME] as number;
      const values = new HeartsEndReader(ME).values(state);
      const told = toldOn(title);
      const first = told.map((p) => {
        const [, symbol, rank] =
          p.match(new RegExp(`${CARD}[^.]*시작하면`)) ?? [];
        return cardOf(symbol, rank);
      });
      // 첫 문장이 말하는 카드로 시작했을 때의 점수가 문단 끝에 붙는다
      expect(first, title).toEqual(cards);
      for (const [i, card] of cards.entries()) {
        const total = values.find((v) => v.card === card)?.value as number;
        expect(told[i], title).toMatch(
          total > before
            ? new RegExp(`${total - before}점을 더 먹어서 모두 ${total}점`)
            : new RegExp(`그대로 ${total}점`),
        );
      }
    }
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
});
