/*
 * 마이티 중급 3 「못 본 카드의 확률」 단원(docs/60-curriculum-mighty.md 중급 3). 장면은 컴퓨터끼리 둔 판에서 내 차례를 골라 나눠 준
 * 패와 낸 카드만 적었고, 엔진이 다시 두어 만든다(mighty-record.ts). 정답·보기·풀이 속 수는 odds-quiz.ts의 셈이고, 시험이
 * 될 수 있는 판을 모두 세어(odds-exact-suite.ts) 같은지 본다.
 *
 * 카드가 있을 수 있는 곳 하나하나는 「칸」이라고 부른다. 「자리」는 앞 단원에서 「간 칠 자리」로 썼다
 */
import { type Card, type Suit, suitOf } from "@game/mighty-engine";

import { cardLabel, SUIT_SYMBOL } from "@/game/terms";
import { copula, ro, subj, topic } from "@/lib/josa";

import { lazyLesson } from "./lazy-lesson";
import type { Lesson, Step } from "./lessons";
import {
  ME,
  type RecordGame,
  type RecordScene,
  SEAT_NAMES,
  sceneOf,
} from "./mighty-record";
import { about } from "./odds-options";
import {
  type CompareAsked,
  compareAnswer,
  compareOptions,
  compareValues,
  dealtLayout,
  HAND,
  holdersOf,
  isCompare,
  type Layout,
  layoutOf,
  type OddsAsked,
  type OddsConcept,
  type ShareAsked,
  shareOptions,
  shareOptionTexts,
  shareValue,
  topUnseen,
} from "./odds-quiz";
import { suitObj, suitSubj, suitTopic } from "./record-count";
import { inSuit } from "./trick-record";
import { missesIn } from "./void-quiz";

export { about } from "./odds-options";

/* ---------- 문제 ---------- */

export interface OddsProblem {
  concept: OddsConcept;
  /** 물음이 미리 알려 준 앞 개념 */
  tells?: readonly OddsConcept[];
  asked: OddsAsked;
  /** 두던 판. 공약을 걸기 전이면 `hand` */
  game?: RecordGame;
  hand?: string;
  /** 보기로 쓰지 않는 틀린 셈의 이름(정답이 늘 가운데 값이 되지 않게) */
  leave?: readonly string[];
}

