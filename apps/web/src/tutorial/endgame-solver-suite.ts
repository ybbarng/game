/*
 * 시험 도우미(시험·판 고르기에서만 불러 쓴다, 사용자 번들에 들지 않는다): 다 보이는 판 끝까지 읽기(docs/60-curriculum-mighty.md 3절).
 * 다섯 사람의 손을 모두 알 때 여당과 야당이 서로 최선으로 두면 여당 득점이 몇 장이 되는지 끝까지 읽는다. 낼 수 있는 카드와 조커콜은
 * 엔진 `playDecision`, 턴을 이긴 사람은 `trickWinnerIndex`, 점수 카드는 `countPoints`를 그대로 쓰고 규칙을 따로 쓰지 않는다.
 *
 * 한 카드가 여러 수가 되는 것도 모두 센다: 선으로 낸 조커는 부르는 무늬마다, 조커콜 카드는 외칠 때와 외치지 않을 때.
 * `packages/ai`·`packages/engine`의 `src` 바로 아래에 두지 않는 까닭: 그 폴더의 파일은 모두 bench 지문(basics-hash-suite.ts)에 든다.
 */
import {
  type Action,
  type Card,
  countPoints,
  isJoker,
  type Kiruda,
  type MatchState,
  playDecision,
  type RuleSet,
  rankPower,
  SUITS,
  type Suit,
  type Trick,
  trickWinnerIndex,
} from "@game/mighty-engine";

export type Move = Extract<Action, { type: "play" }>;

/** 카드를 낼 차례인 판에서 끝까지 읽는 데 필요한 것 */
export interface EndState {
  rules: RuleSet;
  kiruda: Kiruda;
  hands: readonly (readonly Card[])[];
  trickIndex: number;
  trick: Trick;
  turn: number;
  jokerUsed: boolean;
  /** 자리마다 여당인가 */
  ruling: readonly boolean[];
  /** 여당이 지금까지 얻은 점수 카드(주공이 묻은 것까지) */
  taken: number;
}

export function endStateOf({ rules, round }: MatchState): EndState {
  const { trick, turn, goal, declarer } = round;
  if (!trick || turn === null || !goal || declarer === null)
    throw new Error("카드를 낼 차례가 아닌 판");
  const ruling = round.hands.map(
    (_, seat) => seat === declarer || seat === round.friend,
  );
  const scored = round.history.scored.reduce(
    (sum, n, seat) => sum + (ruling[seat] ? n : 0),
    0,
  );
  return {
    rules,
    kiruda: goal.kiruda,
    hands: round.hands,
    trickIndex: round.trickIndex,
    trick,
    turn,
    jokerUsed: round.jokerUsed,
    ruling,
    taken:
      scored +
      (rules.discardedPointsToOpposition ? 0 : countPoints(round.discarded)),
  };
}

const ctxOf = ({ rules, kiruda, trickIndex }: EndState) => ({
  rules,
  kiruda,
  trickIndex,
});

const cardsOf = ({ plays, jokerSuit, jokerCalled }: Trick) => ({
  cards: plays.map((p) => p.card),
  jokerSuit,
  jokerCalled,
});

/** 지금 차례인 사람이 둘 수 있는 모든 수 */
export function movesOf(state: EndState): Move[] {
  const hand = state.hands[state.turn] ?? [];
  const decision = playDecision(
    ctxOf(state),
    hand,
    cardsOf(state.trick),
    state.jokerUsed,
  );
  if (decision.kind !== "play") throw new Error("카드를 낼 차례가 아닌 판");
  return decision.cards.flatMap((card): Move[] => {
    if (decision.leading && isJoker(card))
      return SUITS.map((jokerSuit: Suit) => ({
        type: "play",
        card,
        jokerSuit,
      }));
    const plain: Move = { type: "play", card };
    return card === decision.jokerCallCard
      ? [plain, { ...plain, jokerCall: true }]
      : [plain];
  });
}

/** 지금까지 낸 카드로 이기고 있는 자리 */
export function holderOf(state: EndState): number {
  const at = trickWinnerIndex(ctxOf(state), cardsOf(state.trick));
  return state.trick.plays[at]?.seat as number;
}

