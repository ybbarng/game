/*
 * 하트 고급 4 「내 판 복기하기」 단원(docs/60-curriculum-hearts.md 고급 4). 다시 보기 해설이 보여 주는 평균과 평가를 읽는 법,
 * 어느 수부터 다시 볼지를 가르친다. 해설 값은 컴퓨터의 의견이라, 문제는 그 값이 맞는지가 아니라 해설이 무엇이라고 말하는지만 묻는다.
 */
import type { Card } from "@game/mighty-engine";

import { cardLabel } from "@/game/terms";
import { copula, obj, pastCopula, ra, ro, subj, topic, wa } from "@/lib/josa";
import { signed } from "@/lib/signed";
import { VERDICT_LABEL, verdictOf } from "@/review/commentary";
import { REVIEW_PAGE_LINK } from "@/review/lesson-links";
import { lazyLesson } from "@/tutorial/lazy-lesson";
import type { StepTable } from "@/tutorial/types";

import {
  AGAIN_SCENE,
  BEST_SCENE,
  CLOSE_SCENES,
  EXAMPLE_MOVES,
  FIRST_SCENES,
  MEANING_SCENE,
  type ReviewMove,
  type ReviewScene,
  VERDICT_SCENES,
  type VerdictConcept,
} from "./review-scenes";
import type { HeartsLesson } from "./tutorial";
import { HEARTS_VERDICT_STEPS } from "./verdict-steps";

type Step = HeartsLesson["steps"][number];

/** 문제가 가르치는 개념. `sign`은 부호 읽기, `first`는 먼저 다시 볼 턴, `close`는 작은 차이 */
export type ReviewQuiz =
  | { concept: "sign" | VerdictConcept; move: ReviewMove }
  | { concept: "first" | "close"; moves: readonly ReviewMove[] };
/** 퀴즈 쪽이 어느 문제인지. 시험이 읽는다 */
export const REVIEW_STEP_DATA = new Map<Step, ReviewQuiz>();

const quiz = (
  data: ReviewQuiz,
  step: Omit<Extract<Step, { kind: "quiz" }>, "kind">,
): Step => {
  const made: Step = { kind: "quiz", ...step };
  REVIEW_STEP_DATA.set(made, data);
  return made;
};

/* ---------- 값 읽기 ---------- */

const round1 = (n: number) => Math.round(n * 10) / 10;
const label = (card: string) => cardLabel(card as Card);
const entries = (values: ReviewMove["values"]) =>
  Object.entries(values) as [Card, number][];
export const meanOf = (move: ReviewMove) => move.values[move.card] as number;
/** 글에 쓰는 가장 좋은 카드. 낸 카드도 똑같이 좋으면 낸 카드다 */
export const bestOf = ({ values }: ReviewMove): [Card, number] =>
  entries(values).reduce((a, b) => (b[1] > a[1] ? b : a));
export const gapOf = (move: ReviewMove) =>
  round1(bestOf(move)[1] - meanOf(move));

const points = (n: number) => `${signed(n)}점`;
const cardPoints = (card: string, mean: number) =>
  `${label(card)}(${points(mean)})`;
const gapText = (move: ReviewMove) => `${gapOf(move).toFixed(1)}점`;

/* ---------- 표 ---------- */

/** 낸 카드, 가장 좋은 카드, 다른 후보 차례(해설 글과 같은 차례) */
function moveTable(move: ReviewMove): StepTable {
  const best = bestOf(move)[0];
  const rest = entries(move.values).filter(
    ([card]) => card !== move.card && card !== best,
  );
  return {
    caption: "해설이 말한 카드마다의 평균",
    columns: ["카드", "평균", ""],
    rows: [
      [label(move.card), points(meanOf(move)), "낸 카드"],
      ...(best === move.card
        ? []
        : [[label(best), points(bestOf(move)[1]), "가장 좋은 카드"]]),
      ...rest.map(([card, mean]) => [label(card), points(mean), "다른 후보"]),
    ],
  };
}

