/*
 * 시험 도우미(bench에서만 불러 쓴다): 마이티 초급 2·3 장면 고르기. 정석(basics-book.ts)이 닫는 장면 가운데 고수 컴퓨터
 * (`createSearchBot`, 판 계획 기본값)가 정석과 같은 답을 내는 것만 고른다(2026-12-13 HQ 정함: 고수 평가가 정석과 다른 장면은
 * 문제로 내지 않는다). 고수는 추측 판을 돌려 무거워 bench(basics-select.strength.ts)로 돌리고 기록(basics-bench.json)에 남긴다.
 *
 * - 묻기: 기루다 밖 세 무늬를 2~4장의 점수 카드로 채운 13장(`buryClosed`)을 씨앗마다 만들고, 비울 수 있는 무늬 수 칸
 *   (없음·하나·둘)마다 첫 장면을 고른다. 이름 붙은 틀린 생각 둘이 모두 정석 술어에 걸리는 장면만 쓴다.
 * - 프렌드: 씨앗마다 53장을 섞어 내 13장을 받고, 중수 컴퓨터(`heuristicBot`)처럼 공약·묻기를 한 뒤의 10장으로 칸(①·②·③)을
 *   나누고, 칸마다 앞에서부터 `FRIEND_PER_CELL`개를 고른다.
 * 정석과 고수가 갈린 장면 수도 칸마다 센다.
 */
import { bestKiruda, createSearchBot, heuristicBot } from "@game/mighty-ai";
import {
  type Card,
  createRng,
  createScenario,
  fullDeck,
  type Goal,
  JOKER,
  makeCard,
  nextInt,
  presetRules,
  RANKS,
  type RngState,
  SUITS,
  type Suit,
  shuffleInPlace,
  viewOf,
} from "@game/mighty-engine";

import {
  BURY_WRONG,
  type BuryCell,
  type BuryScene,
  bookFriend,
  buryCell,
  buryClosed,
  type FriendCell,
  type FriendScene,
  friendCell,
  isBookBury,
} from "./basics-book";

const RULES = presetRules("standard5");

export const BASICS_SELECT = {
  /** 묻기 장면을 찾아볼 씨앗 수 */
  burySeeds: 2000,
  /** 프렌드 장면을 찾아볼 씨앗 수 */
  friendSeeds: 400,
  /** 프렌드 칸마다 고를 후보 수(퀴즈 둘 + 미션 하나를 보기 겉모습 지름길 기준에 맞춰 고를 수 있게) */
  friendPerCell: 4,
  /** 고수에게 넘기는 난수 씨앗(장면 씨앗에 더한다) */
  botSeed: 7,
};

const BURY_CELLS: readonly BuryCell[] = ["one", "two", "none"];
const FRIEND_CELLS: readonly FriendCell[] = [
  "mightyFirst",
  "jokerSecond",
  "aceThird",
];

export interface BuryPick {
  seed: number;
  cell: BuryCell;
  kiruda: Suit;
  score: number;
  /** 바닥 카드를 받기 전 10장 */
  hand: Card[];
  kitty: Card[];
  /** 고수가 묻은 3장 */
  discard: Card[];
}

export interface FriendPick {
  seed: number;
  cell: FriendCell;
  kiruda: Suit;
  score: number;
  hand: Card[];
  discarded: Card[];
  /** 고수가 부른 카드 */
  friend: Card;
}

export interface BasicsRecord {
  bury: BuryPick[];
  friend: FriendPick[];
  /** 칸마다 정석으로 닫히는 장면 수와 그 가운데 고수가 정석과 다른 답을 낸 수 */
  tally: Record<string, { closed: number; disagreed: number }>;
}

const sample = <T>(rng: RngState, items: readonly T[], n: number): T[] =>
  shuffleInPlace(rng, [...items]).slice(0, n);

const between = (rng: RngState, lo: number, hi: number) =>
  lo + nextInt(rng, hi - lo + 1);

/** 공약 숫자: 패 어림(`bestKiruda`와 같은 셈)을 13~20으로 자른 값 */
function scoreFor(estimate: number): number {
  return Math.min(20, Math.max(13, Math.floor(estimate)));
}

