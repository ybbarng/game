/*
 * 민화투 배우기 고급 판단 「복기」 단원(docs/60-curriculum-minhwatu.md 4절, M13).
 * - 설명 쪽에서 다시 보기 해설의 평가 뜻(고수와 같은 수면 좋은 수, 다르면 중수 어림 값 차이로 나눈다)과 그 평가의 한계를
 *   가르치고, 「해설 평가 읽기」 문제(review-verdict.ts)에서 해설이 붙일 평가를 고른 뒤, 「나쁜 수 찾기」 문제에서 정해 둔 판의
 *   한 차례를 다시 보며 내면 가장 손해인 카드를 찾는다. 이 단원에는 미션이 없고 이 두 문제 묶음만 있다.
 * - 문제의 장면은 bench 기록(review-bench.json)에서 읽는다. 장면 고르기 도구(review-select-suite.ts)가 고정 씨앗으로 컴퓨터끼리
 *   둔 판에서 골랐고, 정답은 컴퓨터 비교(굴려 보기 평균이 손패의 모든 수 가운데 꼴찌이고 다른 보기보다 기준 넘게 낮은 수)로
 *   정했다. 다시 보기 해설(`explainMinhwatu`)은 정답 기준으로 쓰지 않는다.
 * - 물음은 「어느 카드를 냈다면 가장 손해였을까」만 묻는다. 무엇을 따질지는 설명 쪽과 풀이에서만 말한다.
 * - 글 속 숫자는 근거 항목(`ReviewFact`)이 채운다. 시험(review-lessons.test.ts)이 엔진·카드 자료·장면·기록으로 다시 센다.
 * - 단원은 아무 차례로 시작할 수 있게, 문제가 기대는 규칙과 판단을 모두 이 단원 설명 쪽에 둔다(앞 단원과 같은 문장).
 */
import { YAK_CARDS, YAK_NAMES, type YakId } from "@game/minhwatu-engine";

import type { Explain, Quiz } from "@/hwatu/learn/card-lessons";
import { TAGS } from "@/hwatu/learn/card-quiz";
import { copula, obj, ro, subj, topic } from "@/lib/josa";
import { REVIEW_PAGE_LINK } from "@/review/lesson-links";

import BENCH from "./review-bench.json" with { type: "json" };
import { type ReviewFact, reviewFact, toldReview } from "./review-facts";
import { REVIEW_LESSON_ID, type ReviewConcept, takenBy } from "./review-quiz";
import {
  type VerdictCase,
  type VerdictWay,
  verdictLabel,
  verdictOptions,
  verdictWith,
  WRONG_WAYS,
} from "./review-verdict";
import { strategyFact } from "./strategy-facts";
import { fedAdd } from "./strategy-lessons";
import { feedTarget, keepYaks } from "./strategy-quiz";
import { quizFact, ruleFact } from "./yak-facts";
import {
  DEAD,
  EAT,
  FREE,
  kindsText,
  optionName,
  PLACES,
  problemPicture,
  SCORE,
  TABLE,
  yaksText,
} from "./yak-lessons";
import {
  ME,
  type Move,
  problemKey,
  SEAT_NAMES,
  screenOrder,
  type YakScene,
  yakHave,
} from "./yak-quiz";

/* ───────────────────────── 기록 ───────────────────────── */

/** 굴려 보기 결과(공용 꼴에 꼴찌 수와 수마다 꼴찌보다 높은 평균 차이를 더한 것) */
export interface ReviewRecordComparison {
  worlds: number;
  seed: number;
  stats: { move: Move; mean: number; se: number; win: number; bak: number }[];
  best: number;
  gaps: { diff: number; se: number }[];
  worst: number;
  above: { diff: number; se: number }[];
}

/** bench 기록 한 문제(보기 0번이 정답 — 가장 손해인 수, 1번이 그 개념만 모르는 판정이 가장 손해라고 보는 수) */
export interface ReviewProblem {
  game: number;
  turn: number;
  concept: ReviewConcept;
  scene: YakScene;
  options: Move[];
  /** 정답(0번 보기)을 둘 화면 자리(장면 고르기가 공용 셈으로 정했다) */
  at: number;
  comparison: ReviewRecordComparison;
}

