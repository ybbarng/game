/*
 * 시험 도우미: 내 화면이 똑같은 판을 **빠짐없이** 따진다(hearts-worlds-suite.ts는 표본만 본다). 「꼭 없다」·「이 사람 손에 있다」가
 * 정답인 문제를 이것으로 확인한다. 단원의 셈은 부르지 않는다.
 *
 * 못 본 카드마다 쥘 수 없는 자리를 엔진 규칙으로 정한다: 그 카드가 손에 있었으면 그 자리가 전에 낸 카드 가운데 낼 수 없었던 것이
 * 하나라도 있으면 쥘 수 없다. 하트 규칙은 셋 다 「손에 무엇이 하나라도 있으면」 막는 꼴이라(선 무늬가 있으면 따라 낸다, 하트가
 * 깨지기 전에 다른 무늬가 있으면 하트로 시작하지 못한다, 첫 턴에 점수 카드가 아닌 것이 있으면 점수 카드를 버리지 못한다) 카드를 더
 * 쥐었다고 막히던 수가 풀리지 않는다. 그래서 카드 한 장씩 따진 것을 모으면 전부다. 여기에 손 장수와 내가 넘긴 카드를 맞춰 나눠
 * 줄 수 있으면 가능한 판이고, 찾은 판은 엔진으로 처음부터 다시 두어 내 화면이 같은지 확인한다.
 */
import {
  passTarget,
  playableCards,
  step,
  viewOf,
  WINDOWS_RULES,
} from "@game/hearts-engine";
import { type Card, type Suit, suitOf } from "@game/mighty-engine";

import { cardsOf, type HeartsGame, ME, replayGame } from "./hearts-record";

const OTHERS = [1, 2, 3];
const suitIs = (suit: Suit) => (card: Card) => suitOf(card) === suit;

export class ExactWorlds {
  readonly unseen: Card[];
  private readonly real;
  private readonly counts: number[];
  private readonly played: Card[][];
  private readonly barred = new Map<Card, Set<number>>();
  private readonly shown: string;

  constructor(private readonly game: HeartsGame) {
    this.real = replayGame(game);
    const { round } = this.real;
    this.shown = JSON.stringify(viewOf(this.real, ME));
    this.unseen = round.hands.slice(1).flat();
    this.counts = round.hands.map((h) => h.length);
    const tricks = [...round.tricks, ...(round.trick ? [round.trick] : [])];
    this.played = round.hands.map((_, seat) =>
      tricks.flatMap((t) =>
        t.plays.filter((p) => p.seat === seat).map((p) => p.card),
      ),
    );
    const broken = tricks.map(
      (_, i) =>
        replayGame({ ...game, tricks: game.tricks.slice(0, i) }).round
          .heartsBroken,
    );
    const receiver =
      game.direction === "none" ? null : passTarget(ME, game.direction);
    const passed = round.passes[ME] ?? [];
    for (const card of this.unseen) {
      const seats = OTHERS.filter(
        (seat) =>
          (passed.includes(card) && seat !== receiver) ||
          tricks.some((t, i) => {
            const at = t.plays.findIndex((p) => p.seat === seat);
            const play = t.plays[at];
            if (!play) return false;
            const hand = [card, ...(this.played[seat] ?? []).slice(i)];
            const before = { ...t, plays: t.plays.slice(0, at) };
            return !playableCards(
              WINDOWS_RULES,
              hand,
              before,
              i,
              broken[i] ?? false,
            ).includes(play.card);
          }),
      );
      this.barred.set(card, new Set(seats));
    }
  }

  /** 못 본 카드마다 쥘 수 있는 자리(손 장수는 맞춰 보지 않은 것) */
  get places(): ReadonlyMap<Card, readonly number[]> {
    return new Map(
      this.unseen.map((c) => [
        c,
        OTHERS.filter((s) => !this.barred.get(c)?.has(s)),
      ]),
    );
  }

  /** 자리마다 못 본 카드가 몇 장 있나(나는 0) */
  get sizes(): number[] {
    return this.counts.map((n, seat) => (seat === ME ? 0 : n));
  }

