/*
 * 하트 입문 4 「점수 계산과 문 슛」 단원의 쪽들과 입문 1의 함께 이기는 문제(docs/60-curriculum-hearts.md 입문 1·4).
 * 판 끝 점수 → 문 슛 → 한 장이라도 놓치면 → 문 슛 막기 → 게임이 끝나는 때 차례다.
 *
 * 정답·보기·풀이 속 수는 `score-quiz.ts`의 셈에서 나오고, 시험이 엔진으로 실제 게임을 두어 다시 센다. 표에 적은 점수도 실제
 * 게임에서 나온 것이다(`score-lessons.test.ts` `ORIGINS`).
 */
import { copula, obj, subj, topic } from "@/lib/josa";

import {
  END_SCORE,
  type ScoreBoard,
  type ScoreConcept,
  type ScoreProblem,
  type ScoreRow,
  scoreOption,
  scoreOptions,
  scoreValue,
  type Taken,
} from "./score-quiz";
import type { HeartsLesson } from "./tutorial";
import { SEAT_NAMES } from "./tutorial-tricks";

type Step = HeartsLesson["steps"][number];

const name = (seat: number) => SEAT_NAMES[seat] as string;

/* ---------- 문제 ---------- */

const ate = (hearts: number, queen = false): Taken => ({ hearts, queen });
const rows = (make: (seat: number) => ScoreRow): ScoreBoard => [
  make(0),
  make(1),
  make(2),
  make(3),
];
type Four<T> = readonly [T, T, T, T];
/** 판이 끝난 뒤 먹은 카드. `before`를 주면 지난 판까지의 점수도 */
const eaten = (taken: Four<Taken>, before?: Four<number>) =>
  rows((s) => ({
    taken: taken[s] as Taken,
    ...(before ? { before: before[s] as number } : {}),
  }));
const totals = (after: Four<number>) =>
  rows((s) => ({ after: after[s] as number }));

export type ScoreGroup = "share" | "count" | "moon" | "miss" | "block" | "end";

/** 설명 쪽 사이에 놓는 묶음. `share`는 입문 1에 들어간다 */
export const SCORE_PROBLEMS: Record<ScoreGroup, readonly ScoreProblem[]> = {
  share: [
    {
      board: totals([46, 111, 46, 57]),
      asked: { kind: "winner" },
      concept: "share",
      tells: ["lowest"],
      also: "이긴 사람이 없어요",
    },
  ],
  count: [
    {
      board: eaten([ate(3), ate(8, true), ate(2), ate(0)]),
      asked: { kind: "points" },
      concept: "queen",
      wrongs: ["♠Q를 먹은 사람은 하트를 세지 않는다"],
    },
    {
      board: [{ points: 4 }, { points: 0 }, { points: null }, { points: 6 }],
      asked: { kind: "rest", seat: 2 },
      concept: "rest",
      wrongs: ["♠Q를 잊고 하트 13점에서 뺀다"],
    },
    {
      board: eaten([ate(4), ate(4, true), ate(0), ate(5)], [16, 82, 40, 70]),
      asked: { kind: "sum", seat: 0 },
      concept: "add",
      wrongs: ["이 판의 점수를 지난 점수에서 뺀다"],
    },
  ],
  moon: [
    {
      board: eaten([ate(0), ate(13, true), ate(0), ate(0)], [33, 36, 55, 58]),
      asked: { kind: "sum", seat: 0 },
      concept: "moonOther",
      tells: ["add"],
      wrongs: ["남이 문 슛을 하면 하트 13점만 받는다"],
    },
    {
      board: eaten([ate(13, true), ate(0), ate(0), ate(0)], [51, 47, 27, 57]),
      asked: { kind: "sum", seat: 0 },
      concept: "moonMine",
      tells: ["add"],
      wrongs: ["문 슛을 한 사람의 점수에서 26점을 뺀다"],
    },
  ],
  miss: [
    {
      board: eaten([ate(1), ate(0), ate(0), ate(12, true)]),
      asked: { kind: "round", seat: 0 },
      concept: "missHeart",
      wrongs: ["문 슛이면 먹은 카드와 상관없이 26점을 받는다"],
    },
    {
      board: eaten([ate(0), ate(13), ate(0, true), ate(0)]),
      asked: { kind: "round", seat: 1 },
      concept: "missQueen",
      wrongs: ["문 슛에 실패하면 26점을 받는다"],
    },
  ],
  block: [
    {
      board: eaten([ate(0), ate(4), ate(1), ate(0)]),
      asked: { kind: "alive", seat: 1 },
      concept: "blocked",
      also: "스페이드 Q까지 놓쳐야 막혀요",
    },
    {
      board: eaten([ate(0), ate(6), ate(0), ate(0)]),
      asked: { kind: "alive", seat: 1 },
      concept: "open",
      also: "남은 하트만 모두 먹으면 성공해요",
    },
    {
      board: eaten([ate(0), ate(5), ate(0), ate(0, true)]),
      asked: { kind: "alive", seat: 1 },
      concept: "blockedQueen",
      also: "하트까지 놓쳐야 막혀요",
    },
  ],
  end: [
    {
      board: totals([39, 99, 25, 71]),
      asked: { kind: "end" },
      concept: "under",
      also: "한 판만 더 하고 끝나요",
    },
    {
      board: totals([50, 57, 100, 53]),
      asked: { kind: "end" },
      concept: "exact",
      also: "한 판만 더 하고 끝나요",
    },
    {
      board: eaten([ate(0), ate(0, true), ate(1), ate(4)], [28, 52, 83, 97]),
      asked: { kind: "midEnd" },
      concept: "midRound",
      also: "지호만 빠지고 이어서 해요",
    },
    {
      board: totals([73, 103, 32, 104]),
      asked: { kind: "winner" },
      concept: "lowest",
      wrongs: ["100점을 넘지 않은 사람이 모두 이긴다"],
    },
    {
      board: totals([107, 57, 57, 65]),
      asked: { kind: "tieEnd" },
      concept: "tieEnds",
      also: "게임이 끝나지만 이긴 사람은 없어요",
    },
  ],
};

