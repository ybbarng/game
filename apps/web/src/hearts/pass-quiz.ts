/*
 * 하트 입문 2 「카드 넘기기」의 문제: 판 번호로 넘기는 방향 알기, 누구에게서 받나, 받은 카드(docs/60-curriculum-hearts.md 입문 2).
 * 문제마다 가르치는 개념 하나(`concept`)와 보기마다의 틀린 생각(`wrongs`)을 적는다. 방향은 아는 개념 묶음으로 세고
 * (`directionBy`), 정답은 시험이 엔진으로 둔 게임에서 다시 구한다.
 */
import {
  directionFor,
  type PassDirection,
  passTarget,
  WINDOWS_RULES,
} from "@game/hearts-engine";

import { copula, topic, wa } from "@/lib/josa";
import type { HeartsLesson } from "./tutorial";

type Quiz = Extract<HeartsLesson["steps"][number], { kind: "quiz" }>;

export type PassConcept =
  /** 왼쪽 다음은 오른쪽이다 */
  | "order"
  /** 네 번째 판은 넘기지 않는다 */
  | "rest"
  /** 네 판마다 되풀이한다 */
  | "repeat"
  /** 오른쪽으로 넘기면 왼쪽 사람에게서 받는다 */
  | "giver"
  /** 넘기기는 한 판에 한 번이다 */
  | "once";

export interface PassProblem {
  concept: PassConcept;
  /** 물음이 다시 알려 주는 앞 개념 */
  tells?: readonly PassConcept[];
  /** 방향을 묻는 판 번호(1이 첫 판) */
  round?: number;
  /** 틀린 생각의 이름 → 그 생각이 고르는 보기 */
  wrongs: Readonly<Record<string, string>>;
  quiz: Quiz;
}

const CYCLE: readonly PassDirection[] = ["left", "right", "across", "none"];

export const DIRECTION_NAME: Record<PassDirection, string> = {
  left: "왼쪽",
  right: "오른쪽",
  across: "맞은편",
  none: "넘기지 않아요",
};

export const roundName = (round: number) =>
  round === 1
    ? "첫 판"
    : `${["두", "세", "네", "다섯", "여섯", "일곱", "여덟"][round - 2]} 번째 판`;

/** 아는 개념 묶음으로 센 방향. 모두 알면 엔진과 같다 */
export function directionBy(
  round: number,
  knows: (concept: PassConcept) => boolean,
): PassDirection {
  // 되풀이를 모르면 넘기는 세 방향만 돈다고 센다
  if (round > 4 && !knows("repeat"))
    return CYCLE[(round - 1) % 3] as PassDirection;
  const at = (round - 1) % 4;
  if (at === 3 && !knows("rest")) return "left";
  if (at < 2 && !knows("order")) return CYCLE[1 - at] as PassDirection;
  return CYCLE[at] as PassDirection;
}

/** 묻는 판. 두 번째·네 번째 판으로 차례를, 다섯 번째부터로 되풀이를 묻는다 */
export const PASS_ROUNDS = [2, 4, 7, 5, 8] as const;

/** 방향을 잘못 세는 생각. 보기 넷이 모두 방향이라 문제마다 이 가운데 하나가 고르는 보기가 된다 */
const ROUND_WRONG: Record<string, (round: number) => PassDirection> = {
  "늘 왼쪽으로 넘긴다": () => "left",
  "왼쪽과 오른쪽만 번갈아 넘긴다": (r) => (r % 2 === 1 ? "left" : "right"),
  "한 판 걸러 한 번만 넘긴다": (r) => (r % 2 === 1 ? "left" : "none"),
  "넘기는 세 방향만 되풀이한다": (r) => CYCLE[(r - 1) % 3] as PassDirection,
  "맞은편부터 거꾸로 돈다": (r) =>
    (["across", "right", "left", "none"] as const)[
      (r - 1) % 4
    ] as PassDirection,
  "첫 판을 세지 않는다": (r) => CYCLE[r % 4] as PassDirection,
  "첫 판은 넘기지 않는다고 센다": (r) => CYCLE[(r + 2) % 4] as PassDirection,
  "네 판이 지나면 더 넘기지 않는다": (r) => CYCLE[r - 1] ?? "none",
};

