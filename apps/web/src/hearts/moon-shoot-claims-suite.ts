// 시험 도우미: 하트 「문 슛 노리기」의 풀이와 설명이 말하는 카드와 사람이 그 판과 풀이 수순에서 참인지 견준다. 글에서 아는 말을 찾아
// 하나씩 판에 대 보고, 어느 말에도 들지 않은 카드나 사람 이름이 남으면 그것도 틀린 것으로 돌려준다(말을 고치면 여기도 고치게 된다).
import {
  type HeartsEnd,
  heartsEndOf,
  heartsTurnsLeft,
  playHeartsEnd,
} from "@game/hearts-ai";
import { isHeart, isPenaltyCard, pointsOf } from "@game/hearts-engine";
import { type Card, rankPower, suitOf } from "@game/mighty-engine";

import { startOf } from "./endgame-lessons";
import type { EndScene } from "./endgame-scenes";
import { cardsOf, ME } from "./hearts-record";
import { type TurnEnd, turnEnds } from "./moon-stop-ideas-suite";
import { SEAT_NAMES } from "./tutorial-tricks";

const SUITS: Record<string, string> = {
  "♠": "S",
  "♥": "H",
  "◆": "D",
  "♣": "C",
  하트: "H",
};
const C = "[♠♥◆♣](?:10|[2-9AKQJ])";
const LIST = `${C}(?:(?:, |와 |과 |나 )${C})*`;
const SUIT = "(?:[♠♥◆♣]|하트)";
const P = "(?:민준|서연|지호)";
const PEOPLE = `${P}(?:(?:과 |와 |이나 |나 )${P})*`;
const cardsIn = (text = ""): Card[] =>
  [...text.matchAll(new RegExp(C, "g"))].map(
    ([m]) => `${SUITS[m[0] as string]}${m.slice(1)}` as Card,
  );
const seatsIn = (text = ""): number[] =>
  [...text.matchAll(new RegExp(P, "g"))].map(([m]) => SEAT_NAMES.indexOf(m));

interface Turn extends Pick<TurnEnd, "winner"> {
  plays: { seat: number; card: Card }[];
}

interface Board {
  /** 묻는 때의 판과, 그 카드를 냈을 때 이번 턴이 끝날 수 있는 모든 모습 */
  now: HeartsEnd;
  ends: TurnEnd[];
  /** 풀이 수순의 턴 */
  turns: Turn[];
  card: Card;
}

function boardOf(scene: EndScene, card: string): Board {
  const now = heartsEndOf(startOf(scene.game));
  const turns: Turn[] = [];
  let state = now;
  let plays = [...now.trick.plays] as Turn["plays"];
  for (const c of cardsOf(
    (scene.lines[card] as string).replaceAll(" / ", " "),
  )) {
    const { turn: seat, trickIndex } = state;
    state = playHeartsEnd(state, c);
    plays.push({ seat, card: c });
    if (state.trickIndex === trickIndex) continue;
    turns.push({ winner: state.turn, plays });
    plays = [];
  }
  return { now, ends: turnEnds(now, card as Card), turns, card: card as Card };
}

const turnOf = ({ winner, trick }: TurnEnd): Turn => ({
  winner,
  plays: [...trick.plays] as Turn["plays"],
});

const OTHERS = [1, 2, 3];
const inSuit = (cards: readonly Card[], suit: string) =>
  cards.filter((c) => suitOf(c) === suit);
const handOf = (b: Board, seat: number) => b.now.hands[seat] as Card[];
const theirs = (state: HeartsEnd) =>
  OTHERS.flatMap((s) => state.hands[s] as Card[]);
const above = (a: Card, b: Card) =>
  suitOf(a) === suitOf(b) && rankPower(a) > rankPower(b);
const cardBy = (turn: Turn, seat: number) =>
  turn.plays.find((p) => p.seat === seat)?.card as Card;
/** 그 사람이 그 카드로 이긴 턴이 수순에 있다 */
const winsWith = (b: Board, seat: number, card: Card) =>
  b.turns.some((t) => t.winner === seat && cardBy(t, seat) === card);
const leads = (b: Board, seat: number, card: Card) =>
  b.turns.find((t) => t.plays[0]?.seat === seat && t.plays[0].card === card);
