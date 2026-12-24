/*
 * 마이티 입문 5 「공약 걸기」에 더하는 쪽(docs/60-curriculum-mighty.md 입문 5). 포기한 뒤, 선거가 끝나는 때, 딜미스를 묻는다.
 *
 * 선거 기록과 정답은 손으로 적고, 시험(`election-lessons.test.ts`)이 엔진에 같은 차례로 부르고 포기해 다시 구한다.
 */
import type { Card, Goal } from "@game/mighty-engine";

import { copula, obj, subj } from "@/lib/josa";

import { plainGoal } from "./basics";
import type { Step } from "./lessons";
import { type AsksStandard, asStandard } from "./standard-rules";

export const ELECTION_SEATS = ["나", "민준", "서연", "지호", "하린"] as const;
const name = (seat: number) => ELECTION_SEATS[seat] as string;

export type ElectionConcept =
  /** 포기한 사람은 다시 부를 수 없고 차례도 오지 않는다 */
  | "passOut"
  /** 부른 사람은 포기하기 전까지 다시 부를 수 있다 */
  | "bidAgain"
  /** 딜러도 첫 차례에 포기할 수 있다 */
  | "dealerPass"
  /** 부른 사람만 남으면 바로 당선된다 */
  | "lastOne"
  /** 아무도 부르지 않고 모두 포기하면 다시 나눈다 */
  | "allPass"
  /** 혼자 남아도 아직 부르지 않았으면 차례가 온다 */
  | "notYet"
  /** 20을 부르면 바로 당선된다 */
  | "top"
  /** 점수 카드가 10 한 장뿐이면 딜미스다 */
  | "ten"
  /** 10이 두 장이면 딜미스가 아니다 */
  | "twoTens"
  /** 조커는 점수 카드가 아니다 */
  | "jokerZero"
  /** 한 장뿐인 점수 카드가 10이 아니면 딜미스가 아니다 */
  | "otherOne"
  /** 다시 나누는 딜러는 그대로다 */
  | "sameDealer"
  /** 마이티도 점수 카드로 센다 */
  | "mightyCounts"
  /** 남이 부른 뒤에도 내 차례면 된다 */
  | "afterBid"
  /** 내 차례가 아니면 안 된다 */
  | "myTurn";

/** 부른 공약이나 포기(null). 딜러부터 차례로 적는다 */
export type Call = Goal | null;

/** 다음에 일어날 일: 그 사람의 차례, 그 사람이 당선, 다시 나누기 */
export type Next =
  | { kind: "turn"; seat: number }
  | { kind: "elected"; seat: number }
  | { kind: "redeal" };

export type ElectionProblem = {
  concept: ElectionConcept;
  dealer: number;
  explain: string;
} & AsksStandard &
  (
    | { ask: "bid"; calls: readonly Call[]; goal: Goal; can: boolean }
    | { ask: "pass"; can: boolean }
    /** 첫째가 정답 */
    | { ask: "next"; calls: readonly Call[]; choices: readonly Next[] }
    | {
        ask: "dealMiss";
        calls: readonly Call[];
        hand: readonly Card[];
        can: boolean;
      }
    /** 첫째가 정답 */
    | { ask: "dealer"; choices: readonly number[] }
  );

const S = (score: number): Goal => ({ kiruda: "S", score });
const H = (score: number): Goal => ({ kiruda: "H", score });
const D = (score: number): Goal => ({ kiruda: "D", score });
const turn = (seat: number): Next => ({ kind: "turn", seat });
const elected = (seat: number): Next => ({ kind: "elected", seat });
const redeal: Next = { kind: "redeal" };

export const ELECTION_PROBLEMS: Record<
  "pass" | "end" | "dealMiss",
  readonly ElectionProblem[]
