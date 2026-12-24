/*
 * 마이티 입문 「방마다 다른 규칙」(docs/60-curriculum-mighty.md 입문 10). 표준 규칙과 다른 방에서 무엇이 달라지는지 배운다.
 * 물음은 방 화면이 보이는 것과 같은 규칙 목록과 장면만 보이고, 어느 줄을 봐야 하는지는 푸는 사람이 고른다.
 *
 * 장면과 보기는 손으로 적고, 시험(`room-rules-lessons.test.ts`)이 그 방의 규칙으로 엔진에 물어 정답과 견준다. 정리 표와 지역 이름은
 * 기본 제공 규칙(`RULE_PRESETS`)에서 읽는다.
 */
import {
  type Card,
  lowestGoal,
  presetRules,
  RULE_PRESETS,
  type RuleSet,
} from "@game/mighty-engine";

import { mightyRuleDiffs } from "@/components/rules/mighty-rule-diffs";
import type { RuleList } from "@/components/rules/rule-list";
import { cardLabel } from "@/game/terms";
import { copula, topic } from "@/lib/josa";

import {
  CALL_OPTIONS,
  type CallOutcome,
  choiceLabel,
  type TrickScene,
} from "./joker-lessons";
import { lazyLesson } from "./lazy-lesson";
import type { Lesson, Step } from "./lessons";

export const ROOM_RULES_LESSON_ID = "room-rules";

type Room = Partial<RuleSet>;

export type RoomProblem = {
  /** 이 문제가 묻는 규칙 */
  rule: keyof RuleSet;
  /** 표준 규칙과 다른 값. 묻지 않는 규칙도 섞여 있다 */
  room: Room;
  /** 묻는 규칙이 이 장면에 쓰이지 않아 표준 규칙과 답이 같다 */
  same?: true;
  setting: string;
  explain: string;
} & (
  | {
      ask: "playable";
      scene: TrickScene;
      hand: readonly Card[];
      /** 첫째가 정답 */
      choices: readonly (readonly Card[])[];
    }
  /** 첫째가 정답 */
  | { ask: "winner"; scene: TrickScene; choices: readonly Card[] }
  | { ask: "call"; scene: TrickScene; joker: "other"; right: CallOutcome }
  | {
      /** 부를 수 있는 가장 낮은 공약 */
      ask: "lowest";
      kiruda: "S" | "NT";
      /** 앞사람이 부른 가장 높은 공약 */
      before: { kiruda: "H"; score: number } | null;
      choices: readonly number[];
      right: number;
    }
  | {
      /** 여당의 득점 */
      ask: "points";
      won: number;
      buried: number;
      choices: readonly number[];
      right: number;
    }
);

export const roomRules = (room: Room): RuleSet => ({
  ...presetRules("standard5"),
  ...room,
});

const listOf = (room: Room): RuleList => ({
  title: "친구 방 규칙 · 5명",
  base: "표준 5마",
  diffs: mightyRuleDiffs(roomRules(room)),
});

/* ---------- 문제 ---------- */

export const ROOM_PROBLEMS: Record<
  "swap" | "edge" | "power" | "lowest" | "noKiruda" | "first" | "mixed",
  readonly RoomProblem[]
