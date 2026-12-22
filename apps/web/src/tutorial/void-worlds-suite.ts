/*
 * 마이티 중급 2 문제의 정답을 단원 셈(void-quiz.ts) 없이 엔진 규칙(`playableCards`)만으로 따로 구하는 도우미. 시험에서만 쓴다.
 * 내가 못 본 카드를 남의 손과 묻은 카드에 다시 나눠 보고, 지난 턴에 낸 카드가 모두 규칙에 맞는 나눔만 「있을 수 있는 판」으로 본다.
 */
import {
  type Card,
  createRng,
  fullDeck,
  isJoker,
  type MatchState,
  mightyOf,
  nextInt,
  playableCards,
  type Suit,
  shuffleInPlace,
  suitOf,
} from "@game/mighty-engine";

import { ME, RECORD_RULES, type RecordGame, replayGame } from "./mighty-record";

export type Wanted = (card: Card) => boolean;

const SEATS = [0, 1, 2, 3, 4] as const;

export class Worlds {
  readonly state: MatchState;
  private readonly tricks;
  private readonly kiruda;

  constructor(private readonly game: RecordGame) {
    this.state = replayGame(game);
    const { round } = this.state;
    this.kiruda = round.goal?.kiruda ?? "NT";
    this.tricks = [...round.tricks, ...(round.trick ? [round.trick] : [])];
  }

  get mighty(): Card {
    return mightyOf(RECORD_RULES, this.kiruda);
  }

  hand(seat: number): readonly Card[] {
    return this.state.round.hands[seat] ?? [];
  }

  /**
   * 그 사람 손에 지금 이 카드들이 남아 있다면, 지금까지 낸 카드가 모두 낼 수 있는 카드였나(엔진 `playableCards`).
   * 주공은 자기에게 없는 카드만 프렌드로 부를 수 있다(엔진 `decisionFor`의 프렌드 선택지, void-lessons.test.ts가 확인)
   */
  fits(seat: number, now: readonly Card[]): boolean {
    const { declarer, friendDeclaration } = this.state.round;
    if (
      seat === declarer &&
      friendDeclaration?.kind === "card" &&
      now.includes(friendDeclaration.card)
    )
      return false;
    let hand = [...now];
    for (let i = this.tricks.length - 1; i >= 0; i--) {
      const trick = this.tricks[i];
      const at = trick?.plays.findIndex((p) => p.seat === seat) ?? -1;
      if (!trick || at < 0) continue;
      const card = trick.plays[at]?.card as Card;
      hand = [...hand, card];
      const playable = playableCards(
        { rules: RECORD_RULES, kiruda: this.kiruda, trickIndex: i },
        hand,
        {
          cards: trick.plays.slice(0, at).map((p) => p.card),
          jokerSuit: trick.jokerSuit,
          jokerCalled: trick.jokerCalled,
        },
      );
      if (!playable.includes(card)) return false;
    }
    return true;
  }

  /** 내가 못 본 카드 */
  get hidden(): Card[] {
    const { round } = this.state;
    const seen = new Set<Card>([
      ...this.tricks.flatMap((t) => t.plays.map((p) => p.card)),
      ...this.hand(ME),
      ...(round.declarer === ME ? round.discarded : []),
    ]);
    return fullDeck().filter((c) => !seen.has(c));
  }

  /**
   * 규칙이 막는가: 못 본 카드 가운데 물은 카드를, 그 사람 손의 어느 카드와 바꿔 넣어도 지난 턴에 낸 카드나 주공이 부른 프렌드
   * 카드가 규칙에 어긋난다. 물은 카드가 이미 다 보였으면 바꿔 넣을 카드가 없으니 참이다. 정말 없는 사람이어야 하므로 실제 손에 하나라도 있으면 false
   */
  impossible(seat: number, wanted: Wanted): boolean {
    const hand = this.hand(seat);
    if (hand.some(wanted)) return false;
    const cards = this.hidden.filter(wanted);
    return (
      hand.length > 0 &&
      cards.every((c) =>
        hand.every(
          (out) => !this.fits(seat, [...hand.filter((h) => h !== out), c]),
        ),
      )
    );
  }

  /**
   * 있을 수 있는 다른 판 하나: 못 본 카드를 다시 나눠 그 사람에게 물은 카드가 있게(`has`) 또는 없게 한다.
   * 찾으면 엔진으로 처음부터 다시 두어 확인하고 그 판을 돌려준다. 내게 보이는 것(내 손, 낸 카드, 공약)은 그대로다
   */
  find(
    seat: number,
    wanted: Wanted,
    has: boolean,
    tries = 400,
  ): RecordGame | null {
    const { round } = this.state;
    const mine = round.declarer === ME;
    const rng = createRng(1);
    const others = SEATS.filter((s) => s !== ME);
    for (let n = 0; n < tries; n++) {
      const hands = new Map<number, Card[]>(others.map((s) => [s, []]));
      const buried: Card[] = [];
      const deck = shuffleInPlace(rng, this.hidden);
      if (has) {
        const at = deck.findIndex(wanted);
        if (at < 0) return null;
        hands.get(seat)?.push(...deck.splice(at, 1));
      }
      // 갈 수 있는 손이 적은 카드부터 놓는다. 한 장만 더 쥐었다고 봐도 지난 턴이 규칙에 어긋나면 그 손에는 갈 수 없다
      const homes = deck
        .map((card) => ({
          card,
          seats: others.filter(
            (s) =>
              !(s === seat && !has && wanted(card)) && this.fits(s, [card]),
          ),
        }))
        .sort((a, b) => a.seats.length - b.seats.length);
      let stuck = false;
      for (const { card, seats } of homes) {
        const open = seats.filter(
          (s) => (hands.get(s)?.length ?? 0) < this.hand(s).length,
        );
        const room = !mine && buried.length < round.discarded.length;
        const at = nextInt(rng, open.length + (room ? 1 : 0));
        const to = open[at];
        if (to !== undefined) hands.get(to)?.push(card);
        else if (room) buried.push(card);
        else stuck = true;
        if (stuck) break;
      }
      if (stuck) continue;
      const world = this.dealt(hands, mine ? round.discarded : buried);
      try {
        const after = replayGame(world).round.hands[seat] ?? [];
        if (after.some(wanted) === has) return world;
      } catch {
        // 규칙에 어긋나는 나눔
      }
    }
    return null;
  }

  /** 지금 손과 묻은 카드로 처음 받은 패를 되돌려 적는다. 주공이 남이면 묻은 카드가 바닥에서 온 것으로 둔다 */
  private dealt(
    hands: ReadonlyMap<number, readonly Card[]>,
    buried: readonly Card[],
  ): RecordGame {
    const played = (seat: number) =>
      this.tricks.flatMap((t) =>
        t.plays.filter((p) => p.seat === seat).map((p) => p.card),
      );
    if (this.state.round.declarer === ME)
      return {
        ...this.game,
        hands: SEATS.map((s) =>
          s === ME
            ? (this.game.hands[ME] as string)
            : [...played(s), ...(hands.get(s) ?? [])].join(" "),
        ),
      };
    return {
      ...this.game,
      hands: SEATS.map((s) =>
        [
          ...played(s),
          ...(s === ME ? this.hand(ME) : (hands.get(s) ?? [])),
        ].join(" "),
      ),
      kitty: buried.join(" "),
      buried: buried.join(" "),
    };
  }
}

export const isSuit =
  (suit: Suit): Wanted =>
  (card) =>
    suitOf(card) === suit;
export const isTheJoker: Wanted = isJoker;
