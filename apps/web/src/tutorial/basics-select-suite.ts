/*
 * 시험 도우미(bench에서만 불러 쓴다): 마이티 초급 2·3 장면 고르기. 정석(basics-book.ts)이 닫는 장면을 칸마다 조사해, 고수
 * 컴퓨터(`createSearchBot`, 판 계획 기본값)가 무엇을 고르는지 센다. 고수는 추측 판을 돌려 무거워 bench
 * (basics-select.strength.ts)로 돌리고 기록(basics-bench.json)에 남긴다. 고르는 기준은 docs/60-curriculum-mighty.md 초급 2·3.
 *
 * - 장면마다 고수 난수 씨앗 `BOT_SEEDS`(열 개)로 열 번 고르게 해 답을 센다. 칸의 분포(`dist`)는 조사한 장면 × 열 번을 모두 센 값이다.
 * - 문제로 쓸 수 있는 장면(`picks`)은 열 번 모두 정석과 같은 답을 낸 장면이다(씨앗에 따라 답을 바꾸는 장면은 쓰지 않는다).
 * - 칸을 채점에 쓸지는 단원 글(basics.ts)이 분포로 정한다: 고수의 다수 의견이 정석과 같은 칸만 쓴다.
 *
 * - 묻기: 기루다 밖 세 무늬를 2~4장의 점수 카드로 채운 13장(`buryClosed`)을 씨앗마다 만들고, 비울 수 있는 무늬 수 칸
 *   (없음·하나·둘)으로 나눈다. 이름 붙은 틀린 생각 둘이 모두 정석 술어에 걸리는 장면만 조사한다.
 * - 프렌드: 씨앗마다 53장을 섞어 내 13장을 받고, 중수 컴퓨터(`heuristicBot`)처럼 공약·묻기를 한 뒤의 10장으로 칸(①·②·③)을
 *   나눈다. 보기에 「내 손에 있는 센 카드」가 들도록 그런 카드가 있는 패만 조사한다(`heldStrong`).
 */
import { bestKiruda, createSearchBot, heuristicBot } from "@game/mighty-ai";
import {
  type Action,
  type Card,
  createRng,
  createScenario,
  type FriendDeclaration,
  fullDeck,
  type Goal,
  isJoker,
  JOKER,
  makeCard,
  mightyOf,
  nextInt,
  presetRules,
  RANKS,
  type RngState,
  rankOf,
  SUITS,
  type Suit,
  shuffleInPlace,
  suitOf,
  viewOf,
} from "@game/mighty-engine";

import {
  BURY_WRONG,
  type BuryCell,
  type BuryScene,
  bookFriend,
  buryCell,
  buryClosed,
  cutSpots,
  type FriendCell,
  type FriendScene,
  friendCell,
  heldStrong,
  isBookBury,
  kirudaAce,
} from "./basics-book";

const RULES = presetRules("standard5");

export const BASICS_SELECT = {
  /** 묻기 장면을 찾아볼 씨앗 수 */
  burySeeds: 4000,
  /** 프렌드 장면을 찾아볼 씨앗 수 */
  friendSeeds: 1500,
  /** 칸마다 조사할 장면 수의 상한(② 칸처럼 흔한 칸에서 시간을 아낀다) */
  surveyPerCell: 30,
  /** 칸마다 고를 장면 수의 상한 */
  picksPerCell: 4,
};

/** 고수에게 넘기는 난수 씨앗 열 개(장면 씨앗에 더한다) */
export const BOT_SEEDS: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

export const BURY_CELLS: readonly BuryCell[] = ["one", "two", "none"];
export const FRIEND_CELLS: readonly FriendCell[] = [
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
  /** 고수가 첫 씨앗으로 묻은 3장(열 번 모두 정석) */
  discard: Card[];
}

export interface FriendPick {
  seed: number;
  cell: FriendCell;
  kiruda: Suit;
  score: number;
  hand: Card[];
  discarded: Card[];
  /** 고수가 부른 카드(열 번 모두 같다) */
  friend: Card;
}

/** 칸마다: 조사한 장면 수, 고수 답의 종류별 횟수(장면 × 씨앗 열 개), 열 번 모두 정석과 같았던 장면 수 */
export interface CellSurvey {
  scenes: number;
  dist: Record<string, number>;
  stable: number;
}