/** 그 사람이 따라 내지 않고 버린 카드인가 */
const discards = (b: Board, seat: number, is: (c: Card) => boolean) =>
  b.turns.find((t) => {
    const card = cardBy(t, seat);
    return is(card) && suitOf(card) !== suitOf(t.plays[0]?.card as Card);
  });
const mine = (b: Board, cards: Card[]) =>
  cards.every((c) => handOf(b, ME).includes(c));
/** 이번 턴이 어떻게 끝나든 */
const always = (b: Board, is: (end: TurnEnd) => boolean) => b.ends.every(is);
const unplayed = (state: HeartsEnd) =>
  state.hands.flat().filter((c) => isPenaltyCard(c));
/** 이번 턴이 끝난 뒤 남에게 그보다 높은 카드가 없다 */
const topAfter = (b: Board, card: Card) =>
  always(b, (e) => !theirs(e.after).some((o) => above(o, card)));

type Check = (b: Board, m: RegExpMatchArray, text: string) => boolean;
const rule = (pattern: string, check: Check) =>
  [new RegExp(pattern, "g"), check] as const;

/** 「서연의 ♥6과 지호의 ♥2」처럼 짝지어 말한 카드가 모두 그 사람 손에 있다 */
const ownsEach = (b: Board, text: string) =>
  [...text.matchAll(new RegExp(`(${P})의 (${C})`, "g"))].every((m) =>
    handOf(b, seatsIn(m[1])[0] as number).includes(cardsIn(m[2])[0] as Card),
  );

/** 앞에 나온 사람 가운데 가장 가까운 사람 */
const lastSeat = (text: string, m: RegExpMatchArray) =>
  seatsIn(text.slice(0, (m.index ?? 0) + m[0].length)).at(-1) as number;

