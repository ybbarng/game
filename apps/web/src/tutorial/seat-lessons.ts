/*
 * 마이티 입문 「인원이 다른 판」(docs/60-curriculum-mighty.md 입문 11). 네 명·세 명·여섯 명·일곱 명이 하는 판이 다섯 명 판과 무엇이 다른지
 * 배운다. 규칙이 가장 다른 두 명 판은 다루지 않는다.
 *
 * 장면과 보기는 손으로 적고, 시험(`seat-lessons.test.ts`)이 그 인원의 표준 규칙으로 엔진에 물어 정답과 견준다.
 */
import {
  type Card,
  presetRules,
  type RulePresetId,
  type RuleSet,
} from "@game/mighty-engine";

import { cardLabel } from "@/game/terms";
import { keepBids } from "@/lib/bracket-josa";

import { lazyLesson } from "./lazy-lesson";
import type { Lesson, Step } from "./lessons";

export const SEAT_LESSON_ID = "seats";

type Players = 3 | 4 | 6 | 7;

/** 그 인원의 표준 규칙(옵션의 「표준 n마」) */
export const seatRules = (players: number): RuleSet =>
  presetRules(`standard${players}` as RulePresetId);

const COUNT: Record<Players, string> = {
  3: "세 명이",
  4: "네 명이",
  6: "여섯 명이",
  7: "일곱 명이",
};

/** 문제가 가르치는 것 */
export type SeatConcept =
  /** 인원마다 빼는 카드가 다르다 */
  | "deck"
  /** 최소 공약이 다르다 */
  | "lowest"
  /** 최소 공약은 아무도 부르지 않았을 때만 쓴다 */
  | "above"
  /** 네 명 판에서는 조커를 프렌드로 부를 수 없다 */
  | "jokerFriend"
  /** 기본 점수는 그 인원의 최소 공약부터 센다 */
  | "base"
  /** 이긴 주공은 야당이 낸 것에서 프렌드 몫을 뺀 만큼 받는다 */
  | "share"
  /** 지목한 카드를 손에 든 사람이 없으면 다시 지목한다 */
  | "miss"
  /** 다섯 명이 남을 때까지만 지목한다 */
  | "until"
  /** 다섯 명이 남으면 열 장씩이 된다 */
  | "redeal"
  /** 빠진 사람은 점수를 주고받지 않는다 */
  | "out";

/** 카드를 지목한 뒤 */
const CALL_RESULTS = {
  again: "아무도 빠지지 않고, 다시 지목해요",
  start: "아무도 빠지지 않고, 그대로 판을 시작해요",
  leave: "내가 이번 판에서 빠져요",
  next: "그 사람이 빠지고, 한 번 더 지목해요",
  begin: "그 사람이 빠지고, 다섯 명이 판을 시작해요",
} as const;
export type CallResult = keyof typeof CALL_RESULTS;

const OUT_RESULTS = {
  same: "그대로예요",
  opposition: "야당과 똑같이 바뀌어요",
  friend: "프렌드와 똑같이 바뀌어요",
} as const;

/** 차례 있는 수 보기 */
type Numbers = { choices: readonly number[]; right: number };

export type SeatProblem = {
  players: Players;
  concept: SeatConcept;
  setting: string;
  explain: string;
} & (
  | {
      /** 이 인원의 판에 없는 카드. 첫째가 정답 */
      ask: "missing";
      choices: readonly Card[];
    }
  | ({
      /** 부를 수 있는 가장 낮은 공약 */
      ask: "lowest";
      /** 앞사람이 ♥로 부른 공약 */
      before: number | null;
    } & Numbers)
  | {
      /** 주공인 내가 프렌드로 부를 수 있는 카드. 첫째가 정답 */
      ask: "friend";
      hand: readonly Card[];
      buried: readonly Card[];
      choices: readonly Card[];
    }
  | ({ ask: "base"; goal: number; points: number } & Numbers)
  | ({
      /** 야당 한 사람이 `each`점을 낼 때 주공이 받는 점수 */
      ask: "share";
      each: number;
      friend: boolean;
    } & Numbers)
  | {
      ask: "call";
      /** 이미 빠진 사람 수 */
      gone: number;
      /** 지목한 카드가 있는 곳: 바닥 카드, 남의 손, 이미 빠진 사람이 들고 있던 카드 */
      where: "kitty" | "hand" | "gone";
      /** 첫째가 정답 */
      choices: readonly CallResult[];
    }
  /** 다섯 명이 남아 다시 나눈 뒤 주공이 아닌 사람의 손 */
  | ({ ask: "cards" } & Numbers)
  /** 빠진 사람의 점수. 첫째가 정답 */
  | { ask: "out"; choices: readonly (keyof typeof OUT_RESULTS)[] }
);