export interface ReviewRecord {
  source: string;
  games: number;
  seedStart: number;
  worlds: number;
  perConcept: Record<ReviewConcept, number>;
  searchLimit: number;
  candidates: Record<ReviewConcept, number>;
  screenWorlds: number;
  /** 적은 세계로 거르기를 지난 후보 수, 600번 굴려 본 장면 수(한 장면의 후보 여럿은 한 번 굴린다), 기준을 넘은 후보 수 */
  screened: number;
  rolled: number;
  passed: number;
  problems: ReviewProblem[];
  /** 「해설 평가 읽기」 문제(review-verdict-suite.ts가 고름) */
  verdict: {
    games: number;
    seedStart: number;
    count: number;
    candidates: number;
    problems: VerdictCase[];
  };
}

export const REVIEW_RECORD = BENCH as unknown as ReviewRecord;

/* ───────────────────────── 단계 자료 ───────────────────────── */

type Say = (fact: ReviewFact) => string;

/** 단계마다 그 글에 넣은 근거 항목(시험이 다시 센다) */
export const REVIEW_STEP_FACTS = new Map<Explain | Quiz, ReviewFact[]>();

/** 문제 단계: 기록 번호와 보기 차례(화면 보기 k번 = 기록 보기 `order[k]`) */
export interface ReviewStepProblem {
  index: number;
  problem: ReviewProblem;
  order: number[];
}
export const REVIEW_STEP_PROBLEM = new Map<Quiz, ReviewStepProblem>();

function collect<T extends Explain | Quiz>(make: (say: Say) => T): T {
  const facts: ReviewFact[] = [];
  const made = make((fact) => {
    facts.push(fact);
    return toldReview(fact);
  });
  REVIEW_STEP_FACTS.set(made, facts);
  return made;
}

/* ───────────────────────── 설명 쪽 ───────────────────────── */

/** 첫 쪽: 손패·바닥·더미, 먹는 법, 카드 점수, 약, 판 점수, 죽은 약, 그림 읽는 법(앞 전략 단원과 같은 문장) */
const rulesPage = () =>
  collect<Explain>((say) => ({
    kind: "explain",
    title: "카드 점수와 약",
    body: [
      PLACES,
      EAT,
      kindsText(say),
      ...yaksText(say),
      SCORE,
      DEAD,
      FREE,
      TABLE,
    ],
  }));

/** 다시 보기 해설의 평가 뜻(kit.ts `explainMinhwatu`, verdict.ts `verdictOf`)과 그 평가가 놓치는 것 */
const commentaryPage = () =>
  collect<Explain>((say) => ({
    kind: "explain",
    title: "다시 보기 해설 읽기",
    body: [
      "판이 끝나면 다시 보기에서 내가 둔 수를 한 차례씩 되짚어 볼 수 있어요. 끝난 판을 다시 보며 아쉬웠던 수를 찾는 것을 **복기**라고 해요.",
      "다시 보기 해설은 내 수마다 평가를 붙여요. 이 사이트에서 가장 센 컴퓨터 「고수」가 같은 자리에서 고르는 수와 견줘서, 같은 수면 **좋은 수**예요.",
      `고수와 다른 수면 해설에 「고수라면 다른 수」와 그 수가 나오고, 두 수를 보통 실력 컴퓨터 「중수」가 수를 고를 때 쓰는 어림 값으로 견줘요. 어림 값은 그 차례에 먹는 카드 점수에, 약 카드를 채우거나 남의 약을 막는 값을 더하고, 바닥에 내려놓은 카드를 남이 먹어 갈 위험을 뺀 값이고, 클수록 나은 수로 봐요. 내 수의 어림 값이 고수의 수와 같거나 크면 좋은 수예요. 작으면 그 차이가 ${say(reviewFact.verdictStep("good"))} 이하일 때 좋은 수, ${say(reviewFact.verdictStep("good"))} 넘고 ${say(reviewFact.verdictStep("fine"))} 이하일 때 **괜찮은 수**, ${say(reviewFact.verdictStep("fine"))} 넘고 ${say(reviewFact.verdictStep("slip"))} 이하일 때 **아쉬운 수**, ${say(reviewFact.verdictStep("slip"))} 넘을 때 **나쁜 수**예요.`,
      "이 평가는 실마리예요. 고수가 고른 수도 늘 가장 좋은 것은 아니고, 어림 값은 빨리 셈하려고 줄인 값이라 판 끝까지 쳐 본 결과와 다를 때가 있어요.",
      "그래서 해설에 「고수라면 다른 수」가 나오면 평가 이름만 보지 말고 그 차례를 다시 따져 봐요. 먼저 해설이 붙인 평가를 읽어 본 다음, 정해 둔 판의 한 차례를 다시 보며 내면 가장 손해인 카드를 찾아요.",
    ],
  }));