const CLAIMS = [
  /* ---------- 남의 손 ---------- */
  rule(`(${P})(?:이|가) 하나뿐인 (?:하트 )?(${C})(으로|로|을|를)`, (b, m) => {
    const [seat = 0] = seatsIn(m[1]);
    const [card] = cardsIn(m[2]) as [Card];
    if (`${inSuit(handOf(b, seat), suitOf(card) as string)}` !== card)
      return false;
    return /로/.test(m[3] as string)
      ? always(b, (e) => e.winner === seat)
      : discards(b, seat, (c) => c === card) !== undefined;
  }),
  rule(`(${P})의 (${C})(?:이|가) (?:이겨요|더 높아서)`, (b, m) => {
    const [seat = 0] = seatsIn(m[1]);
    const [card] = cardsIn(m[2]);
    return b.ends.some(
      (e) =>
        e.winner === seat &&
        e.trick.plays.some((p) => p.seat === seat && p.card === card),
    );
  }),
  rule(
    `(?:(${C})로 시작하는 턴은 )?(${P})의 (${SUIT})(?:가| 두 장이) 모두 더 (높|낮)아서`,
    (b, m) => {
      const card = cardsIn(m[1])[0] ?? b.card;
      const held = inSuit(
        handOf(b, seatsIn(m[2])[0] as number),
        SUITS[m[3] as string] as string,
      );
      return (
        mine(b, [card]) &&
        held.length > 0 &&
        (!m[0].includes("두 장") || held.length === 2) &&
        held.every((c) => (m[4] === "높" ? above(c, card) : above(card, c)))
      );
    },
  ),
  rule(`(${SUIT})는 나에게만 있어서`, (b, m) =>
    theirs(b.now).every((c) => suitOf(c) !== SUITS[m[1] as string]),
  ),
  rule(`남에게(?:는)? (${SUIT})가 없`, (b, m) =>
    always(b, (e) =>
      theirs(e.after).every((c) => suitOf(c) !== SUITS[m[1] as string]),
    ),
  ),
  rule(`(${PEOPLE})에게는 하트가 없`, (b, m) =>
    seatsIn(m[1]).every((s) => !handOf(b, s).some(isHeart)),
  ),
  rule(`(${P})에게는 하트만 남`, (b, m) =>
    always(b, (e) =>
      (e.after.hands[seatsIn(m[1])[0] as number] as Card[]).every(isHeart),
    ),
  ),
  rule(`(${PEOPLE}) 모두 (${SUIT})를 따라 내야`, (b, m) =>
    seatsIn(m[1]).every((seat) =>
      always(b, (e) =>
        e.trick.plays
          .slice(1)
          .some(
            (p) => p.seat === seat && suitOf(p.card) === SUITS[m[2] as string],
          ),
      ),
    ),
  ),
  rule(
    `남에게 있는 하트는 (${P})의 (${C})과 (${P})의 (${C})이에요`,
    (b, m) =>
      `${theirs(b.now).filter(isHeart).sort()}` === `${cardsIn(m[0]).sort()}` &&
      ownsEach(b, m[0]),
  ),
  rule(
    // 문 슛이 막히는 까닭이라, 낮은 하트가 여럿이라는 말은 참이어도 까닭이 되지 않는다
    "더 (높|낮)은 하트가 남에게 여럿",
    (b, m) =>
      m[1] === "높" && theirs(b.now).filter((o) => above(o, b.card)).length > 1,
  ),
  rule(`(${P})에게 (${C})(?:가|이) 있어서`, (b, m) =>
    handOf(b, seatsIn(m[1])[0] as number).includes(cardsIn(m[2])[0] as Card),
  ),
  rule(`뒤에 낼 (${P})에게는 (${LIST})뿐`, (b, m) => {
    const [seat = 0] = seatsIn(m[1]);
    return (
      `${inSuit(handOf(b, seat), "H").sort()}` === `${cardsIn(m[2]).sort()}`
    );
  }),
  rule(`하나 남은 (${C})(?:을|를) 가진 (${P})`, (b, m) => {
    const [card] = cardsIn(m[1]) as [Card];
    return (
      handOf(b, seatsIn(m[2])[0] as number).includes(card) &&
      inSuit(theirs(b.now), suitOf(card) as string).length === 1
    );
  }),
  rule(`하트를 가진 (${P})에게`, (b, m) =>
    OTHERS.every(
      (s) => handOf(b, s).some(isHeart) === (s === seatsIn(m[1])[0]),
    ),
  ),
  /* ---------- 남이 두는 것 ---------- */
  rule(
    `(${P})(?:이|가) (${C})(?:으로|로) (?:이기|이겨|이길)`,
    (b, m) =>
      winsWith(b, seatsIn(m[1])[0] as number, cardsIn(m[2])[0] as Card) ||
      b.ends.some(
        (e) =>
          e.winner === seatsIn(m[1])[0] &&
          e.trick.plays.some(
            (p) => p.seat === e.winner && p.card === cardsIn(m[2])[0],
          ),
      ),
  ),
  rule(`(${P})(?:이|가|은|는) (${C})(?:을|를) (버리|버려|내|들고)`, (b, m) => {
    const [seat = 0] = seatsIn(m[1]);
    const [card] = cardsIn(m[2]);
    if (m[3] === "들고") return handOf(b, seat).includes(card as Card);
    return m[3] === "내"
      ? b.turns.some((t) => cardBy(t, seat) === card)
      : discards(b, seat, (c) => c === card) !== undefined;
  }),
  rule(`내고 (${C})(?:을|를) 남겨요`, (b, m, text) => {
    const seat = lastSeat(text, m);
    const [card] = cardsIn(m[1]);
    return (
      handOf(b, seat).includes(card as Card) &&
      cardBy(b.turns[0] as Turn, seat) !== card
    );
  }),
  rule(
    `(?:(?:${P})(?:이|가) (?:이어서 )?|이어서 )(${LIST})(?:으로|로) (?:다시 )?시작`,
    (b, m, text) =>
      cardsIn(m[1]).every((c) => leads(b, lastSeat(text, m), c) !== undefined),
  ),
  rule(`(${P})(?:이|가) (?:이어서 )?(${SUIT})로 시작`, (b, m) =>
    b.turns.some(
      ({ plays: [lead] }) =>
        lead?.seat === seatsIn(m[1])[0] &&
        suitOf(lead?.card as Card) === SUITS[m[2] as string],
    ),
  ),
  rule(
    `(?:(?:${SUIT})가 없(?:는|어진) )?(${PEOPLE})(?:이|가) 하트를 (?:(${P})에게 )?버`,
    (b, m) => {
      const seats = seatsIn(m[1]);
      // 「민준이나 지호」는 이번 턴에 저마다 버릴 수 있다는 말이다
      if (m[1]?.includes("나 "))
        return seats.every((s) =>
          b.ends.some(({ trick: { plays } }) =>
            plays.some(
              (p) =>
                p.seat === s &&
                isHeart(p.card) &&
                !isHeart(plays[0]?.card as Card),
            ),
          ),
        );
      const thrown = seats.map((s) => discards(b, s, isHeart));
      return (
        thrown.every((t) => t !== undefined && t === thrown[0]) &&
        (!m[2] || thrown.every((t) => t?.winner === seatsIn(m[2])[0]))
      );
    },
  ),
  rule(`(${P})이 이겨서, (${PEOPLE})(?:이|가) 버린 하트를`, (b, m) =>
    seatsIn(m[2]).every((s) => {
      const turn = b.turns[0] as Turn;
      return turn.winner === seatsIn(m[1])[0] && isHeart(cardBy(turn, s));
    }),
  ),
  rule(`(${PEOPLE})(?:이|가) 버린 하트를`, (b, m) =>
    seatsIn(m[1]).every((s) => isHeart(cardBy(b.turns[0] as Turn, s))),
  ),
  rule(
    `(${PEOPLE})(?:이|가) (?:더 높은 (?:${SUIT})(?:으)?로 )?(?:이기|이겨|이길)`,
    (b, m) =>
      seatsIn(m[1]).every((s) =>
        /이나|나 /.test(m[1] as string)
          ? b.ends.some((e) => e.winner === s)
          : b.turns.some((t) => t.winner === s),
      ),
  ),
  rule(`선이 (${P})에게 넘어가`, (b, m) =>
    always(b, (e) => e.winner === seatsIn(m[1])[0]),
  ),
  rule(`(${C})(?:을|를) (${P})에게 버리게`, (b, m) => {
    const turn = discards(b, ME, (c) => c === cardsIn(m[1])[0]);
    return turn?.winner === seatsIn(m[2])[0];
  }),
  rule(
    `(${P})의 하트(?: 두 장이 모두 더 높|에 져)`,
    (b, m) =>
      inSuit(handOf(b, seatsIn(m[1])[0] as number), "H").filter((c) =>
        above(c, inSuit(handOf(b, ME), "H").at(-1) as Card),
      ).length === 2,
  ),
  /* ---------- 남은 카드 ---------- */
  rule(
    `(?:이제 |지금 )?남은 점수 카드는 내 (${C})(?: 한 장)?뿐`,
    (b, m) =>
      always(b, (e) => {
        const left = unplayed(e.after);
        return left.length === 0 || `${left}` === `${cardsIn(m[1])}`;
      }) && mine(b, cardsIn(m[1])),
  ),
  rule(
    `하나 남은 점수 카드 (${C})`,
    (b, m) => `${unplayed(b.now)}` === `${cardsIn(m[1])}`,
  ),
  rule(`남에게 있던 (${LIST})(?:이|가) 모두 나와요`, (b, m) => {
    const seen = `${theirs(b.now).filter(isHeart).sort()}`;
    return (
      seen === `${cardsIn(m[1]).sort()}` &&
      always(b, (e) => !theirs(e.after).some(isHeart))
    );
  }),
  rule(
    `(${P})의 (${C})(?:과|와) (${P})의 (${C})(?:을|를) 모두 먹`,
    (b, m) =>
      `${theirs(b.now).filter(isHeart).sort()}` === `${cardsIn(m[0]).sort()}` &&
      ownsEach(b, m[0]) &&
      always(b, (e) => e.winner === ME && !theirs(e.after).some(isHeart)),
  ),
  rule(`시작하면 (${LIST})(?:이|가) 모두 나오고`, (b, m) => {
    const turn = b.turns[1] as Turn;
    return cardsIn(m[1]).every((c) =>
      turn.plays.some((p) => p.seat !== ME && p.card === c),
    );
  }),
  rule(
    `(${P})의 (${LIST})(?:은|는) 내 (${LIST})(?:으로|로) 이겨요`,
    (b, m) =>
      `${inSuit(handOf(b, seatsIn(m[1])[0] as number), "H").sort()}` ===
        `${cardsIn(m[2]).sort()}` &&
      cardsIn(m[3]).every((c) => winsWith(b, ME, c)),
  ),
  rule(`(${LIST})(?:이|가) 나왔고`, (b, m) =>
    cardsIn(m[1]).every((c) => b.now.trick.plays.some((p) => p.card === c)),
  ),
  /* ---------- 내 카드 ---------- */
  rule(
    `(?:남은 |남겨 둔 )?(${C})(?:으로|로)(?:도)? 시작(하면|한 턴도|한 턴은|해도)`,
    (b, m, text) => {
      const [card] = cardsIn(m[1]) as [Card];
      const turn = leads(b, ME, card);
      if (!turn) return false;
      const rest = text.slice((m.index ?? 0) + m[0].length);
      const next = rest.match(
        new RegExp(`^ (?:이번 턴은 )?(${P}|내가|이겨|먹어|틀림없이)`),
      )?.[1];
      if (next === undefined || m[2] === "한 턴은") return true;
      const [seat = ME] = seatsIn(next);
      return /들고|에게/.test(rest.slice(0, 8)) || turn.winner === seat;
    },
  ),
  rule(
    `(${C})(?:이|가) 가장 높아서|가장 높은 (${C})(?:으로|로) 이겨`,
    (b, m) =>
      winsWith(b, ME, cardsIn(m[0])[0] as Card) &&
      !theirs(b.now).some((o) => above(o, cardsIn(m[0])[0] as Card)),
  ),
  rule(`나는 (${LIST})(?:으로|로) 이겨요`, (b, m) =>
    cardsIn(m[1]).every((c) => winsWith(b, ME, c)),
  ),
  rule(`(${C})(?:으로|로) 내가 이기`, (b, m) =>
    winsWith(b, ME, cardsIn(m[1])[0] as Card),
  ),
  rule(`남은 (${C})(?:으로|로) 이겨 하트를 먹`, (b, m) =>
    winsWith(b, ME, cardsIn(m[1])[0] as Card),
  ),
  rule(`(${LIST})(?:으로|로) 점수를 먹게`, (b, m) =>
    cardsIn(m[1]).every((c) => winsWith(b, ME, c)),
  ),
  rule(
    `남은 (${LIST})(?:으로|로)는 (${LIST})(?:을|를) 이길 수 없`,
    (b, m) =>
      mine(b, cardsIn(m[1])) &&
      cardsIn(m[2]).every(
        (o) =>
          theirs(b.now).includes(o) && cardsIn(m[1]).every((c) => above(o, c)),
      ),
  ),
  rule(
    `남은 (${LIST})(?:으로|로)는 점수를 모두 피할`,
    (b, m) =>
      `${cardsIn(m[1]).sort()}` ===
        `${handOf(b, ME)
          .filter((c) => c !== b.card)
          .sort()}` && !b.turns.some((t) => t.winner === ME),
  ),
  rule(
    `내게 남은 (${LIST})(?:은|는) 모두 남이 이길 수 있`,
    (b, m) =>
      `${cardsIn(m[1]).sort()}` ===
        `${handOf(b, ME)
          .filter((c) => c !== b.card)
          .sort()}` &&
      cardsIn(m[1]).every((c) => theirs(b.now).some((o) => above(o, c))),
  ),
  rule(
    `남은 (${LIST})(?:은|는) 저마다 그 무늬에서 가장 높`,
    (b, m) =>
      mine(b, cardsIn(m[1])) && cardsIn(m[1]).every((c) => topAfter(b, c)),
  ),
  rule(
    `남은 (${LIST})(?:으로|로) 다음 (?:두|세) 턴도 이겨|(${LIST})(?:을|를) 남겨서 다음 두 턴도 이기`,
    (b, m) => cardsIn(m[0]).every((c) => winsWith(b, ME, c)),
  ),
  rule(
    `남은 (${C})(?:와|과) (◆|${C})(?:은|는|를|을) 남이 먹는 턴에 버릴`,
    (b, m) =>
      cardsIn(m[0]).every(
        (c) => (discards(b, ME, (d) => d === c)?.winner ?? ME) !== ME,
      ) &&
      (m[2] !== "◆" || discards(b, ME, (d) => suitOf(d) === "D") !== undefined),
  ),
  rule(
    `(${C})(?:을|를) (?:남이 먹는 턴에 내게|내가 먹지 못)`,
    (b, m) =>
      !b.turns.some(
        (t) =>
          t.winner === ME && t.plays.some((p) => p.card === cardsIn(m[1])[0]),
      ),
  ),
  rule(`(${C})(?:이|가) (?:남아|남아서|없어져서)`, (b, m) =>
    mine(b, cardsIn(m[1])),
  ),
  rule(`(${C})(?:을|를) 내는 턴에`, (b, m) => mine(b, cardsIn(m[1]))),
  rule(
    `(${C})(?:와|과) (${C})(?:을|를) 이길 사람이 없`,
    (b, m) =>
      mine(b, cardsIn(m[0])) && cardsIn(m[0]).every((c) => topAfter(b, c)),
  ),
  rule(`그 뒤에는 (${C})도 이길 사람이 없`, (b, m) =>
    winsWith(b, ME, cardsIn(m[1])[0] as Card),
  ),
  rule(`(${C})(?:을|를) 이길 카드가 없어져서`, (b, m) =>
    winsWith(b, ME, cardsIn(m[1])[0] as Card),
  ),
  rule(
    `(${C})(?:이|가) (${LIST})에 져서`,
    (b, m) =>
      mine(b, cardsIn(m[1])) &&
      cardsIn(m[2]).every(
        (o) => theirs(b.now).includes(o) && above(o, cardsIn(m[1])[0] as Card),
      ) &&
      // 하나만 말했으면 그 카드에 지는 것이 수순에 나와야 한다
      (cardsIn(m[2]).length > 1 ||
        b.turns.some(
          (t) =>
            cardBy(t, ME) === cardsIn(m[1])[0] &&
            cardBy(t, t.winner) === cardsIn(m[2])[0],
        )),
  ),
  rule(`(${C})(?:이|가) (${P})의 하트에 져서`, (b, m) =>
    b.turns.some(
      (t) =>
        cardBy(t, ME) === cardsIn(m[1])[0] &&
        t.winner === seatsIn(m[2])[0] &&
        above(cardBy(t, t.winner), cardBy(t, ME)),
    ),
  ),
  rule(
    `(${C})보다 높은 하트가 여럿`,
    (b, m) =>
      mine(b, cardsIn(m[1])) &&
      theirs(b.now).filter((o) => above(o, cardsIn(m[1])[0] as Card)).length >
        1,
  ),
  rule(`(${C})보다 높은 (${C})(?:이면|면) 이겨`, (b, m) => {
    const [low, high] = cardsIn(m[0]) as [Card, Card];
    return (
      above(high, low) &&
      high === b.card &&
      b.now.trick.plays.every((p) => p.card === low || above(low, p.card)) &&
      b.now.trick.plays.some((p) => p.card === low)
    );
  }),
  rule(
    `나온 하트가 모두 (${C})보다 낮`,
    (b, m) =>
      cardsIn(m[1])[0] === b.card &&
      b.now.trick.plays.length === 3 &&
      b.now.trick.plays.every((p) => above(b.card, p.card)),
  ),
  rule(`버린 (${C})(?: 때문에|을|를)`, (b, m) => cardsIn(m[1])[0] === b.card),
  rule(`질 카드 (${C})`, (b, m) => cardsIn(m[1])[0] === b.card),
  rule(
    `(${C})(?:은|는) 이길 수 없는 카드`,
    (b, m) =>
      mine(b, cardsIn(m[1])) &&
      theirs(b.now).some((o) => above(o, cardsIn(m[1])[0] as Card)),
  ),
  rule(
    `(${C})(?:이면|면) 틀림없이 이겨`,
    (b, m) => cardsIn(m[1])[0] === b.card && always(b, (e) => e.winner === ME),
  ),
  rule(`(${LIST})(?:을|를) 직접 먹어`, (b, m) =>
    cardsIn(m[1]).every((c) =>
      b.turns.some(
        (t) =>
          t.plays[0]?.card === c &&
          t.winner === t.plays[0].seat &&
          t.winner !== ME,
      ),
    ),
  ),
  rule(
    `(${LIST})(?:부터 내|를 냈을 때|로 먼저 이기|로 이기)`,
    (b, m) => mine(b, cardsIn(m[1])) && cardsIn(m[1]).includes(b.card),
  ),
];