/** 내 13장 밖의 카드를 다른 네 자리에 10장씩(보기에는 장수만 보인다) */
function othersOf(rng: RngState, mine: readonly Card[]): Card[][] {
  const rest = shuffleInPlace(
    rng,
    fullDeck().filter((c) => !mine.includes(c)),
  );
  return [0, 1, 2, 3].map((i) => rest.slice(i * 10, i * 10 + 10));
}

/**
 * 기루다 밖 세 무늬를 2~4장 점수 카드로 채운 13장. 패 어림(`bestKiruda`, 중수·고수가 공약할 때 쓰는 셈)으로 가장 좋은
 * 무늬가 그 기루다가 아니면 그 무늬로 공약하지 않으니 버린다(null)
 */
function buryHand(
  seed: number,
): (BuryScene & { kitty: Card[]; score: number }) | null {
  const rng = createRng(seed);
  const kiruda = SUITS[between(rng, 0, 3)] as Suit;
  const points = RANKS.slice(RANKS.indexOf("10"));
  const others = SUITS.filter((s) => s !== kiruda).flatMap((s) =>
    sample(rng, points, between(rng, 2, 4)).map((r) => makeCard(s, r)),
  );
  const joker: Card[] = between(rng, 0, 1) === 1 ? [JOKER] : [];
  const kirudaCount = 13 - others.length - joker.length;
  const kirudaCards = sample(rng, RANKS, kirudaCount).map((r) =>
    makeCard(kiruda, r),
  );
  const hand13 = shuffleInPlace(rng, [...others, ...joker, ...kirudaCards]);
  const estimate = bestKiruda(RULES, hand13);
  if (estimate.kiruda !== kiruda) return null;
  // docs/09 1절 공약 줄 「가장 많은 무늬를 기루다로」: 기루다가 다른 어느 무늬보다 길다
  const length = (s: Suit) => hand13.filter((c) => c.startsWith(s)).length;
  if (SUITS.some((s) => s !== kiruda && length(s) >= kirudaCount)) return null;
  return {
    kiruda,
    hand: hand13,
    kitty: hand13.slice(10),
    score: scoreFor(estimate.estimate),
  };
}

function searchDecide(state: ReturnType<typeof createScenario>, seed: number) {
  return createSearchBot().decide(
    viewOf(state, 0),
    createRng(seed + BASICS_SELECT.botSeed),
  );
}

/** 칸의 셈(고르기를 마치기 전까지 본 장면만 센다) */
function tallyOf(tally: BasicsRecord["tally"], key: string) {
  const t = tally[key] ?? { closed: 0, disagreed: 0 };
  tally[key] = t;
  return t;
}

export function selectBury(log: (line: string) => void): {
  picks: BuryPick[];
  tally: BasicsRecord["tally"];
} {
  const picks: BuryPick[] = [];
  const tally: BasicsRecord["tally"] = {};
  for (let seed = 1; seed <= BASICS_SELECT.burySeeds; seed++) {
    const made = buryHand(seed);
    if (!made) continue;
    const scene: BuryScene = { kiruda: made.kiruda, hand: made.hand };
    if (!buryClosed(scene)) continue;
    const cell = buryCell(RULES, scene);
    if (picks.some((p) => p.cell === cell)) continue;
    if (
      Object.values(BURY_WRONG).some((w) =>
        isBookBury(RULES, scene, w(RULES, scene)),
      )
    )
      continue;
    const t = tallyOf(tally, `bury:${cell}`);
    t.closed++;
    const hand10 = made.hand.slice(0, 10);
    const goal: Goal = { kiruda: made.kiruda, score: made.score };
    const state = createScenario({
      rules: RULES,
      phase: "exchange",
      declarer: 0,
      goal,
      hands: [made.hand, ...othersOf(createRng(seed + 1000), made.hand)],
      kitty: [],
    });
    const action = searchDecide(state, seed);
    const agreed =
      action.type === "exchange" &&
      action.goal.kiruda === made.kiruda &&
      isBookBury(RULES, scene, action.discard);
    if (!agreed || action.type !== "exchange") {
      t.disagreed++;
      log(`묻기 ${cell} 씨앗 ${seed}: 고수가 정석과 다름`);
      continue;
    }
    picks.push({
      seed,
      cell,
      kiruda: made.kiruda,
      score: made.score,
      hand: hand10,
      kitty: made.kitty,
      discard: [...action.discard],
    });
    log(`묻기 ${cell} 씨앗 ${seed}: 고름`);
    if (BURY_CELLS.every((c) => picks.some((p) => p.cell === c))) break;
  }
  picks.sort((a, b) => BURY_CELLS.indexOf(a.cell) - BURY_CELLS.indexOf(b.cell));
  return { picks, tally };
}