/** 나쁜 수를 찾는 판단: 앞 전략 단원 「바닥에 둘 때」의 판단(남의 약 카드·내 약 카드)과 정답을 정한 방법 */
const findPage = () =>
  collect<Explain>((say) => ({
    kind: "explain",
    title: "나쁜 수 찾기",
    body: [
      "손패에서 바닥 카드와 짝이 없는 카드를 내면 바닥에 내려놓게 돼요. 내려놓은 카드는 다른 사람이 같은 달 카드로 먹을 수 있어서, 그 카드가 누구의 약 카드인지에 따라 손해가 커져요. 그때 따질 판단은 아래 둘이에요.",
      "약 카드를 한 사람만 먹었고 그 사람이 아직 그 약을 이룰 수 있으면, 그 사람이 그 약을 **혼자 모은다**고 해요.",
      "**남의 약 카드 내주지 않기**: 다른 사람 한 명이 혼자 모으는 약이 있으면, 그 약 카드를 바닥에 두지 않는 쪽이 나을 때가 많아요. 그 사람이 먹으면 약에 더 가까워지고, 약을 이루면 나는 그 약 점수를 내야 해요. 초약·풍약·비약은 한 달 카드를 모두 모으는 약이라, 그 약의 달 카드는 피도 약 카드예요.",
      "**내 약 카드 지키기**: 남이 약 카드를 하나도 먹지 않은 약은 내가 아직 이룰 수 있어요. 그 약 카드를 바닥에 두면 남이 먹는 순간 나는 그 약을 이룰 수 없어요. 내가 그 약 카드를 많이 먹었을수록 손해가 커요.",
      "죽은 약의 카드는 누가 먹어도 약이 되지 않으니 카드 점수만 따지면 돼요. 바닥에 둘 카드를 고를 때는 카드 점수에, 그 카드가 남이 혼자 모으는 약이나 내가 아직 이룰 수 있는 약의 카드인지를 함께 따져요. 카드 하나가 약 둘에 함께 들 때도 있으니, 그러면 두 약을 모두 따져요.",
      "손패·바닥·모두의 먹은 패에 없는 카드를 **못 본 카드**라고 해요. 못 본 카드는 지우와 하준의 손패나 더미에 있어요. 바닥에 둔 카드를 실제로 누가 먹어 갈지는 그 사람이 그 달 카드를 쥐었는지와 어떻게 치는지에 달려 있어 미리 알 수 없어요. 그래서 이 단원에서는 못 본 카드가 지우·하준의 손패와 더미에 고르게 섞여 있다고 보고 정답을 정했어요.",
      `문제의 정답은 컴퓨터로 판 끝까지 쳐 보고 정했어요. 내 자리에서 못 본 카드를 여러 가지로 섞어 채운 판을 ${say(ruleFact.worlds(REVIEW_RECORD.worlds))} 만들고, 손패에서 낼 수 있는 카드마다 그 카드를 낸 뒤 나와 지우·하준이 모두 보통 실력 컴퓨터 「중수」처럼 판 끝까지 쳐요. 그 카드를 냈을 때 내 판 점수의 평균이 손패의 카드 가운데 가장 낮은 카드가 정답이에요. 그래서 정답은 다른 사람이 보통 실력으로 친다고 볼 때의 답이에요.`,
      `쳐 본 평균은 카드를 섞는 방법에 따라 조금씩 들쭉날쭉해요. 다르게 섞어 다시 쳐 보면 두 카드의 평균 차이도 조금 오르내리는데, 그 오르내림의 흔한 크기를 **들쭉날쭉한 폭**이라고 할게요. 다른 보기의 평균이 정답보다 ${say(ruleFact.minGap())} 넘게 높고, 그 차이가 들쭉날쭉한 폭의 ${say(ruleFact.seTimes())} 넘게 큰 장면만 문제로 냈어요. 고수가 그 카드를 내지 않는 장면만 골랐어요.`,
    ],
  }));

