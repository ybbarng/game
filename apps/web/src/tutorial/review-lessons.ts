/*
 * 마이티 고급 5 「내 판 복기하기」 단원(docs/60-curriculum-mighty.md 고급 5). 다시 보기 해설의 평균 돈과 평가를 읽는 법, 공약 단계의
 * 평가, 이긴 판의 나쁜 수와 진 판의 좋은 수, 어디부터 다시 볼지를 가르친다. 해설 값은 컴퓨터의 의견이라, 문제는 그 값이 맞는지가
 * 아니라 해설이 무엇이라고 말하는지만 묻는다.
 */
import { shownMoney } from "@/game/shown-money";
import { cardLabel, goalName } from "@/game/terms";
import { MIGHTY_VERDICT_STEPS } from "@/game/verdict-steps";
import { copula, obj, pastCopula, ra, ro, subj, topic, wa } from "@/lib/josa";
import { signed } from "@/lib/signed";
import { VERDICT_LABEL } from "@/review/commentary";
import { REVIEW_PAGE_LINK } from "@/review/lesson-links";

import { lazyLesson } from "./lazy-lesson";
import type { Lesson, Step } from "./lessons";
import { goalOf, playAction } from "./mighty-record";
import {
  AGAIN_SCENE,
  type BidMove,
  CLOSE_SCENES,
  EXAMPLE_BID,
  EXAMPLE_MOVE,
  EXAMPLE_ROUND,
  FIRST_SCENES,
  GRADE_SCENES,
  LUCK_SCENES,
  MEANING_SCENE,
  type PlayMove,
  type ReviewMove,
  type ReviewScene,
  type RoundScene,
} from "./review-scenes";
import type { StepTable } from "./types";

export const REVIEW_LESSON_ID = "mighty-review";

/**
 * 문제가 가르치는 개념. `sign`은 평균 돈의 뜻, `gap`은 카드의 평가, `bid`는 출마와 포기의 평가, `luck`은 판의 결과와 다른 평가,
 * `first`는 먼저 다시 볼 곳, `close`는 작은 차이
 */
export type ReviewQuiz =
  | { concept: "sign" | "gap"; scene: ReviewScene<PlayMove> }
  | { concept: "luck"; scene: ReviewScene<PlayMove> }
  | { concept: "bid"; scene: ReviewScene<BidMove> }
  | { concept: "first"; round: RoundScene }
  | { concept: "close"; scenes: readonly ReviewScene<PlayMove>[] };
/** 퀴즈 쪽이 어느 문제인지. 시험이 읽는다 */
export const REVIEW_STEP_DATA = new Map<Step, ReviewQuiz>();

/**
 * 보기를 적은 차례대로 보인다(`placed`). 목록 전체 섞기(`lessonQuizOrders`)에 맡기면 이 단원을 더하는 것만으로 다른 단원의 정답
 * 자리가 바뀐다. 자리가 쏠리지 않는지는 시험이 본다
 */
const PLACED = "review";

const quiz = (
  data: ReviewQuiz,
  step: Omit<Extract<Step, { kind: "quiz" }>, "kind">,
): Step => {
  const made: Step = { kind: "quiz", ...step, placed: PLACED };
  REVIEW_STEP_DATA.set(made, data);
  return made;
};

/* ---------- 값 읽기 ---------- */

/** 「돈 +12」의 +12. 해설은 돈을 정수로 보인다 */
const amount = (n: number) => signed(n, 0);
const money = (n: number) => `돈 ${amount(n)}`;
const cardName = (text: string) => {
  const { card, jokerCall } = playAction(text);
  return `${cardLabel(card)}${jokerCall ? " 조커콜" : ""}`;
};
const plainGoal = (goal: string) => goalName(goalOf(goal), 5);
const bidName = ({ goal }: BidMove) => `${plainGoal(goal)} 출마`;

/** 고른 것마다의 이름과 평균. 고른 것이 맨 앞이다 */
export function choicesOf(move: ReviewMove): [string, number][] {
  if (move.kind === "play")
    return Object.entries(move.values).map(([card, mean]) => [
      cardName(card),
      mean,
    ]);
  const bid: [string, number] = [bidName(move), move.bid];
  const pass: [string, number] = ["포기", move.pass];
  return move.chose === "bid" ? [bid, pass] : [pass, bid];
}
export const chosenOf = (move: ReviewMove) =>
  choicesOf(move)[0] as [string, number];