/** 설명 쪽마다 바로 뒤에 두는 문제. 주석의 번호는 고를 때 쓴 판 번호 */
export const ODDS_PROBLEMS = {
  size: [
    {
      concept: "size",
      asked: { kind: "seat", card: "DK", seat: 1 },
      // 89번 판 9턴
      game: {
        hands: [
          "C8 HQ S10 H8 HK S4 CA H2 DJ H10",
          "C3 S9 H4 H5 SQ HJ H9 D8 D10 C4",
          "S6 DK SJ H7 C10 D3 SK C5 C2 CQ",
          "C7 D9 JK D2 S7 S3 CK D5 S8 H3",
          "S2 C6 C9 SA DQ D7 DA H6 D4 CJ",
        ],
        kitty: "D6 S5 HA",
        declarer: 0,
        goal: "H13",
        buried: "DJ D6 C8",
        friend: "SA",
        tricks: [
          "CA C3 C2 C7 CJ",
          "HA H4 H7 H3 H6",
          "HK H5 D3 D2 DQ",
          "HQ H9 C5 S3 DA",
          "H10 HJ S6 JK SA",
          "S2 S4 S9 SJ S7",
          "C10 CK C6 H2 C4",
          "S5 SQ SK S8 D4",
          "CQ D5 C9",
        ],
      },
    },
  ],
  buried: [
    {
      concept: "buried",
      asked: { kind: "seat", card: "HK", seat: 3 },
      // 12315번 판 9턴. 주공은 서연
      game: {
        hands: [
          "D5 D7 C8 H4 S6 S7 SK H9 JK H3",
          "D6 D3 C6 DQ SQ HK C7 SA H6 D9",
          "HJ C3 CA C2 DK S3 S5 HA S10 DA",
          "S2 D10 S4 CQ H7 H8 S8 C5 H10 D4",
          "HQ S9 SJ C9 D2 C10 CK D8 CJ C4",
        ],
        kitty: "DJ H2 H5",
        declarer: 2,
        goal: "S13",
        buried: "C2 H2 H5",
        friend: "JK",
        tricks: [
          "CA C5 C4 C8 C6",
          "HA H7 HQ H3 H6",
          "S10 S2 SJ SK SA",
          "D3 DJ D4 D2 D5",
          "S5 S8 S9 S6 SQ",
          "D6 DK D10 D8 D7",
          "C3 CQ CK S7 C7",
          "JK>S D9 S3 S4 C9",
        ],
      },
    },
  ],
  three: [
    {
      concept: "three",
      asked: { kind: "kitty", cards: ["JK", "SA"] },
      hand: "H10 SQ S3 H7 H4 HK H2 D4 HQ S8",
      leave: [
        "있거나 없거나 둘 중 하나라 절반으로 본다",
        "물은 것의 반대쪽 확률을 답한다",
      ],
    },
  ],
  any: [
    {
      concept: "any",
      tells: ["three"],
      asked: {
        kind: "kitty",
        cards: ["H2", "H4", "H5", "H8", "H10", "HQ", "HK", "HA"],
      },
      hand: "SA C10 CQ D3 C6 HJ H9 H3 H7 H6",
    },
  ],
  gather: [
    {
      concept: "who",
      asked: { kind: "together", cards: ["S4", "S9", "SK"] },
      // 3291번 판 3턴
      game: {
        hands: [
          "HQ DQ HA S10 SA S5 D4 S2 C8 SQ",
          "CQ H5 HJ D8 S7 DJ C7 CA D6 DA",
          "H3 H2 S3 D10 D7 SK H4 HK D3 S4",
          "JK D2 CK S6 D5 H9 C4 C10 H8 C3",
          "S8 DK CJ C5 C2 H10 H6 S9 C6 H7",
        ],
        kitty: "C9 SJ D9",
        declarer: 0,
        goal: "S13",
        buried: "C8 D4 C9",
        friend: "DA",
        tricks: ["HA H5 H2 H8 H6", "SA S7 S3 S6 S8"],
      },
    },
  ],
  two: [
    {
      concept: "next",
      asked: { kind: "apart", cards: ["CK", "CA"] },
      // 8935번 판 9턴
      game: {
        hands: [
          "D7 JK SA C9 C3 C8 S7 H6 DJ HA",
          "CQ D2 SK D4 H7 C2 D6 S2 CA HJ",
          "C5 S3 DK C4 CK H4 S10 S8 HQ D10",
          "CJ S6 H2 C6 DQ D9 HK D5 H9 SJ",
          "H3 D8 H5 C10 DA D3 H8 H10 S5 C7",
        ],
        kitty: "SQ S4 S9",
        declarer: 0,
        goal: "C13",
        buried: "D7 DJ H6",
        friend: "CA",
        tricks: [
          "HA HJ H4 H2 H3",
          "JK>C CQ C4 C6 C7",
          "C3 C2 C5 CJ C10",
          "S6 S5 S7 S2 S8",
          "S3 SJ D3 SQ SK",
          "D2 D10 DQ DA C8",
          "S4 D4 S10 D5 H5",
          "HQ HK H8 C9 H7",
        ],
      },
    },
  ],
  pair: [
    {
      concept: "which",
      asked: { kind: "pair", cards: ["H4", "H6", "H9"] },
      // 3229번 판 5턴
      game: {
        hands: [
          "SJ S2 SQ D6 HK HA H5 H8 H10 HJ",
          "S9 JK D9 S7 S4 CK S6 H3 D5 DQ",
          "S5 H4 H2 CA DJ C10 C8 S3 D4 H9",
          "CJ H6 C9 S8 SA D2 D7 C2 SK HQ",
          "D8 C7 H7 D10 C3 DK C5 C6 DA S10",
        ],
        kitty: "C4 D3 CQ",
        declarer: 0,
        goal: "H13",
        buried: "D3 C4 D6",
        friend: "SA",
        tricks: [
          "S2 S4 S5 S8 S10",
          "C3! CQ JK CA SA",
          "HQ H7 H5 H3 H2",
          "D2 D8 H8 D5 D4",
        ],
      },
    },
  ],
  apart: [
    {
      concept: "next",
      asked: { kind: "apart", cards: ["D7", "D8", "D10"] },
      // 5104번 판 7턴
      game: {
        hands: [
          "C2 S8 DQ DJ DK SK D2 S4 C8 D6",
          "C9 H9 CJ C10 H10 D3 SQ H8 H6 HA",
          "C4 HJ C5 S9 SJ HQ H7 D5 S5 C6",
          "D7 C3 HK D10 S7 S2 D8 CA JK D4",
          "H3 DA C7 S10 S6 H5 CQ CK SA H4",
        ],
        kitty: "S3 D9 H2",
        declarer: 0,
        goal: "D13",
        buried: "C2 H2 C8",
        friend: "SA",
        tricks: [
          "S3 SQ S5 S2 SA",
          "H3 S4 H6 H7 JK",
          "CA C7 D2 C9 C4",
          "DK D3 D5 D4 DA",
          "H4 S8 H8 HJ HK",
          "C3 CQ D6 C10 C5",
        ],
      },
    },
  ],
  void: [
    {
      concept: "void",
      asked: { kind: "seat", card: "CK", seat: 1 },
      leave: ["있거나 없거나 둘 중 하나라 절반으로 본다"],
      // 164번 판 8턴
      game: {
        hands: [
          "SA C9 CA H3 HQ SQ DJ DK HK H9",
          "CK H7 C8 DQ C3 S4 CJ S7 H4 D7",
          "D5 S9 S10 DA H6 D3 H2 S3 D8 C5",
          "H5 D10 HA D9 S6 C4 D6 SJ JK C6",
          "CQ D2 S2 S5 S8 H8 C10 C7 HJ H10",
        ],
        kitty: "D4 SK C2",
        declarer: 0,
        goal: "H13",
        buried: "DJ DK D4",
        friend: "JK",
        tricks: [
          "CA C3 C5 C4 C7",
          "HK H4 H2 H5 H8",
          "HQ H7 H6 JK H10",
          "S6 S8 SQ S4 S3",
          "H9 S7 D3 HA HJ",
          "D6 D2 C2 D7 D5",
          "C8 S10 C6 C10 SA",
        ],
      },
    },
  ],
  filled: [
    {
      concept: "filled",
      tells: ["void"],
      asked: { kind: "seat", card: "SQ", seat: 3 },
      leave: ["있거나 없거나 둘 중 하나라 절반으로 본다"],
      // 232번 판 8턴
      game: {
        hands: [
          "JK C9 C7 C3 C5 S9 DA CA D10 D6",
          "S10 DK H3 C6 CK D5 S5 DQ HJ S3",
          "SK H10 DJ D2 H9 H6 H2 HK D8 CQ",
          "S8 S4 H5 HQ SJ H8 CJ C2 S7 H4",
          "C4 H7 D7 S6 SQ D3 D9 S2 C8 D4",
        ],
        kitty: "SA HA C10",
        declarer: 0,
        goal: "C13",
        buried: "S9 D6 D10",
        friend: "CK",
        tricks: [
          "DA DQ D2 CJ D3",
          "S4 S6 JK S10 SK",
          "HA HJ H2 H4 H7",
          "CA CK CQ C2 C4",
          "C10 C6 H6 H5 C8",
          "C3 DK D8 S7 S2",
          "C5 H3 H9 S8 D4",
        ],
      },
    },
  ],
  voidSplit: [
    {
      concept: "void",
      tells: ["next"],
      asked: { kind: "apart", cards: ["H9", "H10"] },
      // 3567번 판 5턴
      game: {
        hands: [
          "HA H4 CK D5 SA HK HQ S4 C10 HJ",
          "CQ JK S8 SK DJ DA C5 D3 S7 H3",
          "S9 H2 C7 S6 H10 H9 H6 SJ C2 C3",
          "SQ H5 D2 D4 C8 D7 CA S5 S3 CJ",
          "C4 D10 DQ S10 D8 H8 C9 S2 H7 D9",
        ],
        kitty: "D6 DK C6",
        declarer: 0,
        goal: "H13",
        buried: "D5 D6 DK",
        friend: "JK",
        tricks: [
          "S4 S7 S9 SQ S2",
          "S3 S10 SA SK S6",
          "HA H3 H2 H5 H7",
          "HK D3 H6 D2 H8",
        ],
      },
    },
    {
      concept: "void",
      tells: ["next"],
      asked: { kind: "apart", cards: ["H7", "H9"] },
      // 582번 판 7턴
      game: {
        hands: [
          "SA H5 SJ DQ D3 D9 HK S5 H8 H6",
          "C4 C9 S2 C5 DK D4 JK SQ S7 C2",
          "H10 D7 CJ HA CQ D10 C3 S10 CA S6",
          "HQ D8 DA S3 H2 C10 SK DJ S4 D6",
          "D5 H9 CK H7 D2 H4 S9 C6 S8 H3",
        ],
        kitty: "HJ C7 C8",
        declarer: 0,
        goal: "H13",
        buried: "C7 D3 C8",
        friend: "JK",
        tricks: [
          "S5 S2 S6 SK S8",
          "S3 S9 SJ S7 S10",
          "HK C2 HA H2 H3",
          "C3! C10 CK H5 JK",
          "HJ SQ H10 HQ H4",
          "S4 D2 SA DK D7",
        ],
      },
    },
  ],
  ruff: [
    {
      concept: "void",
      tells: ["ruff"],
      asked: { kind: "ruff", cards: ["DK", "SJ"] },
      // 13666번 판 5턴
      game: {
        hands: [
          "HJ S7 DA C6 JK HK CQ D3 H4 DK",
          "SA H9 S6 HA C10 CJ DJ H6 S8 C8",
          "S5 HQ H8 C9 CK H10 C4 C2 S9 SK",
          "S2 H2 D9 CA H7 D2 D7 D4 D6 C5",
          "C3 H3 DQ SQ D10 D5 H5 D8 C7 S4",
        ],
        kitty: "SJ S3 S10",
        declarer: 0,
        goal: "H13",
        buried: "C6 CQ D3",
        friend: "SA",
        tricks: [
          "DA DJ H8 D2 D5",
          "S5 S2 SQ S3 SA",
          "HA H10 H2 H3 HJ",
          "H9 HQ H7 H5 HK",
        ],
      },
    },
    {
      concept: "ruff",
      asked: { kind: "ruff", cards: ["CA", "HA"] },
      // 13144번 판 7턴
      game: {
        hands: [
          "H3 DK SJ D2 H8 C3 CA DQ HA D7",
          "S10 D3 H9 H2 C5 JK SQ D8 C9 S6",
          "D6 C6 H6 CJ CK S5 H10 H5 D5 C4",
          "SK CQ S4 C2 HQ S9 D4 HJ DJ H4",
          "C8 S3 C7 DA D10 H7 SA S7 D9 HK",
        ],
        kitty: "C10 S8 S2",
        declarer: 0,
        goal: "D13",
        buried: "SJ S8 S2",
        friend: "SA",
        tricks: [
          "C3! JK C4 CQ SA",
          "DA DQ D3 D5 D4",
          "D10 D2 D8 D6 DJ",
          "C2 C7 C10 C5 CJ",
          "S5 S4 S7 H3 S10",
          "H2 H5 H4 H7 H8",
        ],
      },
    },
  ],
  pass: [
    {
      concept: "void",
      asked: { kind: "pass", cards: ["D5", "H5"], seat: 2 },
      // 6638번 판 6턴
      game: {
        hands: [
          "D4 S2 D5 SA SK JK C4 H5 C5 HA",
          "H3 C9 D6 C3 S7 DJ S10 CQ H9 C10",
          "D7 HK D10 DA H2 S8 SJ D2 HJ HQ",
          "C8 SQ S4 S9 D3 S3 CJ C2 DK C6",
          "S6 CK H4 D8 H6 H10 DQ CA H7 S5",
        ],
        kitty: "C7 H8 D9",
        declarer: 0,
        goal: "S13",
        buried: "C4 C5 C7",
        friend: "DA",
        tricks: [
          "HA H3 H2 S3 H4",
          "D3 D8 D9 DJ DA",
          "SJ SQ S5 SK S7",
          "JK>S S10 S8 S4 S6",
          "SA C3 D10 S9 H6",
        ],
      },
    },
    {
      concept: "one",
      asked: { kind: "pass", cards: ["D4", "C6"], seat: 2 },
      // 562번 판 6턴
      game: {
        hands: [
          "SJ SA C2 DA H6 H9 C6 JK HK S6",
          "D9 S2 CQ C4 S7 D2 D3 SQ D6 C5",
          "D8 C9 H8 S9 SK D10 H10 H4 S3 H3",
          "CJ H5 DJ H2 DQ C8 DK D5 S4 H7",
          "CK HQ S5 HA S10 C7 HJ C10 D7 S8",
        ],
        kitty: "C3 D4 CA",
        declarer: 0,
        goal: "S13",
        buried: "H6 H9 HK",
        friend: "SK",
        tricks: [
          "CA C4 C9 C8 C7",
          "JK>S S2 SK S4 S5",
          "SA S7 S3 H2 S8",
          "SJ SQ S9 CJ S10",
          "D2 D8 DJ D7 DA",
        ],
      },
    },
  ],
} satisfies Record<string, readonly OddsProblem[]>;