/* ───────────────────────── 문제 ───────────────────────── */

export const REVIEW_QUESTION = (count: number) =>
  `셋이서 기본 규칙으로 치는 민화투를 다시 보기로 보고 있어요. 내 차례를 시작할 때 내 자리에서 보이는 카드예요. 내 다음은 지우, 그다음은 하준 차례예요. 손패의 ${TAGS.slice(0, count).join("·")} 가운데 어느 카드를 냈다면 가장 손해였을까요?`;

/** 보기 줄: 먹는 카드, 또는 내려놓는다는 것과 그 카드가 누구의 약 카드인지 */
function moveLine(scene: YakScene, move: Move, tag: string, say: Say): string {
  const name = optionName(tag);
  const card = `${name}(${say(quizFact.card(move.card))})`;
  const got = takenBy(scene, move);
  if (got.length > 0)
    return `${obj(card)} 내면 바닥의 ${obj(got.map((id) => say(quizFact.card(id))).join("·"))} 먹어요.`;
  const fed = feedTarget(scene, move.card, true);
  const mine = keepYaks(scene, move.card, true).filter((y) => y !== fed?.yak);
  const ties = [
    ...(fed
      ? [
          `${topic(name)} ${subj(SEAT_NAMES[fed.seat] as string)} 혼자 모으는 ${YAK_NAMES[fed.yak]} 카드예요.`,
        ]
      : []),
    ...(mine.length > 0
      ? [
          `${topic(name)} 내가 아직 이룰 수 있는 ${mine.map((y) => YAK_NAMES[y]).join("·")} 카드예요.`,
        ]
      : []),
  ];
  const tie =
    ties.length > 0
      ? ties.join(" ")
      : `${topic(name)} 누가 혼자 모으거나 내가 이룰 수 있는 약의 카드가 아니에요.`;
  return `${obj(card)} 내면 바닥에 같은 달 카드가 없어 바닥에 내려놓아요. ${tie}`;
}

/** 개념 이름(설명 쪽 굵은 글씨와 같다) */
const CONCEPT_NAMES: Partial<Record<ReviewConcept, string>> = {
  feed: "남의 약 카드 내주지 않기",
  keep: "내 약 카드 지키기",
};
export const conceptName = (c: ReviewConcept) => {
  const n = CONCEPT_NAMES[c];
  if (!n) throw new Error(`이 단원 문제에 없는 개념: ${c}`);
  return n;
};

/** 까닭: 남의 약 카드를 내주거나 내 약 카드를 내준다 */
function reasonLine(p: ReviewProblem, tags: string[], say: Say): string {
  const { scene } = p;
  const answer = p.options[0] as Move;
  const a = optionName(tags[0] as string);
  const n = optionName(tags[1] as string);
  const naive = `${obj(conceptName(p.concept))} 모르면 ${subj(n)} 더 손해로 보여요.`;
  if (p.concept === "feed") {
    const fed = feedTarget(scene, answer.card, true);
    if (!fed) throw new Error("정답 카드가 남의 약 카드가 아니다");
    const who = SEAT_NAMES[fed.seat] as string;
    const name = YAK_NAMES[fed.yak];
    const pile = scene.captured[fed.seat] ?? [];
    const add = fedAdd(fed.yak);
    // 근거 항목은 글에 나오는 차례대로 센다
    const have = say(quizFact.have(scene.captured, fed.seat, fed.yak));
    const done = yakHave(pile, fed.yak) + add >= YAK_CARDS[fed.yak].length;
    const after = done
      ? ""
      : subj(say(strategyFact.haveAfter(pile, fed.yak, add)));
    const pay = obj(say(ruleFact.yakValue(fed.yak)));
    const outcome = done
      ? `${obj(a)} 바닥에 두면 ${subj(who)} 같은 달 카드로 먹어 ${obj(name)} 바로 이룰 수 있어요. 그러면 나는 ${pay} 내요.`
      : `${obj(a)} 바닥에 두면 ${subj(who)} 같은 달 카드로 먹어 ${name} 카드가 ${after} 될 수 있어요. ${subj(who)} ${obj(name)} 이루면 나는 ${pay} 내요.`;
    return `${who}의 먹은 패에 ${name} 카드가 ${have} 있어요. ${outcome} ${naive}`;
  }
  const yaks: YakId[] = keepYaks(scene, answer.card, true);
  if (yaks.length === 0) throw new Error("정답 카드가 내 약 카드가 아니다");
  const mine = yaks
    .filter((y) => yakHave(scene.captured[ME] ?? [], y) > 0)
    .map(
      (y) =>
        `내 먹은 패에 ${YAK_NAMES[y]} 카드가 ${say(quizFact.have(scene.captured, ME, y))} 있어요. `,
    )
    .join("");
  const names = yaks.map((y) => YAK_NAMES[y]).join("·");
  return `${mine}${obj(a)} 바닥에 두면 지우나 하준이 같은 달 카드로 먹을 수 있고, 그러면 나는 ${obj(names)} 이룰 수 없어요. ${naive}`;
}