/** 가장 좋은 것. 고른 것도 똑같이 좋으면 고른 것이다 */
export const bestOf = (move: ReviewMove): [string, number] =>
  choicesOf(move).reduce((a, b) => (b[1] > a[1] ? b : a));
export const gapOf = (move: ReviewMove) => bestOf(move)[1] - chosenOf(move)[1];

const named = ([name, mean]: [string, number]) => `${name}(${amount(mean)})`;

const largest = <T>(list: readonly T[], of: (item: T) => number): T =>
  list.reduce((a, b) => (of(b) > of(a) ? b : a));

/* ---------- 평가 ---------- */

const GRADES = ["good", "fine", "slip", "bad"] as const;
const [GOOD, FINE, SLIP] = MIGHTY_VERDICT_STEPS.map(shownMoney) as [
  number,
  number,
  number,
];
/** 공약 단계는 차이가 이만큼 나야 다시 보라고 한다. 그보다 작으면 다시 추측했을 때 평가가 자주 바뀐다(잰 값은 docs/60 고급 5) */
export const BID_AGAIN = 30;
const GRADE_RANGE = [
  `${GOOD} 미만`,
  `${GOOD} 이상 ${FINE} 미만`,
  `${FINE} 이상 ${SLIP} 미만`,
  `${SLIP} 이상`,
] as const;
/** 평가를 묻는 표 아래 적는 경계. 문제는 경계를 외웠는지가 아니라 무엇에서 무엇을 빼는지를 묻는다 */
export const GRADE_NOTE = `차이가 ${GOOD} 미만이면 ${VERDICT_LABEL.good}, ${FINE} 미만이면 ${VERDICT_LABEL.fine}, ${SLIP} 미만이면 ${VERDICT_LABEL.slip}, 그 이상이면 ${copula(VERDICT_LABEL.bad)}.`;
export const gradeIndex = (gap: number) =>
  [GOOD, FINE, SLIP].filter((edge) => gap >= edge).length;
const gradeName = (gap: number) =>
  VERDICT_LABEL[GRADES[gradeIndex(gap)] as (typeof GRADES)[number]];

/* ---------- 표 ---------- */

/** 고른 것, 가장 좋은 것, 나머지 차례(해설 글과 같은 차례) */
function choiceTable(move: ReviewMove): StepTable {
  const chosen = chosenOf(move);
  const best = bestOf(move);
  const rest = choicesOf(move).filter(
    ([name]) => name !== chosen[0] && name !== best[0],
  );
  return {
    caption: "해설이 말한 평균 돈",
    columns: ["수", "평균 돈", ""],
    rows: [
      [chosen[0], amount(chosen[1]), "내가 고름"],
      // 가장 큰 줄에 표시를 달지 않는다. 표시가 없는 표는 셈하지 않아도 「좋은 수」인 것이 드러난다
      ...(best[0] === chosen[0] ? [] : [[best[0], amount(best[1]), ""]]),
      ...rest.map(([name, mean]) => [name, amount(mean), ""]),
    ],
  };
}

/** 평가를 묻는 문제의 표 */
const gradeTable = (move: ReviewMove): StepTable => ({
  ...choiceTable(move),
  note: GRADE_NOTE,
});

export const whenOf = (move: ReviewMove) =>
  move.kind === "bid" ? "공약" : `${move.turn}턴`;

/** 한 판에서 내가 고른 것 여럿 */
const roundTable = (moves: readonly ReviewMove[]): StepTable => ({
  caption: "내가 고른 것과 가장 좋은 것의 평균 돈",
  columns: ["언제", "내가 고른 것", "가장 좋은 것"],
  rows: moves.map((m) => [
    whenOf(m),
    ...[chosenOf(m), bestOf(m)].map(
      ([name, mean]) => `${name} ${amount(mean)}`,
    ),
  ]),
});

/* ---------- 문제 ---------- */

