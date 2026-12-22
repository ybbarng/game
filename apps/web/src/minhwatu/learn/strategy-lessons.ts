/*
 * 민화투 배우기 기본 전략 「무엇을 먹을까」 단원(docs/60-curriculum-minhwatu.md 4절 ⑥, M6).
 * - 문제의 장면은 bench 기록(strategy-bench.json)에서 읽는다. 장면 고르기 도구(strategy-select-suite.ts)가 컴퓨터끼리 둔 판에서
 *   골랐고, 정답은 컴퓨터 비교(굴려 보기 평균이 모든 수 가운데 가장 높고 다른 보기보다 기준 넘게 높은 수)로 정했다.
 * - 물음은 「어느 카드를 낼까」만 묻는다(약 막기 단원과 같은 물음). 무엇을 따질지는 설명 쪽과 풀이에서만 말한다.
 * - 글 속 숫자는 근거 항목(`StrategyFact`)이 채운다. 시험(strategy-lessons.test.ts)이 엔진·카드 자료·장면·기록으로 다시 센다.
 * - 단원은 아무 차례로 시작할 수 있게, 문제가 기대는 규칙을 모두 이 단원 설명 쪽에 둔다(규칙 글은 약 막기 단원과 같은 문장).
 */
import {
  cardPoints,
  type PlayerCount,
  sumPoints,
  YAK_CARDS,
  YAK_MONTH,
  YAK_NAMES,
  type YakId,
} from "@game/minhwatu-engine";

import type { Explain, Quiz } from "@/hwatu/learn/card-lessons";
import { TAGS } from "@/hwatu/learn/card-quiz";
import { copula, obj, ro, subj, topic } from "@/lib/josa";

import FLOOR_BENCH from "./floor-bench.json" with { type: "json" };
import BENCH from "./strategy-bench.json" with { type: "json" };
import {
  type StrategyFact,
  strategyFact,
  toldStrategy,
} from "./strategy-facts";
import {
  EAT_LESSON_ID,
  FLOOR_LESSON_ID,
  type FloorConcept,
  feedTarget,
  keepYaks,
  SHARE,
  type TaughtConcept,
  yakWorth,
} from "./strategy-quiz";
import { PLAYERS_LABEL, seatName } from "./turn-quiz";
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
  playersOf,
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
export interface StrategyProblem {
  game: number;
  turn: number;
  concept: TaughtConcept;
  scene: YakScene;
  options: Move[];
  /** 정답(0번 보기)을 둘 화면 자리(장면 고르기가 공용 셈으로 정했다) */
  at: number;
  comparison: Comparison;
}

export interface StrategyRecord {
  source: string;
  games: number;
  seedStart: number;
  worlds: number;
  perConcept: Record<TaughtConcept, number>;
  poolSeed: number;
  gamesUsed: number;
  problems: StrategyProblem[];
}

export const STRATEGY_RECORD = BENCH as unknown as StrategyRecord;

/* ───────────────────────── 단계 자료 ───────────────────────── */

type Say = (fact: StrategyFact) => string;

/** 단계마다 그 글에 넣은 근거 항목(시험이 다시 센다) */
export const STRATEGY_STEP_FACTS = new Map<Explain | Quiz, StrategyFact[]>();

/** 문제 단계: 기록 번호와 보기 차례(화면 보기 k번 = 기록 보기 `order[k]`) */
export interface StrategyStepProblem {
  index: number;
  problem: StrategyProblem;
  order: number[];
}
export const STRATEGY_STEP_PROBLEM = new Map<Quiz, StrategyStepProblem>();

function collect<T extends Explain | Quiz>(make: (say: Say) => T): T {
  const facts: StrategyFact[] = [];
  const made = make((fact) => {
    facts.push(fact);
    return toldStrategy(fact);
  });
  STRATEGY_STEP_FACTS.set(made, facts);
  return made;
}

/* ───────────────────────── 풀이가 짚는 약 ───────────────────────── */

/** 그 수로 먹는 카드 가운데 그 약 카드 장수 */
export const addOf = (scene: YakScene, move: Move, yak: YakId) =>
  capturesOf(scene, move).filter((id) => YAK_CARDS[yak].includes(id)).length;