/** 굴려 본 결과 문장 */
function rolloutLine(
  p: ReviewProblem,
  index: number,
  tags: string[],
  say: Say,
): string {
  const name = (i: number) => optionName(tags[i] as string);
  const others = p.options
    .slice(1)
    .map(
      (_, i) => `${name(i + 1)}보다 ${say(reviewFact.above(p, index, i + 1))}`,
    )
    .join(", ");
  return `다음 차례부터 나와 지우·하준 모두 보통 실력으로 친다고 보고 판 끝까지 쳐 보면, ${obj(name(0))} 낼 때 내 평균 판 점수가 ${others} 낮아요.`;
}

function problemQuiz(index: number): Quiz {
  const p = REVIEW_RECORD.problems[index];
  if (!p) throw new Error(`기록에 문제가 없다: ${index}`);
  const order = screenOrder(p.options.length, p.at, problemKey(p));
  const shown = order.map((i) => p.options[i] as Move);
  const tags = p.options.map((_, i) => TAGS[order.indexOf(i)] as string);
  const made = collect<Quiz>((say) => ({
    kind: "quiz",
    question: REVIEW_QUESTION(shown.length),
    scene: problemPicture(p.scene, shown),
    options: shown.map((_, k) => TAGS[k] as string),
    answer: p.at,
    explain: [
      ...order.map((i) =>
        moveLine(p.scene, p.options[i] as Move, tags[i] as string, say),
      ),
      reasonLine(p, tags, say),
      rolloutLine(p, index, tags, say),
    ].join(" "),
    placed: "문제",
  }));
  REVIEW_STEP_PROBLEM.set(made, { index, problem: p, order });
  return made;
}

/* ───────────────────────── 해설 평가 읽기 ───────────────────────── */

/** 「해설 평가 읽기」 단계: 기록 번호와 그 문제 */
export const REVIEW_STEP_VERDICT = new Map<
  Quiz,
  { index: number; case: VerdictCase }
>();

/** 그 틀린 생각이 낸 평가를 짚는 문장 */
const WRONG_LINES: Record<
  Exclude<VerdictWay, "right">,
  (label: string, say: Say) => string
> = {
  swapped: (label) =>
    `괜찮은 수와 아쉬운 수의 구간을 맞바꿔 기억하면 ${ro(label)} 잘못 읽어요.`,
  shiftedUp: (label, say) =>
    `경계를 한 칸씩 밀려 기억해 좋은 수를 ${say(reviewFact.verdictStep("fine"))} 이하로 보면 ${ro(label)} 잘못 읽어요.`,
  shiftedDown: (label, say) =>
    `경계를 한 칸씩 당겨 기억해 괜찮은 수를 ${say(reviewFact.verdictStep("good"))} 이하로 보면 ${ro(label)} 잘못 읽어요.`,
  strict: (label) =>
    `차이가 경계 값과 같을 때 그 위 평가에 넣지 않으면 ${ro(label)} 잘못 읽어요.`,
  reversed: (label) =>
    `거꾸로 내 수에서 고수의 수를 빼면 손해가 없어 보여 ${ro(label)} 잘못 읽어요.`,
  alwaysBad: () => "고수와 다른 수라고 모두 나쁜 수는 아니에요.",
};

