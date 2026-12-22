/*
 * 민화투 배우기 고급 판단 「광 먼저냐 약 먼저냐」 단원(docs/60-curriculum-minhwatu.md 4절 ⑥, M11).
 * - 문제의 장면은 bench 기록(order-bench.json)에서 읽는다. 장면 고르기 도구(order-select-suite.ts)가 컴퓨터끼리 둔 판에서
 *   골랐고, 정답은 컴퓨터 비교(굴려 보기 평균이 모든 수 가운데 가장 높고 다른 보기보다 기준 넘게 높은 수)로 정했다.
 * - 물음은 「어느 카드를 낼까」만 묻는다(앞 전략 단원과 같은 물음). 무엇을 따질지는 설명 쪽과 풀이에서만 말한다.
 * - 글 속 숫자는 근거 항목(`OrderFact`)이 채운다. 시험(order-lessons.test.ts)이 엔진·카드 자료·장면·기록으로 다시 센다.
 * - 단원은 아무 차례로 시작할 수 있게, 문제가 기대는 규칙을 모두 이 단원 설명 쪽에 둔다(규칙 글은 약 막기 단원과 같은 문장).
 */
import type { Month } from "@game/hwatu";
import { sumPoints, YAK_NAMES, type YakId } from "@game/minhwatu-engine";

import type { Explain, Quiz } from "@/hwatu/learn/card-lessons";
import { TAGS } from "@/hwatu/learn/card-quiz";
import { about } from "@/hwatu/learn/count-core";
import { copula, obj, ro, topic, wa } from "@/lib/josa";

import BENCH from "./order-bench.json" with { type: "json" };
import { type OrderFact, orderFact, toldOrder } from "./order-facts";
import {
  FULL,
  gainWith,
  ORDER_LESSON_ID,
  type OrderConcept,
  pilesIn,
  stealChance,
  takenMonth,
} from "./order-quiz";
import { strategyFact } from "./strategy-facts";
import { ownYakOf } from "./strategy-lessons";
import { quizFact, ruleFact } from "./yak-facts";
import {
  criterionText,
  DEAD,
  EAT,
  FREE,
  kindsText,
  optionName,
  PLACES,
  PROBLEM_QUESTION,
  problemPicture,
  rolloutText,
  SCORE,
  TABLE,
  yaksText,
} from "./yak-lessons";
import {
  canMake,
  capturesOf,
  ME,
  type Move,
  problemKey,
  SEAT_NAMES,
  screenOrder,
  type YakScene,
  yakHave,
  yaksTouched,
} from "./yak-quiz";
import type { Comparison } from "./yak-rollout-suite";

/* ───────────────────────── 기록 ───────────────────────── */

/** bench 기록 한 문제(보기 0번이 정답, 1번이 그 개념만 모르는 판정의 수) */
export interface OrderProblem {
  game: number;
  turn: number;
  concept: OrderConcept;
  scene: YakScene;
  options: Move[];
  /** 정답(0번 보기)을 둘 화면 자리(장면 고르기가 공용 셈으로 정했다) */
  at: number;
  comparison: Comparison;
}

export interface OrderRecord {
  source: string;
  games: number;
  seedStart: number;
  worlds: number;
  perConcept: Record<OrderConcept, number>;
  searchLimit: number;
  candidates: Record<OrderConcept, number>;
  /** 판정이 개념으로 가르는 장면 수와, 같은 단원 다른 개념과 부딪혀 빠지는 장면 수(개념마다) */
  clashed: Record<OrderConcept, { split: number; clashed: number }>;
  problems: OrderProblem[];
}

export const ORDER_RECORD = BENCH as unknown as OrderRecord;

/* ───────────────────────── 단계 자료 ───────────────────────── */

type Say = (fact: OrderFact) => string;

/** 단계마다 그 글에 넣은 근거 항목(시험이 다시 센다) */
export const ORDER_STEP_FACTS = new Map<Explain | Quiz, OrderFact[]>();

/** 문제 단계: 기록 번호와 보기 차례(화면 보기 k번 = 기록 보기 `order[k]`) */
export interface OrderStepProblem {
  index: number;
  problem: OrderProblem;
  order: number[];
}
export const ORDER_STEP_PROBLEM = new Map<Quiz, OrderStepProblem>();

function collect<T extends Explain | Quiz>(make: (say: Say) => T): T {
  const facts: OrderFact[] = [];
  const made = make((fact) => {
    facts.push(fact);
    return toldOrder(fact);
  });
  ORDER_STEP_FACTS.set(made, facts);
  return made;
}

/* ───────────────────────── 설명 쪽 ───────────────────────── */

/** 첫 쪽: 손패·바닥·더미, 먹는 법, 카드 점수, 약, 판 점수, 죽은 약, 그림 읽는 법(약 막기 단원과 같은 문장) */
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