/* ---------- 물음과 풀이 ---------- */

const nameOf = (seat: number) => SEAT_NAMES[seat] as string;
const total = (ns: readonly number[]) => ns.reduce((a, b) => a + b, 0);
const cardsText = (cards: readonly Card[]) => cards.map(cardLabel).join("·");
const COUNT_WORDS = ["", "한", "두", "세"];

/** 없는 무늬를 알게 된 까닭 */
export function voidReason(
  scene: RecordScene,
  suit: Suit,
  seats?: readonly number[],
): string {
  /** 사람마다 처음 따라 내지 않은 턴 */
  const turns = new Map<number, number>();
  for (const m of missesIn(scene))
    if (
      m.suit === suit &&
      m.seat !== ME &&
      (!seats || seats.includes(m.seat)) &&
      !turns.has(m.seat)
    )
      turns.set(m.seat, m.turn);
  const names = [...turns.keys()].map(nameOf);
  const same = new Set(turns.values()).size === 1;
  const who = same
    ? `${topic(names.join("·"))} ${[...turns.values()][0]}턴에`
    : [...turns].map(([s, t]) => `${topic(nameOf(s))} ${t}턴에`).join(", ");
  const s = SUIT_SYMBOL[suit];
  return `${who} ${suitObj(s)} 따라 내지 않아서 ${suitSubj(s)} 없어요.`;
}

const down = (l: Layout) =>
  l.faceDown > 0 ? `과 주공이 묻은 ${l.faceDown}칸` : "";