/* ---------- 문제 ---------- */

export const SEAT_PROBLEMS: Record<
  "deck" | "goal" | "friend" | "share" | "three" | "call" | "after" | "mixed",
  readonly SeatProblem[]
> = {
  deck: [
    {
      ask: "missing",
      players: 4,
      concept: "deck",
      setting: "",
      choices: ["H3", "C3", "S5"],
      explain:
        "네 명 판에서는 2·3·4를 빼고 ♣3과 ♠3만 남겨요. ♥3은 빠져요. 5부터는 모두 있어요.",
    },
  ],
  goal: [
    {
      ask: "lowest",
      players: 4,
      concept: "lowest",
      setting: "아직 아무도 공약을 부르지 않았고, 내 차례예요.",
      before: null,
      choices: [13, 14, 15],
      right: 14,
      explain:
        "네 명 판의 최소 공약은 14예요. 아직 아무도 부르지 않았으니 14장부터 부를 수 있어요.",
    },
    {
      ask: "base",
      players: 4,
      concept: "base",
      setting: "공약이 ♥ 16장인 여당이 17장을 가져와 이겼어요.",
      goal: 16,
      points: 17,
      choices: [3, 5, 7],
      right: 5,
      explain:
        "공약 16은 네 명 판의 최소 공약 14보다 2장 많아 2 × 2 = 4점이에요. 공약보다 1장 더 가져온 1점을 더해 5점이에요.",
    },
  ],
  friend: [
    {
      ask: "friend",
      players: 4,
      concept: "jokerFriend",
      setting: "나는 기루다 ♥로 주공이 됐고, ◆7·♣9·♣10을 묻었어요.",
      hand: ["SA", "SK", "HK", "HJ", "H9", "H7", "DA", "D6", "CK", "C8"],
      buried: ["D7", "C9", "C10"],
      choices: ["HA", "JK", "SA"],
      explain:
        "네 명 판에서는 조커를 프렌드로 부를 수 없어요. ♠A는 내 손에 있어서 부를 수 없어요. ♥A는 내 손에도 묻은 카드에도 없어서 부를 수 있어요.",
    },
  ],
  share: [
    {
      ask: "share",
      players: 4,
      concept: "share",
      setting: "프렌드가 있는 여당이 이겼어요. 야당은 한 사람마다 5점을 내요.",
      each: 5,
      friend: true,
      choices: [5, 10, 15],
      right: 5,
      explain:
        "야당이 둘이라 모두 10점을 내요. 프렌드가 5점을 받고, 주공도 남은 5점을 받아요.",
    },
  ],
  three: [
    {
      ask: "share",
      players: 3,
      concept: "share",
      setting: "주공이 이겼어요. 야당은 한 사람마다 6점을 내요.",
      each: 6,
      friend: false,
      choices: [6, 12, 24],
      right: 12,
      explain:
        "세 명 판에는 프렌드가 없어서 야당이 둘이에요. 둘이 낸 6 × 2 = 12점을 주공이 모두 받아요.",
    },
  ],
  call: [
    {
      ask: "call",
      players: 6,
      concept: "miss",
      setting:
        "내가 주공이 되어 ♥A를 지목했어요. 그런데 ♥A는 바닥 카드에 있어요.",
      gone: 0,
      where: "kitty",
      choices: ["again", "start", "leave"],
      explain:
        "♥A를 손에 든 사람이 없어서 아무도 빠지지 않아요. 아직 여섯 명이니 다른 카드를 지목해요.",
    },
    {
      ask: "call",
      players: 7,
      concept: "until",
      setting: "내가 주공이 되어 ◆A를 지목했어요. ◆A는 지호의 손에 있어요.",
      gone: 0,
      where: "hand",
      choices: ["next", "begin", "again"],
      explain:
        "지호가 빠져도 여섯 명이 남아요. 다섯 명이 되게 한 사람을 더 지목해요.",
    },
  ],
  after: [
    {
      ask: "cards",
      players: 6,
      concept: "redeal",
      setting: "한 사람이 빠지고 카드를 다시 나눴어요.",
      choices: [8, 9, 10],
      right: 10,
      explain:
        "빠진 사람의 8장과 바닥 카드 5장을 섞어 두 장씩 더 나눠요. 8장이 10장이 되고, 남은 3장이 새 바닥 카드예요.",
    },
    {
      ask: "out",
      players: 6,
      concept: "out",
      setting: "지호가 빠진 뒤 다섯 명이 판을 끝까지 했어요. 여당이 이겼어요.",
      choices: ["same", "opposition", "friend"],
      explain:
        "빠진 사람은 여당도 야당도 아니에요. 이번 판의 점수를 주고받지 않고, 다음 판에 다시 들어와요.",
    },
  ],
  mixed: [
    {
      ask: "share",
      players: 4,
      concept: "share",
      setting:
        "프렌드 없이 혼자 한 주공이 이겼어요. 야당은 한 사람마다 5점을 내요.",
      each: 5,
      friend: false,
      choices: [5, 10, 15],
      right: 15,
      explain:
        "네 명 가운데 주공만 여당이니 야당은 셋이에요. 프렌드가 없어 셋이 낸 5 × 3 = 15점을 주공이 모두 받아요.",
    },
    {
      ask: "missing",
      players: 3,
      concept: "deck",
      setting: "",
      choices: ["D7", "H3", "S8"],
      explain:
        "세 명 판에서는 2와 4·5·6·7을 빼요. ◆7은 빠지고, 3은 네 무늬가 모두 남아요.",
    },
    {
      ask: "call",
      players: 6,
      concept: "until",
      setting: "내가 주공이 되어 ♣K를 지목했어요. ♣K는 민준의 손에 있어요.",
      gone: 0,
      where: "hand",
      choices: ["begin", "next", "again"],
      explain:
        "여섯 명 가운데 한 사람이 빠지면 다섯 명이에요. 카드를 다시 나누고 판을 시작해요.",
    },
    {
      ask: "share",
      players: 6,
      concept: "share",
      setting:
        "한 사람이 빠지고 판을 끝까지 했어요. 프렌드가 있는 여당이 이겼어요. 야당은 한 사람마다 5점을 내요.",
      each: 5,
      friend: true,
      choices: [5, 10, 15],
      right: 10,
      explain:
        "빠진 사람을 세지 않으면 다섯 명이라 야당은 셋이에요. 셋이 낸 15점 가운데 프렌드가 5점을 받고 주공이 10점을 받아요.",
    },
    {
      ask: "call",
      players: 7,
      concept: "miss",
      setting:
        "서연이 먼저 빠졌어요. 이번에는 내가 ◆K를 지목했는데, 빠진 서연이 들고 있던 카드예요.",
      gone: 1,
      where: "gone",
      choices: ["again", "start", "begin"],
      explain:
        "◆K를 손에 든 사람이 남아 있지 않아서 아무도 빠지지 않아요. 아직 여섯 명이니 다른 카드를 지목해요.",
    },
    {
      ask: "lowest",
      players: 4,
      concept: "above",
      setting: "민준이 ♥ 15장을 불렀고, 내 차례예요.",
      before: 15,
      choices: [14, 15, 16],
      right: 16,
      explain:
        "앞사람이 부른 뒤에는 네 명 판에서도 더 큰 수를 불러야 해요. 최소 공약 14는 아무도 부르지 않았을 때 쓰여요.",
    },
    {
      ask: "call",
      players: 7,
      concept: "until",
      setting:
        "지호가 먼저 빠졌어요. 이번에는 내가 ♠K를 지목했는데, 서연의 손에 있어요.",
      gone: 1,
      where: "hand",
      choices: ["begin", "next", "again"],
      explain:
        "일곱 명 가운데 둘이 빠져 다섯 명이 됐어요. 카드를 다시 나누고 판을 시작해요.",
    },
  ],
};