/**
 * 그 수가 채우는 내 약(아직 이룰 수 있는 약 가운데 그 수로 먹는 약 카드가 있는 것). `done`이면 그 수로 다 모으는 약,
 * 아니면 다 모으지 못하는 약. 한 카드가 두 약에 들면(5월 띠는 초약과 초단) 판정이 보는 약 값(받는 점수 × 모은 몫²)이
 * 더 많이 느는 약을 짚는다
 */
export function ownYakOf(scene: YakScene, move: Move, done: boolean): YakId {
  let best: { yak: YakId; gain: number } | null = null;
  for (const yak of yaksTouched(capturesOf(scene, move))) {
    if (!canMake(scene.captured, ME, yak, true)) continue;
    const size = YAK_CARDS[yak].length;
    const before = yakHave(scene.captured[ME] ?? [], yak);
    const after = before + addOf(scene, move, yak);
    if (after >= size !== done) continue;
    const gain = done
      ? yakWorth(yak)
      : yakWorth(yak) * SHARE * ((after / size) ** 2 - (before / size) ** 2);
    if (!best || gain > best.gain) best = { yak, gain };
  }
  if (!best)
    throw new Error(`그 수가 ${done ? "끝내는" : "채우는"} 내 약이 없다`);
  return best.yak;
}

/* ───────────────────────── 설명 쪽 ───────────────────────── */

/** 첫 쪽: 손패·바닥·더미, 먹는 법, 카드 점수, 약, 판 점수, 죽은 약(약 막기 단원과 같은 문장) */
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

/** 설명에 예로 드는 약(홍단) */
const EXAMPLE_YAK: YakId = "hongdan";

const eatPage = () =>
  collect<Explain>((say) => ({
    kind: "explain",
    title: "무엇을 먹을까",
    body: [
      "내 손패에 바닥 카드와 짝이 맞는 카드가 여럿이면 무엇을 먹을지 골라야 해요. 다른 조건이 같다면 카드 점수가 큰 카드를 먹는 쪽이 나아요. 그런데 먹을 카드가 내 약 카드면 달라져요.",
      `**약 끝내기**: 내 약에 카드가 한 장만 남았을 때 그 카드를 먹으면 약을 이뤄요. 셋이서 치면 지우와 하준에게서 약 점수를 받으니, 예를 들어 ${obj(YAK_NAMES[EXAMPLE_YAK])} 이루면 ${say(ruleFact.yakValue(EXAMPLE_YAK))}씩 모두 ${obj(say(strategyFact.yakWorth(EXAMPLE_YAK)))} 받아요. 광(${say(ruleFact.kindPoints("gwang"))})보다 훨씬 커요.`,
      "**약 채우기**: 아직 이룰 수 있는 내 약의 카드는 다 모으지 못하더라도 한 장씩 더 먹을 때마다 약에 가까워져요. 약을 이룰 가능성이 커지는 만큼 값이 있어서, 카드 점수가 조금 더 큰 카드보다 약 카드가 나을 때가 있어요. 그 약 카드를 이미 많이 모았을수록 더 채우는 값이 커요.",
      rolloutText(say, STRATEGY_RECORD.worlds),
      criterionText(say),
    ],
  }));

/* ───────────────────────── 문제 ───────────────────────── */

/** 보기 카드를 내면 먹는 카드 */
function moveLine(scene: YakScene, move: Move, tag: string, say: Say): string {
  const card = `${optionName(tag)}(${say(quizFact.card(move.card))})`;
  const got = capturesOf(scene, move).filter((id) => id !== move.card);
  return `${obj(card)} 내면 바닥의 ${obj(got.map((id) => say(quizFact.card(id))).join("·"))} 먹어요.`;
}

/** 그 수가 약 카드를 가져오는 꼴: 낼 카드 자체가 약 카드면 「내서 짝과 함께 가져와요」, 바닥에 있으면 「바닥의 … 가져와요」 */
function whereYak(move: Move, yak: YakId, name: string): string {
  const label = YAK_NAMES[yak];
  return YAK_CARDS[yak].includes(move.card)
    ? `${topic(name)} ${label} 카드예요. 내면 바닥의 짝과 함께 가져와요.`
    : `${obj(name)} 내면 바닥의 ${label} 카드를 가져와요.`;
}

