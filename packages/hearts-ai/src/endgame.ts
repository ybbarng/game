/*
 * 다 보이는 판 끝까지 읽기(docs/60-curriculum-hearts.md 3절). 네 손을 모두 알 때, 한 사람(`me`)은 자기 점수를 줄이고 나머지 셋은 힘을
 * 합쳐 그 사람의 점수를 늘린다고 보고 판 끝까지 읽는다. 그래서 나온 값은 「남이 어떻게 내도 이보다 많이 먹지 않는」 점수다.
 *
 * 낼 수 있는 카드는 엔진 `playableCards`, 먹은 사람은 `trickWinner`, 판 끝 점수(문 슛까지)는 엔진 `step`이 셈한 것을 그대로 쓴다.
 * 지금까지 먹은 카드와 하트가 깨졌는지도 판에서 이어받는다. 배우기 문제를 고르고 확인할 때만 부르고, 컴퓨터가 두는 데에는 쓰지 않는다.
 */
import {
  createHeartsScenario,
  HAND_SIZE,
  type HeartsRules,
  isHeart,
  isPenaltyCard,
  type MatchState,
  PLAYER_COUNT,
  playableCards,
  pointsOf,
  QUEEN_OF_SPADES,
  step,
  type Trick,
  trickWinner,
} from "@game/hearts-engine";
import { type Card, rankPower } from "@game/mighty-engine";

/** 카드를 낼 차례인 판에서 끝까지 읽는 데 필요한 것 */
export interface HeartsEnd {
  rules: HeartsRules;
  hands: readonly (readonly Card[])[];
  trickIndex: number;
  trick: Trick;
  turn: number;
  heartsBroken: boolean;
  /** 자리마다 먹은 카드 */
  taken: readonly (readonly Card[])[];
}

export function heartsEndOf({ rules, round }: MatchState): HeartsEnd {
  const { trick, turn, hands, trickIndex, heartsBroken, taken } = round;
  if (!trick || turn === null) throw new Error("카드를 낼 차례가 아닌 판");
  return { rules, hands, trickIndex, trick, turn, heartsBroken, taken };
}

export const isHeartsEndOver = (state: HeartsEnd) =>
  state.hands.every((h) => h.length === 0);

/** 지금 차례인 사람이 낼 수 있는 카드 */
export const heartsEndMoves = (state: HeartsEnd): Card[] =>
  playableCards(
    state.rules,
    state.hands[state.turn] ?? [],
    state.trick,
    state.trickIndex,
    state.heartsBroken,
  );

/** 읽는 사람이 판을 보는 눈. 배우기 시험이 하나씩 바꿔 끼워, 무엇을 모르면 문제를 틀리는지 본다 */
export interface HeartsEndEyes {
  /** 턴을 먹은 자리 */
  winnerOf: (trick: Trick, trickIndex: number) => number;
  /** 그 턴 다음에 선이 되는 자리 */
  leaderAfter: (trick: Trick, winner: number) => number;
  /** 그 턴에서 먹었다고 치는 카드 */
  counted: (cards: readonly Card[], trickIndex: number) => readonly Card[];
  /** 나머지 셋이 내 점수를 늘리려 하는가. 아니면 줄여 준다고 본다 */
  against: boolean;
}

const TRUE_EYES: HeartsEndEyes = {
  winnerOf: trickWinner,
  leaderAfter: (_, winner) => winner,
  counted: (cards) => cards,
  against: true,
};

/** 카드 한 장을 낸 뒤의 판 */
export function playHeartsEnd(
  state: HeartsEnd,
  card: Card,
  eyes: HeartsEndEyes = TRUE_EYES,
): HeartsEnd {
  const { rules, turn, trickIndex } = state;
  const trick: Trick = {
    leader: state.trick.leader,
    plays: [...state.trick.plays, { seat: turn, card }],
  };
  const next: HeartsEnd = {
    ...state,
    hands: state.hands.map((h, s) =>
      s === turn ? h.filter((c) => c !== card) : h,
    ),
    trick,
    turn: (turn + 1) % PLAYER_COUNT,
    heartsBroken:
      state.heartsBroken ||
      isHeart(card) ||
      (rules.queenBreaksHearts && card === QUEEN_OF_SPADES),
  };
  if (trick.plays.length < PLAYER_COUNT) return next;
  const winner = eyes.winnerOf(trick, trickIndex);
  const leader = eyes.leaderAfter(trick, winner);
  const won = eyes.counted(
    trick.plays.map((p) => p.card),
    trickIndex,
  );
  return {
    ...next,
    taken: state.taken.map((t, s) => (s === winner ? [...t, ...won] : t)),
    trickIndex: trickIndex + 1,
    trick: { leader, plays: [] },
    turn: leader,
  };
}

/** 점수 카드를 혼자 먹어 온 자리. 아무도 안 먹었으면 "none", 둘 이상이 나눠 먹었으면 "split" */
function soleTaker({ taken }: HeartsEnd): string {
  const eaters = taken.flatMap((t, s) => (t.some(isPenaltyCard) ? [s] : []));
  if (eaters.length === 0) return "none";
  return eaters.length === 1 ? `${eaters[0]}` : "split";
}