> = {
  swap: [
    {
      ask: "playable",
      rule: "mightyOverridesJokerCall",
      room: { minGoal: 14, mightyOverridesJokerCall: true },
      scene: { kiruda: "H", turn: 4, played: ["C3"], called: true },
      setting: "기루다는 ♥예요. 선이 ♣3을 내며 조커콜을 외쳤어요.",
      hand: ["JK", "SA", "S8", "HQ", "D9", "D4", "C9"],
      choices: [["JK", "SA"], ["JK"], ["SA"]],
      explain:
        "이 방에서는 조커콜을 당하면 조커 대신 마이티인 ♠A를 내도 돼요. 그래서 조커와 ♠A 가운데 하나를 골라요. 표준 규칙에서는 조커만 낼 수 있어요.",
    },
    {
      ask: "playable",
      rule: "mightyOverridesJokerCall",
      room: { minGoal: 14, mightyOverridesJokerCall: true },
      same: true,
      scene: { kiruda: "D", turn: 5, played: ["C3"], called: true },
      setting: "기루다는 ◆예요. 선이 ♣3을 내며 조커콜을 외쳤어요.",
      hand: ["SA", "S9", "DK", "CJ", "C8", "C5"],
      choices: [["SA", "CJ", "C8", "C5"], ["SA"], ["CJ", "C8", "C5"]],
      explain:
        "내 손에는 조커가 없어서 조커 대신 낼 일도 없어요. 평소처럼 선 무늬 ♣를 내거나, 언제든 낼 수 있는 마이티를 내요. 표준 규칙에서도 답이 같아요.",
    },
  ],
  edge: [
    {
      ask: "playable",
      rule: "jokerInLastTrick",
      room: { mightyOverridesJokerCall: true, jokerInLastTrick: true },
      scene: { kiruda: "S", turn: 9, played: ["D9"] },
      setting: "아홉째 턴이에요. 선이 ◆9를 냈어요.",
      hand: ["JK", "DQ"],
      choices: [["JK", "DQ"], ["JK"], ["DQ"]],
      explain:
        "이 방에서는 마지막 턴에도 조커를 낼 수 있으니, 지금 조커를 내도 되고 ◆Q를 내며 아껴도 돼요. 표준 규칙에서는 아홉째 턴에 조커를 꼭 내야 해요.",
    },
    {
      ask: "playable",
      rule: "jokerInLastTrick",
      room: { minGoal: 12, jokerInLastTrick: true },
      same: true,
      scene: { kiruda: "H", turn: 1, played: ["DQ"] },
      setting: "첫 턴이에요. 선이 ◆Q를 냈어요.",
      hand: ["JK", "SK", "S9", "S2", "H4", "D8", "D6", "D3", "C10", "C6"],
      choices: [["D8", "D6", "D3"], ["JK", "D8", "D6", "D3"], ["JK"]],
      explain:
        "목록에는 마지막 턴에 조커를 내는 규칙만 있어요. 첫 턴은 표준 규칙 그대로라 조커를 낼 수 없고, 선 무늬 ◆를 따라 내야 해요. 표준 규칙에서도 답이 같아요.",
    },
  ],
  power: [
    {
      ask: "winner",
      rule: "jokerEffectInLastTrick",
      room: { jokerInLastTrick: true, jokerEffectInLastTrick: false },
      scene: {
        kiruda: "S",
        turn: 10,
        played: ["DK", "JK", "D4", "C7", "HA"],
      },
      setting: "마지막 턴이에요. 기루다는 ♠이고, 선은 ◆K를 냈어요.",
      choices: ["DK", "JK", "HA"],
      explain:
        "이 방에서는 마지막 턴에 조커를 낼 수 있지만 힘이 없어요. 선 무늬에서 가장 높은 ◆K가 이겨요. 표준 규칙에서는 조커를 마지막 턴에 낼 수 없어요.",
    },
    {
      ask: "winner",
      rule: "jokerEffectInFirstTrick",
      room: {
        minGoal: 12,
        jokerInFirstTrick: true,
        jokerEffectInFirstTrick: true,
      },
      scene: {
        kiruda: "H",
        turn: 1,
        played: ["CQ", "JK", "CA", "H3", "C5"],
      },
      setting: "첫 턴이에요. 기루다는 ♥이고, 선은 ♣Q를 냈어요.",
      choices: ["JK", "H3", "CA"],
      explain:
        "이 방의 목록에는 첫 턴 조커의 힘이 켜져 있어요. 마이티가 나오지 않았으니 조커가 기루다 ♥3도 이겨요. 표준 규칙에서는 조커를 첫 턴에 스스로 낼 수 없어요.",
    },
  ],
  lowest: [
    {
      ask: "lowest",
      rule: "minGoal",
      room: { minGoal: 14, mightyOverridesJokerCall: true },
      kiruda: "S",
      before: null,
      setting: "아직 아무도 공약을 부르지 않았고, 내 차례예요.",
      choices: [13, 14, 15],
      right: 14,
      explain:
        "이 방의 최소 공약은 14예요. 아직 아무도 부르지 않았으니 14장부터 부를 수 있어요. 표준 규칙에서는 13장부터예요.",
    },
  ],
  noKiruda: [
    {
      ask: "lowest",
      rule: "noKirudaAdvantage",
      room: { noKirudaAdvantage: true, jokerInLastTrick: true },
      kiruda: "NT",
      before: null,
      setting: "아직 아무도 공약을 부르지 않았고, 내 차례예요.",
      choices: [12, 13, 14],
      right: 12,
      explain:
        "최소 공약은 목록에 없으니 표준 규칙과 같은 13이에요. 이 방에서 노기루다는 그보다 1 적은 12장부터 부를 수 있어요. 표준 규칙에서는 노기루다도 13장부터예요.",
    },
    {
      ask: "lowest",
      rule: "noKirudaAdvantage",
      room: { noKirudaAdvantage: true, mightyOverridesJokerCall: true },
      same: true,
      kiruda: "NT",
      before: { kiruda: "H", score: 15 },
      setting: "민준이 ♥ 15장을 불렀고, 내 차례예요.",
      choices: [12, 15, 16],
      right: 16,
      explain:
        "앞사람이 부른 뒤에는 노기루다도 더 큰 수를 불러야 해요. 1 적게 부르는 규칙은 최소 공약을 부를 때 쓰여요. 표준 규칙에서도 답이 같아요.",
    },
  ],
  first: [
    {
      ask: "winner",
      rule: "mightyEffectInFirstTrick",
      room: { minGoal: 12, mightyEffectInFirstTrick: false },
      scene: {
        kiruda: "H",
        turn: 1,
        played: ["DK", "SA", "D7", "H2", "D4"],
      },
      setting: "첫 턴이에요. 기루다는 ♥이고, 선은 ◆K를 냈어요.",
      choices: ["H2", "SA", "DK"],
      explain:
        "이 방에서는 첫 턴에 낸 마이티 ♠A가 보통 ♠A와 같아요. 하나뿐인 기루다 ♥2가 이겨요. 표준 규칙에서는 ♠A가 이겨요.",
    },
    {
      ask: "call",
      rule: "jokerCallEffectInFirstTrick",
      room: {
        mightyOverridesJokerCall: true,
        jokerCallEffectInFirstTrick: false,
      },
      scene: { kiruda: "H", turn: 1, played: [] },
      joker: "other",
      setting:
        "첫 턴이에요. 기루다는 ♥이고, 내가 선이에요. 조커는 다른 사람의 손에 있어요.",
      right: "cannot",
      explain:
        "이 방에서는 첫 턴에 조커콜이 통하지 않아 외칠 수 없어요. ♣3을 내면 보통 ♣3이에요. 표준 규칙에서는 첫 턴에도 외칠 수 있고, 조커를 가진 사람이 조커를 내야 해요.",
    },
  ],
  mixed: [
    {
      ask: "winner",
      rule: "mightyEffectInFirstTrick",
      room: {
        noKirudaAdvantage: true,
        mightyEffectInFirstTrick: false,
        jokerInLastTrick: true,
      },
      same: true,
      scene: {
        kiruda: "H",
        turn: 6,
        played: ["DA", "D5", "SA", "D9", "H7"],
      },
      setting: "여섯째 턴이에요. 기루다는 ♥이고, 선은 ◆A를 냈어요.",
      choices: ["SA", "H7", "DA"],
      explain:
        "마이티의 힘이 꺼지는 것은 첫 턴뿐이에요. 여섯째 턴에는 마이티 ♠A가 가장 세요. 표준 규칙에서도 답이 같아요.",
    },
    {
      ask: "winner",
      rule: "calledJokerKeepsEffect",
      room: {
        minGoal: 12,
        mightyOverridesJokerCall: true,
        calledJokerKeepsEffect: true,
      },
      scene: {
        kiruda: "D",
        turn: 4,
        played: ["C3", "HA", "JK", "CK", "C8"],
        called: true,
      },
      setting:
        "넷째 턴이에요. 기루다는 ◆예요. 선이 ♣3을 내며 조커콜을 외쳤고, 지호가 조커를 냈어요.",
      choices: ["JK", "CK", "HA"],
      explain:
        "목록의 「조커콜로 끌려 나온 조커도 힘이 있어요」가 켜져 있어요. 마이티가 나오지 않았으니 조커가 이겨요. 표준 규칙에서는 끌려 나온 조커에 힘이 없어 ♣K가 이겨요.",
    },
    {
      ask: "playable",
      rule: "leaderKirudaInFirstTrick",
      room: {
        jokerInLastTrick: true,
        mightyOverridesJokerCall: true,
        leaderKirudaInFirstTrick: true,
      },
      scene: { kiruda: "H", turn: 1, played: [] },
      setting: "첫 턴이에요. 내가 주공이라 선이고, 기루다는 ♥예요.",
      hand: ["HK", "H9", "H5", "SA", "SQ", "S6", "DJ", "D4", "C10", "C7"],
      choices: [
        ["HK", "H9", "H5", "SA", "SQ", "S6", "DJ", "D4", "C10", "C7"],
        ["SA", "SQ", "S6", "DJ", "D4", "C10", "C7"],
        ["HK", "H9", "H5"],
      ],
      explain:
        "목록의 「첫 턴 선(주공)도 기루다 내기」가 켜져 있어 ♥도 낼 수 있어요. 꼭 기루다를 내야 하는 것은 아니에요. 표준 규칙에서는 첫 턴의 선이 기루다를 낼 수 없어요.",
    },
    {
      ask: "points",
      rule: "discardedPointsToOpposition",
      room: {
        discardedPointsToOpposition: true,
        noKirudaAdvantage: true,
        mightyOverridesJokerCall: true,
      },
      won: 12,
      buried: 2,
      setting:
        "여당이 턴에서 이겨 가져온 점수 카드는 12장이에요. 주공이 바닥에 묻은 카드에는 점수 카드가 2장 있어요.",
      choices: [10, 12, 14],
      right: 12,
      explain:
        "이 방에서는 묻은 점수 카드가 야당 몫이라, 여당은 턴에서 가져온 12장만 세요. 표준 규칙에서는 묻은 2장도 여당 것이라 14장이에요.",
    },
    {
      ask: "playable",
      rule: "jokerInFirstTrick",
      room: { minGoal: 12, jokerInFirstTrick: true },
      same: true,
      scene: { kiruda: "S", turn: 9, played: ["CQ"] },
      setting: "아홉째 턴이에요. 선이 ♣Q를 냈어요.",
      hand: ["JK", "C9"],
      choices: [["JK"], ["JK", "C9"], ["C9"]],
      explain:
        "목록에는 첫 턴에 조커를 내는 규칙만 있어요. 마지막 턴에는 조커를 낼 수 없으니 지금 꼭 내야 해요. 표준 규칙에서도 답이 같아요.",
    },
  ],
};