function explainSeat(
  l: Layout,
  scene: RecordScene,
  asked: Extract<ShareAsked, { kind: "seat" }>,
): string {
  const suit = suitOf(asked.card) as Suit;
  const card = cardLabel(asked.card);
  const name = nameOf(asked.seat);
  const mine = l.seats.find((p) => p.seat === asked.seat)?.size ?? 0;
  const holders = holdersOf(l, suit);
  const cells = total(holders.map((p) => p.size)) + l.faceDown;
  const end = (all: number) =>
    `${mine} ÷ ${all}, ${copula(about(shareValue(l, asked)))}.`;
  if (holders.length < l.seats.length)
    return `${voidReason(scene, suit)} ${topic(card)} 나머지 ${holders.length}명의 ${cells}칸 가운데 하나에 있고, 그중 ${name}의 칸은 ${mine}칸이에요. ${end(cells)}`;
  const empty = l.voids.find((v) => v.seat === asked.seat);
  if (empty) {
    const s = SUIT_SYMBOL[empty.suit];
    const gone = inSuit(l.unseen, empty.suit).length;
    const fits = l.unseen.length - gone;
    return `못 본 카드 ${l.unseen.length}장 가운데 ${suitTopic(s)} ${gone}장이에요. ${name}의 ${mine}칸에는 ${suitSubj(s)} 들어갈 수 없으니, 나머지 ${l.unseen.length} − ${gone} = ${fits}장 가운데 ${mine}장이 있어요. ${topic(card)} 그 ${fits}장 가운데 하나예요. ${end(fits)}`;
  }
  const hands = l.seats.map((p) => `${nameOf(p.seat)} ${p.size}칸`).join(", ");
  return `못 본 카드가 있을 칸은 ${hands}${down(l)}, 모두 ${cells}칸이에요. ${name}의 칸은 ${mine}칸이니 ${end(cells)}`;
}

function explainKitty(l: Layout, cards: readonly Card[], value: number) {
  const all = l.unseen.length;
  const n = cards.length;
  if (n === 2)
    return `못 본 카드는 53 − ${HAND} = ${all}장이고 바닥은 3칸이에요. 한 장이 바닥에 있을 확률은 3 ÷ ${all}, 약 7%예요. 두 장이니 두 배로 어림하면 약 14%예요. 둘 다 바닥에 있을 확률은 아주 작아서 정확한 값도 ${copula(about(value))}.`;
  const steps = [0, 1, 2].map((i) => `${all - n - i}/${all - i}`).join(" × ");
  return `${suitTopic(SUIT_SYMBOL[suitOf(cards[0] as Card) as Suit])} 13장 가운데 내 손에 ${13 - n}장이 있으니 못 본 것은 ${n}장이에요. 바닥 3장이 모두 다른 카드일 확률은 ${steps}, ${copula(about(1 - value))}. 100%에서 빼면 ${copula(about(value))}. ${n}장에 7%를 곱하면 ${n * 7}%지만, 바닥에 두 장이나 세 장이 함께 있는 경우를 겹쳐 더한 값이에요.`;
}

function explainSplit(
  l: Layout,
  scene: RecordScene,
  asked: Extract<ShareAsked, { kind: "apart" | "together" | "pair" }>,
): string {
  const suit = suitOf(asked.cards[0] as Card) as Suit;
  const people = holdersOf(l, suit);
  const h = people[0]?.size ?? 0;
  const cells = total(people.map((p) => p.size));
  const n = asked.cards.length;
  const known =
    people.length < l.seats.length
      ? `${voidReason(scene, suit)} 그래서 ${people.length}명의 ${cells}칸만 봐요. `
      : `${people.length}명에게 ${h}칸씩, 모두 ${cells}칸이에요. `;
  const end = copula(about(shareValue(l, asked)));
  switch (asked.kind) {
    case "together": {
      const steps = Array.from(
        { length: n - 1 },
        (_, i) => `${h - 1 - i}/${cells - 1 - i}`,
      ).join(" × ");
      return `${known}첫 장은 누구에게 있어도 괜찮아요. 둘째 장과 셋째 장이 그 사람의 남은 칸에 있어야 하니 ${steps}, ${end}.`;
    }
    case "apart": {
      const steps = Array.from(
        { length: n - 1 },
        (_, i) => `${cells - h * (i + 1)}/${cells - 1 - i}`,
      ).join(" × ");
      return n === 2
        ? `${known}첫 장이 한 칸을 차지하면 ${cells - 1}칸이 남고, 그중 다른 사람의 칸은 ${cells - h}칸이에요. ${steps}, ${end}.`
        : `${known}둘째 장은 첫 장이 없는 사람에게, 셋째 장은 나머지 사람에게 있어야 해요. ${steps}, ${end}.`;
    }
    case "pair": {
      const [a, b, c] = asked.cards.map(cardLabel);
      const one = `${h - 1}/${cells - 1} × ${cells - h}/${cells - 2}`;
      return `${known}${a}·${subj(b as string)} 한 사람에게, ${subj(c as string)} 다른 사람에게 있을 확률은 ${one}, ${copula(about(shareValue(l, asked) / 3))}. 따로 떨어지는 카드는 세 장 가운데 어느 것이든 되니 3을 곱해요. ${end}.`;
    }
  }
}

function explainCompare(
  l: Layout,
  scene: RecordScene,
  asked: CompareAsked,
): string {
  const values = compareValues(l, asked);
  const suits = asked.cards.map((c) => suitOf(c) as Suit);
  const known = l.voids.filter((v) => suits.includes(v.suit));
  const reasons = known.map((v) => voidReason(scene, v.suit, [v.seat]));
  if (asked.kind === "ruff") {
    const parts = suits.map(
      (suit, i) =>
        `${suitTopic(SUIT_SYMBOL[suit])} 못 본 카드가 ${inSuit(l.unseen, suit).length}장이고 누군가 간을 칠 수 있을 확률이 ${about(values[i] as number)}`,
    );
    const why = known.length
      ? `${nameOf(known[0]?.seat as number)}에게 남은 기루다가 있으면 그 무늬에 언제든 간을 칠 수 있어요.`
      : "많이 남은 무늬일수록 기루다를 쥔 사람도 그 무늬를 들고 있어서 따라 내야 할 때가 많아요.";
    return [...reasons, `${copula(parts.join(", "))}.`, why].join(" ");
  }
  const friend = nameOf(asked.seat);
  const parts = suits.map((suit, i) => {
    const top = cardLabel(topUnseen(l, suit));
    return `${subj(top)} ${friend}에게 있을 확률은 ${about(values[i] as number)}`;
  });
  const empty = known[0];
  if (empty) {
    const who = nameOf(empty.seat);
    const mine = l.seats.find((p) => p.seat === asked.seat)?.size ?? 0;
    const at = suits.indexOf(empty.suit);
    const top = (i: number) => topic(cardLabel(topUnseen(l, suits[i] as Suit)));
    const to = (i: number) => ro(about(values[i] as number));
    return `${reasons.join(" ")} 없는 무늬를 몰랐다면 두 탑 모두 ${friend}에게 있을 확률이 ${mine} ÷ ${l.unseen.length}, ${copula(about(mine / l.unseen.length))}. ${top(at)} ${who}의 칸을 빼고 세니 ${to(at)} 올라가요. ${who}의 손은 다른 무늬로 차 있으니 ${top(1 - at)} ${to(1 - at)} 내려가요.`;
  }
  const why =
    "못 본 카드에 기루다도 조커도 없고, 남은 무늬가 누구에게 없는지는 아직 몰라요. 탑은 한 장이라, 그 무늬가 몇 장 남았는지는 상관없이 네 사람의 칸 수만 봐요.";
  return [...reasons, `${copula(parts.join(", "))}.`, why].join(" ");
}