export interface BasicsRecord {
  bury: BuryPick[];
  friend: FriendPick[];
  survey: Record<string, CellSurvey>;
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
 * 무늬가 그 기루다가 아니거나, 기루다가 가장 긴 무늬가 아니면(docs/09 1절 공약 줄 「가장 많은 무늬를 기루다로」) 버린다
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
  const length = (s: Suit) => hand13.filter((c) => c.startsWith(s)).length;
  if (SUITS.some((s) => s !== kiruda && length(s) >= kirudaCount)) return null;
  return {
    kiruda,
    hand: hand13,
    kitty: hand13.slice(10),
    score: scoreFor(estimate.estimate),
  };
}

/** 고수가 씨앗마다 고른 행동 */
function searchDecisions(
  state: ReturnType<typeof createScenario>,
  seed: number,
): Action[] {
  return BOT_SEEDS.map((b) =>
    createSearchBot().decide(viewOf(state, 0), createRng(seed * 100 + b)),
  );
}

function surveyOf(survey: Record<string, CellSurvey>, key: string) {
  const s = survey[key] ?? { scenes: 0, dist: {}, stable: 0 };
  survey[key] = s;
  return s;
}

const count = (dist: Record<string, number>, kind: string) => {
  dist[kind] = (dist[kind] ?? 0) + 1;
};

/** 고수가 묻은 결과의 종류: 정석(비움·A 한 장), 기루다를 바꿈, 그 밖 */
export function buryKind(scene: BuryScene, action: Action): string {
  if (action.type !== "exchange") return "그 밖";
  if (action.goal.kiruda !== scene.kiruda) return "기루다를 바꿈";
  if (!isBookBury(RULES, scene, action.discard)) return "간 칠 자리 없음";
  const left = scene.hand.filter((c) => !action.discard.includes(c));
  const made = cutSpots(scene.kiruda, left).filter(
    (s) => !cutSpots(scene.kiruda, scene.hand).includes(s),
  );
  return made.some((s) => !left.some((c) => !isJoker(c) && suitOf(c) === s))
    ? "무늬를 비움"
    : "A 한 장만 남김";
}

