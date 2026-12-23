/*
 * 시험 도우미(bench에서만 불러 쓴다): 마이티 초급 1 「공약 어림하기」 표의 수. 패를 칸(기루다 장수 × 마이티·조커 장수)마다
 * 같은 수만큼 모아, 그 패를 쥔 사람이 가장 많은 무늬로 최소 공약 13을 불러 주공이 되고 고수 다섯이 끝까지 둔 여당 득점을 센다.
 *
 * - 공약만 정해 주고 바닥 카드·프렌드·카드 내기는 고수(`createSearchBot` 기본값)가 고른다. 고수가 바닥 카드를 보고 기루다를
 *   바꾼 판도 센다(`changed`).
 * - 가장 많은 무늬가 여럿이면 패 어림(`estimatePoints`)이 높은 쪽을 고른다.
 * - 패는 씨앗마다 섞은 덱에서 뽑고, 모자란 칸의 패만 둔다. 묶음 둘은 겹치지 않는 씨앗을 써서 다른 패로도 같은지 본다.
 */
import { createSearchBot, estimatePoints } from "@game/mighty-ai";
import {
  type Action,
  type Card,
  createMatch,
  createRng,
  fullDeck,
  isJoker,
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

export type BidGroup = keyof typeof BID_CELLS.firstSeed;

export interface BidCellRecord {
  /** 여당 득점 0~20장이 나온 판 수 */
  points: number[];
  /** 마이티·조커 가운데 한 장만 있는 칸에서 조커를 쥔 판의 득점(다른 칸은 0뿐) */
  jokerPoints: number[];
  /** 바닥 카드를 받은 뒤 기루다를 바꾼 판 수 */
  changed: number;
}

export type BidCellTable = Record<string, BidCellRecord>;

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

/** 정해진 패에서 13을 부르고 끝까지 둔 여당 득점 */
function play(
  seed: number,
  preset: { hands: Card[][]; kitty: Card[] },
  kiruda: Suit,
): { points: number; changed: boolean } {
  const bot = createSearchBot();
  const rng = createRng(seed ^ 0x5bd1e995);
  let { state } = createMatch({ rules: RULES, seed, presetDeal: preset });
  let changed = false;
  for (;;) {
    const seat = state.round.turn;
    if (seat === null) throw new Error("득점 없이 판이 멈췄다");
    const action: Action =
      state.round.phase === "election"
        ? seat === BIDDER
          ? { type: "bid", goal: { kiruda, score: RULES.minGoal } }
          : { type: "pass" }
        : bot.decide(viewOf(state, seat), rng);
    if (action.type === "exchange") changed = action.goal.kiruda !== kiruda;
    const result = step(state, seat, action);
    if (!result.ok) throw new Error(`${seed}: ${result.error}`);
    state = result.state;
    for (const e of result.events)
      if (e.type === "roundScored")
        return { points: e.result.rulingPoints, changed };
  }
}

export function measureBidCells(
  group: BidGroup,
  log: (line: string) => void = () => {},
): BidCellTable {
  const table: BidCellTable = {};
  const filled = (key: string) =>
    (table[key]?.points ?? []).reduce((a, b) => a + b, 0);
  for (const row of LENGTH_ROWS)
    for (const strong of [0, 1, 2])
      table[cellKey(row, strong)] = {
        points: Array(21).fill(0),
        jokerPoints: Array(21).fill(0),
        changed: 0,
      };
  let open = Object.keys(table).length;
  for (let seed: number = BID_CELLS.firstSeed[group]; open > 0; seed++) {
    const preset = deal(seed);
    const hand = preset.hands[BIDDER] as Card[];
    const kiruda = bestLongest(hand);
    const row = lengthRow(kirudaCount(RULES, hand, kiruda));
    if (!row) continue;
    const strong = strongCount(RULES, hand, kiruda);
    const key = cellKey(row, strong);
    const cell = table[key] as BidCellRecord;
    if (filled(key) >= BID_CELLS.rounds) continue;
    const { points, changed } = play(seed, preset, kiruda);
    cell.points[points] = (cell.points[points] ?? 0) + 1;
    if (strong === 1 && hand.some(isJoker))
      cell.jokerPoints[points] = (cell.jokerPoints[points] ?? 0) + 1;
    if (changed) cell.changed++;
    if (filled(key) === BID_CELLS.rounds) {
      open--;
      log(`${key} 끝(씨앗 ${seed})`);
    }
  }
  return table;
}