/**
 * 네 사람이 먹은 카드로 판을 끝냈을 때 자리마다 받는 점수. 점수 카드가 없는 마지막 턴을 엔진으로 한 번 두어, 엔진이 매긴 점수를 읽는다
 */
function settle(rules: HeartsRules, taken: HeartsEnd["taken"]): number[] {
  const blanks: Card[] = ["C3", "C4", "C5", "C6"];
  const state = createHeartsScenario({
    rules,
    hands: blanks.map((c) => [c]),
    phase: "play",
    leader: 0,
  });
  state.round.taken = taken.map((t) => [...t]);
  let now = state;
  for (const [seat, card] of blanks.entries()) {
    const result = step(now, seat, { type: "play", card });
    if (!result.ok) throw new Error(result.error);
    now = result.state;
  }
  return now.round.roundPoints as number[];
}

/**
 * 끝까지 읽기. 읽는 동안 턴이 시작할 때의 결과를 기억해 다시 쓴다. 규칙이나 보는 눈을 바꿔 읽으려면 새로 만든다
 */
export class HeartsEndReader {
  private readonly known = new Map<string, number>();
  private readonly settled = new Map<string, number>();
  private readonly eyes: HeartsEndEyes;

  constructor(
    private readonly me: number,
    eyes: Partial<HeartsEndEyes> = {},
  ) {
    this.eyes = { ...TRUE_EYES, ...eyes };
  }

  /** 판이 끝났을 때 내 점수(이미 먹은 것까지) */
  value(state: HeartsEnd): number {
    return this.search(
      state,
      Number.NEGATIVE_INFINITY,
      Number.POSITIVE_INFINITY,
    );
  }

  /** 지금 낼 수 있는 카드마다, 그 뒤 끝까지 읽은 내 점수 */
  values(state: HeartsEnd): { card: Card; value: number }[] {
    return heartsEndMoves(state).map((card) => ({
      card,
      value: this.value(playHeartsEnd(state, card, this.eyes)),
    }));
  }

  /**
   * 그 카드를 낸 뒤의 수순(그 카드부터 판 끝까지). 나는 내 점수가 가장 적은 카드를, 나머지는 내 점수가 가장 많은 카드를 낸다. 값이
   * 같은 카드가 여럿이면 낮은 카드를 고른다
   */
  line(state: HeartsEnd, first: Card): Card[] {
    const out = [first];
    let now = playHeartsEnd(state, first, this.eyes);
    while (!isHeartsEndOver(now)) {
      const sign = this.lowers(now.turn) ? 1 : -1;
      const [best] = this.values(now).sort(
        (a, b) =>
          sign * (a.value - b.value) || rankPower(a.card) - rankPower(b.card),
      );
      if (!best) throw new Error("낼 카드가 없는 판");
      out.push(best.card);
      now = playHeartsEnd(now, best.card, this.eyes);
    }
    return out;
  }

  private lowers(seat: number): boolean {
    return seat === this.me || !this.eyes.against;
  }

  private mine({ rules, taken }: HeartsEnd): number {
    return pointsOf(taken[this.me] ?? [], rules);
  }

  private final(state: HeartsEnd): number {
    const { rules, taken } = state;
    const name = `${soleTaker(state)}|${taken.map((t) => pointsOf(t, rules)).join()}`;
    let points = this.settled.get(name);
    if (points === undefined) {
      points = settle(rules, taken)[this.me] as number;
      this.settled.set(name, points);
    }
    return points;
  }

  private search(state: HeartsEnd, low: number, high: number): number {
    if (isHeartsEndOver(state)) return this.final(state);
    if (state.trick.plays.length > 0) return this.best(state, low, high);
    // 앞으로 더 먹는 점수는 남은 손, 선, 하트가 깨졌는지, 문 슛을 할 수 있는 사람만으로 정해진다
    const { hands, turn, heartsBroken } = state;
    const name = `${turn}${heartsBroken ? "b" : ""}${soleTaker(state)}|${hands
      .map((h) => [...h].sort().join())
      .join("|")}`;
    let more = this.known.get(name);
    if (more === undefined) {
      // 창을 좁히지 않고 읽어 정확한 값만 기억한다
      more =
        this.best(state, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY) -
        this.mine(state);
      this.known.set(name, more);
    }
    return this.mine(state) + more;
  }

  private best(state: HeartsEnd, low: number, high: number): number {
    const lowers = this.lowers(state.turn);
    let a = low;
    let b = high;
    let out = lowers ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY;
    for (const card of heartsEndMoves(state)) {
      const value = this.search(playHeartsEnd(state, card, this.eyes), a, b);
      if (lowers) {
        out = Math.min(out, value);
        b = Math.min(b, out);
      } else {
        out = Math.max(out, value);
        a = Math.max(a, out);
      }
      if (a >= b) break;
    }
    return out;
  }
}

/** 남은 턴 수(지금 턴까지) */
export const heartsTurnsLeft = ({ trickIndex }: HeartsEnd) =>
  HAND_SIZE - trickIndex;
