// 「방마다 다른 규칙」: 정답을 그 방의 규칙으로 엔진에 다시 묻고, 문제마다 묻는 규칙 하나로 답이 갈리는지 본다.
import {
  type Card,
  isValidGoalChange,
  mightyOf,
  presetRules,
  type RuleSet,
  rankPower,
  suitOf,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { mightyRuleDiffs } from "@/components/rules/mighty-rule-diffs";

import { guessMissesEnough } from "./option-shortcuts";
import {
  REGIONS,
  ROOM_PROBLEMS,
  ROOM_STEP_DATA,
  type RoomProblem,
  roomRules,
  roomRulesLesson,
} from "./room-rules-lessons";
import { electionAnswer, roomAnswer } from "./rule-answers-suite";

const STANDARD = presetRules("standard5");
const ALL = Object.values(ROOM_PROBLEMS).flat();
const nameOf = (p: RoomProblem) =>
  `${p.rule}${p.same ? "(표준과 같은 답)" : ""} · ${p.setting}`;
const EACH = ALL.map((p) => [nameOf(p), p] as const);
const TWISTED = EACH.filter(([, p]) => !p.same);
const SAME = EACH.filter(([, p]) => p.same);

const steps = roomRulesLesson().steps;
const LAST = steps.at(-1);

/** 답 하나를 견줄 글로. 낼 수 있는 카드는 차례를 보지 않는다 */
const text = (answer: unknown) =>
  Array.isArray(answer) ? [...answer].sort().join() : String(answer);
const answerIn = (p: RoomProblem, rules: RuleSet) => text(roomAnswer(p, rules));
const rightOf = (p: RoomProblem) =>
  text("right" in p ? p.right : (p.choices[0] as unknown));
const wrongsOf = (p: RoomProblem) =>
  p.ask === "call"
    ? ["pulls", "nothing"]
    : p.choices.map(text).filter((c) => c !== rightOf(p));

/* ---------- 틀린 생각 ---------- */

type Thought = (p: RoomProblem) => unknown;

const withRules =
  (more: Partial<RuleSet>): Thought =>
  (p) =>
    roomAnswer(p, { ...roomRules(p.room), ...more });

/** 그 규칙만 모르고 표준 규칙대로 푼다 */
const missed: Thought = (p) =>
  roomAnswer(p, { ...roomRules(p.room), [p.rule]: STANDARD[p.rule] });

const myMighty: Thought = (p) =>
  p.ask === "playable"
    ? p.hand.filter((c) => c === mightyOf(STANDARD, p.scene.kiruda))
    : null;

/** 표준 규칙과 답이 같은 장면에서, 그 규칙을 이 장면에도 잘못 쓰는 풀이 */
const MISREAD: Partial<Record<keyof RuleSet, [string, Thought]>> = {
  mightyOverridesJokerCall: [
    "조커콜을 당하면 조커가 없어도 마이티를 내야 한다",
    myMighty,
  ],
  jokerInLastTrick: [
    "마지막 턴에 조커를 내는 방이면 첫 턴에도 낸다",
    withRules({ jokerInFirstTrick: true }),
  ],
  noKirudaAdvantage: [
    "노기루다는 앞사람이 부른 공약과도 늘 1 적게 친다",
    withRules({ noKirudaAlways: true }),
  ],
  mightyEffectInFirstTrick: [
    "첫 턴이 아니어도 마이티의 힘이 없다",
    (p) =>
      "scene" in p
        ? roomAnswer(
            { ...p, scene: { ...p.scene, turn: 1 } } as RoomProblem,
            roomRules(p.room),
          )
        : null,
  ],
  jokerInFirstTrick: [
    "첫 턴에 조커를 내는 방이면 마지막 턴에도 낸다",
    withRules({ jokerInLastTrick: true }),
  ],
};

const ledCard = (p: RoomProblem) => ("scene" in p ? p.scene.played[0] : null);
const inSuit = (cards: readonly Card[], suit: unknown) =>
  cards.filter((c) => suitOf(c) === suit);
const highest = (cards: readonly Card[]) =>
  [...cards].sort((a, b) => rankPower(b) - rankPower(a))[0];

const OTHER_THOUGHTS: Record<string, Thought> = {
  "마이티가 있으면 마이티를 내야 한다": myMighty,
  "선 무늬가 있으면 그 무늬만 낸다": (p) =>
    p.ask === "playable" && p.scene.played.length > 0
      ? inSuit(p.hand, suitOf(ledCard(p) as Card))
      : null,
  "낼 카드를 정한 규칙이 있으면 조커를 내야 한다": (p) =>
    p.ask === "playable" ? ["JK"] : null,
  "첫 턴의 선은 기루다를 내야 한다": (p) =>
    p.ask === "playable" ? inSuit(p.hand, p.scene.kiruda) : null,
  "선 무늬에서 가장 높은 카드가 이긴다": (p) =>
    p.ask === "winner"
      ? highest(inSuit(p.scene.played, suitOf(ledCard(p) as Card)))
      : null,
  "무늬와 상관없이 가장 높은 숫자가 이긴다": (p) =>
    p.ask === "winner"
      ? highest(p.scene.played.filter((c) => c !== "JK"))
      : null,
  "최소 공약보다 하나 높게 불러야 한다": (p) =>
    p.ask === "lowest" ? roomRules(p.room).minGoal + 1 : null,
  "앞사람이 부른 공약과 상관없이 최소 공약부터 부른다": (p) =>
    p.ask === "lowest"
      ? roomAnswer({ ...p, before: null }, roomRules(p.room))
      : null,
  "야당 몫이면 여당이 가져온 것에서도 뺀다": (p) =>
    p.ask === "points" ? p.won - p.buried : null,
};

/* ---------- 시험 ---------- */

describe("정답", () => {
  it.each(EACH)("%s: 정답은 그 방의 규칙으로 구한 엔진 값이다", (_, p) => {
    expect(rightOf(p)).toBe(answerIn(p, roomRules(p.room)));
  });

  it.each(EACH)("%s: 손의 장수와 카드는 그 턴에 있을 수 있다", (_, p) => {
    if (!("scene" in p)) return;
    const cards = [...p.scene.played, ...(p.ask === "playable" ? p.hand : [])];
    expect(new Set(cards).size).toBe(cards.length);
    if (p.ask === "playable") expect(p.hand).toHaveLength(11 - p.scene.turn);
    if (p.ask === "winner") expect(p.scene.played).toHaveLength(5);
  });

  it.each(EACH)("%s: 글이 말하는 판이 자료와 같다", (_, p) => {
    if (!("scene" in p)) return;
    const { turn, kiruda, called } = p.scene;
    const names = ["첫", "둘째", "셋째", "넷째", "다섯째", "여섯째", "일곱째"];
    const word = [...names, "여덟째", "아홉째", "마지막"][turn - 1];
    // 첫 턴·여덟째 턴부터는 규칙이 달라지니 반드시 말한다
    if (turn === 1 || turn >= 8 || /^\S+ 턴이에요/.test(p.setting))
      expect(p.setting).toMatch(new RegExp(`^${word} 턴이에요`));
    const said = p.setting.match(/기루다는 ([♠◆♥♣])/)?.[1];
    if (said) expect({ S: "♠", D: "◆", H: "♥", C: "♣" }[kiruda]).toBe(said);
    if (p.ask !== "call")
      expect(/조커콜을 외쳤/.test(p.setting)).toBe(called ?? false);
  });

  it("앞사람이 부른 공약을 글이 그대로 말한다", () => {
    const said = ALL.flatMap((p) =>
      p.ask === "lowest"
        ? [[p.setting.match(/♥ (\d+)장/)?.[1], p.before?.score.toString()]]
        : [],
    );
    for (const [here, there] of said) expect(here).toBe(there);
    expect(said.filter(([here]) => here)).toHaveLength(1);
  });
});

describe("묻는 규칙", () => {
  it.each(TWISTED)(
    "%s: 그 규칙만 몰라 표준 규칙대로 풀면 보기에 있는 오답이 나온다",
    (_, p) => {
      expect(wrongsOf(p)).toContain(text(missed(p)));
    },
  );

  it.each(SAME)(
    "%s: 표준 규칙과 답이 같고, 그 규칙을 이 장면에도 쓰면 보기에 있는 오답이 나온다",
    (_, p) => {
      expect(answerIn(p, STANDARD)).toBe(rightOf(p));
      expect(wrongsOf(p)).toContain(text(MISREAD[p.rule]?.[1](p)));
    },
  );

  it.each(EACH)("%s: 목록의 다른 규칙은 몰라도 정답이 나온다", (_, p) => {
    const only = { [p.rule]: p.room[p.rule] };
    expect(answerIn(p, roomRules(only))).toBe(rightOf(p));
  });

  it.each(EACH)("%s: 오답은 모두 이름 붙은 틀린 생각에서 나온다", (_, p) => {
    if (p.ask === "call") return;
    const thoughts = [
      missed,
      ...(p.same ? [(MISREAD[p.rule] as [string, Thought])[1]] : []),
      ...Object.values(OTHER_THOUGHTS),
    ].map((think) => text(think(p)));
    expect(wrongsOf(p).filter((w) => !thoughts.includes(w))).toEqual([]);
  });

  it("틀린 생각은 모두 어느 문제의 오답으로 쓰인다", () => {
    const used = (think: Thought) =>
      ALL.some((p) => wrongsOf(p).includes(text(think(p))));
    const unused = [
      ...Object.entries(OTHER_THOUGHTS),
      ...Object.values(MISREAD),
    ].filter(([, think]) => !used(think));
    expect(unused.map(([name]) => name)).toEqual([]);
  });

  it("늘 표준 규칙대로, 늘 표준 규칙과 다르게 고르는 풀이는 3분의 2를 넘게 맞히지 못한다", () => {
    let standard = 0;
    let opposite = 0;
    for (const p of ALL) {
      const options = [rightOf(p), ...wrongsOf(p)];
      const usual = answerIn(p, STANDARD);
      const others = options.filter((o) => o !== usual);
      if (usual === rightOf(p)) standard += 1;
      else opposite += 1 / others.length;
    }
    expect(guessMissesEnough(standard, ALL.length)).toBe(true);
    expect(guessMissesEnough(opposite, ALL.length)).toBe(true);
    // 두 갈래가 모두 넉넉히 있다
    expect(SAME.length).toBeGreaterThanOrEqual(5);
  });
});

describe("글", () => {
  it.each(EACH)("%s: 방의 다른 규칙이 모두 목록에 보인다", (_, p) => {
    expect(mightyRuleDiffs(roomRules(p.room))).toHaveLength(
      Object.keys(p.room).length,
    );
  });

  it.each(EACH)("%s: 풀이가 표준 규칙에서는 어떤지 한 번 말한다", (_, p) => {
    expect(p.explain.match(/표준 규칙에서[는도]/g)).toHaveLength(1);
    expect(p.explain.endsWith("표준 규칙에서도 답이 같아요.")).toBe(
      p.same === true,
    );
  });

  it("물음 화면은 그 문제의 방 규칙 목록을 보인다", () => {
    const shown = steps.flatMap((s) =>
      s.kind === "quiz" ? [[s.room?.diffs, ROOM_STEP_DATA.get(s)?.room]] : [],
    );
    expect(shown).toHaveLength(ALL.length);
    for (const [diffs, room] of shown)
      expect(diffs).toEqual(
        mightyRuleDiffs(roomRules(room as Partial<RuleSet>)),
      );
  });

  it("장면은 판 상황만 말하고 규칙을 알려 주지 않는다", () => {
    const told = ALL.map((p) => p.setting).filter((s) =>
      /규칙|수 있어요|수 없어요|야 해요|때문/.test(s),
    );
    expect(told).toEqual([]);
  });

  it("지역 이름은 정리 쪽에만 나온다", () => {
    const names = REGIONS.map(({ name }) => name.replace(/ \d마$/, ""));
    const before = JSON.stringify(steps.slice(0, -1));
    expect(names).toHaveLength(9);
    expect(names.filter((n) => before.includes(n))).toEqual([]);
    expect(names.filter((n) => !JSON.stringify(LAST).includes(n))).toEqual([]);
  });
});

describe("정리 표", () => {
  const rows = LAST?.kind === "explain" ? (LAST.table?.rows ?? []) : [];
  const [swap] = ROOM_PROBLEMS.swap as [RoomProblem];
  const [noKiruda] = ROOM_PROBLEMS.noKiruda as [RoomProblem];
  const [mighty, call] = ROOM_PROBLEMS.first as [RoomProblem, RoomProblem];

  it("첫 턴에 마이티의 힘이 없는 지역과 조커콜을 외칠 수 없는 지역을 글이 바로 말한다", () => {
    const where = (has: (rules: RuleSet) => boolean) =>
      REGIONS.filter(({ rules }) => has(rules))
        .map(({ name }) => name)
        .join("·");
    const weak = where((r) => roomAnswer(mighty, r) !== "SA");
    const silent = where((r) => roomAnswer(call, r) === "cannot");
    expect(JSON.stringify(LAST)).toContain(
      `${weak}는 첫 턴에 낸 마이티에 힘이 없고, ${silent}는 첫 턴에 조커콜을 외칠 수 없어요.`,
    );
  });

  it("줄마다 그 지역의 규칙으로 엔진이 낸 답과 같다", () => {
    const mark = (on: boolean) => (on ? "○" : "×");
    const row = (name: string, rules: RuleSet) => [
      name,
      String(roomAnswer({ ...noKiruda, kiruda: "S" } as RoomProblem, rules)),
      String(roomAnswer(noKiruda, rules)),
      mark((roomAnswer(swap, rules) as Card[]).includes("SA")),
    ];
    // 인원이 달라도 표의 세 값은 다섯 명 장면으로 볼 수 있다
    expect(rows).toEqual([
      row("표준 5마", STANDARD),
      ...REGIONS.map(({ name, rules }) => row(name, rules)),
    ]);
  });
});

describe("설명만 하고 묻지 않는 규칙", () => {
  const change = (rules: Partial<RuleSet>, score: number) =>
    isValidGoalChange(
      roomRules(rules),
      { kiruda: "H", score: 15 },
      { kiruda: "NT", score },
    );

  it("주공이 된 뒤 노기루다로 바꿀 때 표준 규칙에서는 2장, 1 적게 부르는 방에서는 1장 올린다", () => {
    expect(JSON.stringify(steps)).toContain(
      "표준 규칙에서는 2장, 이 방에서는 1장을 올려요.",
    );
    expect([16, 17].map((n) => change({}, n))).toEqual([false, true]);
    expect([15, 16].map((n) => change({ noKirudaAdvantage: true }, n))).toEqual(
      [false, true],
    );
  });

  it("딜러의 포기를 끈 방에서는 딜러가 첫 차례에 포기할 수 없다", () => {
    const pass = {
      ask: "pass",
      concept: "dealerPass",
      dealer: 0,
      can: true,
      explain: "",
    } as const;
    expect(electionAnswer(pass, STANDARD)).toBe(true);
    expect(electionAnswer(pass, roomRules({ firstBidderMayPass: false }))).toBe(
      false,
    );
  });

  it("정리 쪽에서 한 문장으로 묶은 규칙은 같은 지역이 쓴다", () => {
    const where = (has: (r: RuleSet) => boolean) =>
      REGIONS.filter(({ rules }) => has(rules)).map(({ id }) => id);
    expect(where((r) => r.jokerInFirstTrick)).toEqual(
      where((r) => r.jokerInLastTrick),
    );
    const lead = where((r) => r.leaderKirudaInFirstTrick);
    expect(lead).toHaveLength(1);
    expect(where((r) => r.calledJokerKeepsEffect)).toEqual(lead);
    expect(where((r) => r.revealFriendOnScore)).toEqual(lead);
    // 이름의 「n마」는 인원이고, 그렇지 않은 이름은 다섯 명이다
    for (const { name, rules } of REGIONS)
      expect(Number(name.match(/ (\d)마$/)?.[1] ?? 5)).toBe(rules.playerCount);
  });
});
