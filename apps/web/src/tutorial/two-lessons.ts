/*
 * 마이티 입문 「둘이 하는 판」(docs/60-curriculum-mighty.md 입문 11). 두 장 가운데 한 장을 고르며 받기, 이길 턴 수로 부르는 공약, 상대 혼자와
 * 주고받는 점수, 열세 턴의 조커를 배운다.
 *
 * 장면과 보기는 손으로 적고, 시험(`two-lessons.test.ts`)이 표준 2마 규칙으로 엔진에 물어 정답과 견준다.
 */
import type { Card, Suit } from "@game/mighty-engine";

import { cardLabel } from "@/game/terms";
import { keepBids } from "@/lib/bracket-josa";
import { topic } from "@/lib/josa";

import { lazyLesson } from "./lazy-lesson";
import type { Lesson, Step } from "./lessons";

export const TWO_LESSON_ID = "two-players";

/** 문제가 가르치는 것 */
export type TwoConcept =
  /** 고르지 않은 카드는 판에서 빠진다 */
  | "gone"
  /** 보지 못한 카드는 상대 손이나 바닥이 아니라 빠졌을 수도 있다 */
  | "unseen"
  /** 득점은 점수 카드가 아니라 이긴 턴 수다 */
  | "tricks"
  /** 최소 공약은 7이다 */
  | "lowest"
  /** 최소 공약은 상대가 부르지 않았을 때만 쓴다 */
  | "above"
  /** 턴은 모두 열셋이다 */
  | "total"
  /** 묻은 점수 카드는 세지 않는다 */
  | "buried"
  /** 기본 점수는 7부터 센다 */
  | "base"
  /** 상대 한 사람 몫을 주공이 모두 받는다 */
  | "share"
  /** 열세 턴을 모두 이기면 2배다 */
  | "run"
  /** 조커는 열두째 턴까지 낼 수 있다 */
  | "jokerTurn";

const WHERE = {
  gone: "판에서 빠졌어요",
  opponent: "상대의 손에 있어요",
  unknown: "이것만으로는 알 수 없어요",
} as const;
export type Where = keyof typeof WHERE;

/** 손에 조커와 선 무늬 한 장이 있을 때 낼 수 있는 것 */
export type Playable = "both" | "joker" | "suit";

/** 차례 있는 수 보기 */
type Numbers = { choices: readonly number[]; right: number };

export type TwoProblem = {
  concept: TwoConcept;
  setting: string;
  explain: string;
} & (
  | {
      ask: "where";
      card: Card;
      /** 받을 때 보였는데 고르지 않은 카드인가. 아니면 한 번도 보지 못한 카드 */
      seen: boolean;
      /** 첫째가 정답 */
      choices: readonly Where[];
    }
  /** 주공이 이긴 턴마다 나온 두 장 */
  | ({ ask: "tricks"; won: readonly (readonly [Card, Card])[] } & Numbers)
  /** 부를 수 있는 가장 낮은 공약. `before`는 상대가 ♥로 부른 공약 */
  | ({ ask: "lowest"; before: number | null } & Numbers)
  | {
      /** 판의 끝. 보기는 득점에서 공약을 뺀 수이고 첫째가 정답 */
      ask: "end";
      goal: number;
      /** 상대가 이긴 턴 수 */
      lost: number;
      buried: Card | null;
      choices: readonly number[];
    }
  | ({ ask: "base"; goal: number; won: number } & Numbers)
  /** 기본 점수가 `each`점일 때 주공이 받는 점수 */
  | ({ ask: "share"; each: number } & Numbers)
  /** 2배까지 넣어 주공이 받는 점수 */
  | ({ ask: "gain"; goal: number; won: number } & Numbers)
  | {
      ask: "play";
      /** 몇째 턴인가(1부터) */
      turn: number;
      kiruda: Suit;
      lead: Card;
      /** 조커와 선 무늬 한 장이 들어 있다 */
      hand: readonly Card[];
      /** 첫째가 정답 */
      choices: readonly Playable[];
    }
);

/* ---------- 문제 ---------- */

export const TWO_PROBLEMS: Record<
  "pick" | "goal" | "score" | "joker" | "mixed",
  readonly TwoProblem[]