/** 모르는 판정의 수가 먹는 카드 점수가 더 크면 그 사실을 짚는 말(아니면 빈 글) */
function biggerTaken(
  scene: YakScene,
  answer: Move,
  naive: Move,
  n: string,
  say: Say,
  /** 앞에 「○ 카드로 …을 막을 수도 있고,」가 와 주어를 되풀이하지 않는다 */
  afterBlock = false,
): string {
  const b = capturesOf(scene, naive);
  if (sumPoints(b) <= sumPoints(capturesOf(scene, answer))) return "";
  const points = ro(say(strategyFact.points(b)));
  return afterBlock
    ? `가져오는 카드의 카드 점수도 합쳐서 ${points} 더 크지만, `
    : `${ro(n)} 가져오는 카드는 카드 점수가 합쳐서 ${points} 더 크지만, `;
}

/** 개념을 짚는 문장(판정이 그 수를 고른 까닭) */
function reasonLine(p: StrategyProblem, tags: string[], say: Say): string {
  const { scene } = p;
  const answer = p.options[0] as Move;
  const naive = p.options[1] as Move;
  const a = optionName(tags[0] as string);
  const n = optionName(tags[1] as string);
  const mine = scene.captured[ME] ?? [];
  const yak = ownYakOf(scene, answer, p.concept === "finish");
  const name = YAK_NAMES[yak];
  const after = ro(
    say(strategyFact.haveAfter(mine, yak, addOf(scene, answer, yak))),
  );
  const blocked = naiveBlocks(scene, naive, n);
  const bigger = biggerTaken(scene, answer, naive, n, say, blocked !== "");
  // 막기와 점수를 함께 짚으면 「막을 수도 있고, 점수도 더 크지만」으로 잇는다
  const block =
    blocked && bigger ? `${blocked.replace(/있지만, $/, "있고, ")}` : blocked;
  const also = alsoTakes(p, tags, yak, say);
  switch (p.concept) {
    case "finish":
      return `${whereYak(answer, yak, a)} 내 먹은 패에 ${name} 카드가 ${say(quizFact.have(scene.captured, ME, yak))} 있어, 이 카드까지 먹으면 ${after} ${obj(name)} 이뤄요. 그러면 지우와 하준에게서 ${say(ruleFact.yakValue(yak))}씩 모두 ${obj(say(strategyFact.yakWorth(yak)))} 받아요. ${also}${block}${bigger}약을 이루는 쪽이 나아요.`;
    case "progress": {
      const now =
        yakHave(mine, yak) > 0
          ? `내 먹은 패에 ${name} 카드가 ${say(quizFact.have(scene.captured, ME, yak))} 있고 다른 사람은 ${name} 카드를 먹지 않아, 나는 아직 ${obj(name)} 이룰 수 있어요.`
          : `${name} 카드는 아직 아무도 먹지 않아, 나도 ${obj(name)} 이룰 수 있어요.`;
      const more = moreYaks(scene, answer, yak);
      const extra =
        more.length > 0
          ? ` 이 카드는 ${more.map((y) => YAK_NAMES[y]).join("·")} 카드이기도 해서 그 약도 함께 채워요.`
          : "";
      return `${whereYak(answer, yak, a)} ${now} 이 카드를 먹으면 ${name} 카드가 ${after} 늘어 약에 가까워져요.${extra} ${also}${block}${bigger}약을 채우는 쪽이 나아요.`;
    }
  }
}

/** 그 수가 함께 채우는, 짚은 약 말고 아직 이룰 수 있는 내 약(5월 띠는 초약과 초단 둘에 든다) */
export function moreYaks(scene: YakScene, move: Move, named: YakId): YakId[] {
  return yaksTouched(capturesOf(scene, move)).filter(
    (y) => y !== named && canMake(scene.captured, ME, y, true),
  );
}