> = {
  pass: [
    {
      ask: "bid",
      concept: "bidAgain",
      dealer: 0,
      calls: [S(13), H(14), null, null, null],
      goal: S(15),
      can: true,
      explain:
        "나는 앞에서 ♠13을 불렀고 포기하지 않았어요. 차례가 돌아오면 14보다 큰 숫자를 다시 부를 수 있어요.",
    },
    {
      ask: "bid",
      concept: "passOut",
      dealer: 0,
      calls: [null, H(14), null],
      goal: S(15),
      can: false,
      explain:
        "나는 이미 포기했어요. 표준 규칙에서는 포기한 사람이 그 선거에서 다시 부를 수 없어요.",
    },
    {
      ask: "pass",
      concept: "dealerPass",
      standard: true,
      dealer: 0,
      can: true,
      explain:
        "가장 먼저 부르는 딜러도 포기할 수 있어요. 그러면 다음 사람인 민준의 차례예요.",
    },
  ],
  end: [
    {
      ask: "next",
      concept: "passOut",
      dealer: 0,
      calls: [null, S(14), null, H(15), null],
      choices: [turn(1), turn(0), elected(3)],
      explain:
        "포기하지 않은 사람은 민준과 지호 둘이에요. 하린 다음 자리는 나지만 이미 포기했으니 건너뛰고, 민준이 더 부를지 정해요.",
    },
    {
      ask: "next",
      concept: "lastOne",
      dealer: 4,
      calls: [S(15), null, null, null, null],
      choices: [elected(4), turn(4), turn(0)],
      explain:
        "네 사람이 포기해서 공약을 부른 하린만 남았어요. 하린에게 다시 묻지 않고 바로 당선돼요.",
    },
    {
      ask: "next",
      concept: "allPass",
      dealer: 2,
      calls: [null, null, null, null, null],
      choices: [redeal, elected(2), turn(2)],
      explain:
        "공약을 부른 사람이 없으니 당선될 사람도 없어요. 그래서 카드를 다시 나눠요. 딜러는 그대로 서연이에요.",
    },
    {
      ask: "next",
      concept: "notYet",
      dealer: 3,
      calls: [null, null, null, null],
      choices: [turn(2), elected(2), redeal],
      explain:
        "서연은 아직 공약을 부르지 않았어요. 혼자 남았어도 공약이 없으면 당선되지 않으니, 서연이 부르거나 포기할 차례예요.",
    },
    {
      ask: "next",
      concept: "top",
      dealer: 1,
      calls: [D(13), H(20)],
      choices: [elected(2), turn(3), turn(1)],
      explain:
        "점수 카드는 모두 20장이라, 표준 규칙에서는 20이 가장 큰 공약이에요. 남은 사람에게 묻지 않고 서연이 바로 당선돼요.",
    },
  ],
  dealMiss: [
    {
      ask: "dealMiss",
      concept: "ten",
      standard: true,
      dealer: 0,
      calls: [],
      hand: ["S9", "S7", "S2", "H8", "H5", "D10", "D6", "D4", "C9", "C4"],
      can: true,
      explain: "점수 카드가 ◆10 한 장뿐이에요. 그래서 선언할 수 있어요.",
    },
    {
      ask: "dealMiss",
      concept: "jokerZero",
      dealer: 0,
      calls: [],
      hand: ["JK", "S9", "S6", "H8", "H4", "H2", "D9", "D7", "C8", "C5"],
      can: true,
      explain:
        "조커는 세지만 점수 카드가 아니에요. 점수 카드가 한 장도 없으니 선언할 수 있어요.",
    },
    {
      ask: "dealMiss",
      concept: "twoTens",
      dealer: 0,
      calls: [],
      hand: ["S10", "S6", "S3", "H9", "H7", "H2", "D8", "D5", "C10", "C6"],
      can: false,
      explain:
        "점수 카드가 ♠10과 ♣10 두 장이에요. 10이어도 한 장뿐일 때만 선언할 수 있어요.",
    },
    {
      ask: "dealMiss",
      concept: "otherOne",
      standard: true,
      dealer: 0,
      calls: [],
      hand: ["S8", "S5", "S4", "HJ", "H6", "H3", "D9", "D2", "C7", "C6"],
      can: false,
      explain:
        "점수 카드가 ♥J 한 장이에요. 한 장이어도 10이 아니면 선언할 수 없어요.",
    },
    {
      ask: "dealer",
      concept: "sameDealer",
      dealer: 1,
      choices: [1, 0, 2],
      explain:
        "카드를 다시 나눠도 딜러는 바뀌지 않아요. 민준이 다시 나누고, 선거도 민준부터 시작해요.",
    },
    {
      ask: "dealMiss",
      concept: "afterBid",
      dealer: 3,
      calls: [D(14), null],
      hand: ["S9", "S8", "S3", "H7", "H6", "D9", "D5", "D2", "C8", "C4"],
      can: true,
      explain:
        "지호가 공약을 불렀어도 아직 당선되지 않았고, 지금은 내 차례예요. 점수 카드가 한 장도 없으니 선언할 수 있어요.",
    },
    {
      ask: "dealMiss",
      concept: "mightyCounts",
      dealer: 0,
      calls: [],
      hand: ["SA", "S7", "S4", "H10", "H5", "D8", "D6", "D3", "C9", "C2"],
      can: false,
      explain:
        "♠A는 마이티로 쓰는 카드여도 점수 카드예요. ♥10까지 점수 카드가 두 장이라 선언할 수 없어요.",
    },
    {
      ask: "dealMiss",
      concept: "myTurn",
      dealer: 1,
      calls: [S(13)],
      hand: ["S6", "S5", "H9", "H8", "H3", "D7", "D4", "C9", "C7", "C5"],
      can: false,
      explain:
        "점수 카드가 한 장도 없지만 지금은 서연의 차례예요. 내 차례가 오면 선언할 수 있어요.",
    },
  ],
};

export const ELECTION_STEP_DATA = new Map<Step, ElectionProblem>();

/** 선거 기록을 딜러부터 문장으로 적는다. 이어서 포기한 사람은 한 문장으로 묶는다 */
export function callsText(dealer: number, calls: readonly Call[]): string {
  const at = (i: number) => name((dealer + i) % ELECTION_SEATS.length);
  const parts: string[] = [];
  let quiet: string[] = [];
  const flush = () => {
    if (quiet.length > 0) parts.push(`${subj(quiet.join(", "))} 포기했어요.`);
    quiet = [];
  };
  calls.forEach((call, i) => {
    if (call === null) {
      quiet.push(at(i));
      return;
    }
    flush();
    parts.push(`${subj(at(i))} ${obj(`**${plainGoal(call)}**`)} 불렀어요.`);
  });
  flush();
  return parts.join(" ");
}