> = {
  pick: [
    {
      ask: "where",
      concept: "gone",
      setting:
        "카드를 받을 때 ♥A가 보였는데, 나는 안 보이는 카드를 골랐어요. 이제 공약을 부를 차례예요.",
      card: "HA",
      seen: true,
      choices: ["gone", "opponent", "unknown"],
      explain:
        "고르지 않은 카드는 상대에게 가지 않고 판에서 빠져요. 이번 판에는 ♥A가 나오지 않아요.",
    },
    {
      ask: "where",
      concept: "unseen",
      setting:
        "공약을 부를 차례예요. ♠A는 내 손에 없고, 카드를 받는 동안 보인 적도 없어요.",
      card: "SA",
      seen: false,
      choices: ["unknown", "opponent", "gone"],
      explain:
        "♠A는 상대의 손에 있을 수도, 바닥 카드일 수도, 나도 모르게 빠졌을 수도 있어요. 안 나오는 카드가 26장이나 돼요.",
    },
  ],
  goal: [
    {
      ask: "tricks",
      concept: "tricks",
      setting:
        "주공이 두 턴을 이겼어요. 한 턴에는 ♥A와 ♥7, 다른 턴에는 ♣9와 ♣6이 나왔어요.",
      won: [
        ["HA", "H7"],
        ["C9", "C6"],
      ],
      choices: [1, 2, 4],
      right: 2,
      explain:
        "두 턴을 이겼으니 득점은 2예요. 점수 카드가 없는 ♣9와 ♣6의 턴도 똑같이 1이에요.",
    },
    {
      ask: "lowest",
      concept: "lowest",
      setting: "상대가 아직 공약을 부르지 않았고, 내 차례예요.",
      before: null,
      choices: [7, 8, 13],
      right: 7,
      explain:
        "둘이 하는 판의 최소 공약은 7이에요. 상대가 아직 부르지 않았으니 7부터 부를 수 있어요.",
    },
    {
      ask: "end",
      concept: "total",
      setting: "주공이 ♠ 8을 약속했어요. 판이 끝났고, 상대가 네 턴을 이겼어요.",
      goal: 8,
      lost: 4,
      buried: null,
      choices: [1, 8, -2],
      explain:
        "턴은 모두 열셋이에요. 상대가 네 턴을 이겼으니 주공은 13 − 4 = 9턴을 이겼고, 공약 8보다 하나 많아요.",
    },
  ],
  score: [
    {
      ask: "base",
      concept: "base",
      setting: "주공이 ♥ 9를 약속하고 열 턴을 이겼어요.",
      goal: 9,
      won: 10,
      choices: [1, 3, 5],
      right: 5,
      explain:
        "공약 9는 최소 공약 7보다 2 많아 2 × 2 = 4점이에요. 공약보다 한 턴 더 이긴 1점을 더해 5점이에요.",
    },
    {
      ask: "share",
      concept: "share",
      setting:
        "주공이 이겼어요. 기본 점수는 4점이고, 2배가 되는 판은 아니에요.",
      each: 4,
      choices: [4, 8, 16],
      right: 4,
      explain:
        "낼 사람이 상대 하나뿐이에요. 상대가 낸 4점을 나눌 프렌드도 없어서 주공이 4점을 그대로 받아요.",
    },
  ],
  joker: [
    {
      ask: "play",
      concept: "jokerTurn",
      setting: "아홉째 턴이에요. 기루다는 ♠예요. 상대가 ◆10을 냈어요.",
      turn: 9,
      kiruda: "S",
      lead: "D10",
      hand: ["JK", "D6", "H8", "C9", "C3"],
      choices: ["both", "joker", "suit"],
      explain:
        "다섯 명 판에서는 아홉째 턴에 조커를 내야 했어요. 둘이 하는 판은 열두째 턴까지 아껴 둘 수 있어서 ◆6을 내도 돼요.",
    },
  ],
  mixed: [
    {
      ask: "lowest",
      concept: "above",
      setting: "상대가 ♥ 9를 불렀고, 내 차례예요.",
      before: 9,
      choices: [7, 9, 10],
      right: 10,
      explain:
        "상대가 부른 9보다 큰 수를 불러야 해요. 최소 공약 7은 아무도 부르지 않았을 때 쓰여요.",
    },
    {
      ask: "end",
      concept: "buried",
      setting:
        "주공이 ♣ 8을 약속하고 ♥10을 묻었어요. 판이 끝났고, 상대가 여섯 턴을 이겼어요.",
      goal: 8,
      lost: 6,
      buried: "H10",
      choices: [-1, 0, 6],
      explain:
        "주공은 13 − 6 = 7턴을 이겼어요. 묻은 ♥10은 이긴 턴이 아니라서 세지 않아요.",
    },
    {
      ask: "tricks",
      concept: "tricks",
      setting:
        "주공이 세 턴을 이겼어요. 나온 카드는 ♠K와 ♠10, ◆A와 ◆Q, ♣7과 ♣4예요.",
      won: [
        ["SK", "S10"],
        ["DA", "DQ"],
        ["C7", "C4"],
      ],
      choices: [3, 4, 6],
      right: 3,
      explain:
        "세 턴을 이겼으니 득점은 3이에요. 점수 카드가 두 장 나온 턴도 1이에요.",
    },
    {
      ask: "play",
      concept: "jokerTurn",
      setting: "열두째 턴이에요. 기루다는 ♥예요. 상대가 ♣Q를 냈어요.",
      turn: 12,
      kiruda: "H",
      lead: "CQ",
      hand: ["JK", "C5"],
      choices: ["joker", "both", "suit"],
      explain:
        "마지막인 열셋째 턴에는 조커를 낼 수 없어요. 그래서 지금 조커를 내야 해요.",
    },
    {
      ask: "gain",
      concept: "run",
      setting: "주공이 ♥ 10을 약속하고 열세 턴을 모두 이겼어요.",
      goal: 10,
      won: 13,
      choices: [9, 18, 36],
      right: 18,
      explain:
        "기본 점수는 (10 − 7) × 2 + (13 − 10) = 9점이에요. 열세 턴을 모두 이겨 2배인 18점을 상대가 내고, 주공이 그대로 받아요.",
    },
  ],
};