/** 셋째 보기도 그 약 카드를 가져오면 그 사실을 짚는 말(아니면 빈 글). 까닭은 굴려 본 평균으로 보인다 */
function alsoTakes(
  p: StrategyProblem,
  tags: string[],
  yak: YakId,
  say: Say,
): string {
  const a = optionName(tags[0] as string);
  const mine = capturesOf(p.scene, p.options[0] as Move);
  return p.options
    .slice(2)
    .flatMap((o, i) => {
      const got = capturesOf(p.scene, o);
      if (!got.some((id) => YAK_CARDS[yak].includes(id))) return [];
      const name = optionName(tags[i + 2] as string);
      // 같은 약 카드를 가져오면 무엇이 다른지: 가져오는 카드 점수가 더 작으면 그 차이를 짚는다
      if (sumPoints(got) < sumPoints(mine))
        return [
          `${ro(name)}도 ${YAK_NAMES[yak]} 카드를 가져오지만, 가져오는 카드의 카드 점수가 ${topic(a)} 합쳐서 ${say(strategyFact.points(mine))}, ${topic(name)} ${copula(say(strategyFact.points(got)))}. `,
        ];
      return [
        `${ro(name)}도 ${YAK_NAMES[yak]} 카드를 가져오지만, 판 끝까지 쳐 본 평균은 ${a} 쪽이 더 높아요. `,
      ];
    })
    .join("");
}

/** 모르는 판정의 수가 남이 혼자 모으는 약을 막는 수면 그 사실을 짚는 말(아니면 빈 글) */
function naiveBlocks(scene: YakScene, naive: Move, n: string): string {
  for (const yak of yaksTouched(capturesOf(scene, naive)))
    for (let seat = 0; seat < scene.captured.length; seat++) {
      if (seat === ME) continue;
      if (yakHave(scene.captured[seat] ?? [], yak) === 0) continue;
      if (!canMake(scene.captured, seat, yak, true)) continue;
      return `${ro(n)} ${SEAT_NAMES[seat]}의 ${obj(YAK_NAMES[yak])} 막을 수도 있지만, `;
    }
  return "";
}

/** 굴려 본 결과 문장 */
function rolloutLine(
  p: StrategyProblem,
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
  const p = STRATEGY_RECORD.problems[index];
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
      rolloutLine(p, index, tags, say),
    ].join(" "),
    placed: "문제",
  }));
  STRATEGY_STEP_PROBLEM.set(made, { index, problem: p, order });
  return made;
}

/* ───────────────────────── 단원 ───────────────────────── */

export interface StrategyLesson {
  id: string;
  title: string;
  summary: string;
  steps: (Explain | Quiz)[];
}

/* ───────────────────────── 바닥에 둘 때(M8) ───────────────────────── */

/** 첫 쪽: 「카드 점수와 약」과 같은 규칙 문장(그림이 없는 단원이라 그림 안내는 뺀다) */
const floorRulesPage = () =>
  collect<Explain>((say) => ({
    kind: "explain",
    title: "카드 점수와 약",
    body: [PLACES, EAT, kindsText(say), ...yaksText(say), SCORE, DEAD, FREE],
  }));

/**
 * 「바닥에 둘 때」 설명: 판정(strategy-quiz.ts `lossOf`)이 보는 셋(카드 점수, 남의 약 카드, 내 약 카드)과 죽은 약의 카드.
 * 문제는 「남의 약 카드 내주지 않기」만 낸다. 「내 약 카드 지키기」는 묶음 넷을 만들 수 없어 이 쪽에서만 가르친다
 * (docs/60-curriculum-minhwatu.md M8, bench floor.strength.ts `keepBound`)
 */