export function nextLabel(next: Next): string {
  if (next.kind === "redeal") return "카드를 다시 나눠요";
  if (next.kind === "elected") return `${subj(name(next.seat))} 당선돼요`;
  return next.seat === 0 ? "내 차례예요" : `${name(next.seat)}의 차례예요`;
}

function quiz(problem: ElectionProblem): Step {
  const { dealer, explain } = problem;
  const plain = ((): Extract<Step, { kind: "quiz" }> => {
    const dealt = `딜러는 ${copula(name(dealer))}.`;
    switch (problem.ask) {
      case "bid":
        return {
          kind: "quiz",
          question: `${callsText(dealer, problem.calls)} 이 선거에서 내가 ${obj(`**${plainGoal(problem.goal)}**`)} 부를 수 있을까요?`,
          options: ["부를 수 있어요", "부를 수 없어요"],
          answer: problem.can ? 0 : 1,
          explain,
        };
      case "pass":
        return {
          kind: "quiz",
          question:
            "내가 딜러라서 가장 먼저 부를 차례예요. 공약을 부르지 않고 **포기할 수 있을까요?**",
          options: ["포기할 수 있어요", "포기할 수 없어요"],
          answer: problem.can ? 0 : 1,
          explain,
        };
      case "next":
        return {
          kind: "quiz",
          question: `${callsText(dealer, problem.calls)} **이제 어떻게 될까요?**`,
          options: problem.choices.map(nextLabel),
          answer: 0,
          explain,
        };
      case "dealMiss":
        return {
          kind: "quiz",
          question: `${problem.calls.length > 0 ? callsText(dealer, problem.calls) : "내가 딜러이고 지금 내 차례예요."} 내 패가 아래와 같을 때, 지금 **딜미스를 선언할 수 있을까요?**`,
          cards: [...problem.hand],
          options: ["선언할 수 있어요", "선언할 수 없어요"],
          answer: problem.can ? 0 : 1,
          explain,
        };
      case "dealer":
        return {
          kind: "quiz",
          question: `${dealt} 내 차례에 내가 딜미스를 선언했어요. **카드를 다시 나누는 딜러**는 누구일까요?`,
          options: problem.choices.map(name),
          answer: 0,
          explain,
        };
    }
  })();
  const step = { ...plain, question: asStandard(problem, plain.question) };
  ELECTION_STEP_DATA.set(step, problem);
  return step;
}

export const ELECTION_STEPS: Step[] = [
  {
    kind: "explain",
    title: "부르기와 포기",
    body: [
      "차례는 나, 민준, 서연, 지호, 하린 순서로 돌아요. 공약을 부른 사람은 차례가 돌아올 때마다 **더 큰 숫자를 부르거나 포기**해요.",
      "포기한 사람은 그 선거에서 **다시 부를 수 없어요**. 차례도 건너뛰어요.",
      "가장 먼저 부르는 딜러도 포기할 수 있어요.",
      "포기한 사람도 다시 부를 수 있게 하거나, 딜러는 꼭 부르게 하는 규칙도 있어요. 옵션에서 고를 수 있어요.",
    ],
  },
  ...ELECTION_PROBLEMS.pass.map(quiz),
  {
    kind: "explain",
    title: "선거가 끝나는 때",
    body: [
      "공약을 부른 사람 **하나만 남으면** 그 사람이 바로 당선돼요.",
      "표준 규칙에서는 13부터 20까지 부를 수 있어요. 누가 **20**을 부르면 더 큰 숫자가 없으니 남은 사람에게 묻지 않고 바로 당선돼요.",
      "아무도 부르지 않고 다섯 명이 모두 포기하면 **카드를 다시 나눠요**. 딜러는 바뀌지 않아요.",
      "아무도 부르지 않은 채 네 명이 포기하면 아직 끝난 것이 아니에요. 남은 한 명이 부르거나 포기할 차례예요.",
    ],
  },
  ...ELECTION_PROBLEMS.end.map(quiz),
  {
    kind: "explain",
    title: "딜미스",
    body: [
      "패가 너무 나쁠 때 카드를 다시 나누자고 선언하는 것을 **딜미스**라고 해요. 딜러는 바뀌지 않아요.",
      "표준 규칙에서는 점수 카드가 **한 장도 없을 때**와 **10 한 장뿐일 때** 선언할 수 있어요. 조건은 옵션에서 바꿀 수 있어요.",
      "조커는 점수 카드가 아니에요. ♠A는 마이티로 쓰는 카드여도 점수 카드로 세요.",
      "선거에서 **내 차례일 때만** 선언할 수 있어요. 앞에서 누가 공약을 불렀어도 괜찮아요.",
    ],
    terms: ["dealMiss"],
  },
  ...ELECTION_PROBLEMS.dealMiss.map(quiz),
];
