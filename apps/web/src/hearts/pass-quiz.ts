/*
 * 하트 입문 2 「카드 넘기기」의 문제: 판 번호로 넘기는 방향 알기, 누구에게서 받나, 받은 카드(docs/60-curriculum-hearts.md 입문 2).
 * 방향의 답은 엔진 `directionFor`로, 받는 사람은 `passTarget`으로 정한다.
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

const CYCLE: readonly PassDirection[] = ["left", "right", "across", "none"];

export const DIRECTION_NAME: Record<PassDirection, string> = {
  left: "왼쪽",
  right: "오른쪽",
  across: "맞은편",
  none: "넘기지 않는다",
};

export const roundName = (round: number) =>
  round === 1
    ? "첫 판"
    : `${["두", "세", "네", "다섯", "여섯", "일곱", "여덟"][round - 2]} 번째 판`;

/** `round`는 1이 첫 판이다(엔진의 판 번호와 같다) */
export const directionOfRound = (round: number): PassDirection =>
  directionFor(WINDOWS_RULES, round);

/** 묻는 판. 두 번째·네 번째 판으로 차례를, 다섯 번째부터로 되풀이를 묻는다 */
export const PASS_ROUNDS = [2, 4, 7, 5, 8] as const;

function roundQuiz(round: number): Quiz {
  const direction = directionOfRound(round);
  const again =
    round > 4
      ? `네 판마다 되풀이하니 ${topic(roundName(round))} ${wa(roundName(round - 4))} 같아요. `
      : "";
  return {
    kind: "quiz",
    // 네 방향을 모두 보기로 둔다(방향은 이 넷뿐이다)
    question: `게임을 시작하고 ${copula(roundName(round))}. 카드를 어느 쪽으로 넘길까요?`,
    options: CYCLE.map((d) => DIRECTION_NAME[d]),
    answer: CYCLE.indexOf(direction),
    explain: `왼쪽 → 오른쪽 → 맞은편 → 안 넘김 차례예요. ${again}${
      direction === "none"
        ? "그래서 이 판은 넘기지 않고 받은 13장으로 바로 해요."
        : `그래서 ${DIRECTION_NAME[direction]} 사람에게 넘겨요.`
    }`,
  };
}

export const ROUND_QUIZZES: readonly Quiz[] = PASS_ROUNDS.map(roundQuiz);

const WHO: readonly string[] = ["왼쪽 사람", "맞은편 사람", "오른쪽 사람"];

/** 그 방향으로 넘기는 판에 나에게 넘기는 사람(엔진 `passTarget`) */
export const giverOf = (direction: PassDirection) =>
  WHO[
    [1, 2, 3].findIndex((seat) => passTarget(seat, direction) === 0)
  ] as string;

export const GIVER_QUIZ: Quiz = {
  kind: "quiz",
  question:
    "모두 오른쪽 사람에게 넘기는 판이에요. 나는 누구에게서 카드를 받을까요?",
  options: [...WHO],
  answer: WHO.indexOf(giverOf("right")),
  explain: `내 ${giverOf("right")}에게는 내가 바로 오른쪽 사람이에요. 그래서 그 사람이 넘긴 3장이 나에게 와요.`,
};

export const RECEIVED_QUIZ: Quiz = {
  kind: "quiz",
  question:
    "왼쪽으로 3장을 넘겼는데 하트 A를 받았어요. 이 하트 A를 이번 판에 다시 넘길 수 있을까요?",
  options: [
    "넘길 수 없어요",
    "왼쪽 사람에게 한 번 더 넘길 수 있어요",
    "넘긴 카드와 바꿀 수 있어요",
  ],
  answer: 0,
  explain:
    "넘기기는 한 판에 한 번이고 네 사람이 한꺼번에 해요. 그래서 받은 카드는 그 판에 다시 넘기지 못하고 손에 들고 시작해요.",
};
