/*
 * 시험 도우미(시험과 bench에서만 불러 쓴다): 마이티 초급 1 「공약 어림하기」 표의 수. 패를 칸(기루다 장수 × 마이티·조커 장수)마다
 * 같은 수만큼 모아, 그 패를 쥔 사람이 가장 많은 무늬로 최소 공약 13을 불러 주공이 되고 고수 다섯이 끝까지 둔 여당 득점을 센다.
 *
 * - 공약과 기루다는 처음 부른 그대로 둔다. 고수는 바닥 카드를 받은 뒤 기루다를 바꾸고 공약을 2 이상 올리기도 하는데, 그런 판의
 *   득점은 처음 부른 기루다로 얼마를 가져오는지가 아니다. 봇은 고치지 않고, 교환할 때 봇에게 보이는 고를 수 있는 공약을 처음 것
 *   하나로 줄인다(`keepGoal`). 묻을 카드·프렌드·카드 내기는 고수(`createSearchBot` 기본값)가 고른다.
 * - 가장 많은 무늬가 여럿이면 패 어림(`estimatePoints`)이 높은 쪽을 고른다.
 * - 패는 씨앗마다 섞은 덱에서 뽑고, 모자란 칸의 패만 둔다. 묶음 둘은 겹치지 않는 씨앗을 써서 다른 패로도 같은지 본다.
 * - 판마다 씨앗을 남겨, 같은 칸 안에서 패의 다른 점(기루다 A·K, 짧은 무늬, 점수 카드)으로 나눠 볼 수 있다(`dealtHand`).
 * - 공약을 15로 부르면 득점이 달라지는지 보려고 `HIGHER.cell` 칸은 같은 패를 공약 15로도 둔다.
 */
import { createSearchBot, estimatePoints } from "@game/mighty-ai";
import {
  type Action,
  type Card,
  createMatch,
  createRng,
  fullDeck,
  type PlayerView,
  presetRules,
  type Suit,
  shuffleInPlace,
  step,
  viewOf,
} from "@game/mighty-engine";

import {
  kirudaCount,
  LENGTH_ROWS,
  lengthRow,
  longestSuits,
  strongCount,
} from "./bid-cells";

const RULES = presetRules("standard5");
/** 패를 쥔 사람(먼저 부르는 자리) */
const BIDDER = 0;

export const BID_CELLS = {
  /** 칸마다 두는 판 수 */
  rounds: 300,
  /** 묶음마다 첫 씨앗(한 칸을 채우는 데 수백만을 넘지 않는다) */
  firstSeed: { a: 1, b: 100_000_001 },
} as const;

/** 같은 패를 더 높은 공약으로도 두는 칸 */
export const HIGHER = { cell: "5/1", goal: 15 } as const;

export type BidGroup = keyof typeof BID_CELLS.firstSeed;

export interface BidRounds {
  /** 칸마다 둔 판: [씨앗, 여당 득점] */
  rounds: Record<string, [seed: number, points: number][]>;
  /** `HIGHER.cell`의 판을 차례대로 공약 `HIGHER.goal`로 둔 여당 득점 */
  higher: number[];
}

export const cellKey = (row: string, strong: number) => `${row}/${strong}`;

function deal(seed: number): { hands: Card[][]; kitty: Card[] } {
  const deck = fullDeck();
  shuffleInPlace(createRng(seed), deck);
  return {
    hands: [0, 1, 2, 3, 4].map((s) => deck.slice(s * 10, s * 10 + 10)),
    kitty: deck.slice(50),
  };
}

function bestLongest(hand: readonly Card[]): Suit {
  return longestSuits(RULES, hand)
    .map((suit) => ({ suit, est: estimatePoints(RULES, hand, suit) }))
    .reduce((a, b) => (b.est > a.est ? b : a)).suit;
}

/** 그 씨앗에서 부른 사람의 패, 고른 기루다, 칸 */
export function dealtHand(seed: number) {
  const preset = deal(seed);
  const hand = preset.hands[BIDDER] as Card[];
  const kiruda = bestLongest(hand);
  const row = lengthRow(kirudaCount(RULES, hand, kiruda));
  return {
    preset,
    hand,
    kiruda,
    key: cellKey(row, strongCount(RULES, hand, kiruda)),
  };
}

/** 교환할 때 고를 수 있는 공약을 당선된 공약 하나로 줄인다 */
const keepGoal = (view: PlayerView): PlayerView =>
  view.decision?.kind === "exchange"
    ? {
        ...view,
        decision: { ...view.decision, goals: [view.decision.electedGoal] },
      }
    : view;

/** 정해진 패에서 그 공약을 부르고 끝까지 둔 여당 득점 */
export function play(
  seed: number,
  { preset, kiruda }: ReturnType<typeof dealtHand>,
  score: number,
): number {
  const bot = createSearchBot();
  const rng = createRng(seed ^ 0x5bd1e995);
  let { state } = createMatch({ rules: RULES, seed, presetDeal: preset });
  for (;;) {
    const seat = state.round.turn;
    if (seat === null) throw new Error("득점 없이 판이 멈췄다");
    const action: Action =
      state.round.phase === "election"
        ? seat === BIDDER
          ? { type: "bid", goal: { kiruda, score } }
          : { type: "pass" }
        : bot.decide(keepGoal(viewOf(state, seat)), rng);
    const result = step(state, seat, action);
    if (!result.ok) throw new Error(`${seed}: ${result.error}`);
    state = result.state;
    for (const e of result.events)
      if (e.type === "roundScored") {
        const { goal } = state.round;
        if (goal && (goal.kiruda !== kiruda || goal.score !== score))
          throw new Error(`${seed}: 공약이 바뀌었다`);
        return e.result.rulingPoints;
      }
  }
}

export function measureBidCells(
  group: BidGroup,
  log: (line: string) => void = () => {},
  rounds: number = BID_CELLS.rounds,
): BidRounds {
  const table: BidRounds["rounds"] = {};
  const higher: number[] = [];
  for (const row of LENGTH_ROWS)
    for (const strong of [0, 1, 2]) table[cellKey(row, strong)] = [];
  let open = Object.keys(table).length;
  for (let seed: number = BID_CELLS.firstSeed[group]; open > 0; seed++) {
    const dealt = dealtHand(seed);
    const cell = table[dealt.key] as [number, number][];
    if (cell.length >= rounds) continue;
    cell.push([seed, play(seed, dealt, RULES.minGoal)]);
    if (dealt.key === HIGHER.cell) higher.push(play(seed, dealt, HIGHER.goal));
    if (cell.length === rounds) {
      open--;
      log(`${dealt.key} 끝(씨앗 ${seed})`);
    }
  }
  return { rounds: table, higher };
}

/** 득점 0~20장마다 판 수 */
const histogram = (points: readonly number[]) =>
  Array.from({ length: 21 }, (_, p) => points.filter((x) => x === p).length);

/** 화면이 쓰는 기록(`bid-cells-<묶음>.json`)의 칸: 씨앗을 뺀 득점 분포 */
export const summarize = ({ rounds, higher }: BidRounds) => ({
  cells: Object.fromEntries(
    Object.entries(rounds).map(([key, list]) => [
      key,
      { points: histogram(list.map(([, points]) => points)) },
    ]),
  ),
  higher: histogram(higher),
});