const floorPage = () =>
  collect<Explain>((say) => ({
    kind: "explain",
    title: "바닥에 둘 때",
    body: [
      "카드는 저마다 한 달에 속해요. 손패에 바닥 카드와 같은 달 카드가 하나도 없으면, 손패에서 카드 하나를 골라 바닥에 내려놓아야 해요. 바닥에 둔 카드는 다른 사람이 같은 달 카드로 먹을 수 있어서, 어느 카드를 두느냐는 남에게 무엇을 내줄지 고르는 일이에요.",
      `약과 상관없는 카드끼리라면 카드 점수가 작은 카드를 두는 쪽이 나아요. 판 점수에 먹은 패의 카드 점수가 들어가니, 광을 두면 남이 먹어 ${obj(say(ruleFact.kindPoints("gwang")))} 가져갈 수 있어요. 피는 남이 먹어도 가져갈 점수가 없어요.`,
      "약 카드를 한 사람만 먹었고 그 사람이 아직 그 약을 이룰 수 있으면, 그 사람이 그 약을 **혼자 모은다**고 해요.",
      "**남의 약 카드 내주지 않기**: 다른 사람 한 명이 혼자 모으는 약이 있으면, 그 약 카드를 바닥에 두지 않는 쪽이 나을 때가 많아요. 그 사람이 먹으면 약에 더 가까워지고, 약을 이루면 나는 그 약 점수를 내야 해요. 그래서 띠가 열끗보다 카드 점수가 작아도, 남이 모으는 약의 띠라면 열끗을 두는 쪽이 나을 때가 있어요.",
      "초약·풍약·비약은 한 달 카드를 모두 모으는 약이라, 그 약의 달 카드는 피도 약 카드예요. 그 달 카드를 한 사람만 먹었으면 점수가 없는 피라도 그 사람에게 약 카드를 내주는 셈이에요.",
      "**내 약 카드 지키기**: 내가 이미 약 카드를 먹어 혼자 모으는 약이 있으면, 그 약 카드를 바닥에 두지 않는 쪽이 나을 때가 있어요. 남이 그 카드를 먹는 순간 그 약은 죽은 약이 되니, 점수가 작아도 손에 쥐고 다른 카드를 둬요.",
      "죽은 약의 카드는 누가 먹어도 약이 되지 않으니 카드 점수만 따지면 돼요. 누군가 혼자 모으는 약의 카드는 그 약 점수가 클수록, 그 사람이 그 약 카드를 많이 먹었을수록 바닥에 두지 말고 손에 남겨요.",
      floorTableText(),
      floorRolloutText(say),
      criterionText(say),
    ],
  }));

/* ───────────────────────── 바닥에 둘 때 문제 ───────────────────────── */

/** bench 기록 한 문제(보기 0번이 정답, 1번이 그 개념만 모르는 판정의 수) */
export interface FloorProblem {
  game: number;
  turn: number;
  concept: FloorConcept;
  scene: YakScene;
  options: Move[];
  at: number;
  comparison: Comparison;
}

export interface FloorRecord {
  source: string;
  tables: { players: PlayerCount; games: number; seedStart: number }[];
  worlds: number;
  problems: FloorProblem[];
  candidates: { players: PlayerCount; feed: number; keep: number }[];
  keep: { wrongMin: number; anyMin: number; bound: number; limit: number };
}

export const FLOOR_RECORD = FLOOR_BENCH as unknown as FloorRecord;

/** 문제 단계: 기록 번호와 보기 차례 */
export interface FloorStepProblem {
  index: number;
  problem: FloorProblem;
  order: number[];
}
export const FLOOR_STEP_PROBLEM = new Map<Quiz, FloorStepProblem>();

/** 문제에 나오는 인원(작은 차례) */
const floorPlayers = (): PlayerCount[] =>
  [...new Set(FLOOR_RECORD.problems.map((p) => playersOf(p.scene)))].sort();

/** 그림 읽는 법: 몇이서 치는지와 먹은 패 줄(문제에 나오는 인원만 적는다) */
const floorTableText = () =>
  `문제는 ${floorPlayers()
    .map((n) => PLAYERS_LABEL[n])
    .join(
      "·",
    )} 치는 판에서 나와요. 그림 위에 몇이서 치는지 적혀 있고, 사람마다 먹은 패를 한 줄씩 보여 줘요. 카드 왼쪽 위 숫자가 그 카드의 달이에요.`;

/** 정답을 정한 방법(인원이 문제마다 달라 다른 사람을 이름 대신 「다른 사람」으로 부른다) */
const floorRolloutText = (say: Say) =>
  `문제의 정답은 컴퓨터로 판 끝까지 쳐 보고 정했어요. 내 자리에서 못 본 카드는 다른 사람의 손패와 더미에 고르게 섞여 있다고 보고, 못 본 카드를 여러 가지로 섞어 채운 판을 ${say(ruleFact.worlds(FLOOR_RECORD.worlds))} 만들어요. 손패에서 낼 수 있는 카드마다 그 카드를 낸 뒤 나와 다른 사람이 모두 이 사이트의 보통 실력 컴퓨터 「중수」처럼 판 끝까지 쳐요. 그 카드를 냈을 때 내 판 점수의 평균이 가장 높은 카드가 정답이에요. 그래서 정답은 다른 사람이 보통 실력으로 친다고 볼 때의 답이에요.`;