const COUNTS = ["", "한", "두", "세", "네"];
const pointsIn = (b: Board, cards: readonly Card[]) =>
  pointsOf([...cards], b.now.rules);

/** 이번 턴에 점수 카드가 나오지 않는다거나 몇 점을 먹는다는, 카드 이름 없는 말 */
const FACTS: [RegExp, (b: Board, m: RegExpMatchArray) => boolean][] = [
  [
    /점수 카드가 나오지 않|하트를 버릴 수 있는 사람이 없|하트가 나오지 않/,
    (b) => always(b, (e) => !e.trick.plays.some((p) => isPenaltyCard(p.card))),
  ],
  [/이번 턴은 이기|남은 하트 가운데 가장 높/, (b) => b.turns[0]?.winner === ME],
  [
    /문 슛이 바로 막/,
    (b) =>
      always(
        b,
        (e) =>
          e.winner !== ME && e.trick.plays.some((p) => isPenaltyCard(p.card)),
      ),
  ],
  // 「하트를 버리면 3점을 먹지만」: 이번 턴에 내가 먹을 수 있는 가장 많은 점수이고, 풀이 수순에서도 그만큼 먹는다
  [
    /(\d+)점을 먹지만/,
    (b, m) => {
      const eaten = [b.turns[0] as Turn, ...b.ends.map(turnOf)].map((t) =>
        t.winner === ME
          ? pointsIn(
              b,
              t.plays.map((p) => p.card),
            )
          : 0,
      );
      return eaten[0] === Number(m[1]) && eaten[0] === Math.max(...eaten);
    },
  ],
  // 묻는 때까지 먹은 점수와 남은 턴
  [
    /(\d+)점을 먹었/,
    (b, m) => pointsIn(b, b.now.taken[ME] as Card[]) === Number(m[1]),
  ],
  [
    /(한|두|세|네) 턴이 남았/,
    (b, m) => COUNTS.indexOf(m[1] as string) === heartsTurnsLeft(b.now),
  ],
];

