/*
 * 시험 도우미(시험과 bench에서만 불러 쓴다): 마이티 고급 2 「조커콜·조커 판단」 설명의 근거. 둘을 잰다.
 *
 * - 두 갈래: 같은 자리에서 두 수를 각각 두고 고수 다섯이 끝까지 두게 해 여당 득점을 견준다. 판을 여는 법, 한 수를 두는 법, 끝까지
 *   두는 법은 초급 6(power-pairs-suite.ts)과 같다. 자리는 조커가 아직 나오지 않은 둘째 턴부터 찾고, 한 판에서 처음 맞는 곳 하나만 잰다.
 * - 조커가 있는 곳: 고수 다섯이 선거부터 둔 판에서 주공이 마이티를 프렌드로 불렀을 때, 조커가 누구에게 갔는지 센다. 두 갈래와 달리
 *   누가 주공이 될지와 공약을 정해 주지 않는다.
 * - 묶음 둘은 겹치지 않는 씨앗을 쓰고, 초급 6의 씨앗과도 겹치지 않는다.
 */
import { createSearchBot } from "@game/mighty-ai";
import {
  type Card,
  createMatch,
  createRng,
  fullDeck,
  isJoker,
  type MatchState,
  mightyOf,
  presetRules,
  rankPower,
  shuffleInPlace,
  step,
  suitOf,
  viewOf,
} from "@game/mighty-engine";

import {
  botStep,
  callOrNot,
  type FriendKind,
  lowest,
  openRound,
  type Play,
  POWER_PAIRS,
  type PowerGroup,
  type PowerPair,
  play,
  playPower,
  type Spot,
  spotOf,
} from "./power-pairs-suite";

export const JOKER_PAIRS = {
  /** 자리 하나를 묶음마다 두는 판 수(갈래마다 이만큼) */
  rounds: 300,
  /** 조커가 있는 곳을 묶음마다 세는 판 수 */
  places: 1000,
  firstSeed: { a: 400_000_001, b: 500_000_001 },
  firstPlaceSeed: { a: 600_000_001, b: 700_000_001 },
  /** 둘째 턴부터 이 턴까지 찾는다 */
  lastTurn: POWER_PAIRS.lastTurn,
} as const;

interface JokerSituation {
  friend: FriendKind;
  /** 프렌드 카드가 이미 나와서 프렌드가 드러난 뒤인가 */
  revealed: boolean;
  pair: (spot: Spot) => readonly [Play, Play] | null;
}

/**
 * 주공이 조커로만 이길 수 있는 턴: 조커 - 조커가 아닌 가장 낮은 카드. 프렌드가 드러나기 전이라, 지금 이기는 사람이 프렌드인지는
 * 주공에게 보이지 않으니 가리지 않는다
 */
const jokerOrLow =
  (rich: boolean): JokerSituation["pair"] =>
  ({ role, leading, winner, winning, points, cards }) => {
    if (role !== "주공" || leading || winner === "주공") return null;
    if (winning.length !== 1 || winning[0] !== "JK") return null;
    if (points >= POWER_PAIRS.richTrick !== rich) return null;
    const low = lowest(cards.filter((c) => !isJoker(c)));
    return low ? [play("JK"), play(low)] : null;
  };

/** 이름은 「앞 수 - 뒤 수」 */
export const JOKER_SITUATIONS = {
  /** 마이티를 내서 드러난 프렌드가 선: 조커콜을 외치며 내기 - 외치지 않고 내기 */
  callFriend: { friend: "mighty", revealed: true, pair: callOrNot("프렌드") },
  /** 프렌드 카드가 조커, 야당이 선: 조커콜을 외치며 내기 - 기루다가 아닌 다른 카드 가운데 가장 낮은 카드 */
  leadCall: {
    friend: "joker",
    revealed: false,
    pair: (spot) => {
      const called = callOrNot("야당")(spot);
      const { cards, kiruda, call } = spot;
      const other = lowest(
        cards.filter((c) => !isJoker(c) && c !== call && suitOf(c) !== kiruda),
      );
      return called && other ? [called[0], play(other)] : null;
    },
  },
  /** 조커를 쥔 주공이 선, 프렌드 카드가 마이티: 조커로 기루다 부르기 - 가장 높은 기루다 내기 */
  jokerTrump: {
    friend: "mighty",
    revealed: false,
    pair: ({ role, leading, cards, kiruda, mighty }) => {
      if (role !== "주공" || !leading || !cards.includes("JK")) return null;
      const top = cards
        .filter((c) => !isJoker(c) && c !== mighty && suitOf(c) === kiruda)
        .sort((a, b) => rankPower(b) - rankPower(a))[0];
      return top
        ? [{ type: "play", card: "JK", jokerSuit: kiruda }, play(top)]
        : null;
    },
  },
  /** 조커를 쥔 주공, 조커로만 이길 수 있고 점수 카드 2장 이상인 턴: 조커 - 가장 낮은 카드 */
  jokerRich: { friend: "mighty", revealed: false, pair: jokerOrLow(true) },
  /** 조커를 쥔 주공, 조커로만 이길 수 있고 점수 카드 0~1장인 턴: 조커 - 가장 낮은 카드 */
  jokerPoor: { friend: "mighty", revealed: false, pair: jokerOrLow(false) },
} as const satisfies Record<string, JokerSituation>;