function meaningStep(scene: ReviewScene<PlayMove>): Step {
  const [name, mean] = chosenOf(scene.move);
  const size = Math.abs(mean);
  return quiz(
    { concept: "sign", scene },
    {
      question: `해설에 ${ra(`「이 수(${name})는 평균 ${money(mean)}」`)}고 나왔어요. **무슨 뜻일까요?**`,
      options: [
        `이 판이 끝나면 내 돈이 평균 ${size} 줄어든다는 뜻`,
        `이 턴에 지면 돈을 평균 ${size} 낸다는 뜻`,
        `가장 좋은 수보다 돈이 평균 ${size} 적다는 뜻`,
      ],
      answer: 0,
      explain: `남의 패를 여러 가지로 추측해 판 끝까지 둬 보고, 그때마다 내 돈이 얼마나 바뀌는지 평균한 값이에요. −가 붙었으니 평균 ${size} 줄어요. 돈은 턴마다 오가지 않고 판이 끝날 때 한 번 오가요. 가장 좋은 수와 견준 값도 아니에요.`,
    },
  );
}

const gradeOptions = GRADES.map((g) => VERDICT_LABEL[g]);
/** 고른 것과 가장 좋은 것의 차이와 평가를 말하는 문장 */
function gradeLine(move: ReviewMove): string {
  const gap = gapOf(move);
  const chosen = chosenOf(move);
  const says = copula(`**${gradeName(gap)}**`);
  if (gap === 0)
    return `${named(chosen)}보다 평균이 큰 것이 없어요. 차이가 0이라 ${says}.`;
  return `가장 좋은 ${wa(named(bestOf(move)))} 내가 고른 ${named(chosen)}의 차이는 ${copula(`${gap}`)}. ${ra(`${GRADE_RANGE[gradeIndex(gap)]}`)} ${says}.`;
}

function gapStep(scene: ReviewScene<PlayMove>): Step {
  const { move } = scene;
  return quiz(
    { concept: "gap", scene },
    {
      question: `${move.turn}턴에 나는 ${obj(chosenOf(move)[0])} 냈어요. **평가는 무엇일까요?**`,
      table: gradeTable(move),
      options: gradeOptions,
      ordered: true,
      answer: gradeIndex(gapOf(move)),
      explain: `${gradeLine(move)} ${
        chosenOf(move)[1] < 0
          ? "내 평균이 −인지는 평가와 상관없어요."
          : "내 평균이 +여도 더 좋은 수가 있으면 그만큼 평가가 낮아져요."
      }`,
    },
  );
}

function bidStep(scene: ReviewScene<BidMove>): Step {
  const { move } = scene;
  const [, mean] = chosenOf(move);
  const right = gapOf(move) === 0;
  const chose = move.chose === "bid" ? "출마" : "포기";
  return quiz(
    { concept: "bid", scene },
    {
      question: `공약 단계에서 나는 ${chose}했어요. **평가는 무엇일까요?**`,
      table: gradeTable(move),
      options: gradeOptions,
      ordered: true,
      answer: gradeIndex(gapOf(move)),
      explain: `${gradeLine(move)} ${
        right
          ? mean < 0
            ? `${chose}의 평균도 −지만 다른 쪽은 더 많이 잃어요.`
            : "돈을 더 따는 쪽을 골랐어요."
          : mean > 0
            ? `${chose}해도 평균은 +지만, 다른 쪽이 더 많이 따요.`
            : `${chose}하면 평균 돈을 잃고, 다른 쪽이 나아요.`
      }`,
    },
  );
}

/** 그 판이 내게 어떻게 끝났는지 */
export const endLine = ({ won, side, money: paid }: RoundScene["end"]) =>
  `이 판은 ${won ? "여당이 공약을 지켰고" : "여당이 공약을 지키지 못했고"}, 나는 ${ra(side)} ${
    paid > 0
      ? `돈 ${obj(`${paid}`)} 받았어요.`
      : `돈 ${obj(`${-paid}`)} 냈어요.`
  }`;

/** 판의 결과와 평가가 왜 따로인지 */
function luckLine(got: boolean, move: ReviewMove): string {
  const gap = gapOf(move);
  if (gradeIndex(gap) === 0)
    return got
      ? "돈을 받아서가 아니라, 더 좋은 카드와 차이가 거의 없어서 좋은 수예요."
      : "돈을 낸 판이어도 이 수에서는 더 나은 카드가 없었어요.";
  return got
    ? `돈을 받은 판이어도 이 수에서는 평균 돈 ${obj(`${gap}`)} 놓쳤어요.`
    : "돈을 내서가 아니라, 더 좋은 카드가 있어서 평가가 낮아요.";
}

