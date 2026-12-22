/*
 * 고스톱 배우기 고급 판단 「복기」 단원(docs/60-curriculum-gostop.md 4절 ⑦, G15). 민화투 복기(M13)와 같은 틀이다.
 * - 설명 쪽에서 다시 보기 해설의 평가 뜻(고수와 같은 수면 좋은 수, 다르면 고수 어림 값 차이로 나눈다, `../verdict.ts`)과 그 한계를 가르치고,
 *   「나쁜 수 찾기」 문제에서 정해 둔 판의 한 차례를 다시 보며 냈다면 가장 손해였을 카드를 찾는다.
 * - 민화투에 있는 「해설 평가 읽기」 문제는 두지 않는다. 고스톱 해설은 고수와 다른 낼 카드를 차이가 작으면 늘 괜찮은 수로
 *   부른다(좋은 수 구간이 없다). 그래서 경계 값을 헷갈리는 풀이 가운데 「괜찮은 수 경계를 1.2점으로 밀려 읽기」가 괜찮은 수
 *   문제를 늘 맞혀, 정답이 아쉬운 수 하나로만 남아 정답 글 지름길로 풀린다(docs/60 G15 「만든 것」).
 * - 문제의 장면은 bench 기록(review-bench.json)에서 읽는다. 다시 보기 해설(`explainGostop`)은 정답 기준으로 쓰지 않는다.
 * - 글 속 숫자는 근거 항목이 채운다. 시험(review-lessons.test.ts)이 엔진·카드 자료·장면·기록으로 다시 센다.
 */
import { goThreshold, MATGO_RULES } from "@game/gostop-engine";
import { cardOf } from "@game/hwatu";

import type { Explain, Quiz } from "@/hwatu/learn/card-lessons";
import { TAGS } from "@/hwatu/learn/card-quiz";
import { obj, subj, topic } from "@/lib/josa";

import { VERDICT_STEPS } from "../verdict";
import type { CountScene } from "./count-quiz";
import BENCH from "./review-bench.json" with { type: "json" };
import { REVIEW_LESSON_ID, type ReviewConcept, takenBy } from "./review-quiz";
import { EAT, FLOOR_RISK, FLOW_WORDS, PLACES, scoreTextOf } from "./rule-texts";
import {
  quizFact,
  ruleFact,
  type StrategyFact,
  toldStrategy,
} from "./strategy-facts";
import {
  fedSet,
  feedText,
  kindsText,
  optionName,
  SET_DEAD,
  SET_LABEL,
  setsText,
  strategyPicture,
} from "./strategy-lessons";
import {
  MIN_GAP,
  type Move,
  problemKey,
  SE_TIMES,
  SETS,
  screenOrder,
  setHave,
} from "./strategy-quiz";

/* ───────────────────────── 기록 ───────────────────────── */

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
  scene: CountScene;
  options: Move[];
  /** 정답(0번 보기)을 둘 화면 자리 */
  at: number;
  comparison: ReviewRecordComparison;
}

export interface ReviewRecord {
  source: string;
  games: number;
  seedStart: number;
  worlds: number;
  screenWorlds: number;
  perConcept: Record<ReviewConcept, number>;
  searchLimit: number;
  candidates: Record<ReviewConcept, number>;
  screened: number;
  rolled: number;
  passed: number;
  passing: Record<ReviewConcept, number>;
  problems: ReviewProblem[];
}

export const REVIEW_RECORD = BENCH as unknown as ReviewRecord;

/* ───────────────────────── 근거 항목 ───────────────────────── */

/**
 * 기본 전략 단원의 근거 항목에 더한 것
 * - verdictStep: 해설 평가 경계(gostop/verdict.ts) · above: 그 보기의 평균이 정답보다 높은 차이
 */
export type ReviewFact =
  | StrategyFact
  | { kind: "verdictStep"; step: "fine" | "slip"; shown: string }
  | { kind: "above"; problem: number; option: number; shown: string }
  /** 맞고 기준 점수(엔진 `goThreshold`) */
  | { kind: "threshold"; shown: string };

const toldReview = (f: ReviewFact) => `**${f.shown}**`;

export const reviewFact = {
  threshold: (): ReviewFact => ({
    kind: "threshold",
    shown: `${goThreshold(MATGO_RULES)}점`,
  }),
  verdictStep: (step: "fine" | "slip"): ReviewFact => ({
    kind: "verdictStep",
    step,
    shown: `${VERDICT_STEPS[step]}점`,
  }),
  above: (p: ReviewProblem, problem: number, option: number): ReviewFact => {
    const o = p.options[option];
    const i = p.comparison.stats.findIndex(
      (s) => s.move.card === o?.card && s.move.take === o?.take,
    );
    const g = p.comparison.above[i];
    if (!g) throw new Error("기록에 그 보기가 없다");
    return {
      kind: "above",
      problem,
      option,
      shown: `${(Math.round(g.diff * 10) / 10).toFixed(1)}점`,
    };
  },
};

type Say = (fact: ReviewFact) => string;