/**
 * 「먹는 차례」 설명: 판정(order-quiz.ts)이 보는 것(미루면 잃을 값, 빼앗길 확률과 그것을 셀 때 빼는 두 곳 — 내 손패·먹은 패,
 * 그 확률이 0인 미뤄도 안전한 카드)과 그 셈이 어림이라는 것, 정답을 정한 방법
 */
const orderPage = () =>
  collect<Explain>((say) => ({
    kind: "explain",
    title: "먹는 차례",
    body: [
      `광이든 약 카드든, 어느 카드를 먼저 먹을지는 카드 종류보다 그 카드를 다음 차례로 미뤄도 되는지가 먼저예요. 내 손패에 바닥 카드와 짝이 맞는 카드가 둘 이상이면, 이번 차례에는 하나만 내서 먹고 나머지는 다음 내 차례로 미뤄야 해요. 미룬 바닥 카드는 그사이 지우나 하준이 같은 달 카드를 내서 먹어 갈 수 있어요. 이것을 빼앗긴다고 할게요. 한 달 카드는 ${copula(say(orderFact.perMonth()))}.`,
      "그래서 얻을 값이 큰 카드부터 먹으면 손해를 볼 때가 있어요. 그 카드로 얻을 값(카드 점수, 내 약 채우기·끝내기, 남의 약 막기)에 남이 그 카드를 빼앗아 갈 확률을 곱한 값을 **미루면 잃을 값**이라고 할게요. 짝이 맞는 두 카드 가운데 하나를 먼저 먹으면 다른 하나는 그 확률만큼 잃을 수 있으니, 미루면 잃을 값이 큰 카드를 먼저 먹어요.",
      "손패·바닥·모두의 먹은 패에 없는 카드를 **못 본 카드**라고 해요. 못 본 카드는 지우와 하준의 손패나 더미에 있어요. 이 단원에서는 못 본 카드가 지우·하준의 손패와 더미에 고르게 섞여 있다고 봐요.",
      "**빼앗길 확률**: 바닥 카드와 같은 달에 못 본 카드가 있으면, 지우나 하준이 그 카드를 쥐었을 수 있어요. 두 사람 가운데 한 사람이라도 그 달 카드를 쥐었을 확률을 빼앗길 확률로 봐요. 100%에서 두 사람이 그 달 카드를 하나도 쥐지 않았을 확률을 빼서 구해요. 하나도 쥐지 않았을 확률은 두 사람 손패 한 장마다 그 달이 아닌 못 본 카드가 올 확률을 차례로 곱한 값이에요. 못 본 그 달 카드가 많을수록 확률이 커요. 이런 확률을 세는 법이 처음이면 「뒤집을 카드와 남의 손패 확률」 단원을 먼저 보면 좋아요.",
      "**내 손패도 세기**: 못 본 그 달 카드를 셀 때 내 손패의 같은 달 카드를 빼요. 내 손에 있는 카드는 지우와 하준이 쥘 수 없어요. 같은 달 카드를 내가 많이 쥐었을수록 빼앗길 확률이 작아요.",
      "**먹은 패도 세기**: 나·지우·하준의 먹은 패에 있는 같은 달 카드도 빼요. 이미 누가 먹은 카드는 다시 나오지 않아요. 그 달 카드를 누가 먹었을수록 빼앗길 확률이 작아요.",
      "**미뤄도 안전한 카드**: 그렇게 빼고 나니 못 본 그 달 카드가 하나도 없으면, 지우와 하준은 그 달 카드를 하나도 쥐고 있지 않아요. 더미에도 없으니 그 바닥 카드는 다음 내 차례까지 아무도 먹어 갈 수 없어요. 빼앗길 일이 없어 미루면 잃을 값도 없으니, 점수가 커 보여도 다음 차례에 먹고 이번 차례에는 빼앗길 수 있는 카드를 먼저 먹어요. 약을 이루는 카드도 마찬가지예요.",
      "이 셈은 어림이에요. 더미에서 뒤집은 카드로 먹어 가는 경우는 넣지 않았고, 지우나 하준이 그 달 카드를 쥐었으면 먹으러 온다고 봐요. 남이 실제로 먹으러 오는지는 그 사람이 어떻게 치는지에 달려 있어요.",
      rolloutText(say, ORDER_RECORD.worlds),
      criterionText(say),
    ],
  }));

/* ───────────────────────── 문제 ───────────────────────── */

/** 그 수로 먹을 바닥 카드 */
const floorTaken = (scene: YakScene, move: Move) =>
  capturesOf(scene, move).filter((id) => id !== move.card);