/* ---------- 퀴즈 ---------- */

/** 퀴즈 단계에서 자료를 찾는다 */
export const SEAT_STEP_DATA = new Map<Step, SeatProblem>();

const numbers = (p: Numbers, unit: string) => ({
  options: p.choices.map((n) => `${n}${unit}`),
  answer: p.choices.indexOf(p.right),
  ordered: true,
});

const cardChoices = (choices: readonly Card[]) => ({
  options: choices.map(cardLabel),
  answer: 0,
});

function asked(p: SeatProblem): {
  ask: string;
  cards?: Card[];
  options: string[];
  answer: number;
  ordered?: boolean;
} {
  switch (p.ask) {
    case "missing":
      return {
        ask: "이 판에 **없는 카드**는 무엇일까요?",
        ...cardChoices(p.choices),
      };
    case "lowest":
      return {
        ask: "**♠ 기루다**로 부를 수 있는 가장 낮은 공약은 몇 장일까요?",
        ...numbers(p, "장"),
      };
    case "friend":
      return {
        ask: "내 손을 보고, **프렌드로 부를 수 있는 카드**를 골라 보세요.",
        cards: [...p.hand],
        ...cardChoices(p.choices),
      };
    case "base":
      return { ask: "**기본 점수**는 몇 점일까요?", ...numbers(p, "점") };
    case "share":
      return {
        ask: "**주공이 받는 점수**는 몇 점일까요?",
        ...numbers(p, "점"),
      };
    case "call":
      return {
        ask: "이제 **어떻게 될까요?**",
        options: p.choices.map((c) => CALL_RESULTS[c]),
        answer: 0,
      };
    case "cards":
      return {
        ask: "**주공이 아닌 사람**의 손은 몇 장일까요?",
        ...numbers(p, "장"),
      };
    case "out":
      return {
        ask: "**지호의 점수**는 어떻게 될까요?",
        options: p.choices.map((c) => OUT_RESULTS[c]),
        answer: 0,
      };
  }
}