/* ---------- 물음 ---------- */

const RULE_TEXT: Partial<Record<ScoreConcept, string>> = {
  add: "이 판의 점수는 지난 점수에 더해요.",
  lowest: "점수는 낮을수록 좋아요.",
};

/** 판 도중에 지난 점수와 이 판에서 먹은 카드를 더한 점수 */
const soFar = ({ before = 0, taken }: ScoreRow) =>
  before + (taken?.hearts ?? 0) + (taken?.queen ? 13 : 0);
/** 판 도중에 그 점수가 이미 100점 이상인 사람. 없으면 -1 */
export const overInRound = (board: ScoreBoard) =>
  board.findIndex((row) => soFar(row) >= END_SCORE);

function questionOf({ board, asked, tells = [] }: ScoreProblem): string {
  const rules = tells.flatMap((t) => RULE_TEXT[t] ?? []);
  const over = "판이 끝났어요.";
  switch (asked.kind) {
    case "points":
      return `${over} 네 사람은 이 판에서 몇 점씩 받을까요?`;
    case "rest":
      return `${over} ${subj(name(asked.seat))} 이 판에서 받는 점수는 몇 점일까요?`;
    case "round":
      return `${over} ${subj(name(asked.seat))} 이 판에서 받는 점수는 몇 점일까요?`;
    case "sum":
      return [over, ...rules, "내 점수는 이제 몇 점일까요?"].join(" ");
    case "alive":
      return `판 도중이에요. ${subj(name(asked.seat))} 노리는 문 슛은 어떻게 될까요?`;
    case "midEnd": {
      const seat = overInRound(board);
      if (seat < 0)
        throw new Error("판 도중 문제인데 100점 이상인 사람이 없다");
      return `한 판의 여섯 턴을 마쳤어요. ${topic(name(seat))} 지난 점수에 이 판에서 먹은 하트를 더하면 ${copula(`${soFar(board[seat] as ScoreRow)}점`)}. 게임은 어떻게 될까요?`;
    }
    case "end":
    case "tieEnd":
      return "판이 끝나고 점수를 더했어요. 게임은 어떻게 될까요?";
    case "winner":
      return [
        "누군가 100점 이상이 되어 게임이 끝났어요.",
        ...rules,
        "누가 이겼을까요?",
      ].join(" ");
  }
}

/* ---------- 풀이 ---------- */

const takenText = ({ hearts, queen }: Taken) =>
  queen
    ? hearts > 0
      ? `${hearts} + 13 = ${hearts + 13}점`
      : "13점"
    : `${hearts}점`;