function luckStep(scene: ReviewScene<PlayMove>): Step {
  const { move, end } = scene;
  return quiz(
    { concept: "luck", scene },
    {
      question: `${endLine(end)} ${move.turn}턴에 나는 ${obj(chosenOf(move)[0])} 냈어요. **이 수의 평가는 무엇일까요?**`,
      table: gradeTable(move),
      options: gradeOptions,
      ordered: true,
      answer: gradeIndex(gapOf(move)),
      explain: `${gradeLine(move)} ${luckLine(end.money > 0, move)}`,
    },
  );
}

function firstStep(round: RoundScene): Step {
  const { moves } = round;
  // 공약 단계는 차이가 충분히 커야 다시 본다
  const [skipped] = moves.filter(
    (m) => m.kind === "bid" && gapOf(m) < BID_AGAIN,
  );
  const first = largest(
    moves.filter((m) => m !== skipped),
    gapOf,
  );
  const low = largest(moves, (m) => -chosenOf(m)[1]);
  return quiz(
    { concept: "first", round },
    {
      question: "한 판에서 내가 고른 것 넷이에요. **어디부터 다시 볼까요?**",
      table: roundTable(moves),
      options: moves.map(whenOf),
      ordered: true,
      answer: moves.indexOf(first),
      explain: skipped
        ? `공약 단계는 차이가 ${ra(`${gapOf(skipped)}`)} 가장 크지만, ${BID_AGAIN}보다 작아서 다시 보지 않아요. 카드를 낸 수 가운데 ${whenOf(first)}의 차이가 ${ro(`${gapOf(first)}`)} 가장 커요.`
        : `${topic(whenOf(first))} 가장 좋은 것과 차이가 ${ro(`${gapOf(first)}`)} 가장 커요. ${topic(whenOf(low))} 평균 돈이 가장 낮지만 차이는 ${copula(`${gapOf(low)}`)}.`,
    },
  );
}

/** 그 판에서 가장 크게 놓친 차이 */
export const worstGap = ({ moves }: RoundScene) =>
  Math.max(...moves.map(gapOf));

/** 가장 좋은 수와 다음 수 */
export const pairOf = (move: PlayMove) =>
  choicesOf(move)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2) as [[string, number], [string, number]];
export const pairGap = (move: PlayMove) => {
  const [a, b] = pairOf(move);
  return a[1] - b[1];
};
const pairName = (move: PlayMove) => {
  const [a, b] = pairOf(move);
  return `${wa(a[0])} ${b[0]}`;
};

function closeStep(scenes: readonly ReviewScene<PlayMove>[]): Step {
  const moves = scenes.map((s) => s.move);
  const close = largest(moves, (m) => -pairGap(m));
  return quiz(
    { concept: "close", scenes },
    {
      question:
        "세 판에서 가장 좋은 수와 그다음 수를 뽑았어요. 남의 패를 다시 추측하면, **어느 두 카드의 순서가 가장 바뀌기 쉬울까요?**",
      table: {
        caption: "가장 좋은 수와 그다음 수의 평균 돈",
        columns: ["판", "가장 좋은 수", "그다음 수"],
        rows: moves.map((m, i) => [
          `${i + 1}`,
          ...pairOf(m).map(([name, mean]) => `${name} ${amount(mean)}`),
        ]),
      },
      options: moves.map(pairName),
      answer: moves.indexOf(close),
      explain: `${topic(pairName(close))} 차이가 ${pairGap(close)}뿐이라, 추측이 조금만 달라져도 순서가 바뀔 수 있어요. ${moves
        .filter((m) => m !== close)
        .map((m) => `${topic(pairName(m))} ${pairGap(m)}`)
        .join(", ")} 차이라 이보다 덜 바뀌어요.`,
    },
  );
}

/* ---------- 단원 ---------- */