/* ---------- 퀴즈 ---------- */

/** 퀴즈 단계에서 자료를 찾는다 */
export const ROOM_STEP_DATA = new Map<Step, RoomProblem>();

const numbers = (p: { choices: readonly number[]; right: number }) => ({
  options: p.choices.map((n) => `${n}장`),
  answer: p.choices.indexOf(p.right),
  ordered: true,
});

function asked(problem: RoomProblem): {
  ask: string;
  cards?: Card[];
  options: string[];
  answer: number;
  ordered?: boolean;
} {
  switch (problem.ask) {
    case "playable":
      return {
        ask: "내 손에서 **낼 수 있는 카드**는 무엇일까요?",
        cards: [...problem.hand],
        options: problem.choices.map((c) => choiceLabel(problem.hand, c)),
        answer: 0,
      };
    case "winner":
      return {
        ask: "**이긴 카드**는 무엇일까요?",
        cards: [...problem.scene.played],
        options: problem.choices.map(cardLabel),
        answer: 0,
      };
    case "call": {
      const outcomes = Object.keys(CALL_OPTIONS) as CallOutcome[];
      return {
        ask: "♣3을 내며 **조커콜을 외치려고 하면** 어떻게 될까요?",
        options: outcomes.map((o) => CALL_OPTIONS[o]),
        answer: outcomes.indexOf(problem.right),
      };
    }
    case "lowest":
      return {
        ask: `${problem.kiruda === "NT" ? "**노기루다**로" : "**♠ 기루다**로"} 부를 수 있는 가장 낮은 공약은 몇 장일까요?`,
        ...numbers(problem),
      };
    case "points":
      return { ask: "**여당의 득점**은 몇 장일까요?", ...numbers(problem) };
  }
}