function explainScore({ board, asked, concept }: ScoreProblem): string {
  const value = scoreValue(board, asked);
  const right = scoreOption(asked, value, board);
  const taken = (seat: number) => board[seat]?.taken as Taken;
  const before = (seat: number) => board[seat]?.before as number;
  const after = board.map((row) => row.after ?? 0);
  switch (concept) {
    case "queen": {
      const seat = board.findIndex((row) => row.taken?.queen);
      return `하트는 한 장에 1점, 스페이드 Q는 13점이에요. ${subj(name(seat))} 받는 점수는 하트 ${taken(seat).hearts}점에 스페이드 Q 13점을 더해 ${copula(takenText(taken(seat)))}. 네 사람의 점수를 더하면 26점이 돼요.`;
    }
    case "rest": {
      const known = board.flatMap((row) =>
        typeof row.points === "number" ? [row.points] : [],
      );
      const sum = known.reduce((a, b) => a + b, 0);
      return `네 사람의 점수를 더하면 26점이에요. 나머지 세 사람이 ${known.join(" + ")} = ${sum}점을 받았으니 26 − ${sum} = ${copula(right)}.`;
    }
    case "add":
      return `이 판에서 하트 ${taken(0).hearts}장을 먹어 ${taken(0).hearts}점을 받았어요. 지난 판까지의 점수에 더해 ${before(0)} + ${taken(0).hearts} = ${copula(right)}.`;
    case "moonOther":
      return `민준이 하트 13장과 스페이드 Q를 모두 먹었으니 문 슛이에요. 나는 한 장도 먹지 않았지만 26점을 받아요. ${before(0)} + 26 = ${copula(right)}.`;
    case "moonMine":
      return `내가 하트 13장과 스페이드 Q를 모두 먹었으니 문 슛이에요. 이 판에서 나는 0점을 받고 다른 세 사람이 26점씩 받아요. 그래서 내 점수는 ${right} 그대로예요.`;
    case "missHeart":
      return `지호가 하트 한 장을 놓쳤으니 문 슛이 아니에요. 저마다 먹은 만큼 받아서, 하트 한 장을 먹은 나는 ${copula(right)}. 지호는 12 + 13 = 25점을 받아요.`;
    case "missQueen":
      return `하트 13장을 모두 먹었어도 스페이드 Q를 서연이 먹었으니 문 슛이 아니에요. 민준은 먹은 하트만큼 ${obj(right)} 받아요. 서연도 스페이드 Q 때문에 13점을 받아요.`;
    case "blocked":
      return "서연이 이미 하트 한 장을 먹었어요. 민준이 남은 점수 카드를 모두 먹어도 하트 13장을 채울 수 없으니, 이 판의 문 슛은 막혔어요.";
    case "open":
      return `하트를 먹은 사람은 민준뿐이고, 스페이드 Q는 아직 아무도 먹지 않았어요. 그래서 문 슛은 아직 막히지 않았어요. 민준이 남은 하트 ${13 - taken(1).hearts}장과 스페이드 Q를 모두 먹으면 성공해요.`;
    case "blockedQueen":
      return "지호가 이미 스페이드 Q를 먹었어요. 민준이 하트 13장을 모두 먹어도 스페이드 Q가 없으니, 이 판의 문 슛은 막혔어요.";
    case "under":
      return `점수가 가장 높은 민준도 ${Math.max(...after)}점이라 100점에 못 미쳐요. 그래서 다음 판을 이어서 해요.`;
    case "exact":
      return "100점 이상에는 100점도 들어가요. 서연이 정확히 100점이 됐으니 이 판으로 게임이 끝나요.";
    case "midRound":
      return "지금 더하면 지호가 100점을 넘지만, 게임이 끝나는지는 판이 끝나고 점수를 더한 다음에 정해요. 그래서 남은 턴을 모두 해요.";
    case "lowest":
      return `점수는 낮을수록 좋아요. 가장 낮은 ${Math.min(...after)}점을 받은 ${subj(right)} 이겨요. 100점을 넘지 않았다고 모두 이기는 것은 아니에요.`;
    case "share":
      return `가장 낮은 점수는 ${Math.min(...after)}점이에요. 점수가 같은 ${subj(right)} 함께 이겨요.`;
    case "tieEnds":
      return `내가 ${END_SCORE}점을 넘었으니 게임이 끝나요. 가장 낮은 ${Math.min(...after)}점이 둘이라도 판을 더 하지 않고, 민준과 서연이 함께 이겨요.`;
  }
}