/** 풀이가 틀린 생각을 짚는 차례. 같은 평가를 낸 생각은 먼저 온 것만 짚으므로,
 * 차이가 경계 값과 같은 문제에서 경계 불포함이 다른 생각에 가려지지 않게 맨 앞에 둔다 */
const EXPLAIN_ORDER = [
  "strict",
  ...WRONG_WAYS.filter((w) => w !== "strict"),
] as const satisfies readonly Exclude<VerdictWay, "right">[];

function verdictQuiz(index: number): Quiz {
  const c = REVIEW_RECORD.verdict.problems[index];
  if (!c) throw new Error(`기록에 해설 평가 문제가 없다: ${index}`);
  const a = c.mineValue;
  const b = c.expertValue;
  const { options, answer } = verdictOptions(a, b);
  const right = verdictWith("right", a, b);
  const label = verdictLabel(right);
  const made = collect<Quiz>((say) => {
    const mine = `가 카드(${say(quizFact.card(c.mine.card))})`;
    const expert = `나 카드(${say(quizFact.card(c.expert.card))})`;
    // 근거 항목은 글에 나오는 차례대로 센다(시험이 글 속 차례와 견준다)
    // 정답은 괜찮은 수나 아쉬운 수뿐이다(review-verdict.ts `verdictUsable`)
    const range = () =>
      right === "fine"
        ? `${say(reviewFact.verdictStep("good"))}보다 크고 ${say(reviewFact.verdictStep("fine"))} 이하라`
        : `${say(reviewFact.verdictStep("fine"))}보다 크고 ${say(reviewFact.verdictStep("slip"))} 이하라`;
    const intro = `${obj(mine)} 냈고 고수라면 ${obj(expert)} 내니, 두 수의 어림 값을 견줘요.`;
    const loss = say(reviewFact.loss(c, index));
    const gapLine = `가 카드가 나 카드보다 어림 값이 ${loss} 작고, 그 차이가 ${range()} ${copula(label)}.`;
    const seen = new Set([right]);
    const wrong = EXPLAIN_ORDER.flatMap((w) => {
      const v = verdictWith(w, a, b);
      if (seen.has(v)) return [];
      seen.add(v);
      return [WRONG_LINES[w](verdictLabel(v), say)];
    });
    return {
      kind: "quiz",
      question: `셋이서 기본 규칙으로 치는 민화투를 다시 보기로 보고 있어요. 이 차례에 나는 손패의 가 카드를 냈고, 해설은 고수라면 나 카드를 낸다고 했어요. 중수 어림 값은 가 카드가 ${say(reviewFact.greedy(c, index, "mine"))}, 나 카드가 ${copula(say(reviewFact.greedy(c, index, "expert")))}. 해설은 가 카드에 어떤 평가를 붙였을까요?`,
      scene: problemPicture(c.scene, [c.mine, c.expert]),
      options: options.map(verdictLabel),
      answer,
      ordered: true,
      explain: [intro, gapLine, ...wrong].join(" "),
    };
  });
  REVIEW_STEP_VERDICT.set(made, { index, case: c });
  return made;
}

/* ───────────────────────── 단원 ───────────────────────── */

export interface ReviewLesson {
  id: string;
  title: string;
  summary: string;
  after: typeof REVIEW_PAGE_LINK;
  steps: (Explain | Quiz)[];
}

/**
 * 「복기」 단원(처음 쓸 때 한 번 만든다): 규칙 → 해설 읽기 설명 → 해설 평가 읽기 문제 → 나쁜 수 찾기 설명 → 나쁜 수 찾기 문제
 */
let made: ReviewLesson | null = null;
export function reviewLessonOnce(): ReviewLesson {
  made ??= {
    id: REVIEW_LESSON_ID,
    title: "복기",
    summary: "다시 보기 해설의 평가를 읽고 정해 둔 판에서 나쁜 수를 찾는다",
    after: REVIEW_PAGE_LINK,
    steps: [
      rulesPage(),
      commentaryPage(),
      ...REVIEW_RECORD.verdict.problems.map((_, i) => verdictQuiz(i)),
      findPage(),
      ...REVIEW_RECORD.problems.map((_, i) => problemQuiz(i)),
    ],
  };
  return made;
}