function explainOf(
  l: Layout,
  scene: RecordScene | null,
  asked: OddsAsked,
): string {
  if (asked.kind === "kitty")
    return explainKitty(l, asked.cards, shareValue(l, asked));
  if (!scene) throw new Error("두던 판이 없다");
  if (isCompare(asked)) return explainCompare(l, scene, asked);
  if (asked.kind === "seat") return explainSeat(l, scene, asked);
  return explainSplit(l, scene, asked);
}

/** 앞 쪽에서 배운 셈이 필요할 때 볼 곳. 셈하는 법은 말하지 않는다 */
const NEXT_TOLD = "첫 장이 차지한 칸도 보세요. ";

function questionOf(
  l: Layout,
  scene: RecordScene | null,
  problem: OddsProblem,
): string {
  const { asked, tells = [] } = problem;
  const next = tells.includes("next") ? NEXT_TOLD : "";
  switch (asked.kind) {
    case "seat": {
      const empty = tells.includes("void")
        ? l.voids.find((v) => v.seat === asked.seat)
        : undefined;
      const miss =
        empty && scene
          ? missesIn(scene).find(
              (m) => m.seat === empty.seat && m.suit === empty.suit,
            )
          : undefined;
      const known = miss
        ? `${miss.turn}턴에 ${subj(nameOf(asked.seat))} 낸 카드를 보세요. `
        : "";
      return `${known}못 본 ${subj(`**${cardLabel(asked.card)}**`)} **${nameOf(asked.seat)}**에게 있을 확률은 약 몇 %일까요?`;
    }
    case "kitty":
      return problem.concept === "three"
        ? "나눠 받은 패예요. 엎어 둔 바닥 카드에 조커나 ♠A가 **하나라도** 있을 확률은 약 몇 %일까요?"
        : "나눠 받은 패예요. 바닥 카드 3장에 ♥가 **한 장이라도** 있을 확률은 약 몇 %일까요?";
    case "apart":
      return `${next}못 본 ${cardsText(asked.cards)} ${COUNT_WORDS[asked.cards.length]} 장이 **모두 다른 사람**에게 있을 확률은 약 몇 %일까요?`;
    case "together":
      return `못 본 ${cardsText(asked.cards)} ${COUNT_WORDS[asked.cards.length]} 장이 **모두 한 사람**에게 있을 확률은 약 몇 %일까요?`;
    case "pair":
      return `못 본 ${cardsText(asked.cards)} 세 장이 **한 사람에게 두 장, 다른 사람에게 한 장** 있을 확률은 약 몇 %일까요?`;
    case "ruff":
      return tells.includes("ruff")
        ? "사람마다 어떤 무늬가 없는지 보세요. 어느 카드로 시작해야 누군가 간을 칠 수 있을 확률이 **더 낮을까요?**"
        : "어느 카드로 시작해야 누군가 간을 칠 수 있을 확률이 **더 낮을까요?**";
    case "pass":
      return `프렌드 ${nameOf(asked.seat)}에게 선을 넘기려고 해요. 그 무늬의 탑이 ${nameOf(asked.seat)}에게 있을 확률이 **더 높은** 카드는?`;
  }
}

export const ODDS_STEP_DATA = new Map<
  Step,
  OddsProblem & { layout: Layout; scene: RecordScene | null; values: number[] }
>();

function quizStep(problem: OddsProblem): Step {
  const { asked, concept, tells, leave } = problem;
  const hand = problem.hand?.split(" ") as Card[] | undefined;
  const scene = problem.game ? sceneOf(problem.game) : null;
  const layout = scene ? layoutOf(scene) : dealtLayout(hand ?? []);
  const share = isCompare(asked)
    ? null
    : shareOptions(layout, asked, concept, tells, leave);
  const options = isCompare(asked)
    ? compareOptions(asked)
    : shareOptionTexts(share?.values ?? []);
  const step: Step = {
    kind: "quiz",
    question: questionOf(layout, scene, problem),
    ...(scene ? { record: scene.record } : { cards: hand ?? [] }),
    options,
    answer: isCompare(asked)
      ? options.indexOf(compareAnswer(layout, asked))
      : (share?.answer ?? -1),
    ...(share ? { ordered: true } : {}),
    explain: explainOf(layout, scene, asked),
  };
  ODDS_STEP_DATA.set(step, {
    ...problem,
    layout,
    scene,
    values: share?.values ?? [],
  });
  return step;
}

/* ---------- 설명 ---------- */