export function playMove(state: EndState, move: Move): EndState {
  const { card } = move;
  const seat = state.turn;
  const leading = state.trick.plays.length === 0;
  const trick: Trick = {
    leader: state.trick.leader,
    plays: [...state.trick.plays, { seat, card }],
    jokerSuit: leading ? (move.jokerSuit ?? null) : state.trick.jokerSuit,
    jokerCalled: leading ? move.jokerCall === true : state.trick.jokerCalled,
  };
  const next: EndState = {
    ...state,
    hands: state.hands.map((h, s) =>
      s === seat ? h.filter((c) => c !== card) : h,
    ),
    trick,
    turn: (seat + 1) % state.hands.length,
    jokerUsed: state.jokerUsed || isJoker(card),
  };
  if (trick.plays.length < state.hands.length) return next;
  const winner = holderOf(next);
  return {
    ...next,
    taken:
      state.taken +
      (state.ruling[winner] ? countPoints(trick.plays.map((p) => p.card)) : 0),
    trickIndex: state.trickIndex + 1,
    trick: { leader: winner, plays: [], jokerSuit: null, jokerCalled: false },
    turn: winner,
  };
}

export const isOver = (state: EndState) =>
  state.hands.every((h) => h.length === 0);

/** 턴이 시작할 때의 판을 가리키는 이름. 여당이 앞으로 더 얻는 장수는 이것만으로 정해진다 */
const nameOf = ({ hands, turn, jokerUsed }: EndState) =>
  `${turn}${jokerUsed ? "u" : ""}|${hands.map((h) => [...h].sort().join()).join("|")}`;

/**
 * 끝까지 읽기. 한 판을 읽는 동안 턴이 시작할 때의 결과를 기억해 다시 쓴다. 규칙이나 편을 바꿔 읽으려면 바꾼 판으로 새로 만든다
 */
export class EndReader {
  private readonly known = new Map<string, number>();

  /** 서로 최선으로 둘 때 여당의 마지막 득점 */
  value(state: EndState): number {
    return this.search(state, -1, 99);
  }

  /** 지금 둘 수 있는 수마다, 그 뒤 서로 최선으로 둘 때 여당의 마지막 득점 */
  values(state: EndState): { move: Move; value: number }[] {
    return movesOf(state).map((move) => ({
      move,
      value: this.value(playMove(state, move)),
    }));
  }

  /**
   * 그 수를 둔 뒤 서로 최선으로 두는 수순(그 수부터 판 끝까지). 값이 같은 수가 여럿이면 조커콜을 외치지 않고, 점수 카드가 아니고,
   * 낮은 카드를 고른다
   */
  line(state: EndState, first: Move): Move[] {
    const out = [first];
    let now = playMove(state, first);
    while (!isOver(now)) {
      const sign = now.ruling[now.turn] ? 1 : -1;
      const cost = ({ card, jokerCall }: Move) =>
        (jokerCall ? 1000 : 0) +
        countPoints([card]) * 100 +
        (isJoker(card) ? 99 : rankPower(card));
      const [best] = this.values(now).sort(
        (a, b) => sign * (b.value - a.value) || cost(a.move) - cost(b.move),
      );
      if (!best) throw new Error("둘 수가 없는 판");
      out.push(best.move);
      now = playMove(now, best.move);
    }
    return out;
  }

  private search(state: EndState, low: number, high: number): number {
    if (isOver(state)) return state.taken;
    if (state.trick.plays.length > 0) return this.best(state, low, high);
    const name = nameOf(state);
    let more = this.known.get(name);
    if (more === undefined) {
      // 창을 좁히지 않고 읽어 정확한 값만 기억한다
      more = this.best(state, -1, 99) - state.taken;
      this.known.set(name, more);
    }
    return state.taken + more;
  }

  private best(state: EndState, low: number, high: number): number {
    const max = state.ruling[state.turn] === true;
    let a = low;
    let b = high;
    let out = max ? -1 : 99;
    for (const move of movesOf(state)) {
      const value = this.search(playMove(state, move), a, b);
      if (max) {
        out = Math.max(out, value);
        a = Math.max(a, out);
      } else {
        out = Math.min(out, value);
        b = Math.min(b, out);
      }
      if (a >= b) break;
    }
    return out;
  }
}