function roundProblem(round: number): PassProblem {
  const direction = directionFor(WINDOWS_RULES, round);
  const again =
    round > 4
      ? `네 판마다 되풀이하니 ${topic(roundName(round))} ${wa(roundName(round - 4))} 같아요. `
      : "";
  // 되풀이를 묻는 문제는 한 바퀴의 차례를 다시 알려 준다
  const told =
    round > 4 ? "방향은 왼쪽 → 오른쪽 → 맞은편 → 안 넘김 차례예요. " : "";
  return {
    concept: round > 4 ? "repeat" : round === 4 ? "rest" : "order",
    ...(round > 4 ? { tells: ["order", "rest"] as const } : {}),
    round,
    wrongs: Object.fromEntries(
      Object.entries(ROUND_WRONG)
        .map(([name, wrong]) => [name, wrong(round)] as const)
        .filter(([, d]) => d !== direction)
        .map(([name, d]) => [name, DIRECTION_NAME[d]]),
    ),
    quiz: {
      kind: "quiz",
      // 네 방향을 모두 보기로 둔다(방향은 이 넷뿐이다)
      question: `${told}게임을 시작하고 ${copula(roundName(round))}. 카드를 어느 쪽으로 넘길까요?`,
      options: CYCLE.map((d) => DIRECTION_NAME[d]),
      answer: CYCLE.indexOf(direction),
      explain: `왼쪽 → 오른쪽 → 맞은편 → 안 넘김 차례예요. ${again}${
        direction === "none"
          ? "그래서 이 판은 넘기지 않고 받은 13장으로 바로 해요."
          : `그래서 ${DIRECTION_NAME[direction]} 사람에게 넘겨요.`
      }`,
    },
  };
}

export const ROUND_PROBLEMS: readonly PassProblem[] =
  PASS_ROUNDS.map(roundProblem);

const WHO: readonly string[] = ["왼쪽 사람", "맞은편 사람", "오른쪽 사람"];

/** 그 방향으로 넘기는 판에 나에게 넘기는 사람(엔진 `passTarget`) */
const giverOf = (direction: PassDirection) =>
  WHO[
    [1, 2, 3].findIndex((seat) => passTarget(seat, direction) === 0)
  ] as string;

export const GIVER_PROBLEM: PassProblem = {
  concept: "giver",
  wrongs: {
    "내가 넘기는 사람에게서 받는다": "오른쪽 사람",
    "마주 앉은 사람과 주고받는다": "맞은편 사람",
  },
  quiz: {
    kind: "quiz",
    question:
      "모두 오른쪽 사람에게 넘기는 판이에요. 나는 누구에게서 카드를 받을까요?",
    options: [...WHO],
    answer: WHO.indexOf(giverOf("right")),
    explain: `내 ${giverOf("right")}에게는 내가 바로 오른쪽 사람이에요. 그래서 그 사람이 넘긴 3장이 나에게 와요.`,
  },
};

export const RECEIVED_PROBLEM: PassProblem = {
  concept: "once",
  wrongs: {
    "받은 카드도 같은 방향으로 또 넘긴다": "왼쪽 사람에게 한 번 더 넘겨요",
    "받기 싫은 카드는 돌려준다": "나에게 준 사람에게 돌려줘요",
  },
  quiz: {
    kind: "quiz",
    question:
      "왼쪽으로 3장을 넘겼는데 하트 A를 받았어요. 이 하트 A는 어떻게 될까요?",
    options: [
      "내 손에 들고 판을 시작해요",
      "왼쪽 사람에게 한 번 더 넘겨요",
      "나에게 준 사람에게 돌려줘요",
    ],
    answer: 0,
    explain:
      "넘기기는 한 판에 한 번이고 네 사람이 한꺼번에 해요. 그래서 받은 카드는 그 판에 다시 넘기지 못하고 손에 들고 시작해요.",
  },
};

export const PASS_PROBLEMS: readonly PassProblem[] = [
  ...ROUND_PROBLEMS,
  GIVER_PROBLEM,
  RECEIVED_PROBLEM,
];