/** 다른 사람 이름(자리 차례) */
const othersOf = (players: PlayerCount) =>
  Array.from({ length: players - 1 }, (_, i) => seatName(players, i + 1));

/** 물음: 인원·기본 규칙·차례만 밝히고, 무엇을 따질지는 말하지 않는다 */
export function floorQuestion(players: PlayerCount, count: number): string {
  const [first, ...rest] = othersOf(players);
  const order = [`내 다음은 ${first}`, ...rest.map((s) => `그다음은 ${s}`)];
  return `${PLAYERS_LABEL[players]} 기본 규칙으로 치는 민화투에서 내 차례를 시작할 때 내 자리에서 보이는 카드예요. ${order.join(", ")} 차례예요. 손패의 ${TAGS.slice(0, count).join("·")} 가운데 어느 카드를 내면 좋을까요?`;
}

/** 그 카드가 드는 약 가운데 다른 사람 한 명이 혼자 모으는 약과 그 사람(판정 `feedTarget`, 죽은 약을 알 때) */
export function fedYak(
  scene: YakScene,
  card: string,
): { yak: YakId; seat: number } | null {
  const t = feedTarget(scene, card, true);
  return t ? { yak: t.yak, seat: t.seat } : null;
}

/** 보기 카드가 누구의 약 카드인지: 남이 혼자 모으는 약, 내가 혼자 모으는 약, 아직 아무도 먹지 않은 약(판정 셈 그대로) */
export type CardTie =
  | { kind: "other"; yak: YakId; seat: number }
  | { kind: "mine"; yak: YakId }
  | { kind: "free"; yak: YakId };
export function cardTies(scene: YakScene, card: string): CardTie[] {
  const fed = fedYak(scene, card);
  const out: CardTie[] = fed ? [{ kind: "other", ...fed }] : [];
  for (const yak of keepYaks(scene, card, true)) {
    if (yak === fed?.yak) continue;
    out.push(
      yakHave(scene.captured[ME] ?? [], yak) > 0
        ? { kind: "mine", yak }
        : { kind: "free", yak },
    );
  }
  return out;
}

/** 보기 카드를 내면 바닥에 내려놓는다. 그 카드가 누구의 약 카드인지도 말한다 */
function placeLine(scene: YakScene, move: Move, tag: string, say: Say): string {
  const name = optionName(tag);
  const card = `${name}(${say(quizFact.card(move.card))})`;
  const ties = cardTies(scene, move.card).map((t) => {
    const yak = YAK_NAMES[t.yak];
    if (t.kind === "other")
      return `${topic(name)} ${subj(seatName(playersOf(scene), t.seat))} 혼자 모으는 ${yak} 카드예요.`;
    if (t.kind === "mine")
      return `${topic(name)} 내가 혼자 모으는 ${yak} 카드예요.`;
    return `${topic(name)} 아직 아무도 먹지 않은 ${yak} 카드예요.`;
  });
  const tie =
    ties.length > 0
      ? ties.join(" ")
      : `${topic(name)} 누가 혼자 모으는 약의 카드가 아니에요.`;
  return `${obj(card)} 내면 바닥에 같은 달 카드가 없어 바닥에 내려놓아요. ${tie}`;
}

/** 남이 내 카드를 같은 달 카드로 먹을 때 그 약 카드가 몇 장 늘어나나: 한 달 넉 장 약은 짝까지 둘, 띠 약은 하나 */
export const fedAdd = (yak: YakId) => (YAK_MONTH[yak] ? 2 : 1);