/** 설명이 쓰는 판 */
export const ODDS_EXAMPLES = {
  /** 14115번 판 8턴. 네 사람이 3장씩 들고 없는 무늬를 아는 사람이 없다 */
  cells: {
    hands: [
      "C2 CQ DK DJ D3 CJ D5 D8 SK SA",
      "C4 C10 D10 H5 S5 C3 HJ D4 S6 D2",
      "DA CA S10 DQ S3 H6 S8 H2 H7 C8",
      "H8 H9 C5 HQ C7 S4 JK HA D9 S9",
      "S7 H3 C6 H4 SQ C9 H10 HK D6 D7",
    ],
    kitty: "S2 CK SJ",
    declarer: 0,
    goal: "D13",
    buried: "C2 S2 CJ",
    friend: "JK",
    tricks: [
      "SJ S5 S3 S4 SQ",
      "S7 SK S6 S8 S9",
      "DK D2 DA JK D6",
      "HA H3 D3 H5 H2",
      "DJ D4 DQ D9 D7",
      "CA C5 C6 CQ C10",
      "H6 H8 H10 D5 HJ",
    ],
  },
  /** 3061번 판 5턴. 서연과 지호에게 ◆가 없다 */
  void: {
    hands: [
      "HQ SQ S3 S5 D10 DK DA JK H4 H8",
      "D4 D8 SA C10 H3 DJ HK S4 CA D9",
      "CJ H10 CK S10 S8 D6 SJ H6 HA H9",
      "HJ H2 C7 C2 S6 H7 C3 C5 C4 D3",
      "D5 CQ C6 D7 H5 C9 S9 SK C8 S7",
    ],
    kitty: "D2 DQ S2",
    declarer: 0,
    goal: "S13",
    buried: "HQ H4 H8",
    friend: "SA",
    tricks: [
      "D2 D4 D6 D3 D7",
      "D5 D10 D8 S8 H2",
      "HA H7 H5 S2 HK",
      "JK>S SA S10 S6 S7",
    ],
  },
  /** 35422번 판 6턴. 못 본 기루다가 한 장, 못 본 ♠는 8장, ◆는 3장 */
  ruff: {
    hands: [
      "JK S7 D8 CQ C8 S9 C9 S8 CK SK",
      "C6 S3 HK D5 C7 DJ C10 D7 S2 S5",
      "H4 H9 DA S4 H2 H3 D2 HQ C2 CA",
      "D6 D3 CJ H6 D9 H7 SA S6 HA C3",
      "C4 HJ D10 SQ SJ H8 H5 S10 DK C5",
    ],
    kitty: "DQ H10 D4",
    declarer: 0,
    goal: "C13",
    buried: "D4 H10 S7",
    friend: "SA",
    tricks: [
      "D8 DJ DA SA D10",
      "HA H5 S8 HK H2",
      "CJ C4 C8 C6 CA",
      "D2 D3 DK JK D5",
      "CK C7 C2 C3 C5",
    ],
  },
} satisfies Record<string, RecordGame>;

/** 바닥 카드 설명의 손 */
export const KITTY_EXAMPLE_HAND = "D9 D4 DQ SA S10 DA H3 CQ HJ D3";

/** 표준 규칙에서 한 사람이 딜미스를 부를 수 있는 패를 받을 비율과, 한 판에 한 명이라도 있을 비율(docs/08 6.1절, 엔진 20만 판) */
export const DEAL_MISS = { one: 0.013, any: 0.063 };

export const DEAL_MISS_QUESTION =
  "다섯 사람 가운데 **누구라도** 딜미스를 부를 수 있는 판은 약 몇 판에 한 번일까요?";
/** 딜미스 보기마다 그 값을 낸 셈 */
export const DEAL_MISS_CHOICES: readonly { rounds: number; from: string }[] = [
  { rounds: 5, from: "사람 수만 센다" },
  { rounds: 16, from: "정답" },
  { rounds: 77, from: "한 사람의 비율로 답한다" },
  { rounds: 385, from: "판 수에 사람 수를 곱한다" },
];

function dealMissStep(): Step {
  return {
    kind: "quiz",
    question: DEAL_MISS_QUESTION,
    options: DEAL_MISS_CHOICES.map((c) => `${c.rounds}판`),
    ordered: true,
    answer: DEAL_MISS_CHOICES.findIndex((c) => c.from === "정답"),
    explain:
      "한 사람이 약 1.3%이고 다섯 사람이니 1.3 × 5 = 6.5%로 어림해요. 20만 판에서 센 값은 6.3%예요. 100 ÷ 6.3은 약 16이라 16판에 한 번쯤이에요.",
  };
}

export const COMBO_QUESTION =
  "내가 주공이고 네 사람이 2장씩 들고 있어서, 못 본 카드는 8장이에요. 민준이 든 2장의 조합은 **모두 몇 가지**일까요?";
/** 조합 문제의 보기마다 그 값을 낸 셈 */
export const COMBO_CHOICES: readonly { ways: number; from: string }[] = [
  { ways: 7, from: "한 장을 정해 두고 나머지 한 장만 센다" },
  { ways: 16, from: "카드 장수에 칸 수를 곱한다" },
  { ways: 28, from: "정답" },
  { ways: 56, from: "뽑은 차례가 다르면 따로 센다" },
];

function comboStep(): Step {
  return {
    kind: "quiz",
    question: COMBO_QUESTION,
    options: COMBO_CHOICES.map((c) => `${c.ways}가지`),
    ordered: true,
    answer: COMBO_CHOICES.findIndex((c) => c.from === "정답"),
    explain:
      "한 장씩 뽑으면 8 × 7 = 56가지예요. 두 장은 뽑은 차례만 바꾼 것이 2가지씩 있으니 56 ÷ 2 = 28가지예요. 7 + 6 + 5 + 4 + 3 + 2 + 1로 짝을 하나씩 세어도 같아요.",
  };
}