/** 글에서 판과 다른 말과, 견주지 못한 카드·사람 이름 */
export function claimFaults(
  scene: EndScene,
  card: string,
  text: string,
): string[] {
  const board = boardOf(scene, card);
  const faults: string[] = [];
  const covered = new Array<boolean>(text.length).fill(false);
  for (const [pattern, check] of CLAIMS)
    for (const m of text.matchAll(pattern)) {
      // 앞의 말이 이미 견준 카드는 다시 보지 않는다(「지호가 ♣4로 시작하면」을 내가 시작한 것으로 읽지 않게)
      const names = [...m[0].matchAll(new RegExp(`${C}|${P}`, "g"))];
      if (names.length && names.every((n) => covered[m.index + n.index]))
        continue;
      if (!check(board, m, text)) faults.push(`틀림: ${m[0]}`);
      covered.fill(true, m.index, m.index + m[0].length);
    }
  for (const [pattern, holds] of FACTS) {
    const said = text.match(pattern);
    if (said && !holds(board, said)) faults.push(`틀림: ${said[0]}`);
  }
  // 점수를 말했으면 위의 셈 가운데 하나가 견준 것이어야 한다. 끝 문장의 받는 점수는 시험이 엔진 값과 따로 견준다
  const told = text.replace(/ (?:나는 [^.]*점|문 슛이에요\. 나는)[^.]*\.$/, "");
  for (const [said] of told.matchAll(/\d+점(?!을 먹지만|을 먹었)/g))
    faults.push(`견주지 못함: ${said}`);
  // 「서연과 서연」처럼 같은 것을 두 번 이은 말과, 묻는 때 판에 없는 카드
  for (const [list] of text.matchAll(
    new RegExp(
      `${C}(?:(?:, |와 |과 |나 )${C})+|${P}(?:[이와과나]+ ${P})+`,
      "g",
    ),
  )) {
    const names = list.match(new RegExp(`${C}|${P}`, "g")) ?? [];
    if (new Set(names).size < names.length) faults.push(`되풀이: ${list}`);
  }
  const shown = [
    ...board.now.hands.flat(),
    ...board.now.trick.plays.map((p) => p.card),
  ];
  for (const c of cardsIn(text))
    if (!shown.includes(c)) faults.push(`판에 없는 카드: ${c}`);
  for (const m of text.matchAll(new RegExp(`${C}|${P}`, "g")))
    if (!covered[m.index]) faults.push(`견주지 못함: ${m[0]} (${m.index})`);
  return faults;
}