function buildSteps(): Step[] {
  const shown = EXAMPLE_MOVE.move;
  const chosen = chosenOf(shown);
  const best = bestOf(shown);
  const bid = EXAMPLE_BID.move;
  const worst = largest(EXAMPLE_ROUND.moves, gapOf);
  // 평균이 가장 크게 떨어진 이웃한 두 걸음
  const [up, down] = largest(
    EXAMPLE_ROUND.moves
      .slice(1)
      .map((m, i) => [EXAMPLE_ROUND.moves[i] as ReviewMove, m] as const),
    ([a, b]) => chosenOf(a)[1] - chosenOf(b)[1],
  );
  return [
    {
      kind: "explain",
      title: "왜 끝난 판을 다시 볼까",
      body: [
        "마이티는 남의 패를 모른 채 골라요. 그래서 잘 골라도 지는 판이 있고, 잘못 골라도 이기는 판이 있어요. 이겼는지 졌는지만 봐서는 내가 잘 골랐는지 알기 어려워요.",
        "끝난 판을 다시 보며 내가 고른 것이 좋았는지 하나씩 살피는 것을 **복기**라고 해요. 이 단원에 나오는 판은 모두 표준 규칙(옵션의 표준 5마)으로 둬요.",
      ],
    },
    {
      kind: "explain",
      title: "다시 보기 화면 읽기",
      body: [
        "첫 화면의 「내 기록」에서 「지난 게임 복기」를 열어요. 게임을 고르고 「이 판 다시 보기」를 누른 다음, ▶ 단추로 한 걸음씩 넘겨요.",
        "카드 한 장을 내거나, 선거에서 출마하거나 포기한 것을 **수**라고 불러요. 화면 위쪽의 「상황판」을 켜면 다음 사람이 둔 수가 「실제」 뒤에 나와요. 「다음 수 · 나」라고 적혀 있으면 내 차례예요. 「고수라면」 뒤에는 컴퓨터가 고른 수가 나와요.",
        `그 아래에 내 수의 **평가**가 나와요. ${GRADES.map((g) => VERDICT_LABEL[g]).join(", ")} 넷이에요. 그렇게 평가한 까닭을 적은 글이 **해설**이에요. 휴대폰에서는 평가가 적힌 줄을 누르면 해설이 펼쳐져요.`,
        "평가가 없는 걸음도 있어요. 예를 들어 바닥 카드를 묻거나 프렌드를 부른 걸음, 낼 수 있는 카드가 하나뿐이던 걸음이에요.",
      ],
    },
    {
      kind: "explain",
      title: "평균 돈 읽기",
      body: [
        "컴퓨터는 남의 패를 64가지로 추측하고, 낼 수 있는 카드마다 그것을 냈을 때를 판 끝까지 둬 봐요. 그리고 **판이 끝날 때 내 돈이 얼마나 바뀌는지**를 평균해요. 이것이 해설의 「평균 돈」이에요.",
        "+20이면 평균 20을 따고, −20이면 평균 20을 잃는다는 뜻이에요. 여당이든 야당이든 내 돈으로 셈하니 **평균 돈은 클수록 좋아요.** −끼리는 0에 가까운 쪽이 더 커요.",
        `이 표에서는 ${best[0]}의 ${subj(amount(best[1]))} 가장 커요. 그래서 ${subj(best[0])} 가장 좋은 수예요.`,
        `실제 해설은 표가 아니라 글이에요. 「이 수(${chosen[0]})는 평균 ${copula(money(chosen[1]))}. 가장 좋은 수는 ${copula(best[0])}(평균 ${money(best[1])}).」처럼 나와요.`,
      ],
      table: choiceTable(shown),
    },
    meaningStep(MEANING_SCENE),
    {
      kind: "explain",
      title: "평가는 가장 좋은 수와의 차이",
      body: [
        "**가장 좋은 수의 평균 돈에서 내가 고른 수의 평균 돈을 빼요.** 그 차이가 작을수록 좋은 수예요.",
        `「평균 돈 읽기」의 표에서 내가 낸 카드는 ${named(chosen)}, 가장 좋은 수는 ${pastCopula(named(best))}. ${amount(best[1])}에서 ${obj(amount(chosen[1]))} 빼면 ${copula(`${gapOf(shown)}`)}. ${ra(`${GRADE_RANGE[gradeIndex(gapOf(shown))]}`)} ${copula(gradeName(gapOf(shown)))}.`,
        "**내 평균이 +인지 −인지는 평가와 상관없어요.** 이미 불리한 판에서는 무엇을 내도 −예요. 그 가운데 가장 좋은 카드를 냈으면 좋은 수예요.",
        "해설에 나오는 돈은 소수를 반올림한 값이에요. 그래서 차이가 경계에 걸리면, 직접 뺀 값과 평가가 한 칸 다를 수 있어요.",
      ],
      table: {
        caption: "가장 좋은 수의 평균 돈 − 내가 고른 수의 평균 돈",
        columns: ["평가", "차이"],
        rows: GRADES.map((g, i) => [
          VERDICT_LABEL[g],
          GRADE_RANGE[i] as string,
        ]),
      },
    },
    ...GRADE_SCENES.gap.map(gapStep),
    {
      kind: "explain",
      title: "출마와 포기의 평가",
      body: [
        "해설은 선거를 「공약 단계」라고 불러요. 이때는 남의 패를 24가지로 추측하고, **출마했을 때와 포기했을 때의 평균 돈을 견줘요.** 포기하면 보통 다른 사람이 주공이 되고 나는 프렌드나 야당으로 둬요. 그래서 포기에도 평균 돈이 있어요.",
        `이 표의 판에서 나는 ${obj(plainGoal(bid.called as string))} 불렀지만, 해설은 ${ro(plainGoal(bid.goal))} 셈했어요. 해설은 내가 부른 공약을 쓰지 않아요. 기루다는 컴퓨터가 고르고, 숫자는 그때 부를 수 있는 가장 낮은 것으로 해요.`,
        `출마의 평균은 ${amount(bid.bid)}, 포기의 평균은 ${copula(amount(bid.pass))}. 나는 출마했으니 차이가 ${ra(`${gapOf(bid)}`)} ${copula(gradeName(gapOf(bid)))}. 이때 해설은 「포기 쪽이 평균 돈 ${gapOf(bid)}만큼 나아요」라고 차이를 바로 말해요.`,
        `**공약 단계의 평가는 출마할 패였는지만 말하고, 내가 부른 기루다와 숫자가 좋았는지는 말하지 않아요.**`,
        "출마하기에 패가 많이 모자라면 돈을 셈하지 않아요. 그때는 출마가 나쁜 수, 포기가 좋은 수예요.",
      ],
      table: choiceTable(bid),
    },
    ...GRADE_SCENES.bid.map(bidStep),
    {
      kind: "explain",
      title: "진 판에도 좋은 수가 있어요",
      body: [
        "해설은 판의 결과로 평가하지 않아요. 그때 내가 볼 수 있던 것만으로 평가해요. 그래서 **돈을 받은 판에도 나쁜 수가 있을 수 있고, 돈을 낸 판에서도 좋은 수만 뒀을 수 있어요.**",
        `이 표는 한 판에서 내가 고른 것이에요. 평가가 없는 턴은 뺐어요. ${endLine(EXAMPLE_ROUND.end)} 하지만 가장 큰 차이가 ${whenOf(worst)}의 ${gapOf(worst)}뿐이에요. 가장 좋은 것만 골랐어도 평균 돈은 거의 같았으니, **실수보다 패와 운 때문에 잃은 판**으로 봐요.`,
        `해설은 내 차례마다 그때까지 나온 카드를 보고 남의 패를 새로 추측해요. 그래서 ${whenOf(up)}의 ${subj(amount(chosenOf(up)[1]))} ${whenOf(down)}에 ${ro(amount(chosenOf(down)[1]))} 떨어진 것처럼, 같은 판에서도 평균이 크게 바뀌어요.`,
      ],
      table: roundTable(EXAMPLE_ROUND.moves),
    },
    ...LUCK_SCENES.map(luckStep),
    {
      kind: "explain",
      title: "어디부터 다시 볼까",
      body: [
        "**가장 좋은 수와 차이가 가장 큰 곳부터 다시 봐요.** 다르게 골랐다면 평균 돈이 가장 많이 늘었을 곳이에요.",
        "▶ 단추로 넘기며 내 차례마다 평가를 봐요. 카드를 낸 수가 나쁜 수이면 해설에 적힌 가장 좋은 수의 평균에서 내 수의 평균을 빼요. 여럿이면 뺀 값이 가장 큰 곳을 골라요. 나쁜 수가 없으면 아쉬운 수에서 같은 방법으로 찾아요.",
        `공약 단계는 남의 패를 다시 추측하면 평가가 잘 바뀌어요. 그래서 나쁜 수라도 **차이가 ${BID_AGAIN} 이상일 때만 다시 봐요.** 패가 많이 모자라 돈을 셈하지 않은 출마도 다시 봐요.`,
        "**평균 돈이 가장 낮은 곳을 고르지 않아요.** 무엇을 골라도 잃는 때였을 수 있어요.",
        "돈을 많이 잃은 판이라고 내가 크게 놓친 판은 아니에요. 지난 게임 목록에는 놓친 차이가 나오지 않으니, 판마다 넘겨 보며 나쁜 수가 있는지 찾아요.",
      ],
    },
    ...FIRST_SCENES.map(firstStep),
    {
      kind: "explain",
      title: "다시 볼 곳을 찾았으면",
      body: [
        "**가장 좋은 수와 내 수를 견주며, 왜 그 카드가 나았을지 생각해요.** 해설은 어느 카드가 나은지만 말하고 까닭은 말하지 않아요. 두 카드를 각각 냈을 때 이 턴을 누가 먹을지, 내 높은 카드와 점수 카드가 어떻게 될지 그려 봐요.",
        "상황판에서 **그때까지 나온 카드**와 **무늬가 없다고 드러난 사람**을 봐요. 휴대폰을 세워 들면 「무늬가 없다고 드러난 사람」 줄이 있고, 넓은 화면에서는 그 사람의 패 끝에 없는 무늬가 나와요.",
        "**남의 패는 마지막에 봐요.** 그때 나는 볼 수 없던 것이에요. 휴대폰을 세워 들고 상황판을 켜면 남의 패가 판 위에 펼쳐지니, 먼저 「패 보기」를 꺼요. 넓은 화면의 상황판에는 「모든 패」가 늘 보이니, 남의 카드는 건너뛰고 봐요. 남의 패를 보고 찾은 까닭은 다음 판에서 쓸 수 없어요.",
      ],
    },
    {
      kind: "explain",
      title: "해설은 컴퓨터의 의견",
      body: [
        "해설의 평균 돈은 추측으로 셈한 값이에요. 끝까지 둬 볼 때는 모두가 컴퓨터의 가운데 단계인 「중수」처럼 둔다고 봐요. 정답이라고 증명한 것은 아니에요.",
        `**남의 패를 다시 추측하면 평균 돈도 달라져요.** 이 표는 같은 수를 두 번 셈한 것이에요. 처음에는 ${subj(bestOf(AGAIN_SCENE.move)[0])} 가장 좋았는데, 다시 추측하니 ${subj(bestOf({ ...AGAIN_SCENE.move, values: AGAIN_SCENE.again })[0])} 가장 좋아요. 두 번 모두 세 카드의 차이는 ${FINE}보다 작아요. 이렇게 **평균 돈이 비슷한 카드끼리는 어느 쪽을 골라도 비슷하다고 봐요.**`,
        `**차이가 큰 나쁜 수는 다시 추측해도 거의 늘 더 좋은 카드가 있어요.** 가장 낮은 단계인 「입문」 컴퓨터가 둔 판에서 차이가 ${SLIP} 이상 ${BID_AGAIN} 미만인 수 60개를 골랐어요. 다섯 번씩, 모두 300번 다시 추측했더니 295번은 여전히 더 좋은 카드가 있었어요. 다만 평가의 이름은 절반쯤 바뀌었어요.`,
        `공약 단계는 덜 믿을 만해요. 같은 차이에서 여전히 다른 쪽이 나았던 것은 셋 가운데 둘쯤이었어요. 차이가 ${BID_AGAIN} 이상이면 열에 아홉이었어요.`,
      ],
      table: {
        caption: "추측을 새로 했을 때의 평균 돈",
        columns: ["수", "해설", "다시 추측"],
        rows: Object.entries(AGAIN_SCENE.move.values).map(([card, mean]) => [
          cardName(card),
          amount(mean),
          amount(AGAIN_SCENE.again[card] as number),
        ]),
      },
    },
    closeStep(CLOSE_SCENES),
  ];
}

export const mightyReviewLesson = (): Lesson =>
  lazyLesson<Lesson>(
    {
      id: REVIEW_LESSON_ID,
      title: "내 판 복기하기",
      summary: "해설의 평균 돈과 평가 읽기, 다시 볼 곳 고르기",
      after: REVIEW_PAGE_LINK,
    },
    buildSteps,
  );