/* ---------- 퀴즈 ---------- */

/** 퀴즈 단계에서 자료를 찾는다 */
export const TWO_STEP_DATA = new Map<Step, TwoProblem>();

const numbers = (p: Numbers, unit: string) => ({
  options: p.choices.map((n) => `${n}${unit}`),
  answer: p.choices.indexOf(p.right),
  ordered: true,
});

/** 득점에서 공약을 뺀 수를 판의 끝으로 */
const ending = (over: number) =>
  over === 0
    ? "공약과 똑같아서 이겨요"
    : over > 0
      ? `공약보다 ${over}턴 많아서 이겨요`
      : `공약보다 ${-over}턴 모자라서 져요`;

const suitCardOf = (p: Extract<TwoProblem, { ask: "play" }>) =>
  p.hand.find((c) => c !== "JK" && c[0] === p.lead[0]) as Card;

function asked(p: TwoProblem): {
  ask: string;
  cards?: Card[];
  options: string[];
  answer: number;
  ordered?: boolean;
} {
  switch (p.ask) {
    case "where":
      return {
        ask: `${topic(`**${cardLabel(p.card)}**`)} 지금 어디에 있을까요?`,
        options: p.choices.map((c) => WHERE[c]),
        answer: 0,
      };
    case "tricks":
      return { ask: "이 턴들의 **득점**은 얼마일까요?", ...numbers(p, "") };
    case "lowest":
      return {
        ask: "**♠ 기루다**로 부를 수 있는 가장 낮은 공약은 얼마일까요?",
        ...numbers(p, ""),
      };
    case "end":
      return {
        ask: "**주공**은 어떻게 될까요?",
        options: p.choices.map(ending),
        answer: 0,
      };
    case "base":
      return { ask: "**기본 점수**는 몇 점일까요?", ...numbers(p, "점") };
    case "share":
    case "gain":
      return {
        ask: "**주공이 받는 점수**는 몇 점일까요?",
        ...numbers(p, "점"),
      };
    case "play": {
      const suit = cardLabel(suitCardOf(p));
      const names = {
        both: `조커와 ${suit} 가운데 하나`,
        joker: "조커만",
        suit: `${suit}만`,
      };
      return {
        ask: "내 손에서 **낼 수 있는 카드**는 무엇일까요?",
        cards: [...p.hand],
        options: p.choices.map((c) => names[c]),
        answer: 0,
      };
    }
  }
}

function quiz(problem: TwoProblem): Step {
  const { ask, ...rest } = asked(problem);
  const step: Step = {
    kind: "quiz",
    question: keepBids(`둘이 해요. ${problem.setting} ${ask}`),
    ...rest,
    explain: problem.explain,
  };
  TWO_STEP_DATA.set(step, problem);
  return step;
}

/* ---------- 단원 ---------- */

/** 정리 표: 다섯 명 판과 둘이 하는 판(표준 5마, 표준 2마) */
export const TWO_ROWS = [
  ["손", "10장", "13장"],
  ["묻는 카드", "3장", "1장"],
  ["공약", "점수 카드 수", "이길 턴 수"],
  ["최소 공약", "13", "7"],
  ["최대 공약", "20", "13"],
  ["프렌드", "있음", "없음"],
  ["조커를 못 내는 턴", "첫째, 열째", "첫째, 열셋째"],
] as const;