/** 그 수로 먹을 바닥 카드의 달(이 단원 보기는 모두 먹는 수다) */
function monthTaken(scene: YakScene, move: Move): Month {
  const m = takenMonth(scene, move);
  if (m === null) throw new Error("바닥 카드를 먹지 않는 보기");
  return m;
}

/** 보기 카드를 내면 먹는 카드와, 그 카드를 미루면 남이 먹어 갈 수 있는지 */
function moveLine(scene: YakScene, move: Move, tag: string, say: Say): string {
  const card = `${optionName(tag)}(${say(quizFact.card(move.card))})`;
  const got = floorTaken(scene, move);
  const month = monthTaken(scene, move);
  const eat = `${obj(card)} 내면 바닥의 ${obj(got.map((id) => say(quizFact.card(id))).join("·"))} 먹어요.`;
  const piles = pilesIn(scene, month);
  const where = `내 손패에 ${say(orderFact.inHand(scene, month))}${piles > 0 ? `, 먹은 패에 ${say(orderFact.inPiles(scene, month))}` : ""}`;
  const p = stealChance(scene, move, FULL);
  if (p < 1e-12)
    return `${eat} ${month}월 카드는 ${where} 있어 못 본 카드가 없으니, 미뤄도 안전해요.`;
  return `${eat} ${month}월 카드는 ${where} 있고 못 본 카드가 ${say(orderFact.left(scene, month))} 남아, 빼앗길 확률이 ${about(p)}${copula(say(orderFact.steal(scene, move)))}.`;
}

/** 그 수로 이룰 수 있는 내 약(없으면 null) */
function finishesOf(scene: YakScene, move: Move): YakId | null {
  try {
    return ownYakOf(scene, move, true);
  } catch {
    return null;
  }
}

/** 그 수로 막는, 남이 혼자 모으는 약과 그 사람(없으면 null) */
function blocksOf(
  scene: YakScene,
  move: Move,
): { yak: YakId; seat: number } | null {
  for (const yak of yaksTouched(capturesOf(scene, move)))
    for (let seat = 0; seat < scene.captured.length; seat++) {
      if (seat === ME) continue;
      if (yakHave(scene.captured[seat] ?? [], yak) === 0) continue;
      if (canMake(scene.captured, seat, yak, true)) return { yak, seat };
    }
  return null;
}

/**
 * 모르는 판정의 수가 지금 커 보이는 까닭: 약을 이룸, 카드 점수가 더 큼, 내 약을 채움, 남의 약을 막음 가운데 맞는 첫째
 * (없으면 빈 글). 문장은 「…지만, 」으로 끝나 뒤에 개념을 잇는다
 */
function temptation(
  scene: YakScene,
  answer: Move,
  naive: Move,
  n: string,
  say: Say,
): string {
  const done = finishesOf(scene, naive);
  if (done)
    return `${ro(n)} 먹으면 ${obj(YAK_NAMES[done])} 이뤄 지우와 하준에게서 ${say(ruleFact.yakValue(done))}씩 모두 ${obj(say(strategyFact.yakWorth(done)))} 받을 수 있지만, `;
  const b = capturesOf(scene, naive);
  if (sumPoints(b) > sumPoints(capturesOf(scene, answer)))
    return `${ro(n)} 가져오는 카드(낸 카드와 바닥 카드)는 카드 점수가 합쳐서 ${ro(say(strategyFact.points(b)))} 더 크지만, `;
  const progress = yaksTouched(b).find(
    (y) =>
      canMake(scene.captured, ME, y, true) &&
      yakHave(scene.captured[ME] ?? [], y) > 0,
  );
  if (progress)
    return `${ro(n)} 내가 모으는 ${YAK_NAMES[progress]} 카드를 채울 수 있지만, `;
  const blocked = blocksOf(scene, naive);
  if (blocked)
    return `${ro(n)} ${SEAT_NAMES[blocked.seat]}의 ${obj(YAK_NAMES[blocked.yak])} 막을 수 있지만, `;
  return "";
}

/** 개념을 짚는 문장 */
function reasonLine(p: OrderProblem, tags: string[], say: Say): string {
  const { scene } = p;
  const answer = p.options[0] as Move;
  const naive = p.options[1] as Move;
  const a = optionName(tags[0] as string);
  const n = optionName(tags[1] as string);
  const tempt = temptation(scene, answer, naive, n, say);
  const naiveCards = floorTaken(scene, naive)
    .map((id) => say(quizFact.card(id)))
    .join("·");
  const safe = stealChance(scene, naive, FULL) < 1e-12;
  const where = p.concept === "hand" ? "내 손패" : "먹은 패";
  const result = safe ? "미뤄도 안전해요" : `빼앗길 확률이 ${a} 쪽보다 작아요`;
  const mistaken = safe
    ? "그 카드도 빼앗길 수 있는 카드로 잘못 보여요"
    : "그 카드의 빼앗길 확률이 실제보다 커 보여요";
  return `${tempt}${ro(n)} 먹을 ${topic(naiveCards)} ${where}에 같은 달 카드가 ${a} 쪽보다 많아 ${result}. ${where}의 같은 달 카드를 못 본 카드에서 빼지 않으면 ${mistaken}. 미루면 잃을 값이 더 큰 ${obj(a)} 먼저 내고 ${topic(n)} 다음 차례에 내는 쪽이 나아요.`;
}