/** 퀴즈 쪽 → 문제(시험이 쓴다) */
export const SCORE_STEP_DATA = new Map<Step, ScoreProblem>();

function quizStep(problem: ScoreProblem): Step {
  const step: Step = {
    kind: "quiz",
    question: questionOf(problem),
    scene: { phase: "play", hands: [], board: problem.board },
    ...scoreOptions(problem),
    // 식은 앞뒤 수와 갈라 줄을 바꾸지 않는다(「16 / + 4」)
    explain: explainScore(problem).replace(/ ([−+=]) /g, "\u00a0$1\u00a0"),
  };
  SCORE_STEP_DATA.set(step, problem);
  return step;
}

const quizzes = (group: ScoreGroup) => SCORE_PROBLEMS[group].map(quizStep);

/** 입문 1에 넣는 함께 이기는 문제 */
export const shareQuizzes = () => quizzes("share");

/* ---------- 단원 ---------- */

export const moonLesson = (): HeartsLesson => ({
  id: "moon",
  title: "점수 계산과 문 슛",
  summary:
    "판이 끝난 뒤 점수 세기, 점수 카드를 몽땅 먹는 역전, 게임이 끝나는 때",
  steps: [
    {
      kind: "explain",
      title: "판이 끝나면 점수 세기",
      body: [
        "13턴이 끝나면 저마다 이 판에서 먹은 점수 카드를 세어요. 하트는 한 장에 1점, 스페이드 Q는 13점이에요.",
        "하트 13장과 스페이드 Q는 판마다 모두 나와요. 그래서 네 사람이 한 판에서 받은 점수를 더하면 **26점**이에요.",
        "받은 점수는 지난 판까지의 점수에 더해요.",
        "한 사람이 점수 카드를 모두 먹은 판만 다르게 세는데, 그 판은 바로 뒤에서 배워요.",
      ],
    },
    ...quizzes("count"),
    {
      kind: "explain",
      title: "문 슛",
      body: [
        "한 판에 **하트 13장과 스페이드 Q를 모두** 먹는 것을 **문 슛**이라고 해요. 영어 이름 Shooting the Moon을 줄인 말이에요.",
        "그러면 문 슛을 한 사람은 0점이고, **다른 세 사람이 26점씩** 받아요. 26점은 하트 13점과 스페이드 Q 13점을 더한 점수예요.",
        "점수 카드를 모두 먹으려면 거의 모든 턴을 이겨야 해서, 높은 카드가 아주 많을 때 노려요.",
      ],
    },
    ...quizzes("moon"),
    {
      kind: "explain",
      title: "한 장이라도 놓치면",
      body: [
        "하트 13장과 스페이드 Q 가운데 한 장이라도 다른 사람이 먹으면 문 슛이 아니에요. 그 판은 저마다 먹은 만큼 점수를 받아요.",
        "거의 다 먹고 실패하면 큰 점수를 떠안아요. 그래서 처음에는 노리기보다 막는 법부터 익혀요.",
      ],
    },
    ...quizzes("miss"),
    {
      kind: "explain",
      title: "문 슛 막기",
      body: [
        "누군가 하트를 계속 먹고 있다면 문 슛을 노리는 걸 수도 있어요.",
        "그럴 땐 **하트 한 장만 내가 먹어도** 문 슛은 막혀요. 1점을 먹고 26점을 피하는 셈이에요.",
        "꼭 내가 먹지 않아도 돼요. 그 사람 말고 누구든 하트나 스페이드 Q를 먹으면 그 판의 문 슛은 막혀요.",
      ],
    },
    ...quizzes("block"),
    {
      kind: "explain",
      title: "게임이 끝나는 때",
      body: [
        "판이 끝나고 점수를 더했을 때 누군가 **100점 이상**이면 게임이 끝나요. 모두 100점에 못 미치면 다음 판을 해요.",
        "판 도중에는 게임이 끝나지 않아요. 13턴을 모두 마치고 점수를 더한 다음에 정해요.",
        "이기는 사람은 100점을 넘은 사람이 아니라 점수가 **가장 낮은** 사람이에요. 가장 낮은 사람이 여럿이면 판을 더 하지 않고 함께 이겨요.",
      ],
    },
    ...quizzes("end"),
  ],
});