function quiz(problem: SeatProblem): Step {
  const { ask, ...rest } = asked(problem);
  const step: Step = {
    kind: "quiz",
    question: keepBids(
      [`${COUNT[problem.players]} 해요.`, problem.setting, ask]
        .filter(Boolean)
        .join(" "),
    ),
    ...rest,
    explain: problem.explain,
  };
  SEAT_STEP_DATA.set(step, problem);
  return step;
}

/* ---------- 단원 ---------- */

/** 정리 표: 인원, 쓰는 카드, 처음 나눠 받는 장수, 최소 공약, 프렌드 */
export const SEAT_ROWS = [
  [3, 33, 10, 12, "없음"],
  [4, 43, 10, 14, "조커 빼고"],
  [5, 53, 10, 13, "있음"],
  [6, 53, 8, 13, "있음"],
  [7, 53, 7, 13, "있음"],
] as const;

const build = (): Step[] => [
  {
    kind: "explain",
    title: "인원마다 표준 규칙이 있어요",
    body: [
      "지금까지는 다섯 명이 하는 판을 표준 규칙(옵션의 표준 5마)으로 배웠어요.",
      "마이티는 두 명부터 일곱 명까지 할 수 있고, 옵션에 「표준 4마」처럼 인원마다 규칙이 따로 있어요. 이 단원의 판은 모두 그 인원의 표준으로 해요.",
      "**카드를 내고 이기는 법은 똑같아요.** 쓰는 카드, 최소 공약, 여당과 야당의 수가 달라져요.",
      "네 명, 세 명, 여섯 명과 일곱 명 차례로 볼게요. 두 명이 하는 판은 많이 달라서 다음 단원에서 배워요.",
    ],
  },
  {
    kind: "explain",
    title: "네 명: 카드 43장",
    body: [
      "네 명도 열 장씩 받고 바닥 카드는 3장이에요. 10 × 4 + 3 = 43장이면 되니, 53장에서 **낮은 카드 10장을 빼요**.",
      "빼는 것은 2·3·4예요. 다만 조커콜 카드로 쓰는 **♣3과 ♠3은 남겨요**.",
      "빠지는 카드에는 점수 카드가 없어요. 점수 카드는 그대로 20장이에요.",
    ],
  },
  ...SEAT_PROBLEMS.deck.map(quiz),
  {
    kind: "explain",
    title: "네 명: 최소 공약 14",
    body: [
      "네 명 판의 최소 공약은 13이 아니라 **14**예요.",
      "기본 점수도 달라져요. 다섯 명 판에서 이긴 여당의 기본 점수는 (공약 − 13) × 2 + (득점 − 공약)이었어요. 여기서 13은 다섯 명 판의 최소 공약이에요. 네 명 판에서는 **13 대신 14를 빼요**.",
    ],
  },
  ...SEAT_PROBLEMS.goal.map(quiz),
  {
    kind: "explain",
    title: "네 명: 조커는 프렌드로 부를 수 없어요",
    body: [
      "네 명 판에서도 카드 한 장으로 프렌드를 불러요. 하지만 **조커는 부를 수 없어요**.",
      "내 손에도 묻은 카드에도 없는 다른 카드는 부를 수 있어요. 사람을 지목하거나, 첫 턴을 이긴 사람을 프렌드로 하거나(초구 프렌드), 프렌드 없이 하는 것(노프렌드)도 그대로예요.",
    ],
  },
  ...SEAT_PROBLEMS.friend.map(quiz),
  {
    kind: "explain",
    title: "야당 수만큼 받아요",
    body: [
      "여당이 이기면 야당이 한 사람씩 점수를 내요. 그 가운데 프렌드가 야당 한 사람이 낸 만큼을 받고, **나머지를 주공이 받아요**.",
      "다섯 명 판은 야당이 셋이라 주공이 두 사람 몫을 받았어요. 네 명 판은 주공과 프렌드를 빼면 야당이 둘이에요. 프렌드가 한 몫을 받으면 주공에게도 **한 몫**이 남아요.",
      "여당이 지면 낼 때도 같은 몫으로 나눠 내요.",
    ],
  },
  ...SEAT_PROBLEMS.share.map(quiz),
  {
    kind: "explain",
    title: "세 명: 주공 혼자 두 사람과",
    body: [
      "세 명이 열 장씩 받고 바닥 카드가 3장이면 10 × 3 + 3 = 33장이에요. 그래서 **2와 4·5·6·7을 모두 빼요**. 조커콜 카드가 있는 3은 네 무늬가 다 남아요.",
      "세 명 판에는 **프렌드가 없어요**. 주공 혼자 여당이고 나머지 둘이 야당이에요.",
      "최소 공약은 12예요. 기본 점수를 셀 때도 **13 대신 12를 빼요**.",
    ],
  },
  ...SEAT_PROBLEMS.three.map(quiz),
  {
    kind: "explain",
    title: "여섯 명과 일곱 명: 다섯 명만 남겨요",
    body: [
      "여섯 명이 열 장씩 받으려면 60장이 있어야 하는데 카드는 53장뿐이에요. 그래서 처음에는 조금씩만 받고 공약을 부른 뒤, **다섯 명만 남겨** 판을 해요.",
      "여섯 명은 8장씩 받고 바닥 카드가 5장이에요. 일곱 명은 7장씩 받고 바닥 카드가 4장이에요.",
      "최소 공약은 다섯 명 판과 같은 13이에요.",
    ],
  },
  {
    kind: "explain",
    title: "주공이 카드로 지목해요",
    body: [
      "주공은 바닥 카드를 받기 전에 **자기 손에 없는 카드 한 장을 지목**해요. 그 카드를 손에 든 사람은 이번 판에서 빠져요. **다섯 명이 남을 때까지** 지목해요.",
      "지목한 카드가 바닥 카드거나 이미 빠진 사람의 카드면 **아무도 빠지지 않아요**. 주공이 다른 카드를 지목해요.",
    ],
  },
  ...SEAT_PROBLEMS.call.map(quiz),
  {
    kind: "explain",
    title: "다섯 명이 남으면 다시 나눠요",
    body: [
      "빠진 사람의 카드와 바닥 카드를 섞어서 남은 다섯 명에게 더 나눠요. 모두 **열 장**이 되고, 남은 3장이 새 바닥 카드예요.",
      "그다음은 다섯 명 판과 똑같아요. 조커를 프렌드로 부를 수 있고, 야당도 셋이에요.",
      "빠진 사람은 이번 판의 점수를 **주고받지 않아요**. 다음 판에는 다시 들어와요.",
    ],
  },
  ...SEAT_PROBLEMS.after.map(quiz),
  {
    kind: "explain",
    title: "몇 명이 남았는지 세어 보기",
    body: [
      "점수를 나누는 법은 인원마다 외우지 않아도 돼요. **지금 판에 남은 사람**에서 **여당**을 빼면 야당이 몇 명인지 나와요.",
      "같은 네 명 판이라도 프렌드가 있으면 야당이 둘, 주공 혼자면 셋이에요.",
    ],
  },
  ...SEAT_PROBLEMS.mixed.map(quiz),
  {
    kind: "explain",
    title: "한눈에 정리",
    body: [
      "처음 손은 공약을 부를 때 든 장수예요. 여섯 명과 일곱 명은 다섯 명이 남은 뒤 열 장이 돼요.",
      "네 명 판은 조커를 뺀 카드로 프렌드를 부르고, 세 명 판은 프렌드가 없어요.",
    ],
    table: {
      caption: "인원마다 쓰는 카드, 처음 손, 최소 공약, 프렌드",
      columns: ["인원", "카드", "처음 손", "최소 공약", "프렌드"],
      rows: SEAT_ROWS.map(([players, cards, hand, goal, friend]) => [
        `${players}명`,
        `${cards}장`,
        `${hand}장`,
        `${goal}`,
        friend,
      ]),
    },
  },
];

export const seatLesson = () =>
  lazyLesson<Lesson>(
    {
      id: SEAT_LESSON_ID,
      title: "인원이 다른 판",
      summary: "네 명, 세 명, 여섯 명, 일곱 명이 할 때",
    },
    build,
  );