/**
 * 셋째 보기를 짚는 문장: 빼앗길 확률이 정답보다 작으면 그것을, 같거나 크면 지금 얻을 값이 더 작다는 것을 말한다
 * (판정이 미루면 잃을 값 = 얻을 값 × 빼앗길 확률로 정답을 골랐으니 둘 가운데 하나는 늘 맞다)
 */
function restLine(p: OrderProblem, tags: string[]): string {
  const { scene } = p;
  const answer = p.options[0] as Move;
  const a = optionName(tags[0] as string);
  const ra = stealChance(scene, answer, FULL);
  return p.options
    .slice(2)
    .map((o, i) => {
      const name = optionName(tags[i + 2] as string);
      const r = stealChance(scene, o, FULL);
      if (r < 1e-12)
        return stealChance(scene, p.options[1] as Move, FULL) < 1e-12
          ? `${name}도 ${optionName(tags[1] as string)}처럼 미뤄도 안전해요.`
          : `${topic(name)} 미뤄도 안전해요.`;
      if (r < ra - 1e-9) return `${topic(name)} ${a}보다 빼앗길 확률이 작아요.`;
      if (gainWith(scene, o, FULL) >= gainWith(scene, answer, FULL))
        throw new Error("셋째 보기가 빼앗길 확률도 얻을 값도 작지 않다");
      return r > ra + 1e-9
        ? `${topic(name)} ${a}보다 빼앗길 확률은 크지만 얻을 값이 작아요.`
        : `${topic(name)} ${wa(a)} 빼앗길 확률은 같지만 얻을 값이 작아요.`;
    })
    .join(" ");
}

/** 굴려 본 결과 문장 */
function rolloutLine(
  p: OrderProblem,
  index: number,
  tags: string[],
  say: Say,
): string {
  const name = (i: number) => optionName(tags[i] as string);
  const others = p.options
    .slice(1)
    .map((_, i) => `${name(i + 1)}보다 ${say(quizFact.gap(p, index, i + 1))}`)
    .join(", ");
  return `다음 차례부터 나와 지우·하준 모두 보통 실력으로 친다고 보고 판 끝까지 쳐 보면, ${obj(name(0))} 낼 때 내 평균 판 점수가 ${others} 높아요.`;
}

function problemQuiz(index: number): Quiz {
  const p = ORDER_RECORD.problems[index];
  if (!p) throw new Error(`기록에 문제가 없다: ${index}`);
  const order = screenOrder(p.options.length, p.at, problemKey(p));
  const shown = order.map((i) => p.options[i] as Move);
  const tags = p.options.map((_, i) => TAGS[order.indexOf(i)] as string);
  const made = collect<Quiz>((say) => ({
    kind: "quiz",
    question: PROBLEM_QUESTION(shown.length),
    scene: problemPicture(p.scene, shown),
    options: shown.map((_, k) => TAGS[k] as string),
    answer: p.at,
    explain: [
      ...order.map((i) =>
        moveLine(p.scene, p.options[i] as Move, tags[i] as string, say),
      ),
      reasonLine(p, tags, say),
      restLine(p, tags),
      rolloutLine(p, index, tags, say),
    ]
      .filter((x) => x !== "")
      .join(" "),
    placed: "문제",
  }));
  ORDER_STEP_PROBLEM.set(made, { index, problem: p, order });
  return made;
}

/* ───────────────────────── 단원 ───────────────────────── */

export interface OrderLesson {
  id: string;
  title: string;
  summary: string;
  steps: (Explain | Quiz)[];
}

/** 「광 먼저냐 약 먼저냐」 단원(설명 둘 뒤에 문제, 처음 쓸 때 한 번 만든다) */
let made: OrderLesson | null = null;
export function orderLessonOnce(): OrderLesson {
  made ??= {
    id: ORDER_LESSON_ID,
    title: "광 먼저냐 약 먼저냐",
    summary: "미뤄도 안전한지 따져 먹는 차례를 정한다",
    steps: [
      rulesPage(),
      orderPage(),
      ...ORDER_RECORD.problems.map((_, i) => problemQuiz(i)),
    ],
  };
  return made;
}