function buildSteps(): Step[] {
  const cells = sceneOf(ODDS_EXAMPLES.cells);
  const empty = sceneOf(ODDS_EXAMPLES.void);
  const ruff = sceneOf(ODDS_EXAMPLES.ruff);
  const ruffLayout = layoutOf(ruff);
  const [spade, diamond] = compareValues(ruffLayout, {
    kind: "ruff",
    cards: ["SK", "DQ"],
  }) as [number, number];
  const emptyLayout = layoutOf(empty);
  const heart: ShareAsked = { kind: "seat", card: "H10", seat: 2 };
  return [
    {
      kind: "explain",
      title: "못 본 카드가 있을 칸",
      body: [
        "못 본 카드를 세면 무엇이 남았는지는 알지만 누가 들었는지는 몰라요. 그래도 얼마나 그럴 법한지는 셈할 수 있어요. 그럴 법한 정도를 0%에서 100%까지의 수로 나타낸 것이 **확률**이에요.",
        "이 판은 8턴을 시작하기 전이고 내가 주공이에요. 네 사람이 3장씩 들고 있으니, 못 본 카드 12장이 들어갈 곳도 12칸이에요. 아는 것이 이것뿐이면 ♥K는 이 12칸 가운데 어디에나 똑같이 있을 수 있어요. 민준의 칸은 3칸이니 ♥K가 민준에게 있을 확률은 3 ÷ 12, 25%예요.",
        "그래서 **그 사람이 든 장수 ÷ 못 본 카드 장수**예요. 턴 중간에 이미 카드를 낸 사람은 한 장 적게 들고 있어요.",
        "이 단원에서는 규칙으로 확실한 것만 셈에 넣어요. 누가 어떤 카드를 내거나 묻기로 골랐는지에서 짐작한 것은 넣지 않아요. 짐작까지 하면 실제 판에서는 확률이 조금 달라져요.",
      ],
      record: cells.record,
    },
    ...ODDS_PROBLEMS.size.map(quizStep),
    {
      kind: "explain",
      title: "주공이 아닐 때의 칸",
      body: [
        "주공은 자기가 묻은 3장을 알아요. 주공이 아니면 그 3장도 못 본 카드예요.",
        "그래서 **네 사람의 손에 묻은 3칸을 더해** 세요. 네 사람이 5장씩 들고 있으면 20 + 3 = 23칸이에요. 어떤 카드가 그 가운데 한 사람에게 있을 확률은 5 ÷ 23, 약 22%예요.",
        "찾는 카드가 이미 묻혔을 수도 있으니, 묻은 카드를 아는 주공이 셈할 때보다 낮아요.",
      ],
    },
    ...ODDS_PROBLEMS.buried.map(quizStep),
    {
      kind: "explain",
      title: "경우를 세는 법",
      body: [
        "바닥 카드의 확률은 있을 수 있는 경우를 모두 세어 셈해요. 작은 수부터 해 볼게요. 못 본 카드가 가·나·다·라·마 5장이고 그 가운데 3장이 바닥이면, 바닥은 가나다·가나라·가나마·가다라·가다마·가라마·나다라·나다마·나라마·다라마 10가지예요.",
        "늘어놓지 않고 곱셈으로도 셀 수 있어요. 한 장씩 뽑으면 첫 장은 5가지, 둘째 장은 남은 4가지, 셋째 장은 남은 3가지라 5 × 4 × 3 = 60가지예요.",
        "그런데 가나다와 나다가는 뽑은 차례만 다르고 같은 바닥이에요. 세 장을 뽑는 차례는 3 × 2 × 1 = 6가지라 같은 바닥을 여섯 번씩 센 거예요. **그래서 60 ÷ 6 = 10가지**예요. 나누는 수는 몇 장을 고르느냐에 따라 달라져요.",
        "이렇게 차례를 가리지 않고 몇 장을 고르는 가짓수를 **조합**이라고 해요.",
      ],
    },
    comboStep(),
    {
      kind: "explain",
      title: "바닥 3장에 있을 확률",
      body: [
        "앞의 바닥 10가지 가운데 가가 든 것은 가나다·가나라·가나마·가다라·가다마·가라마 6가지예요. 6 ÷ 10, 60%이고 바닥 3칸 ÷ 못 본 카드 5장과 같아요.",
        "진짜 판도 같아요. 내 패 10장을 빼면 못 본 카드는 53 − 10 = 43장이에요. 바닥 3장의 조합은 43 × 42 × 41 ÷ 6 = 12,341가지예요. 조커가 든 것은 나머지 2장을 고르는 42 × 41 ÷ 2 = 861가지예요. 나누면 **3 ÷ 43과 같은 약 7%**예요.",
        "찾는 카드가 두세 장이면 **장수 × 7%**로 어림해요. 세 장이면 21%인데, 하나라도 있을 정확한 확률은 약 20%예요.",
        "바닥을 믿고 공약을 더 크게 걸지 정할 때 써요. 조커 한 장이 바닥에 있기를 믿고 크게 걸면 열네 번에 한 번쯤만 맞아요.",
      ],
      cards: KITTY_EXAMPLE_HAND.split(" ") as Card[],
    },
    ...ODDS_PROBLEMS.three.map(quizStep),
    {
      kind: "explain",
      title: "여러 장 가운데 하나라도 있을 확률",
      body: [
        "찾는 카드가 많으면 장수 × 7%는 크게 틀려요. 열 장이면 70%인데 정확히는 약 56%예요. 바닥에 두 장이나 세 장이 함께 있는 경우를 겹쳐 세기 때문이에요.",
        "그럴 때는 **하나도 없을 확률을 100%에서 빼요.** 열 장을 찾으면 못 본 43장 가운데 다른 카드는 33장이에요. 바닥 첫 장이 다른 카드일 확률은 33 ÷ 43이에요. 앞으로는 이것을 33/43으로도 써요.",
        "첫 장으로 다른 카드가 한 장 빠졌으니, 둘째 장은 남은 42장 가운데 다른 카드 32장에서 나와야 해요. 셋째 장은 41장 가운데 31장이에요.",
        "하나도 없으려면 세 장이 모두 다른 카드여야 해요. 첫 장이 맞은 경우 가운데서 둘째 장까지 맞는 것은 32/42뿐이니, **이어서 일어나야 하는 일은 곱해요.** 33/43 × 32/42 × 31/41은 약 44%이고, 100%에서 빼면 약 56%예요.",
      ],
    },
    ...ODDS_PROBLEMS.any.map(quizStep),
    {
      kind: "explain",
      title: "두 장이 몰릴까, 갈릴까",
      body: [
        "내가 기루다로 턴을 시작할 때, 못 본 기루다가 모두 다른 사람에게 있으면 한 번에 다 나와요. 누가 마이티나 조커를 대신 내지 않는 한 그래요. 한 사람에게 몰려 있으면 여러 번 시작해야 해요.",
        "내가 주공이고 네 사람이 5장씩 들고 있으면 모두 20칸이에요. 두 장을 차례로 넣어 봐요. 첫 장이 한 칸을 차지하면 누구에게 있든 남은 칸은 19칸이고, 그 사람의 칸은 4칸이 남아요. **한 사람에게 몰릴 확률은 4/19, 약 21%**예요. 넷 가운데 하나인 25%보다 조금 낮아요.",
        "손에 든 장수가 줄수록 몰리기 어려워요. 두 장이 몰릴 확률은 10장씩 들었을 때 9/39로 약 23%이고, 3장씩이면 2/11로 약 18%예요.",
      ],
    },
    ...ODDS_PROBLEMS.two.map(quizStep),
    {
      kind: "explain",
      title: "세 장이 몰릴까, 갈릴까",
      body: [
        "세 장도 한 장씩 넣어 봐요. 네 사람이 5장씩 든 20칸에서 세 장이 모두 다른 사람에게 있을 확률이에요.",
        "첫 장은 어디에 있어도 괜찮아요. 둘째 장은 남은 19칸 가운데 다른 세 사람의 15칸에 있어야 해요. 셋째 장은 남은 18칸 가운데 나머지 두 사람의 10칸에 있어야 해요.",
        "둘째 장이 맞은 경우 가운데서 셋째 장까지 맞아야 하니 **차례로 곱해요.** 15/19 × 10/18, 약 44%예요.",
        "모두 한 사람에게 몰릴 확률도 같은 차례로 셈해요. 둘째 장과 셋째 장이 있어야 할 칸만 첫 장과 같은 사람의 칸으로 바뀌어요.",
      ],
    },
    ...ODDS_PROBLEMS.gather.map(quizStep),
    ...ODDS_PROBLEMS.apart.map(quizStep),
    {
      kind: "explain",
      title: "두 장과 한 장으로 갈릴 때",
      body: [
        "♠2·♠3·♠4가 한 사람에게 두 장, 다른 사람에게 한 장 있는 모양이에요. 이번에도 네 사람이 5장씩 든 20칸이에요.",
        "먼저 ♠2와 ♠3이 한 사람에게 있고 ♠4만 따로 있는 경우를 셈해요. ♠3은 남은 19칸 가운데 ♠2와 같은 사람의 4칸에, ♠4는 남은 18칸 가운데 다른 사람의 15칸에 있어야 하니 4/19 × 15/18이에요.",
        "그런데 **따로 떨어지는 카드는 셋 가운데 어느 것이든** 돼요. 세 경우의 확률이 모두 같으니 3을 곱해서 4/19 × 15/18 × 3이에요.",
      ],
    },
    ...ODDS_PROBLEMS.pair.map(quizStep),
    {
      kind: "explain",
      title: "없는 무늬를 알 때",
      body: [
        "누구에게 어떤 무늬가 없는지 알면 확률이 바뀌어요. **그 무늬 카드를 찾을 때는 없는 사람의 칸을 빼요.**",
        `이 판은 5턴을 시작하기 전이에요. 네 사람이 6장씩, 모두 24칸이에요. ${voidReason(empty, "D")} ◆J는 민준과 하린의 12칸 가운데 하나에 있으니, 민준에게 있을 확률은 6 ÷ 12, 50%예요.`,
        "몇 장이 몰리거나 갈릴 확률도 그 무늬가 있을 수 있는 사람만 놓고 앞에서처럼 셈해요.",
        "이 셈은 나머지 사람의 손에 대해 더 아는 것이 없을 때 맞아요. 못 본 카드가 남은 다른 무늬가 그중 누구에게 없는지 보이거나, 조커가 있는지 없는지 드러나면 칸 수대로 나뉘지 않을 수 있어요. 못 본 카드가 한 장도 없는 무늬는 나머지 사람 모두에게 없으니 셈이 바뀌지 않아요.",
      ],
      record: empty.record,
    },
    ...ODDS_PROBLEMS.void.map(quizStep),
    ...ODDS_PROBLEMS.voidSplit.map(quizStep),
    {
      kind: "explain",
      title: "손이 다른 무늬로 찬 사람",
      body: [
        "앞에서 본 판이에요. ◆가 없는 서연의 손은 **다른 무늬로 차 있어요.** 그래서 다른 무늬 카드가 서연에게 있을 확률은 올라가요.",
        `못 본 카드 24장에서 ◆ 2장을 빼면 22장이고, 서연의 6칸은 이 22장 가운데서 채워져요. ♥10이 서연에게 있을 확률은 6 ÷ 24가 아니라 6 ÷ 22, ${copula(about(shareValue(emptyLayout, heart)))}.`,
        `◆가 없는 지호도 똑같이 올라가요. 두 사람에게 있을 확률이 올라간 만큼, ◆가 있을 수 있는 민준과 하린에게 ♥10이 있을 확률은 내려가요. 6 ÷ 24, 25%가 아니라 ${copula(about(shareValue(emptyLayout, { ...heart, seat: 1 })))}.`,
        "없는 무늬가 많이 남아 있을수록 더 크게 바뀌어요.",
      ],
      record: empty.record,
    },
    ...ODDS_PROBLEMS.filled.map(quizStep),
    {
      kind: "explain",
      title: "간을 맞지 않을 카드 고르기",
      body: [
        "내가 시작한 턴에 아무도 간을 치지 못하게 하려면, 기루다를 쥔 사람에게 그 무늬가 있어야 해요. 없는 무늬를 아직 모르면 **못 본 카드가 많은 무늬가 더 안전해요.**",
        `이 판의 기루다는 ♣이고 못 본 기루다는 한 장뿐이에요. 못 본 ♠는 8장, ◆는 3장이에요. 셈이 길어 값만 적으면, 누군가 간을 칠 수 있을 확률은 ♠가 ${about(spade)}, ◆가 ${copula(about(diamond))}.`,
        "없는 사람을 알면 먼저 그것부터 봐요. 그 사람에게 기루다가 남았을 수 있으면, 많이 남은 무늬라도 위험해요.",
      ],
      record: ruff.record,
    },
    ...ODDS_PROBLEMS.ruff.map(quizStep),
    {
      kind: "explain",
      title: "프렌드에게 선 넘기기",
      body: [
        "턴을 이긴 사람이 다음 선이에요. 내가 낮은 카드로 시작하고 프렌드가 이기면 프렌드가 다음 선이 돼요. 이것을 **선 넘기기**라고 해요.",
        "그러려면 내가 시작한 무늬의 탑이 프렌드에게 있어야 해요. 못 본 카드에 기루다도 조커도 마이티도 없으면, 그 탑이 확실히 이겨요.",
        "그래서 무늬마다 탑이 프렌드에게 있을 확률을 견줘요. 남은 무늬가 누구에게 없는지 아직 모르면, **탑은 한 장이라 그 무늬가 몇 장 남았는지와 상관없이** 프렌드의 칸이 몇 칸인지만 세면 돼요.",
        "프렌드가 아닌 사람에게 없는 무늬를 알면, 그 무늬의 탑은 프렌드에게 있을 확률이 **올라가고** 다른 무늬의 탑은 **내려가요.**",
      ],
    },
    ...ODDS_PROBLEMS.pass.map(quizStep),
    {
      kind: "explain",
      title: "딜미스는 얼마나 자주 나올까",
      body: [
        "표준 규칙의 딜미스는 받은 10장에 점수 카드가 없거나 10 한 장뿐일 때 부를 수 있어요.",
        "컴퓨터로 20만 판을 나눠 세어 보니, 한 사람이 이런 패를 받을 확률은 **약 1.3%**였어요.",
        "어쩌다 한 번인 일도 여러 사람을 함께 보면 잦아져요. 확률이 작을 때는 겹치는 경우가 아주 드물어서, 바닥 카드를 어림할 때처럼 사람 수를 곱해도 거의 맞아요.",
      ],
    },
    dealMissStep(),
  ];
}

export const ODDS_LESSON_ID = "odds";

export const oddsLesson = (): Lesson =>
  lazyLesson<Lesson>(
    {
      id: ODDS_LESSON_ID,
      title: "바닥 카드와 남은 카드의 확률",
      summary: "못 본 카드가 어디에 있을지 셈하기",
    },
    buildSteps,
  );