export function selectBury(log: (line: string) => void): {
  picks: BuryPick[];
  survey: Record<string, CellSurvey>;
} {
  const picks: BuryPick[] = [];
  const survey: Record<string, CellSurvey> = {};
  for (let seed = 1; seed <= BASICS_SELECT.burySeeds; seed++) {
    const made = buryHand(seed);
    if (!made) continue;
    const scene: BuryScene = { kiruda: made.kiruda, hand: made.hand };
    if (!buryClosed(scene)) continue;
    const cell = buryCell(RULES, scene);
    if (
      Object.values(BURY_WRONG).some((w) =>
        isBookBury(RULES, scene, w(RULES, scene)),
      )
    )
      continue;
    const s = surveyOf(survey, `bury:${cell}`);
    if (s.scenes >= BASICS_SELECT.surveyPerCell) continue;
    s.scenes++;
    const goal: Goal = { kiruda: made.kiruda, score: made.score };
    const state = createScenario({
      rules: RULES,
      phase: "exchange",
      declarer: 0,
      goal,
      hands: [made.hand, ...othersOf(createRng(seed + 1000), made.hand)],
      kitty: [],
    });
    const actions = searchDecisions(state, seed);
    const kinds = actions.map((a) => buryKind(scene, a));
    for (const k of kinds) count(s.dist, k);
    const stable = kinds.every(
      (k) => k === "무늬를 비움" || k === "A 한 장만 남김",
    );
    log(`묻기 ${cell} 씨앗 ${seed}: ${kinds.join(",")}`);
    if (!stable) continue;
    s.stable++;
    const first = actions[0];
    if (
      first?.type === "exchange" &&
      picks.filter((p) => p.cell === cell).length < BASICS_SELECT.picksPerCell
    )
      picks.push({
        seed,
        cell,
        kiruda: made.kiruda,
        score: made.score,
        hand: made.hand.slice(0, 10),
        kitty: made.kitty,
        discard: [...first.discard],
      });
  }
  picks.sort(
    (a, b) =>
      BURY_CELLS.indexOf(a.cell) - BURY_CELLS.indexOf(b.cell) ||
      a.seed - b.seed,
  );
  return { picks, survey };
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

/** 고수가 부른 프렌드의 종류(역할 이름) */
export function friendKind(kiruda: Suit, f: FriendDeclaration): string {
  if (f.kind === "none") return "노프렌드";
  if (f.kind === "firstTrick") return "초구 프렌드";
  if (f.kind === "player") return "사람 지목";
  if (f.card === mightyOf(RULES, kiruda)) return "마이티";
  if (isJoker(f.card)) return "조커";
  if (f.card === kirudaAce(kiruda)) return "기루다 A";
  if (suitOf(f.card) === kiruda) return `기루다 ${rankOf(f.card)}`;
  if (rankOf(f.card) === "A") return "기루다가 아닌 A";
  return "그 밖의 카드";
}

export function selectFriend(log: (line: string) => void): {
  picks: FriendPick[];
  survey: Record<string, CellSurvey>;
} {
  const picks: FriendPick[] = [];
  const survey: Record<string, CellSurvey> = {};
  for (let seed = 1; seed <= BASICS_SELECT.friendSeeds; seed++) {
    const made = friendScene(seed);
    if (!made) continue;
    const cell = friendCell(RULES, made);
    if (!cell || heldStrong(RULES, made) === null) continue;
    const s = surveyOf(survey, `friend:${cell}`);
    if (s.scenes >= BASICS_SELECT.surveyPerCell) continue;
    s.scenes++;
    const actions = searchDecisions(made.state, seed);
    const kinds = actions.map((a) =>
      a.type === "friend" ? friendKind(made.kiruda, a.friend) : "그 밖",
    );
    for (const k of kinds) count(s.dist, k);
    log(`프렌드 ${cell} 씨앗 ${seed}: ${kinds.join(",")}`);
    const book = bookFriend(RULES, made);
    const stable = actions.every(
      (a) =>
        a.type === "friend" &&
        a.friend.kind === "card" &&
        a.friend.card === book,
    );
    if (!stable || book === null || book === "none") continue;
    s.stable++;
    if (
      picks.filter((p) => p.cell === cell).length < BASICS_SELECT.picksPerCell
    )
      picks.push({
        seed,
        cell,
        kiruda: made.kiruda,
        score: made.score,
        hand: made.hand,
        discarded: made.discarded,
        friend: book,
      });
  }
  picks.sort(
    (a, b) =>
      FRIEND_CELLS.indexOf(a.cell) - FRIEND_CELLS.indexOf(b.cell) ||
      a.seed - b.seed,
  );
  return { picks, survey };
}

/**
 * 손으로 정한 프렌드 장면(규칙 배우기 `friend` 단원의 「프렌드 정하기」 미션)에서 고수가 씨앗마다 부른 프렌드 종류.
 * 다른 네 자리에는 남은 카드를 씨앗 1로 섞어 10장씩 준다(보기에는 장수만 보인다)
 */
export const FIXED_FRIEND: FriendScene & { score: number } = {
  kiruda: "H",
  score: 15,
  hand: ["HA", "HK", "HQ", "H10", "H8", "H6", "D9", "C9", "D4", "C2"],
  discarded: ["D2", "C3", "S4"],
};

export function surveyFixedFriend(): string[] {
  const s = FIXED_FRIEND;
  const mine = [...s.hand, ...s.discarded];
  const state = createScenario({
    rules: RULES,
    phase: "friend",
    declarer: 0,
    goal: { kiruda: s.kiruda, score: s.score },
    hands: [[...s.hand], ...othersOf(createRng(1), mine)],
    discarded: [...s.discarded],
  });
  return searchDecisions(state, 1).map((a) =>
    a.type === "friend" ? friendKind(s.kiruda, a.friend) : "그 밖",
  );
}

export function selectBasics(
  log: (line: string) => void,
): BasicsRecord & { fixedFriend: string[] } {
  const bury = selectBury(log);
  const friend = selectFriend(log);
  return {
    bury: bury.picks,
    friend: friend.picks,
    survey: { ...bury.survey, ...friend.survey },
    fixedFriend: surveyFixedFriend(),
  };
}