/** 한 판의 내 수 여럿. 폭 320px에서 칸이 붙지 않게 턴은 수만 적는다 */
const turnsTable = (moves: readonly ReviewMove[]): StepTable => ({
  caption: "턴마다의 평균과 먹은 점수",
  columns: ["턴", "낸 카드", "가장 좋은 카드", "먹은 점수"],
  rows: moves.map((m) => [
    `${m.turn}`,
    `${label(m.card)} ${signed(meanOf(m))}`,
    `${label(bestOf(m)[0])} ${signed(bestOf(m)[1])}`,
    `${m.ate}점`,
  ]),
});

const GRADES = ["good", "fine", "slip", "bad"] as const;
const [GOOD, FINE, SLIP] = HEARTS_VERDICT_STEPS;
const GRADE_RANGE = [
  `${GOOD}점 미만`,
  `${GOOD}점부터 ${FINE}점 미만`,
  `${FINE}점부터 ${SLIP}점 미만`,
  `${SLIP}점 이상`,
] as const;

/* ---------- 문제 ---------- */

function meaningStep({ move }: ReviewScene): Step {
  const amount = Math.abs(meanOf(move)).toFixed(1);
  return quiz(
    { concept: "sign", move },
    {
      question: `해설에 ${ra(`「${topic(label(move.card))} 평균 ${points(meanOf(move))}」`)}고 나왔어요. **무슨 뜻일까요?**`,
      options: [
        `다른 사람 평균보다 ${amount}점 더 받는다는 뜻`,
        `다른 사람 평균보다 ${amount}점 덜 받는다는 뜻`,
        `내가 이 판에서 모두 ${amount}점을 받는다는 뜻`,
      ],
      answer: 0,
      explain: `평균은 다른 사람이 받은 점수에서 내 점수를 뺀 값이에요. −가 붙으면 내가 더 많이 받는다는 뜻이라, 다른 사람 평균보다 ${amount}점 더 받아요. 내 점수가 ${amount}점이라는 뜻은 아니에요.`,
    },
  );
}

function bestStep({ move }: ReviewScene): Step {
  const cards = entries(move.values);
  const [best, mean] = bestOf(move);
  const worst = cards.reduce((a, b) => (b[1] < a[1] ? b : a));
  return quiz(
    { concept: "sign", move },
    {
      question: `나는 ${obj(label(move.card))} 냈어요. 카드마다의 평균이 이렇다면, **가장 좋은 카드는 무엇일까요?**`,
      table: {
        caption: "해설이 말한 카드마다의 평균",
        columns: ["카드", "평균"],
        rows: cards.map(([card, m]) => [label(card), points(m)]),
      },
      options: cards.map(([card]) => label(card)),
      answer: cards.findIndex(([card]) => card === best),
      explain: `평균은 클수록 좋아요. 셋 다 −이니 0에 가장 가까운 ${subj(cardPoints(best, mean))} 가장 커요. ${topic(cardPoints(worst[0], worst[1]))} 숫자가 가장 커 보이지만 −라서 가장 나쁜 카드예요. 내가 낸 ${cardPoints(move.card, meanOf(move))}보다도 ${label(best)}의 평균이 더 커요.`,
    },
  );
}

const verdictIndex = (move: ReviewMove) =>
  GRADES.indexOf(verdictOf(gapOf(move), HEARTS_VERDICT_STEPS));