/** 단계마다 그 글에 넣은 근거 항목(시험이 다시 센다) */
export const REVIEW_STEP_FACTS = new Map<Explain | Quiz, ReviewFact[]>();

/** 문제 단계: 기록 번호와 보기 차례(화면 보기 k번 = 기록 보기 `order[k]`) */
export const REVIEW_STEP_PROBLEM = new Map<
  Quiz,
  { index: number; problem: ReviewProblem; order: number[] }
>();

function collect<T extends Explain | Quiz>(make: (say: Say) => T): T {
  const facts: ReviewFact[] = [];
  const made = make((fact) => {
    facts.push(fact);
    return fact.kind === "verdictStep" ||
      fact.kind === "above" ||
      fact.kind === "threshold"
      ? toldReview(fact)
      : toldStrategy(fact);
  });
  REVIEW_STEP_FACTS.set(made, facts);
  return made;
}

/* ───────────────────────── 설명 쪽 ───────────────────────── */

const rulesPage = () =>
  collect<Explain>((say) => ({
    kind: "explain",
    title: "판을 보는 법",
    body: [
      "끝난 판을 다시 보며 손해였던 수를 찾으려면 판을 보는 말부터 알아야 해요.",
      PLACES,
      EAT,
      FLOOR_RISK,
      kindsText(say),
      setsText(say),
      SET_DEAD,
      scoreTextOf(say(reviewFact.threshold())),
      FLOW_WORDS,
    ],
  }));

/** 다시 보기 해설의 평가 뜻(kit.ts `explainGostop`, verdict.ts)과 그 평가가 놓치는 것 */
const commentaryPage = () =>
  collect<Explain>((say) => ({
    kind: "explain",
    title: "다시 보기 해설 읽기",
    body: [
      "판이 끝나면 다시 보기에서 내가 둔 수를 한 차례씩 되짚어 볼 수 있어요. 끝난 판을 다시 보며 아쉬웠던 수를 찾는 것을 **복기**라고 해요.",
      "다시 보기 해설은 내 수마다 평가를 붙여요. 이 사이트에서 가장 센 컴퓨터 「고수」가 같은 자리에서 고르는 수와 견줘서, 같은 수면 **좋은 수**예요.",
      "고수와 다른 수면 해설에 「고수라면 다른 수」와 그 수가 나와요. 낼 카드를 고른 차례면 두 수를 「고수」가 카드를 고를 때 쓰는 **어림 값**으로 견줘요.",
      "어림 값은 그 차례에 먹는 카드가 내 약·광·피를 얼마나 채우고 상대 약을 얼마나 막는지를 더한 값이에요. 「고수」는 여기에 내 피·광이 모자라 지면 두 배로 내게 되는 일을 피하는 값과, 상대가 기준 점수에 가까울 때 막는 값을 더 따져요. 바닥에 내려놓는 카드는 상대가 먹어 갈 위험만큼 빼요. 클수록 나은 수로 봐요.",
      `평가는 고수의 수 어림 값에서 내 수 어림 값을 뺀 차이로 나눠요. 차이가 ${say(reviewFact.verdictStep("fine"))} 이하면 **괜찮은 수**예요. 내 수의 어림 값이 더 커도 고수와 다르면 괜찮은 수로 나와요.`,
      `차이가 ${say(reviewFact.verdictStep("fine"))} 넘고 ${say(reviewFact.verdictStep("slip"))} 이하면 **아쉬운 수**, ${say(reviewFact.verdictStep("slip"))} 넘으면 **나쁜 수**예요.`,
      "점수가 기준 점수에 닿아 고와 스톱 가운데 고를 때 고수와 다르게 고르면 아쉬운 수, 같은 달 카드 둘 가운데 먹을 카드를 고수와 다르게 고르면 괜찮은 수예요.",
      "이 평가는 실마리예요. 고수가 고른 수도 늘 가장 좋은 것은 아니고, 어림 값은 빨리 셈하려고 줄인 값이라 판 끝까지 쳐 본 결과와 다를 때가 있어요. 그래서 해설에 「고수라면 다른 수」가 나오면 평가 이름만 보지 말고 그 차례를 다시 따져 봐요.",
    ],
  }));

