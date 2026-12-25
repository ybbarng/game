/*
 * 「내 판 복기하기」 단원(review-lessons.ts)의 시험이 쓰는 도우미. 적어 둔 판을 엔진으로 나눠 준 패부터 다시 두고, 다시 보기가 그
 * 걸음에서 하는 해설 셈을 그대로 돌린다. 해설의 씨앗은 걸음 번호라(`review/expert-move.ts` `stepSeed`), 판의 첫 걸음부터 센다.
 */
import { analyzeElection, evaluatePlays } from "@game/mighty-ai";
import {
  type Action,
  type Card,
  createMatch,
  type MatchState,
  step,
  viewOf,
} from "@game/mighty-engine";

import { explainMighty } from "@/game/mighty-commentary";
import { shownMoney } from "@/game/shown-money";
import { MIGHTY_VERDICT_STEPS } from "@/game/verdict-steps";
import { mean } from "@/review/commentary";

import { goalOf, ME, playAction, RECORD_RULES } from "./mighty-record";
import { whenOf } from "./review-lessons";
import {
  AGAIN_SCENE,
  CLOSE_SCENES,
  EXAMPLE_BID,
  EXAMPLE_MOVE,
  EXAMPLE_ROUND,
  FIRST_SCENES,
  GRADE_SCENES,
  LUCK_SCENES,
  MEANING_SCENE,
  type ReviewMove,
  type ReviewRound,
  type ReviewScene,
  ROUND_SCENES,
  type RoundScene,
} from "./review-scenes";

const cardsOf = (text: string) => text.split(" ") as Card[];

/** 판의 걸음마다 그 앞 상태와 둔 사람과 둔 것. 규칙에 어긋난 수가 있으면 실패한다 */
export interface Played {
  steps: { state: MatchState; seat: number; action: Action }[];
  end: MatchState;
}

function actionsOf(round: ReviewRound): Action[] {
  const goal = goalOf(round.goal);
  return [
    ...round.bids.map(
      (bid): Action =>
        bid === "-" ? { type: "pass" } : { type: "bid", goal: goalOf(bid) },
    ),
    { type: "exchange", goal, discard: cardsOf(round.buried) },
    {
      type: "friend",
      friend:
        round.friend === "none"
          ? { kind: "none" }
          : { kind: "card", card: round.friend as Card },
    },
    ...round.tricks.flatMap((t) => t.split(" ")).map(playAction),
  ];
}

export function playRound(round: ReviewRound): Played {
  let { state } = createMatch({
    rules: RECORD_RULES,
    seed: 1,
    firstBeginner: round.first,
    presetDeal: {
      hands: round.hands.map(cardsOf),
      kitty: cardsOf(round.kitty),
    },
  });
  const steps: Played["steps"] = [];
  for (const action of actionsOf(round)) {
    const seat = state.round.turn as number;
    const result = step(state, seat, action);
    if (!result.ok)
      throw new Error(
        `${steps.length}: ${JSON.stringify(action)} ${result.error}`,
      );
    steps.push({ state, seat, action });
    state = result.state;
  }
  return { steps, end: state };
}

const textOf = (a: Extract<Action, { type: "play" }>) =>
  `${a.card}${a.jokerSuit ? `>${a.jokerSuit}` : ""}${a.jokerCall ? "!" : ""}`;

/** 내가 그것을 고른 걸음의 번호 */
export function indexOf({ steps }: Played, move: ReviewMove): number {
  const found = steps.findIndex(({ state, seat, action }) =>
    seat !== ME
      ? false
      : move.kind === "bid"
        ? action.type === "pass" || action.type === "bid"
        : action.type === "play" && state.round.trickIndex + 1 === move.turn,
  );
  if (found < 0) throw new Error("내가 고른 걸음이 없다");
  return found;
}

/** 그 걸음에서 고를 수 있는 것마다의 평균 돈(화면 돈, 반올림 전). `again`이 0이면 다시 보기와 같은 추측, 아니면 새 추측 */
export function meansOf(
  played: Played,
  index: number,
  again = 0,
): Map<string, number> {
  const { state } = played.steps[index] as Played["steps"][number];
  const view = viewOf(state, ME);
  const rng = { seed: again * 1000 + index };
  const { decision } = view;
  if (decision?.kind === "election") {
    const a = analyzeElection(view, decision, 24, rng);
    if (!a.bid) throw new Error("돈을 셈하지 않는 패다");
    return new Map([
      ["bid", shownMoney(mean(a.bid.samples))],
      ["pass", shownMoney(mean(a.stay))],
    ]);
  }
  const values = evaluatePlays(view, rng);
  if (!values) throw new Error("카드를 낼 차례가 아니다");
  return new Map(values.map((v) => [textOf(v.action), shownMoney(v.mean)]));
}