/** 개념을 짚는 문장: 모르는 판정의 카드를 두면 그 사람이 약을 이루는지, 몇 장이 되는지 */
function floorReasonLine(p: FloorProblem, tags: string[], say: Say): string {
  const { scene } = p;
  const answer = p.options[0] as Move;
  const naive = p.options[1] as Move;
  const a = optionName(tags[0] as string);
  const n = optionName(tags[1] as string);
  const fed = fedYak(scene, naive.card);
  if (!fed) throw new Error("모르는 판정의 카드가 남의 약 카드가 아니다");
  const who = seatName(playersOf(scene), fed.seat);
  const name = YAK_NAMES[fed.yak];
  const pile = scene.captured[fed.seat] ?? [];
  const add = fedAdd(fed.yak);
  const pay = obj(say(ruleFact.yakValue(fed.yak)));
  const outcome =
    yakHave(pile, fed.yak) + add >= YAK_CARDS[fed.yak].length
      ? `${obj(n)} 바닥에 두면 ${subj(who)} 같은 달 카드로 먹어 ${obj(name)} 바로 이룰 수 있어요. 그러면 나는 ${pay} 내요.`
      : `${obj(n)} 바닥에 두면 ${subj(who)} 같은 달 카드로 먹어 ${name} 카드가 ${subj(say(strategyFact.haveAfter(pile, fed.yak, add)))} 될 수 있어요. ${subj(who)} ${obj(name)} 이루면 나는 ${pay} 내요.`;
  const smaller =
    cardPoints(naive.card) < cardPoints(answer.card)
      ? `${topic(n)} ${a}보다 카드 점수가 작지만, `
      : "";
  return `${who}의 먹은 패에 ${name} 카드가 ${say(quizFact.have(scene.captured, fed.seat, fed.yak))} 있어요. ${outcome} ${smaller}남의 약 카드를 내주지 않는 쪽이 나아요.`;
}

/** 굴려 본 결과 문장 */
function floorRolloutLine(
  p: FloorProblem,
  index: number,
  tags: string[],
  say: Say,
): string {
  const name = (i: number) => optionName(tags[i] as string);
  const others = p.options
    .slice(1)
    .map((_, i) => `${name(i + 1)}보다 ${say(quizFact.gap(p, index, i + 1))}`)
    .join(", ");
  const people = othersOf(playersOf(p.scene)).join("·");
  return `다음 차례부터 나와 ${people} 모두 보통 실력으로 친다고 보고 판 끝까지 쳐 보면, ${obj(name(0))} 낼 때 내 평균 판 점수가 ${others} 높아요.`;
}

function floorProblemQuiz(index: number): Quiz {
  const p = FLOOR_RECORD.problems[index];
  if (!p) throw new Error(`기록에 문제가 없다: ${index}`);
  const order = screenOrder(p.options.length, p.at, problemKey(p));
  const shown = order.map((i) => p.options[i] as Move);
  const tags = p.options.map((_, i) => TAGS[order.indexOf(i)] as string);
  const made = collect<Quiz>((say) => ({
    kind: "quiz",
    question: floorQuestion(playersOf(p.scene), shown.length),
    scene: problemPicture(p.scene, shown),
    options: shown.map((_, k) => TAGS[k] as string),
    answer: p.at,
    explain: [
      ...order.map((i) =>
        placeLine(p.scene, p.options[i] as Move, tags[i] as string, say),
      ),
      floorReasonLine(p, tags, say),
      floorRolloutLine(p, index, tags, say),
    ].join(" "),
    placed: "문제",
  }));
  FLOOR_STEP_PROBLEM.set(made, { index, problem: p, order });
  return made;
}

/** 「바닥에 둘 때」 단원(설명 둘 뒤에 문제, 처음 쓸 때 한 번 만든다) */
let floorMade: StrategyLesson | null = null;
export function floorLessonOnce(): StrategyLesson {
  floorMade ??= {
    id: FLOOR_LESSON_ID,
    title: "바닥에 둘 때",
    summary: "먹을 짝이 없을 때 남에게 덜 내줄 카드를 바닥에 둔다",
    steps: [
      floorRulesPage(),
      floorPage(),
      ...FLOOR_RECORD.problems.map((_, i) => floorProblemQuiz(i)),
    ],
  };
  return floorMade;
}

/** 단원(처음 쓸 때 한 번 만든다) */
let made: StrategyLesson | null = null;
export function eatLessonOnce(): StrategyLesson {
  made ??= {
    id: EAT_LESSON_ID,
    title: "무엇을 먹을까",
    summary: "카드 점수와 내 약을 함께 따져 먹을 카드를 고른다",
    steps: [
      rulesPage(),
      eatPage(),
      ...STRATEGY_RECORD.problems.map((_, i) => problemQuiz(i)),
    ],
  };
  return made;
}