function verdictStep(concept: VerdictConcept, { move }: ReviewScene): Step {
  const at = verdictIndex(move);
  const best = bestOf(move);
  const mine = cardPoints(move.card, meanOf(move));
  const reason =
    best[0] === move.card
      ? `낸 카드 ${mine}보다 평균이 큰 카드가 없어요. 차이가 0점이라`
      : `가장 좋은 카드 ${wa(cardPoints(best[0], best[1]))} 낸 카드 ${mine}의 차이는 ${copula(gapText(move))}. ${ra(`${GRADE_RANGE[at]}`)}`;
  const wrong =
    concept === "result"
      ? move.ate > 0
        ? "이 턴에 점수를 먹었어도 판 끝까지 보면 가장 좋은 카드였어요."
        : "이 턴에 점수를 먹지 않았어도, 판 끝까지 보면 훨씬 좋은 카드가 있었어요."
      : meanOf(move) < 0
        ? "평균이 −여도 더 좋은 카드가 거의 없으면 좋은 수예요."
        : "평균이 +여도 더 좋은 카드가 있으면 그만큼 평가가 낮아져요.";
  return quiz(
    { concept, move },
    {
      question: `${move.turn}턴에 나는 ${obj(label(move.card))} 냈${
        concept === "gap"
          ? "어요."
          : move.ate > 0
            ? `고, 이 턴에 ${move.ate}점을 먹었어요.`
            : "고, 이 턴에 점수를 먹지 않았어요."
      } **평가는 무엇일까요?**`,
      table: moveTable(move),
      options: GRADES.map((g) => VERDICT_LABEL[g]),
      ordered: true,
      answer: at,
      explain: `${reason} ${copula(`**${VERDICT_LABEL[GRADES[at] as (typeof GRADES)[number]]}**`)}. ${wrong}`,
    },
  );
}

const largest = <T>(list: readonly T[], of: (item: T) => number): T =>
  list.reduce((a, b) => (of(b) > of(a) ? b : a));

function firstStep(moves: readonly ReviewMove[]): Step {
  const first = largest(moves, gapOf);
  const ate = largest(moves, (m) => m.ate);
  const low = largest(moves, (m) => -meanOf(m));
  const lost = (move: ReviewMove) => `차이는 ${copula(gapText(move))}.`;
  return quiz(
    { concept: "first", moves },
    {
      question: "한 판에서 내가 낸 수 넷이에요. **어느 턴부터 다시 볼까요?**",
      table: turnsTable(moves),
      options: moves.map((m) => `${m.turn}턴`),
      ordered: true,
      answer: moves.indexOf(first),
      explain: `${first.turn}턴은 가장 좋은 카드와 차이가 ${ro(gapText(first))} 가장 커요. ${ate.turn}턴에 점수를 가장 많이 먹었지만 ${lost(ate)} ${low.turn}턴은 평균이 가장 낮지만 ${lost(low)}`,
    },
  );
}

/** 가장 좋은 카드와 다음 카드 */
const pairOf = (move: ReviewMove) =>
  entries(move.values).sort((a, b) => b[1] - a[1]) as [
    [Card, number],
    [Card, number],
  ];
export const pairGap = (move: ReviewMove) => {
  const [a, b] = pairOf(move);
  return round1(a[1] - b[1]);
};
const pairName = (move: ReviewMove) => {
  const [a, b] = pairOf(move);
  return `${wa(label(a[0]))} ${label(b[0])}`;
};

function closeStep(moves: readonly ReviewMove[]): Step {
  const close = largest(moves, (m) => -pairGap(m));
  return quiz(
    { concept: "close", moves },
    {
      question:
        "세 판에서 가장 좋은 카드와 다음으로 좋은 카드를 뽑았어요. 남의 카드를 다시 추측하면, **어느 두 카드의 순서가 가장 바뀌기 쉬울까요?**",
      table: {
        caption: "가장 좋은 카드와 다음 카드의 평균",
        columns: ["판", "가장 좋은 카드", "다음 카드"],
        rows: moves.map((m, i) => {
          const [a, b] = pairOf(m);
          return [
            `${i + 1}`,
            `${label(a[0])} ${signed(a[1])}`,
            `${label(b[0])} ${signed(b[1])}`,
          ];
        }),
      },
      options: moves.map(pairName),
      answer: moves.indexOf(close),
      explain: `${topic(pairName(close))} 차이가 ${pairGap(close).toFixed(1)}점뿐이라, 추측이 조금만 달라져도 순서가 바뀌어요. ${moves
        .filter((m) => m !== close)
        .map((m) => `${topic(pairName(m))} ${pairGap(m).toFixed(1)}점`)
        .join(", ")} 차이라 잘 바뀌지 않아요.`,
    },
  );
}