function quiz(problem: RoomProblem): Step {
  const { ask, ...rest } = asked(problem);
  const step: Step = {
    kind: "quiz",
    question: `아래는 이 방의 규칙이에요. ${problem.setting} ${ask}`,
    room: listOf(problem.room),
    ...rest,
    explain: problem.explain,
  };
  ROOM_STEP_DATA.set(step, problem);
  return step;
}

/* ---------- 정리 표 ---------- */

/** 지역 규칙. 표준 규칙 여섯(2~7명)은 뺀다 */
export const REGIONS = RULE_PRESETS.filter(
  ({ id }) => !id.startsWith("standard"),
);

/** 조건에 맞는 지역 규칙의 이름. 「경기 5마·광주 5마」 */
const regions = (has: (rules: RuleSet) => boolean) =>
  REGIONS.filter(({ rules }) => has(rules))
    .map(({ name }) => name)
    .join("·");

const mark = (on: boolean) => (on ? "○" : "×");

const regionRow = (name: string, rules: RuleSet) => [
  name,
  `${rules.minGoal}`,
  `${lowestGoal(rules, "NT")}`,
  mark(rules.mightyOverridesJokerCall),
];

/* ---------- 단원 ---------- */

const build = (): Step[] => [
  {
    kind: "explain",
    title: "방마다 규칙이 달라요",
    body: [
      "배우기의 다른 단원은 모두 표준 규칙(옵션의 표준 5마)으로 둬요.",
      "친구와 하는 방에서는 방장이 다른 규칙을 고를 수 있어요. 방에 들어가면 대기실에 아래와 같은 **규칙 목록**이 보여요. 게임 중에는 설정에서 다시 볼 수 있어요.",
      "목록에는 표준 규칙과 다른 것만 나와요. **목록에 없는 규칙은 표준 규칙과 같아요**.",
      "**켬**은 적힌 대로 한다는 뜻이고, **끔**은 적힌 대로 하지 않는다는 뜻이에요.",
    ],
    room: listOf({
      minGoal: 14,
      mightyOverridesJokerCall: true,
      mightyEffectInFirstTrick: false,
    }),
  },
  {
    kind: "explain",
    title: "조커콜에 마이티로 대신 내기",
    body: [
      "표준 규칙에서는 조커콜을 당했을 때 조커가 있으면 조커만 낼 수 있어요.",
      "아래 규칙이 켜진 방에서는 **조커와 마이티 가운데 하나를 골라** 낼 수 있어요. 마이티를 내면 조커는 손에 남아요.",
      "이 규칙은 조커를 든 사람에게만 쓰여요. 조커가 없는 사람은 표준 규칙과 똑같이 내요.",
    ],
    room: listOf({ mightyOverridesJokerCall: true }),
  },
  ...ROOM_PROBLEMS.swap.map(quiz),
  {
    kind: "explain",
    title: "첫 턴과 마지막 턴에 조커 내기",
    body: [
      "표준 규칙에서는 첫 턴과 마지막 턴에 조커를 낼 수 없어요. 그래서 아홉째 턴까지 조커가 남아 있으면 그 턴에 꼭 내야 해요.",
      "두 턴은 따로 켜는 규칙이에요. 첫 턴만 되는 방도, 마지막 턴만 되는 방도 있어요.",
      "마지막 턴에 낼 수 있는 방에서는 **조커를 끝까지 아껴도 돼요**. 아홉째 턴에도 다른 카드를 낼 수 있어요.",
    ],
    room: listOf({ jokerInFirstTrick: true, jokerInLastTrick: true }),
  },
  ...ROOM_PROBLEMS.edge.map(quiz),
  {
    kind: "explain",
    title: "첫 턴과 마지막 턴에 낸 조커의 힘",
    body: [
      "조커를 낼 수 있는지와 그 조커에 힘이 있는지는 **다른 규칙**이에요. 힘이 없는 조커는 어떤 카드도 이기지 못해요.",
      "**첫 턴**: 표준 규칙에서는 조커의 힘이 꺼져 있어요. 아래 목록처럼 힘이 켜졌다는 줄이 없으면, 첫 턴에 낸 조커는 힘이 없어요.",
      "**마지막 턴**: 표준 규칙에서는 조커의 힘이 켜져 있어요. 그래서 힘을 끈다는 줄이 없으면, 마지막 턴에 낸 조커는 마이티 다음으로 세요.",
    ],
    room: listOf({ jokerInFirstTrick: true, jokerInLastTrick: true }),
  },
  ...ROOM_PROBLEMS.power.map(quiz),
  {
    kind: "explain",
    title: "가장 낮은 공약",
    body: [
      "표준 규칙에서는 공약을 13장부터 부를 수 있어요. 목록에 **최소 공약**이 있으면 그 수부터 불러요.",
      "아래 방에서는 12장도 부를 수 있어요. 앞사람이 공약을 부른 뒤에는 어느 방에서든 더 큰 수를 불러야 해요.",
    ],
    room: listOf({ minGoal: 12 }),
  },
  ...ROOM_PROBLEMS.lowest.map(quiz),
  {
    kind: "explain",
    title: "노기루다는 1 적게 부르기",
    body: [
      "표준 규칙에서는 노기루다 공약도 최소 공약부터 불러요.",
      "아래 규칙이 켜진 방에서는 **최소 공약을 부를 때** 노기루다만 1 적게 부를 수 있어요. 최소 공약이 14인 방이라면 노기루다는 13장부터예요.",
      "주공이 된 뒤 기루다가 있는 공약을 노기루다로 바꿀 때도 1 적게 올려요. 표준 규칙에서는 2장, 이 방에서는 1장을 올려요.",
      "앞사람이 부른 공약보다 큰 수를 불러야 하는 것은 노기루다도 같아요.",
    ],
    room: listOf({ minGoal: 14, noKirudaAdvantage: true }),
  },
  ...ROOM_PROBLEMS.noKiruda.map(quiz),
  {
    kind: "explain",
    title: "첫 턴에 통하지 않는 것",
    body: [
      "표준 규칙에서는 첫 턴에도 마이티가 가장 세고, 선이 조커콜을 외칠 수 있어요. 아래처럼 **둘을 끈 방**도 있어요.",
      "첫 턴 마이티의 힘을 끈 방에서는 첫 턴에 낸 마이티가 **보통 카드**와 같아요. 마이티가 ♠A라면 가장 높은 ♠일 뿐이라 기루다에 져요.",
      "첫 턴 조커콜의 힘을 끈 방에서는 첫 턴에 조커콜을 외칠 수 없어요.",
      "둘 다 첫 턴 이야기예요. 둘째 턴부터는 표준 규칙과 같아요.",
    ],
    room: listOf({
      mightyEffectInFirstTrick: false,
      jokerCallEffectInFirstTrick: false,
    }),
  },
  ...ROOM_PROBLEMS.first.map(quiz),
  {
    kind: "explain",
    title: "처음 보는 규칙은 적힌 대로",
    body: [
      "목록에는 여기서 배우지 않은 규칙도 나와요. **이름을 읽고, 켬이면 그대로 하고 끔이면 하지 않아요.**",
      "아래 방은 딜러의 포기를 꺼 두었어요. 표준 규칙에서는 딜러가 공약을 부르지 않고 포기할 수 있지만, 이 방의 딜러는 첫 차례에 공약을 꼭 불러야 해요.",
      "이름만으로 알기 어려운 규칙은 옵션의 「규칙 자세히 보기·고치기」에 풀이가 있어요.",
    ],
    room: listOf({ firstBidderMayPass: false }),
  },
  ...ROOM_PROBLEMS.mixed.map(quiz),
  {
    kind: "explain",
    title: "한눈에 정리",
    body: [
      "옵션에서 고를 수 있는 지역 규칙이에요. 이름 끝의 「5마」는 다섯 명이 하는 규칙이라는 뜻이고, 관악컴반도 다섯 명이 해요.",
      `${topic(regions((r) => r.jokerInFirstTrick && r.jokerInLastTrick))} 첫 턴과 마지막 턴에 조커를 낼 수 있어요. 그 조커에 두 턴 모두 힘이 있는 곳은 ${copula(regions((r) => r.jokerInFirstTrick && r.jokerEffectInFirstTrick && r.jokerInLastTrick && r.jokerEffectInLastTrick))}.`,
      `${topic(regions((r) => !r.mightyEffectInFirstTrick))} 첫 턴에 낸 마이티에 힘이 없고, ${topic(regions((r) => !r.jokerCallEffectInFirstTrick))} 첫 턴에 조커콜을 외칠 수 없어요. ${topic(regions((r) => !r.firstBidderMayPass))} 딜러가 첫 차례에 포기할 수 없어요.`,
      `${topic(regions((r) => r.alterJokerCall === "H3"))} 기루다가 ♣일 때 ♠3 대신 ♥3이 조커콜 카드예요. ${topic(regions((r) => r.highGoal))} 공약을 25까지 부르고, ${topic(regions((r) => !r.raise2ForKirudaChange))} 당선된 뒤 기루다를 바꿀 때 공약을 1만 올려요.`,
      `${topic(regions((r) => r.leaderKirudaInFirstTrick))} 첫 턴의 선도 기루다를 낼 수 있고, 조커콜로 끌려 나온 조커에 힘이 있고, 프렌드가 득점하면 바로 밝혀요. ${topic(regions((r) => r.discardedPointsToOpposition))} 묻은 점수 카드를 야당이 가져가요.`,
    ],
    table: {
      caption:
        "지역 규칙마다 가장 낮은 공약과 노기루다 공약, 조커콜에 마이티를 대신 낼 수 있는지",
      columns: ["규칙", "최소 공약", "노기루다", "대신 내기"],
      rows: [
        regionRow("표준 5마", presetRules("standard5")),
        ...REGIONS.map(({ name, rules }) => regionRow(name, rules)),
      ],
    },
  },
];

export const roomRulesLesson = () =>
  lazyLesson<Lesson>(
    {
      id: ROOM_RULES_LESSON_ID,
      title: "방마다 다른 규칙",
      summary: "규칙 목록을 읽고 그 방에 맞게 두기",
    },
    build,
  );