const findPage = () =>
  collect<Explain>((say) => ({
    kind: "explain",
    title: "나쁜 수 찾기",
    body: [
      "이제 정해 둔 판의 한 차례를 다시 보며, 냈다면 가장 손해였을 카드를 찾아요. 이 단원 문제의 정답은 모두 바닥에 짝이 없어 내려놓게 되는 카드예요. 내려놓은 카드는 상대가 먹어 갈 수 있어, 어느 카드를 내려놓느냐에 따라 손해가 크게 갈려요.",
      feedText(say),
      `문제의 정답은 컴퓨터로 판 끝까지 쳐 보고 정했어요. 내 자리에서 못 본 카드는 상대 손패와 더미에 고르게 섞여 있다고 보고, 못 본 카드를 여러 가지로 섞어 채운 판을 ${say(ruleFact.worlds(REVIEW_RECORD.worlds))} 만들어요. 손패에서 낼 수 있는 카드마다 그 카드를 낸 뒤 나와 상대가 모두 이 사이트 컴퓨터 「중수」처럼 판 끝까지 쳐요. 판 끝에 받은 점수는 더하고 낸 점수는 빼서 평균을 내고, 그 평균이 손패의 카드 가운데 가장 낮은 카드가 정답이에요. 그래서 정답은 상대가 보통 실력으로 둔다고 볼 때의 답이고, 다시 보기 해설이 붙인 평가와 다를 수 있어요.`,
      `섞는 방법을 바꿔 다시 쳐 보면 평균도 조금 오르내리는데, 그 오르내림의 흔한 크기를 **들쭉날쭉한 폭**이라고 할게요. 다른 보기의 평균이 정답보다 ${say(ruleFact.minGap(MIN_GAP))} 넘게 높고, 그 차이가 들쭉날쭉한 폭의 ${say(ruleFact.seTimes(SE_TIMES))} 넘게 큰 장면만 문제로 냈어요. 고수가 그 카드를 내지 않는 장면만 골랐어요.`,
    ],
  }));

/* ───────────────────────── 문제 ───────────────────────── */

export const REVIEW_QUESTION = (count: number) =>
  `맞고를 다시 보기로 보고 있어요. 내 차례를 시작할 때 내 자리에서 보이는 카드예요. 아직 아무도 고를 부르지 않았고, 흔들기·폭탄·뻑도 없었어요. 손패의 ${TAGS.slice(0, count).join("·")} 가운데 어느 카드를 냈다면 가장 손해였을까요?`;

/** 보기 줄: 먹는 카드, 또는 바닥에 놓인다는 것 */
function moveLine(
  scene: CountScene,
  move: Move,
  tag: string,
  say: Say,
): string {
  const got = takenBy(scene, move);
  const card = `${optionName(tag)}(${say(quizFact.card(move.card))})`;
  if (got.length === 0)
    return `${topic(card)} 바닥에 같은 달 카드가 없어 바닥에 놓여요.`;
  return `${obj(card)} 내면 바닥의 ${obj(got.map((id) => say(quizFact.card(id))).join("·"))} 먹어요.`;
}

/** 까닭: 정답 카드를 바닥에 두면 상대가 무엇을 얻는지와, 개념을 모르면 다른 보기가 더 손해로 보인다는 것 */
function reasonLine(p: ReviewProblem, tags: string[], say: Say): string {
  const { scene } = p;
  const answer = p.options[0] as Move;
  const a = optionName(tags[0] as string);
  const n = optionName(tags[1] as string);
  const naive = `「내주지 않기」를 모르면 ${subj(n)} 더 손해로 보여요.`;
  const set = fedSet(scene, answer.card);
  if (set) {
    const have = say(quizFact.have(scene, 1, set));
    const risk =
      setHave(scene.captured[1], set) === SETS[set].length - 1
        ? `상대가 그 카드를 먹어 바로 ${obj(SET_LABEL[set])} 이룰 수 있어요`
        : `상대가 그 카드를 먹어 ${SET_LABEL[set]}에 다가갈 수 있어요`;
    return `상대 먹은 패에는 ${SET_LABEL[set]} 카드가 ${have} 있고 내 먹은 패에는 없어요. ${topic(a)} 상대가 모으는 ${SET_LABEL[set]} 카드라, 바닥에 두면 ${risk}. ${naive}`;
  }
  if (cardOf(answer.card).kind === "gwang")
    return `상대 먹은 패에는 광이 ${say(quizFact.gwang(scene, 1))} 있어요. ${topic(a)} 광이라, 바닥에 두면 상대가 먹어 광 점수에 다가갈 수 있어요. ${naive}`;
  throw new Error(`정답 카드가 상대에게 내줄 카드가 아니다: ${answer.card}`);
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
  return `다음 차례부터 나와 상대 모두 보통 실력으로 친다고 보고 판 끝까지 쳐 보면, ${obj(name(0))} 낼 때 내 평균 점수가 ${others} 낮아요.`;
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
    scene: strategyPicture(p.scene, shown),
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

/* ───────────────────────── 단원 ───────────────────────── */

export interface ReviewLesson {
  id: string;
  title: string;
  summary: string;
  steps: (Explain | Quiz)[];
}

/** 「복기」 단원(처음 쓸 때 한 번 만든다): 규칙 → 해설 읽기 → 나쁜 수 찾기 설명 → 나쁜 수 찾기 문제 */
let made: ReviewLesson | null = null;
export function reviewLesson(): ReviewLesson {
  made ??= {
    id: REVIEW_LESSON_ID,
    title: "복기",
    summary: "다시 보기 해설의 평가를 읽고 정해 둔 판에서 나쁜 수를 찾는다",
    steps: [
      rulesPage(),
      commentaryPage(),
      findPage(),
      ...REVIEW_RECORD.problems.map((_, i) => problemQuiz(i)),
    ],
  };
  return made;
}