/* ---------- 단원 ---------- */

function buildSteps(): Step[] {
  const { third, seventh, eighth, twelfth } = EXAMPLE_MOVES;
  const [best, mean] = bestOf(seventh);
  const [again, before] = [AGAIN_SCENE.again, AGAIN_SCENE.move.values];
  return [
    {
      kind: "explain",
      title: "끝난 판 다시 보기",
      body: [
        "내 차례에 카드 한 장을 낸 것을 **수**라고 해요. 끝난 판을 다시 보며 더 좋은 카드가 있었는지 한 수씩 살피는 것은 **복기**라고 해요. 점수를 많이 받았다고 모두 잘못 둔 판은 아니라서, 점수만 보지 않고 수를 봐요.",
        "첫 화면의 「내 기록」에서 「지난 게임 복기」를 열어요. 게임을 고르고 「이 판 다시 보기」를 누른 다음, ▶ 단추로 한 걸음씩 넘겨요.",
        `「상황판」을 켜면 다음에 낸 카드와 그 **평가**가 보여요. 평가는 ${GRADES.map((g) => VERDICT_LABEL[g]).join(", ")} 넷이에요. 그렇게 평가한 까닭을 적은 글이 **해설**이에요. 휴대폰에서는 평가가 적힌 줄을 누르면 해설이 펼쳐져요.`,
        "카드를 넘길 때와 낼 수 있는 카드가 하나뿐일 때는 평가가 없어요.",
      ],
    },
    {
      kind: "explain",
      title: "평균 읽기",
      body: [
        "컴퓨터는 남이 가진 카드를 여러 가지로 추측하고, 카드마다 그것을 냈을 때를 판 끝까지 둬 봐요. 그런 다음 **다른 세 사람이 받은 점수의 평균에서 내가 받은 점수를 빼요.** 추측마다 나온 이 값을 평균한 것이 해설의 「평균」이에요.",
        "하트는 점수를 적게 받을수록 좋아요. 그래서 **해설의 평균은 클수록 좋아요.** +5.0점이면 다른 사람보다 5점 덜 받고, −5.0점이면 5점 더 받는다는 뜻이에요. 「문 슛을 노리면」이 앞에 붙은 평균도 똑같이 클수록 좋아요.",
        `−가 붙은 값끼리는 0에 가까운 쪽이 더 커요. 이 표에서는 ${label(best)}의 ${subj(points(mean))} 가장 크고, ${label(seventh.card)}의 ${subj(points(meanOf(seventh)))} 가장 작아요. 그래서 ${subj(label(best))} 가장 좋은 카드예요.`,
      ],
      table: moveTable(seventh),
    },
    meaningStep(MEANING_SCENE),
    bestStep(BEST_SCENE),
    {
      kind: "explain",
      title: "평가는 가장 좋은 카드와의 차이",
      body: [
        "**평가는 가장 좋은 카드의 평균에서 낸 카드의 평균을 뺀 차이로 정해요.** 차이가 작을수록 좋은 수예요.",
        `앞의 표에서 낸 카드는 ${cardPoints(seventh.card, meanOf(seventh))}, 가장 좋은 카드는 ${pastCopula(cardPoints(best, mean))}. 차이가 ${ra(gapText(seventh))} 나쁜 수예요.`,
        "**낸 카드의 평균이 +인지 −인지는 평가와 상관없어요.** 받은 카드가 나쁘면 무엇을 내도 −예요. 그 가운데 가장 좋은 카드를 냈으면 좋은 수예요. 반대로 평균이 +여도 훨씬 좋은 카드가 있었으면 나쁜 수예요.",
      ],
      table: {
        caption: "가장 좋은 카드의 평균 − 낸 카드의 평균",
        columns: ["평가", "차이"],
        rows: GRADES.map((g, i) => [
          VERDICT_LABEL[g],
          GRADE_RANGE[i] as string,
        ]),
      },
    },
    ...VERDICT_SCENES.gap.map((s) => verdictStep("gap", s)),
    {
      kind: "explain",
      title: "먹은 점수와 평가는 달라요",
      body: [
        "**이 턴에 점수를 먹었는지로 평가하지 않아요.** 평균은 판 끝까지 둬 본 값이에요. 지금 점수를 피해도 뒤에 더 많이 먹을 수 있고, 지금 조금 먹는 것이 판 전체로는 덜 먹는 길일 수도 있어요.",
        `이 표는 한 판에서 내가 낸 두 수예요. ${third.turn}턴에는 ${ro(label(third.card))} ${third.ate}점을 먹었지만, 가장 좋은 카드를 냈으니 좋은 수예요. ${seventh.turn}턴에는 점수를 먹지 않았지만 차이가 ${ra(gapText(seventh))} 나쁜 수예요.`,
      ],
      table: turnsTable([third, seventh]),
    },
    ...VERDICT_SCENES.result.map((s) => verdictStep("result", s)),
    {
      kind: "explain",
      title: "어느 턴부터 다시 볼까",
      body: [
        "한 판에 카드를 열세 장 내요. **가장 좋은 카드와 차이가 가장 큰 턴부터 다시 봐요.** 다른 카드를 냈다면 가장 많이 나아졌을 턴이에요.",
        "▶ 단추로 넘기며 내 차례마다 평가를 봐요. 나쁜 수가 나오면 해설을 읽고, 가장 좋은 카드의 평균에서 낸 카드의 평균을 빼요. 나쁜 수가 여럿이면 뺀 값이 가장 큰 턴을 골라요. 나쁜 수가 없으면 아쉬운 수에서 같은 방법으로 찾아요.",
        `이 표의 네 턴에서는 차이가 ${gapText(seventh)}인 ${seventh.turn}턴부터 봐요. **점수를 가장 많이 먹은 턴이나 평균이 가장 낮은 턴을 고르지 않아요.** ${eighth.turn}턴에 ${eighth.ate}점을 먹었지만 차이는 ${copula(gapText(eighth))}. ${twelfth.turn}턴은 평균이 가장 낮지만 다른 카드를 내도 똑같았어요.`,
      ],
      table: turnsTable([third, seventh, eighth, twelfth]),
    },
    ...FIRST_SCENES.map((s) => firstStep(s.moves)),
    {
      kind: "explain",
      title: "해설은 컴퓨터의 의견",
      body: [
        "해설의 평균은 추측으로 셈한 값이에요. 정답이라고 증명한 것은 아니에요. **남의 카드를 다시 추측하면 평균도 조금 달라져요.**",
        `이 표는 같은 수를 두 번 셈한 것이에요. 처음에는 ${subj(label("CK"))} 더 좋았는데, 다시 추측하니 ${subj(label("H10"))} 더 좋아요. **차이가 작은 두 카드는 어느 쪽을 내도 비슷하다고 봐요.**`,
        "차이가 크면 다시 추측해도 순서가 잘 바뀌지 않아요. 그래서 차이가 큰 턴부터 보는 것이 좋아요.",
      ],
      table: {
        caption: "추측을 새로 했을 때의 평균",
        columns: ["카드", "해설", "다시 추측"],
        rows: (["CK", "H10"] as const).map((c) => [
          label(c),
          points(before[c] as number),
          points(again[c] as number),
        ]),
      },
    },
    closeStep(CLOSE_SCENES.map((s) => s.move)),
  ];
}

/** id는 정답 화면 자리를 정하는 씨앗이기도 하다(tutorial/answer-slots.ts). 바꾸면 다른 단원의 자리도 함께 움직인다 */
export const heartsReviewLesson = (): HeartsLesson =>
  lazyLesson<HeartsLesson>(
    {
      id: "hearts-review",
      title: "내 판 복기하기",
      summary: "해설의 평균과 평가 읽기, 다시 볼 턴 고르기",
      after: REVIEW_PAGE_LINK,
    },
    buildSteps,
  );