/** 씨앗으로 섞어 받은 13장을 중수처럼 공약·묻기한 뒤의 프렌드 장면 */
function friendScene(
  seed: number,
):
  | (FriendScene & { score: number; state: ReturnType<typeof createScenario> })
  | null {
  const rng = createRng(seed);
  const deck = shuffleInPlace(rng, fullDeck());
  const mine = deck.slice(0, 13);
  const best = bestKiruda(RULES, mine);
  if (best.kiruda === "NT") return null;
  const goal: Goal = { kiruda: best.kiruda, score: scoreFor(best.estimate) };
  const others = [0, 1, 2, 3].map((i) => deck.slice(13 + i * 10, 23 + i * 10));
  const exchange = createScenario({
    rules: RULES,
    phase: "exchange",
    declarer: 0,
    goal,
    hands: [mine, ...others],
    kitty: [],
  });
  const action = heuristicBot.decide(viewOf(exchange, 0), createRng(seed));
  if (action.type !== "exchange" || action.goal.kiruda === "NT") return null;
  const hand = mine.filter((c) => !action.discard.includes(c));
  const state = createScenario({
    rules: RULES,
    phase: "friend",
    declarer: 0,
    goal: action.goal,
    hands: [hand, ...others],
    discarded: [...action.discard],
  });
  return {
    kiruda: action.goal.kiruda,
    score: action.goal.score,
    hand,
    discarded: [...action.discard],
    state,
  };
}

export function selectFriend(log: (line: string) => void): {
  picks: FriendPick[];
  tally: BasicsRecord["tally"];
} {
  const picks: FriendPick[] = [];
  const tally: BasicsRecord["tally"] = {};
  const full = (cell: FriendCell) =>
    picks.filter((p) => p.cell === cell).length >= BASICS_SELECT.friendPerCell;
  for (let seed = 1; seed <= BASICS_SELECT.friendSeeds; seed++) {
    const made = friendScene(seed);
    if (!made) continue;
    const cell = friendCell(RULES, made);
    if (!cell || full(cell)) continue;
    const t = tallyOf(tally, `friend:${cell}`);
    t.closed++;
    const action = searchDecide(made.state, seed);
    const book = bookFriend(RULES, made);
    if (
      action.type !== "friend" ||
      action.friend.kind !== "card" ||
      action.friend.card !== book
    ) {
      t.disagreed++;
      log(`프렌드 ${cell} 씨앗 ${seed}: 고수가 정석과 다름`);
      continue;
    }
    picks.push({
      seed,
      cell,
      kiruda: made.kiruda,
      score: made.score,
      hand: made.hand,
      discarded: made.discarded,
      friend: action.friend.card,
    });
    log(`프렌드 ${cell} 씨앗 ${seed}: 고름`);
    if (FRIEND_CELLS.every(full)) break;
  }
  picks.sort(
    (a, b) =>
      FRIEND_CELLS.indexOf(a.cell) - FRIEND_CELLS.indexOf(b.cell) ||
      a.seed - b.seed,
  );
  return { picks, tally };
}

export function selectBasics(log: (line: string) => void): BasicsRecord {
  const bury = selectBury(log);
  const friend = selectFriend(log);
  return {
    bury: bury.picks,
    friend: friend.picks,
    tally: { ...bury.tally, ...friend.tally },
  };
}