const build = (): Step[] => [
  {
    kind: "explain",
    title: "둘이서도 할 수 있어요",
    body: [
      "두 명이면 나와 상대뿐이에요. 한 사람이 주공이 되고, **상대가 혼자 야당**이에요. 프렌드는 없어요.",
      "카드를 내고 턴을 이기는 법은 다섯 명 판과 같아요. 카드를 받는 법, 공약으로 거는 것, 턴의 수가 달라요.",
      "이 단원의 판은 모두 두 명의 표준 규칙(옵션의 표준 2마)으로 해요.",
    ],
  },
  {
    kind: "explain",
    title: "두 장 가운데 한 장을 골라요",
    body: [
      "카드를 나눠 주지 않고 번갈아 골라서 받아요. 내 차례에는 **보이는 카드 한 장과 안 보이는 카드 한 장**이 놓여요. 보이는 카드도 나만 봐요.",
      "마음에 드는 쪽을 한 장 가져요. 안 보이는 카드는 가진 뒤에야 무엇인지 알 수 있어요.",
      "고르지 않은 카드는 **판에서 빠져요**. 상대에게 가지도, 바닥 카드가 되지도 않아요.",
      "다섯 명 판의 딜러처럼 **판을 시작하는 사람**이 먼저 고르고, 공약도 먼저 불러요. 다음 판은 이번 판의 주공이 시작해요.",
    ],
  },
  {
    kind: "explain",
    title: "안 나오는 카드가 26장",
    body: [
      "열세 번씩 골라 둘 다 13장이 되면 한 장이 남아요. 이 한 장이 바닥 카드예요.",
      "53장 가운데 두 사람의 손이 26장, 바닥 카드가 1장이에요. **나머지 26장은 이번 판에 나오지 않아요.**",
      "마이티나 조커도 빠질 수 있어요. 내가 보이는 카드를 가져왔다면, 함께 놓였던 안 보이는 카드는 무엇이었는지 알 수 없어요.",
      "상대가 고를 때 놓인 두 장도 나에게는 보이지 않아서, 상대가 무엇을 버렸는지도 몰라요.",
    ],
  },
  ...TWO_PROBLEMS.pick.map(quiz),
  {
    kind: "explain",
    title: "공약은 이길 턴 수",
    body: [
      "한 사람이 13장을 들고 하니 턴도 열셋이에요. 공약은 점수 카드 장수가 아니라 **열세 턴 가운데 이길 턴 수**예요. ♥\u00a08은 기루다 ♥로 여덟 턴을 이기겠다는 약속이에요.",
      "판을 할 때 화면에는 「♥8」로 붙어 나와요. 카드 이름과 똑같아 보여도 공약이에요.",
      "주공이 이긴 턴 수가 **득점**이에요. 점수 카드가 나왔든 안 나왔든 한 턴은 1이에요.",
      "공약은 **7부터 13까지** 부를 수 있어요. 13을 부르면 바로 주공이 돼요.",
    ],
  },
  {
    kind: "explain",
    title: "바닥 카드도 묻는 카드도 한 장",
    body: [
      "주공은 바닥 카드 한 장을 받고 손에서 **한 장을 묻어요**.",
      "다섯 명 판에서는 묻은 점수 카드도 여당의 득점이었어요. 여기서는 이긴 턴만 세니 **묻은 카드는 득점에 넣지 않아요**.",
    ],
  },
  ...TWO_PROBLEMS.goal.map(quiz),
  {
    kind: "explain",
    title: "상대 한 사람과 주고받아요",
    body: [
      "이긴 주공의 기본 점수는 다섯 명 판의 식에서 13 대신 7을 빼요. **(공약 − 7) × 2 + (득점 − 공약)**이에요. 진 판은 다섯 명 판처럼 공약 − 득점이에요.",
      "야당이 한 사람이니 주공이 이기면 **상대가 낸 만큼만** 받아요. 지면 상대 한 사람에게만 내요.",
      "2배가 되는 판도 있어요. 노기루다로 이기면 2배이고, **열세 턴을 모두 이기는 런**도 2배예요. 둘 다면 4배예요.",
    ],
  },
  ...TWO_PROBLEMS.score.map(quiz),
  {
    kind: "explain",
    title: "마지막은 열셋째 턴",
    body: [
      "조커는 첫 턴과 마지막 턴에 낼 수 없어요. 둘이 하는 판의 마지막은 열째가 아니라 **열셋째 턴**이에요.",
      "그래서 조커는 둘째 턴부터 열두째 턴까지 낼 수 있어요. 그때까지 남아 있으면 **열두째 턴에 꼭 내야 해요**.",
    ],
  },
  ...TWO_PROBLEMS.joker.map(quiz),
  ...TWO_PROBLEMS.mixed.map(quiz),
  {
    kind: "explain",
    title: "한눈에 정리",
    body: ["다섯 명 판과 둘이 하는 판을 나란히 놓았어요."],
    table: {
      caption: "다섯 명 판과 둘이 하는 판의 표준 규칙",
      columns: ["", "다섯 명", "두 명"],
      rows: TWO_ROWS.map((row) => [...row]),
    },
  },
];

export const twoLesson = () =>
  lazyLesson<Lesson>(
    {
      id: TWO_LESSON_ID,
      title: "둘이 하는 판",
      summary: "골라서 받는 카드, 이길 턴 수로 부르는 공약",
    },
    build,
  );