  /** 조건에 맞는 판 하나(없으면 null, 없다는 것은 어떤 판도 맞지 않는다는 뜻). `not`이 참인 자리에는 그 카드를 두지 않는다 */
  find(not: (card: Card, seat: number) => boolean = () => false) {
    const allowed = (card: Card) =>
      OTHERS.filter((s) => !this.barred.get(card)?.has(s) && !not(card, s));
    const held = this.counts.map(() => [] as Card[]);
    const place = (card: Card, tried: Set<number>): boolean => {
      for (const seat of allowed(card)) {
        if (tried.has(seat)) continue;
        tried.add(seat);
        const hand = held[seat] as Card[];
        if (hand.length < (this.counts[seat] ?? 0)) {
          hand.push(card);
          return true;
        }
        for (const [i, other] of hand.entries())
          if (place(other, tried)) {
            hand[i] = card;
            return true;
          }
      }
      return false;
    };
    for (const card of this.unseen) if (!place(card, new Set())) return null;
    return this.replay(held);
  }

  /** 지금 손을 정해 처음 나눈 패와 넘긴 카드를 거꾸로 만들고, 엔진으로 두어 내 화면이 같은지 본다 */
  private replay(held: readonly Card[][]) {
    const { direction, passes } = this.game;
    const after = held.map((h, seat) =>
      seat === ME
        ? [...(this.real.round.hands[ME] ?? []), ...(this.played[ME] ?? [])]
        : [...(this.played[seat] ?? []), ...h],
    );
    let next: HeartsGame;
    if (direction === "none") {
      next = { ...this.game, hands: after.map((h) => h.join(" ")) };
    } else {
      const mine = cardsOf(passes?.[ME] ?? "");
      const myGiver = [0, 1, 2, 3].find(
        (s) => passTarget(s, direction) === ME,
      ) as number;
      const given = [0, 1, 2, 3].map((seat) => {
        if (seat === ME) return mine;
        if (seat === myGiver) return cardsOf(passes?.[seat] ?? "");
        return (after[passTarget(seat, direction)] ?? []).slice(0, 3);
      });
      const hands = after.map((h, seat) => {
        const from = [0, 1, 2, 3].find(
          (s) => passTarget(s, direction) === seat,
        ) as number;
        return [
          ...h.filter((c) => !given[from]?.includes(c)),
          ...(given[seat] ?? []),
        ];
      });
      next = {
        ...this.game,
        hands: hands.map((h) => h.join(" ")),
        passes: given.map((g) => g.join(" ")),
      };
    }
    const state = replayGame(next);
    if (JSON.stringify(viewOf(state, ME)) !== this.shown)
      throw new Error("내 화면이 다른 판을 만들었다");
    return state;
  }

  /** 그 카드를 쥘 수 있는 자리들 */
  holders(card: Card): number[] {
    return OTHERS.filter(
      (seat) => this.find((c, s) => c === card && s !== seat) !== null,
    );
  }

  /** 그 사람에게 그 무늬가 있는 판과 없는 판(없으면 null) */
  withSuit(seat: number, suit: Suit) {
    const inSuit = suitIs(suit);
    const some = this.unseen
      .filter(inSuit)
      .map((card) => this.find((c, s) => c === card && s !== seat))
      .find((w) => w !== null);
    return {
      has: some ?? null,
      none: this.find((c, s) => s === seat && inSuit(c)),
    };
  }

  /** 어느 판에서도 그 사람에게 그 무늬가 없다 */
  lacks(seat: number, suit: Suit): boolean {
    return this.withSuit(seat, suit).has === null;
  }

  /**
   * 내가 `lead`로 시작했을 때 그 사람 차례에 `card`를 낼 수 있는지의 모음. 그 무늬가 있는 판과 없는 판에서 엔진으로 둬 본다
   */
  canPlay(seat: number, suit: Suit, card: Card): Set<boolean> {
    const { has, none } = this.withSuit(seat, suit);
    const lead = this.real.round.hands[ME]?.find(suitIs(suit));
    if (!lead) throw new Error("내 손에 그 무늬가 없다");
    return new Set(
      [has, none].flatMap((world) => {
        if (!world) return [];
        let state = world;
        let play: Card = lead;
        for (let at = 0; at < seat; at++) {
          const result = step(state, at, { type: "play", card: play });
          if (!result.ok) throw new Error(result.error);
          state = result.state;
          const decision = viewOf(state, at + 1).decision;
          if (decision?.kind !== "play") throw new Error("낼 차례가 아니다");
          if (at + 1 === seat) return [decision.cards.includes(card)];
          play = decision.cards[0] as Card;
        }
        return [];
      }),
    );
  }
}