export type JokerId = keyof typeof JOKER_SITUATIONS;
export const JOKER_IDS = Object.keys(JOKER_SITUATIONS) as JokerId[];

export interface JokerSpot {
  state: MatchState;
  turn: number;
  pair: readonly [Play, Play];
}

/** 그 씨앗의 판에서 자리마다 처음 맞는 곳. 프렌드 카드가 같은 자리들은 한 판에서 함께 찾는다(함께 찾아도 결과는 같다) */
export function findJokerSpots(
  ids: readonly JokerId[],
  seed: number,
): Partial<Record<JokerId, JokerSpot>> {
  const found: Partial<Record<JokerId, JokerSpot>> = {};
  for (const friend of new Set(ids.map((id) => JOKER_SITUATIONS[id].friend))) {
    const rng = createRng(seed ^ 0x5bd1e995);
    const open = openRound(friend, seed, rng);
    if (!open) continue;
    let { state } = open;
    const left = new Set(
      ids.filter((id) => JOKER_SITUATIONS[id].friend === friend),
    );
    while (
      left.size &&
      !state.round.jokerUsed &&
      state.round.trickIndex < JOKER_PAIRS.lastTurn
    ) {
      const turn = state.round.trickIndex + 1;
      const spot = turn === 1 ? null : spotOf(state);
      if (spot)
        for (const id of left) {
          const { revealed, pair }: JokerSituation = JOKER_SITUATIONS[id];
          if (state.round.friendRevealed !== revealed) continue;
          const moves = pair(spot);
          if (!moves) continue;
          left.delete(id);
          found[id] = { state, turn, pair: moves };
        }
      if (left.size) state = botStep(state, rng).state;
    }
  }
  return found;
}

/** 자리마다 `JOKER_PAIRS.rounds`판이 찰 때까지 씨앗을 차례로 본다 */
export function measureJoker(
  ids: readonly JokerId[],
  group: PowerGroup,
): Record<string, PowerPair[]> {
  const pairs: Record<string, PowerPair[]> = Object.fromEntries(
    ids.map((id) => [id, []]),
  );
  for (let seed: number = JOKER_PAIRS.firstSeed[group]; ; seed++) {
    const left = ids.filter(
      (id) => (pairs[id]?.length ?? 0) < JOKER_PAIRS.rounds,
    );
    if (!left.length) return pairs;
    const spots = findJokerSpots(left, seed);
    for (const id of left) {
      const spot = spots[id];
      if (spot) pairs[id]?.push(playPower(spot, seed));
    }
  }
}

/* ---------- 조커가 있는 곳 ---------- */

export type JokerPlace = "주공" | "프렌드" | "야당" | "묻은 카드";

const STANDARD = presetRules("standard5");
const bot = createSearchBot();

/** 고수 다섯이 선거부터 둔 판에서 주공이 마이티를 불렀을 때 조커가 있는 곳. 다른 카드를 부른 판이면 null */
export function jokerPlace(seed: number): JokerPlace | null {
  const deck = fullDeck();
  shuffleInPlace(createRng(seed), deck);
  const hands = [0, 1, 2, 3, 4].map((s) => deck.slice(s * 10, s * 10 + 10));
  const rng = createRng(seed ^ 0x5bd1e995);
  let { state } = createMatch({
    rules: STANDARD,
    seed,
    firstBeginner: seed % 5,
    presetDeal: { hands, kitty: deck.slice(50) },
  });
  while (state.round.phase !== "play") {
    // 딜미스를 부르거나 모두 포기해 다시 나누면 이 씨앗은 세지 않는다
    const seat = state.round.turn;
    if (seat === null) return null;
    const action = bot.decide(viewOf(state, seat), rng);
    const result = step(state, seat, action);
    if (!result.ok) throw new Error(`${seed}: ${result.error}`);
    if (result.events.some((e) => e.type === "dealt")) return null;
    state = result.state;
  }
  const { round } = state;
  const { goal, friendDeclaration: called, declarer, friend } = round;
  if (called?.kind !== "card" || !goal) return null;
  if (called.card !== mightyOf(STANDARD, goal.kiruda)) return null;
  if (round.discarded.includes("JK" as Card)) return "묻은 카드";
  const seat = round.hands.findIndex((h) => h.some(isJoker));
  return seat === declarer ? "주공" : seat === friend ? "프렌드" : "야당";
}

/** 마이티를 부른 판이 `JOKER_PAIRS.places`판 찰 때까지 세고, 곳마다 판 수와 마지막으로 본 씨앗을 남긴다 */
export function measurePlaces(group: PowerGroup) {
  const counts: Record<JokerPlace, number> = {
    주공: 0,
    프렌드: 0,
    야당: 0,
    "묻은 카드": 0,
  };
  let seed: number = JOKER_PAIRS.firstPlaceSeed[group];
  for (let n = 0; n < JOKER_PAIRS.places; seed++) {
    const place = jokerPlace(seed);
    if (!place) continue;
    counts[place]++;
    n++;
  }
  return { counts, lastSeed: seed - 1 };
}
