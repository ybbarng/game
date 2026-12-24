/*
 * 시험 도우미: 마이티 판 기록에서 내 화면이 똑같은 판을 단원 셈(void-quiz.ts) 없이 엔진 규칙(`playableCards`)만으로 **빠짐없이**
 * 따진다. 내가 못 본 카드를 남의 손과 묻은 카드에 다시 나눠 보고, 지난 턴에 낸 카드가 모두 규칙에 맞는 나눔만 될 수 있는 판이다.
 *
 * 못 본 카드마다 갈 수 있는 자리를 한 장씩 정하고(`fits`), 손 장수와 묻은 장수를 맞춰 나눠 줄 수 있는지 본다. 규칙이 막는 것은 모두
 * 「손에 무엇이 하나라도 있으면」 꼴이라(선 무늬가 있으면 따라 낸다, 조커콜과 9턴에는 조커가 있으면 낸다, 첫 턴에 다른 무늬가 있으면
 * 기루다로 시작하지 못한다) 카드를 더 쥐었다고 막히던 수가 풀리지 않는다. 그래서 한 장씩 따진 것을 모으면 전부다.
 */
import {
  type Card,
  fullDeck,
  isJoker,
  type MatchState,
  mightyOf,
  playableCards,
  type RuleSet,
  type Suit,
  suitOf,
} from "@game/mighty-engine";

import { ME, RECORD_RULES, type RecordGame, replayGame } from "./mighty-record";

export type Wanted = (card: Card) => boolean;

const SEATS = [0, 1, 2, 3, 4] as const;
const OTHERS = SEATS.filter((s) => s !== ME);
/** 묻은 카드를 두는 자리(사람 자리 다음 번호) */
export const BURIED = 5;

export class Worlds {
  readonly state: MatchState;
  private readonly tricks;
  private readonly kiruda;
  /** 못 본 카드마다 갈 수 있는 자리 */
  private readonly homes: ReadonlyMap<Card, readonly number[]>;

  constructor(
    private readonly game: RecordGame,
    private readonly rules: RuleSet = RECORD_RULES,
  ) {
    this.state = replayGame(game, rules);
    const { round } = this.state;
    this.kiruda = round.goal?.kiruda ?? "NT";
    this.tricks = [...round.tricks, ...(round.trick ? [round.trick] : [])];
    const friend = round.friendDeclaration;
    this.homes = new Map(
      this.hidden.map((card) => [
        card,
        [
          ...OTHERS.filter((s) => this.fits(s, card)),
          // 주공은 묻은 카드를 프렌드로 부를 수 없다
          ...(friend?.kind === "card" && friend.card === card ? [] : [BURIED]),
        ],
      ]),
    );
  }

  get mighty(): Card {
    return mightyOf(this.rules, this.kiruda);
  }

  /**
   * 그 사람 손에 지금 이 카드가 남아 있다면, 지금까지 낸 카드가 모두 낼 수 있는 카드였나(엔진 `playableCards`).
   * 주공은 자기에게 없는 카드만 프렌드로 부를 수 있다(엔진 `decisionFor`의 프렌드 선택지, void-lessons.test.ts가 확인)
   */
  private fits(seat: number, now: Card): boolean {
    const { declarer, friendDeclaration } = this.state.round;
    if (
      seat === declarer &&
      friendDeclaration?.kind === "card" &&
      friendDeclaration.card === now
    )
      return false;
    let hand = [now];
    for (let i = this.tricks.length - 1; i >= 0; i--) {
      const trick = this.tricks[i];
      const at = trick?.plays.findIndex((p) => p.seat === seat) ?? -1;
      if (!trick || at < 0) continue;
      const card = trick.plays[at]?.card as Card;
      hand = [...hand, card];
      const playable = playableCards(
        { rules: this.rules, kiruda: this.kiruda, trickIndex: i },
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

  /** 못 본 카드마다 갈 수 있는 자리(사람 자리 번호, 묻은 카드는 `BURIED`) */
  get places(): ReadonlyMap<Card, readonly number[]> {
    return this.homes;
  }

  /** 자리마다 못 본 카드가 몇 장 있나: 사람 자리 차례대로(나는 0), 맨 끝은 묻은 카드(내가 묻었으면 0) */
  get sizes(): number[] {
    const { round } = this.state;
    return [
      ...SEATS.map((s) => (s === ME ? 0 : (round.hands[s]?.length ?? 0))),
      round.declarer === ME ? 0 : round.discarded.length,
    ];
  }

  /** 내가 못 본 카드 */
  private get hidden(): Card[] {
    const { round } = this.state;
    const seen = new Set<Card>([
      ...this.tricks.flatMap((t) => t.plays.map((p) => p.card)),
      ...(round.hands[ME] ?? []),
      ...(round.declarer === ME ? round.discarded : []),
    ]);
    return fullDeck().filter((c) => !seen.has(c));
  }

  /**
   * 조건에 맞는 판 하나. null이면 그런 판이 없다. `not`이 참인 자리에는 그 카드를 두지 않는다. 찾은 판은 엔진으로 처음부터 다시
   * 둔다(규칙에 어긋나면 그대로 실패한다)
   */
  find(
    not: (card: Card, seat: number) => boolean = () => false,
  ): RecordGame | null {
    const { sizes } = this;
    const held: Card[][] = sizes.map(() => []);
    const place = (card: Card, tried: Set<number>): boolean => {
      for (const to of this.homes.get(card) ?? []) {
        if (tried.has(to) || not(card, to)) continue;
        tried.add(to);
        const cards = held[to] as Card[];
        if (cards.length < (sizes[to] ?? 0)) {
          cards.push(card);
          return true;
        }
        for (const [i, other] of cards.entries())
          if (place(other, tried)) {
            cards[i] = card;
            return true;
          }
      }
      return false;
    };
    for (const card of this.homes.keys())
      if (!place(card, new Set())) return null;
    const world = this.dealt(held);
    replayGame(world, this.rules);
    return world;
  }

  /** 그 사람에게 물은 카드가 있는 판과 없는 판(없으면 null) */
  either(seat: number, wanted: Wanted) {
    const has = [...this.homes.keys()]
      .filter(wanted)
      .map((card) => this.find((c, s) => c === card && s !== seat))
      .find((world) => world !== null);
    return {
      has: has ?? null,
      none: this.find((c, s) => s === seat && wanted(c)),
    };
  }

  /** 지금 손과 묻은 카드로 처음 받은 패를 되돌려 적는다. 주공이 남이면 묻은 카드가 바닥에서 온 것으로 둔다 */
  private dealt(held: readonly (readonly Card[])[]): RecordGame {
    const { round } = this.state;
    const mine = round.declarer === ME;
    const played = (seat: number) =>
      this.tricks.flatMap((t) =>
        t.plays.filter((p) => p.seat === seat).map((p) => p.card),
      );
    const buried = (held[BURIED] ?? []).join(" ");
    return {
      ...this.game,
      hands: SEATS.map((s) => {
        if (s === ME && mine) return this.game.hands[ME] as string;
        const now = s === ME ? (round.hands[ME] ?? []) : (held[s] ?? []);
        return [...played(s), ...now].join(" ");
      }),
      ...(mine ? {} : { kitty: buried, buried }),
    };
  }
}

export const isSuit =
  (suit: Suit): Wanted =>
  (card) =>
    suitOf(card) === suit;
export const isTheJoker: Wanted = isJoker;