/** 적어 둔 값을 `meansOf`와 같은 이름으로 */
export const valuesOf = (move: ReviewMove): Record<string, number> =>
  move.kind === "bid" ? { bid: move.bid, pass: move.pass } : move.values;
export const choseOf = (move: ReviewMove): string =>
  move.kind === "bid" ? move.chose : (Object.keys(move.values)[0] as string);

export const lossIn = (
  values: ReadonlyMap<string, number>,
  key: string,
): number => Math.max(...values.values()) - (values.get(key) as number);

/** 해설이 돈을 셈한 내 걸음마다 가장 좋은 것과의 차이. 고를 것이 하나뿐이거나 돈을 셈하지 않는 걸음은 뺀다 */
export const myLosses = (played: Played): number[] =>
  played.steps.flatMap(({ state, seat, action }, i) => {
    if (seat !== ME) return [];
    const { decision } = viewOf(state, ME);
    if (action.type !== "play" && action.type !== "bid") {
      if (action.type !== "pass" || decision?.kind !== "election") return [];
      const { hopeless } = analyzeElection(viewOf(state, ME), decision, 24, {
        seed: i,
      });
      if (hopeless) return [];
    }
    const means = meansOf(played, i);
    return means.size > 1
      ? [lossIn(means, action.type === "play" ? textOf(action) : action.type)]
      : [];
  });

/* ---------- 단원의 장면 ---------- */

export const GRADE_ORDER = ["good", "fine", "slip", "bad"] as const;
/** 반올림하지 않은 차이로 매긴 평가의 차례 */
export const realGrade = (loss: number) =>
  MIGHTY_VERDICT_STEPS.filter((edge) => loss >= shownMoney(edge)).length;

type Named<T> = [string, T];
type OneMove = { round: ReviewRound; move: ReviewMove };
const numbered = <T>(name: string, list: readonly T[]): Named<T>[] =>
  list.map((item, i) => [`${name} ${i + 1}`, item]);

/** 걸음 하나만 보이는 장면 */
export const SINGLES: Named<ReviewScene<ReviewMove>>[] = [
  ["설명 평균", EXAMPLE_MOVE],
  ["설명 공약", EXAMPLE_BID],
  ["뜻", MEANING_SCENE],
  ...numbered("카드", GRADE_SCENES.gap),
  ...numbered("공약", GRADE_SCENES.bid),
  ...numbered("결과", LUCK_SCENES),
  ["다시 추측", AGAIN_SCENE],
  ...numbered("작은 차이", CLOSE_SCENES),
];
const rounds: Named<RoundScene>[] = [
  ["설명 판", EXAMPLE_ROUND],
  ...numbered("먼저", FIRST_SCENES),
  ...numbered("고를 판", ROUND_SCENES),
];
/** 단원이 값을 적어 둔 걸음 모두 */
export const MOVES: Named<OneMove>[] = [
  ...SINGLES,
  ...rounds.flatMap(([name, { round, moves }]) =>
    moves.map(
      (move): Named<OneMove> => [`${name} ${whenOf(move)}`, { round, move }],
    ),
  ),
];
/** 단원의 판 모두 */
export const ROUNDS: Named<ReviewRound>[] = [...SINGLES, ...rounds].map(
  ([name, { round }]) => [name, round],
);
/** 판마다 적어 둔 결과 */
export const MONEY_ROUNDS: Named<Pick<RoundScene, "round" | "end">>[] = [
  ...SINGLES,
  ...rounds,
];

const known = new Map<ReviewRound, Played>();
/** 같은 판은 한 번만 둔다 */
export function playedOf(round: ReviewRound): Played {
  const made = known.get(round) ?? playRound(round);
  known.set(round, made);
  return made;
}

/** 다시 보기가 그 걸음에 보이는 해설 */
export function explained(played: Played, index: number) {
  const { state, seat, action } = played.steps[
    index
  ] as Played["steps"][number];
  return explainMighty(state, { seat, action }, null, index, String);
}
