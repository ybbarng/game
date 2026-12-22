/*
 * 마이티 중급 2 「없는 무늬 알아내기」 단원(docs/60-curriculum-mighty.md 중급 2). 장면은 컴퓨터끼리 둔 판에서 내 차례를 골라
 * 나눠 준 패와 낸 카드만 적었고, 엔진이 다시 두어 만든다(mighty-record.ts). 정답·보기는 void-quiz.ts의 셈이고, 풀이는 화면에
 * 보이는 기록만으로 정답과 틀린 보기의 까닭을 말한다.
 */
import { isJoker, type Suit, suitOf } from "@game/mighty-engine";

import { cardLabel, SUIT_SYMBOL } from "@/game/terms";
import { copula, josaOf, obj, subj, topic } from "@/lib/josa";

import { lazyLesson } from "./lazy-lesson";
import type { Lesson, Step } from "./lessons";
import {
  type RecordGame,
  type RecordScene,
  SEAT_NAMES,
  sceneOf,
} from "./mighty-record";
import type { RecordedPlay } from "./trick-record";
import {
  jokerDenials,
  mightyIn,
  missesIn,
  OTHERS,
  type VoidAsked,
  type VoidConcept,
  voidOption,
  voidOptions,
  voidValue,
} from "./void-quiz";

/* ---------- 풀이 ---------- */

const nameOf = (seat: number) => SEAT_NAMES[seat] as string;
const names = (seats: readonly number[]) => seats.map(nameOf).join("·");
const symbol = (suit: Suit) => SUIT_SYMBOL[suit];
/** 무늬 그림 뒤 조사. 스페이드·다이아몬드·하트·클로버 모두 받침이 없어 하트로 고른다 */
const suitSubj = (symbols: string) => symbols + josaOf("하트", subj);
const suitObj = (symbols: string) => symbols + josaOf("하트", obj);

/** 같은 턴의 기록끼리 묶는다 */
function byTurn<T extends { turn: number }>(items: readonly T[]): T[][] {
  const turns = [...new Set(items.map((m) => m.turn))];
  return turns.map((turn) => items.filter((m) => m.turn === turn));
}

const played = (plays: readonly RecordedPlay[]) =>
  plays.map((p) => `${topic(nameOf(p.seat))} ${obj(cardLabel(p.card))}`);

/** 따라 내지 않은 기록: 「2턴의 선 무늬는 ♥인데 하린은 ♠7을 냈어요.」 */
function missLines(
  { record }: RecordScene,
  misses: ReturnType<typeof missesIn>,
): string[] {
  return byTurn(misses).map((group) => {
    const [first] = group;
    if (!first) return "";
    const lead = record.tricks[first.turn - 1]?.plays[0]?.card;
    const suit = symbol(first.suit);
    const what =
      lead && isJoker(lead)
        ? `${first.turn}턴은 조커로 시작했고 부른 무늬가 ${suit}`
        : `${first.turn}턴의 선 무늬는 ${suit}`;
    return `${what}인데 ${played(group).join(", ")} 냈어요.`;
  });
}

/** 그 사람에게 그 무늬가 없다고 말할 수 없는 까닭 */
function unsureLine(scene: RecordScene, seat: number, suit: Suit): string {
  const { tricks } = scene.record;
  const plays = tricks.flatMap((t, i) =>
    t.plays
      .filter((p) => p.seat === seat)
      .map((p) => ({
        ...p,
        turn: i + 1,
        lead: t.leadSuit,
        first: p === t.plays[0],
      })),
  );
  const who = nameOf(seat);
  const s = symbol(suit);
  const free = plays.find(
    (p) =>
      !p.first &&
      p.lead === suit &&
      suitOf(p.card) !== suit &&
      (isJoker(p.card) || p.card === mightyIn(scene)),
  );
  if (free) {
    const mighty = isJoker(free.card) ? "" : " 마이티라";
    return `${subj(who)} ${free.turn}턴에 낸 ${topic(cardLabel(free.card))}${mighty} ${suitSubj(s)} 있어도 낼 수 있어서, ${suitSubj(s)} 없는지 알 수 없어요.`;
  }
  const own = plays.find((p) => suitOf(p.card) === suit);
  if (!own)
    return `${topic(who)} 아직 ${suitObj(s)} 낸 적이 없을 뿐, 따라 내지 않은 적도 없어서 알 수 없어요.`;
  if (own.lead !== suit)
    return `${subj(who)} ${own.turn}턴에 낸 ${topic(cardLabel(own.card))} ${suitObj(s)} 가지고 있었다는 뜻이에요. ${suitSubj(s)} 더 있는지는 알 수 없어요.`;
  return `${topic(who)} ${own.turn}턴에 ${suitObj(s)} 냈고, 더 있는지는 알 수 없어요.`;
}

/** 정답이 아닌 보기의 글(정답이 맨 앞) */
const wrongText = (scene: RecordScene, asked: VoidAsked) =>
  voidOptions(scene, asked).slice(1).join("·");

/** 틀린 보기에만 든 사람들(「네 사람 모두」는 따로 들지 않는다) */
function wrongSeats(scene: RecordScene, asked: VoidAsked): number[] {
  const right = voidValue(scene, asked) as readonly number[];
  const text = wrongText(scene, asked);
  return OTHERS.filter((s) => !right.includes(s) && text.includes(nameOf(s)));
}

function explainSuit(scene: RecordScene, suit: Suit): string {
  const misses = missesIn(scene).filter((m) => m.suit === suit);
  const seats = voidValue(scene, { kind: "suit", suit }) as number[];
  const s = symbol(suit);
  const shown = misses.filter((m) => seats.includes(m.seat));
  return [
    ...missLines(scene, shown),
    seats.length > 0
      ? `${suitSubj(s)} 있으면 따라 내야 하니 ${names(seats)}에게는 ${suitSubj(s)} 없어요.`
      : "",
    ...wrongSeats(scene, { kind: "suit", suit }).map((seat) =>
      unsureLine(scene, seat, suit),
    ),
  ]
    .filter(Boolean)
    .join(" ");
}

/** 그 사람에게 없는 것이 확실한 무늬와 까닭(없으면 빈 글) */
function sureOf(scene: RecordScene, seat: number): string {
  const misses = missesIn(scene).filter((m) => m.seat === seat);
  const suits = voidValue(scene, { kind: "seat", seat }) as Suit[];
  if (suits.length === 0) return "";
  const list = suitSubj(suits.map(symbol).join("·"));
  return [
    ...missLines(scene, misses),
    `${list} 있으면 따라 내야 하니 ${nameOf(seat)}에게는 ${list} 없어요.`,
  ].join(" ");
}

function explainSeat(scene: RecordScene, seat: number): string {
  const asked: VoidAsked = { kind: "seat", seat };
  const suits = voidValue(scene, asked) as Suit[];
  const text = wrongText(scene, asked);
  const wrong = (["S", "D", "H", "C"] as const).filter(
    (s) => !suits.includes(s) && text.includes(symbol(s)),
  );
  return [
    sureOf(scene, seat),
    ...wrong.map((suit) => unsureLine(scene, seat, suit)),
  ]
    .filter(Boolean)
    .join(" ");
}

function explainJoker(scene: RecordScene): string {
  const { tricks } = scene.record;
  const denials = jokerDenials(scene);
  const lines = byTurn(denials).map((group) => {
    const [first] = group;
    if (!first) return "";
    const plays = tricks[first.turn - 1]?.plays ?? [];
    const seats = group.map((d) => d.seat);
    const waiting = OTHERS.filter((s) => !plays.some((p) => p.seat === s));
    const mighty = group.find((d) => d.card === mightyIn(scene));
    const leader = plays[0]?.seat ?? 0;
    return [
      first.why === "called"
        ? `${first.turn}턴에 ${subj(nameOf(leader))} 조커콜을 외쳤어요. 조커가 있으면 반드시 내야 하는데 ${played(group).join(", ")} 냈으니 ${names(seats)}에게는 조커가 없어요.`
        : `마지막인 10턴에는 조커를 낼 수 없어서, 조커가 있으면 그 바로 앞인 ${first.turn}턴에 반드시 내야 해요. ${played(group).join(", ")} 냈으니 ${names(seats)}에게는 조커가 없어요.`,
      mighty
        ? `${subj(nameOf(mighty.seat))} 낸 ${topic(cardLabel(mighty.card))} 마이티지만, 조커콜을 당하면 조커 대신 마이티를 낼 수도 없어요.`
        : "",
      first.why === "called"
        ? `조커콜을 외친 ${topic(nameOf(leader))} 조커를 내지 않아도 되니 알 수 없어요.`
        : "",
      waiting.length > 0
        ? `${topic(names(waiting))} 아직 내지 않아서 알 수 없어요.`
        : "",
    ]
      .filter(Boolean)
      .join(" ");
  });
  if (lines.length > 0) return lines.join(" ");
  const quiet = tricks.findIndex((t) =>
    ["C3", "S3"].includes(t.plays[0]?.card ?? ""),
  );
  const lead = tricks[quiet]?.plays[0];
  const others = OTHERS.filter((s) => s !== lead?.seat);
  return [
    lead
      ? `${quiet + 1}턴의 ${topic(cardLabel(lead.card))} 조커콜 카드지만 「조커콜」을 외치지 않고 냈어요. 외치지 않았으면 조커가 있어도 내지 않아도 되니, ${names(others)}에게 조커가 있을 수도 있어요.`
      : "",
    "다른 턴에서도 조커는 아껴 둘 수 있으니, 내지 않은 것으로는 누구에게 없는지 알 수 없어요.",
  ]
    .filter(Boolean)
    .join(" ");
}

function explainMighty(scene: RecordScene): string {
  const mighty = mightyIn(scene);
  const suit = suitOf(mighty) as Suit;
  const s = symbol(suit);
  const seats = voidValue(scene, { kind: "mighty" }) as number[];
  const all = missesIn(scene);
  const others = wrongSeats(scene, { kind: "mighty" }).flatMap((seat) => {
    const miss = all.find((m) => m.seat === seat);
    return miss ? [miss] : [];
  });
  return [
    `이 판의 마이티는 ${copula(cardLabel(mighty))}.`,
    ...missLines(
      scene,
      all.filter((m) => m.suit === suit && seats.includes(m.seat)),
    ),
    seats.length > 0
      ? `마이티도 ${s} 카드라 있으면 따라 내야 했어요. 그래서 ${names(seats)}에게는 마이티가 없어요. 나머지 사람은 마이티를 아껴 두었을 수 있어서 알 수 없어요.`
      : `마이티는 아껴 둘 수 있어서, 내지 않은 것으로는 알 수 없어요. ${suitObj(s)} 따라 내지 않은 사람이 있으면 알 수 있는데, 아직 없어요.`,
    ...others.map(
      (m) =>
        `${subj(nameOf(m.seat))} ${m.turn}턴에 따라 내지 않은 무늬는 ${symbol(m.suit)}라서 마이티와 상관없어요.`,
    ),
  ].join(" ");
}

export function explainVoid(scene: RecordScene, asked: VoidAsked): string {
  switch (asked.kind) {
    case "suit":
      return explainSuit(scene, asked.suit);
    case "seat":
      return explainSeat(scene, asked.seat);
    case "joker":
      return explainJoker(scene);
    case "mighty":
      return explainMighty(scene);
  }
}

function questionOf({ view }: RecordScene, asked: VoidAsked): string {
  switch (asked.kind) {
    case "suit": {
      const s = symbol(asked.suit);
      const what = asked.suit === view.goal?.kiruda ? `기루다 ${s}` : s;
      return `다른 네 사람 가운데 **${suitSubj(what)} 없는 것이 확실한 사람**은 누구일까요?`;
    }
    case "seat":
      return `${nameOf(asked.seat)}에게 **없는 것이 확실한 무늬**는 무엇일까요?`;
    case "joker":
      return "다른 네 사람 가운데 **조커가 없는 것이 확실한 사람**은 누구일까요?";
    case "mighty":
      return "다른 네 사람 가운데 **마이티가 없는 것이 확실한 사람**은 누구일까요?";
  }
}

/* ---------- 문제 ---------- */

export interface VoidProblem {
  concept: VoidConcept;
  asked: VoidAsked;
  game: RecordGame;
}

const G38: RecordGame = {
  hands: [
    "HA D5 DJ H9 H6 D2 D6 S8 D4 C10",
    "C7 D9 S7 S6 CA H8 SA SJ DQ CK",
    "S5 S9 H3 DK S10 H5 H10 H2 S4 SQ",
    "C2 C6 D7 HK JK HJ DA S2 HQ C5",
    "C3 D3 CQ C9 H7 D10 H4 D8 C8 C4",
  ],
  kitty: "S3 CJ SK",
  declarer: 1,
  goal: "C13",
  buried: "D9 DQ H8",
  friend: "JK",
  tricks: ["S3 S4 S2 C3 S8", "D3 D4 C7 DK DA", "CA H2 C2 C4"],
};

export const VOID_PROBLEMS: Record<
  "follow" | "kiruda" | "free" | "named" | "joker" | "mighty",
  readonly VoidProblem[]
> = {
  follow: [
    {
      concept: "follow",
      asked: { kind: "suit", suit: "H" },
      game: {
        hands: [
          "H3 DA SQ S3 D8 S9 CA S5 C8 S8",
          "HA C9 S4 DK S10 D7 SJ SK JK SA",
          "H2 H10 HJ DJ D9 H8 C6 D2 CK D3",
          "S2 HK H9 HQ H5 D4 H6 S6 DQ CJ",
          "C3 C7 C2 C4 D5 C10 D10 S7 D6 CQ",
        ],
        kitty: "H4 C5 H7",
        declarer: 1,
        goal: "S14",
        buried: "C5 D7 C9",
        friend: "DA",
        tricks: ["HA H2 H5 S7 DA", "CA H4 C6 CJ C2"],
      },
    },
    {
      concept: "follow",
      asked: { kind: "seat", seat: 2 },
      game: {
        hands: [
          "H9 D2 C7 C3 HA DJ C9 H3 DA SQ",
          "S2 H4 D9 D7 S8 S9 S6 D10 HQ C5",
          "H2 JK S7 S4 S3 HK D4 H5 H6 CA",
          "CQ D8 D5 CJ SA C2 H8 HJ C8 S5",
          "C10 C6 SJ CK D6 H10 D3 DK C4 DQ",
        ],
        kitty: "SK H7 S10",
        declarer: 2,
        goal: "H13",
        buried: "D4 S3 S4",
        friend: "SA",
        tricks: [
          "CA C2 C4 C3 C5",
          "JK>H H8 H10 H3 H4",
          "HK HJ D3 HA HQ",
          "DA D7 H2 D5 D6",
          "H7 S5 C6",
        ],
      },
    },
  ],
  kiruda: [
    {
      concept: "follow",
      asked: { kind: "suit", suit: "S" },
      game: {
        hands: [
          "C8 D9 HJ C2 SQ S10 CK S5 HQ S3",
          "JK C3 D7 DK HK C6 D3 CJ HA DQ",
          "D10 C10 C5 D6 S2 DJ D8 D2 C7 H4",
          "SJ C4 H5 CA H2 SK H10 H3 D4 CQ",
          "S9 D5 H6 S8 H8 S6 SA S4 S7 DA",
        ],
        kitty: "C9 H7 H9",
        declarer: 4,
        goal: "S14",
        buried: "D5 C9 H6",
        friend: "JK",
        tricks: ["H7 HJ HK H4 H2", "HA S2 H10 DA HQ", "SA S3 C3 D2 SJ", "S9"],
      },
    },
    { concept: "follow", asked: { kind: "suit", suit: "C" }, game: G38 },
  ],
  free: [
    {
      concept: "free",
      asked: { kind: "seat", seat: 1 },
      game: {
        hands: [
          "HA H6 H9 C6 C10 CQ SQ D7 CK D4",
          "D5 DQ S10 DK C2 SA S9 DA SK D8",
          "D3 CA D6 D2 S5 C8 H7 H3 C9 C4",
          "H2 HJ CJ H10 HK HQ JK H4 C3 S6",
          "C5 S7 DJ S3 S2 H5 D9 C7 S8 SJ",
        ],
        kitty: "H8 D10 S4",
        declarer: 1,
        goal: "D15",
        buried: "C2 H8 S4",
        friend: "JK",
        tricks: ["S9 S5 S6 SJ SQ", "HA SA H3 H10 H5", "DA D2 H2 D9"],
      },
    },
    {
      concept: "free",
      asked: { kind: "suit", suit: "C" },
      game: {
        hands: [
          "D6 S7 H3 C4 CJ C3 CQ S10 S8 C5",
          "CK SA D2 C6 C9 C10 DJ S3 C8 S4",
          "D3 D10 S5 H8 H5 D9 D4 H7 SJ H9",
          "S6 C2 JK C7 D7 DQ D5 HJ H6 S2",
          "DA H10 H2 SQ D8 H4 S9 HA HK HQ",
        ],
        kitty: "CA SK DK",
        declarer: 4,
        goal: "H13",
        buried: "D8 S9 SQ",
        friend: "SA",
        tricks: ["DA D6 D2 D3 D5", "CA C3 C6 H5 JK", "C2 H2"],
      },
    },
    {
      concept: "free",
      asked: { kind: "seat", seat: 2 },
      game: {
        hands: [
          "HQ H4 C9 CK S10 S5 D8 C8 D6 CJ",
          "C3 H9 CQ C5 C2 SA H6 C7 SJ S4",
          "SK D10 H3 C6 JK DA H8 D2 C10 D3",
          "H7 CA S2 H2 S8 H5 DJ HJ DQ D5",
          "S6 SQ D7 DK S9 S3 S7 H10 HA C4",
        ],
        kitty: "HK D9 D4",
        declarer: 1,
        goal: "C13",
        buried: "D4 S4 D9",
        friend: "JK",
        tricks: ["H6 H3 H7 H10 HQ", "S5 SJ JK S2 S3", "DA D5 D7"],
      },
    },
  ],
  named: [
    {
      concept: "named",
      asked: { kind: "seat", seat: 1 },
      game: {
        hands: [
          "C4 C3 C2 H6 DJ S3 D10 H2 C10 HJ",
          "D3 S4 HA S5 S6 H5 SJ D6 S7 S9",
          "D5 H8 SK D9 DA H9 D8 SQ H10 C8",
          "DK H3 S2 S10 S8 H4 H7 DQ D7 D2",
          "CJ C5 SA CK CQ C7 D4 CA HQ C9",
        ],
        kitty: "C6 HK JK",
        declarer: 4,
        goal: "C14",
        buried: "D4 HQ HK",
        friend: "DA",
        tricks: ["SA S3 S4 SQ S2", "JK>C C2 D3 C8 D2", "CA"],
      },
    },
    {
      concept: "named",
      asked: { kind: "suit", suit: "S" },
      game: {
        hands: [
          "JK HJ SK SQ S9 H5 S7 H6 D10 HQ",
          "D3 CQ C10 D2 S3 DJ SA C6 S8 D8",
          "H3 C9 HA DK H4 C3 S6 CA H8 H9",
          "S4 C2 C8 C4 C5 D4 S2 CK C7 D5",
          "S5 S10 D6 H7 D7 DQ H10 DA SJ D9",
        ],
        kitty: "H2 HK CJ",
        declarer: 0,
        goal: "S13",
        buried: "H2 H5 D10",
        friend: "DA",
        tricks: [
          "H6 S3 H3 S4 DA",
          "SJ S7 SA S6 S2",
          "D2 DK D4 D6 S9",
          "JK>S S8 C3 C2 S10",
        ],
      },
    },
  ],
  joker: [
    {
      concept: "answer",
      asked: { kind: "joker" },
      game: {
        hands: [
          "H4 D10 HA H10 C5 S9 S5 CJ SJ CK",
          "C2 D9 S6 C6 S10 HK SA DK DJ JK",
          "D5 H6 H7 C8 S2 DQ H8 C3 C9 D7",
          "H3 S8 CQ H5 C10 D3 SQ H9 D4 H2",
          "HJ S4 C7 HQ S3 CA C4 D2 SK S7",
        ],
        kitty: "D6 DA D8",
        declarer: 1,
        goal: "D13",
        buried: "HK C2 C6",
        friend: "HA",
        tricks: ["S6 S2 S8 SK S5", "S3 S9 S10 D5 SQ", "C3! C10 CA"],
      },
    },
    {
      concept: "declared",
      asked: { kind: "joker" },
      game: {
        hands: [
          "S4 C5 SK C8 H10 D6 HQ D4 CQ H3",
          "C4 S9 S10 DJ D9 H9 H2 C10 HJ DA",
          "SJ S2 C9 D2 S8 H5 H8 S5 SA CA",
          "H7 JK D7 DQ S3 D8 DK D3 SQ S6",
          "D5 C7 H6 CK CJ HK H4 C6 HA S7",
        ],
        kitty: "D10 C2 C3",
        declarer: 3,
        goal: "D14",
        buried: "C2 S3 D3",
        friend: "SA",
        tricks: ["C3 C6 C8 C10 CA", "S2 S6 S7 SK S9"],
      },
    },
    {
      // 조커콜에 마이티를 낸 사람(기루다가 ♣라 조커콜 카드는 ♠3)
      concept: "answer",
      asked: { kind: "joker" },
      game: {
        hands: [
          "D3 S6 C6 S2 D5 H2 C3 DK SK C7",
          "S5 C2 DJ H8 H9 S9 JK C8 S10 C9",
          "H7 D7 CA S4 D4 SJ CJ D9 S3 SQ",
          "H10 C4 D6 HJ SA D10 DA CQ CK H4",
          "S8 DQ HA H6 D2 C5 H5 C10 H3 HQ",
        ],
        kitty: "HK D8 S7",
        declarer: 3,
        goal: "C13",
        buried: "S7 H4 D6",
        friend: "CA",
        tricks: ["DA D2 D3 DJ D4", "CK C5 C3 C2 CA", "S3! SA S8"],
      },
    },
    {
      concept: "ninth",
      asked: { kind: "joker" },
      game: {
        hands: [
          "H2 CQ SQ D7 H6 C9 C4 H3 CJ S4",
          "JK H10 C7 D8 SA C10 H9 CA S3 S6",
          "DK DQ D9 D10 DA H7 HK D6 S8 D2",
          "SJ H5 DJ S10 C2 D5 S7 C6 H4 C5",
          "S2 C3 SK HQ HJ H8 S5 C8 D3 CK",
        ],
        kitty: "HA D4 S9",
        declarer: 2,
        goal: "D14",
        buried: "S8 S9 H7",
        friend: "SA",
        tricks: [
          "HA H4 H8 H2 H10",
          "DA D5 D3 D7 D8",
          "DK DJ S2 H3 C10",
          "HK H5 HJ H6 H9",
          "D2 C2 C3 C4 CA",
          "D4 C5 S5 S4 S3",
          "D6 C6 C8 C9 S6",
          "D9 S7 HQ CJ C7",
          "D10 S10 SK",
        ],
      },
    },
  ],
  mighty: [
    {
      concept: "keep",
      asked: { kind: "mighty" },
      game: {
        hands: [
          "H6 S2 H4 D2 D3 C3 C2 HJ DQ D4",
          "D7 S6 H7 C6 D9 CQ C4 S7 H2 D6",
          "S5 D5 SK DJ SQ S10 S9 H3 CA D8",
          "S4 DA S8 C9 CK CJ H8 C10 SA C8",
          "S3 HA D10 HQ H9 DK H10 C5 SJ H5",
        ],
        kitty: "C7 HK JK",
        declarer: 3,
        goal: "C14",
        buried: "H8 HK S4",
        friend: "CA",
        tricks: ["DA D10 D2 D6 DJ", "JK>C C5 C2 C4 CA", "CK S3"],
      },
    },
    {
      concept: "mightySuit",
      asked: { kind: "mighty" },
      game: {
        hands: [
          "S10 D10 C7 HQ D7 SA C6 H2 HJ C8",
          "H8 HA S5 DA D3 SJ CA SK CJ S2",
          "D4 SQ DQ C4 C3 D2 C9 H5 CK C5",
          "H10 DJ JK S6 H6 C2 H7 C10 D8 S9",
          "H4 S4 S8 S3 H9 H3 D6 CQ S7 HK",
        ],
        kitty: "DK D5 D9",
        declarer: 1,
        goal: "S13",
        buried: "H8 D3 D5",
        friend: "JK",
        tricks: [
          "HA H5 H10 H3 H2",
          "CA C3 C2 CQ C6",
          "SK SQ S6 S3 SA",
          "D7 D9 DQ D8 D6",
          "D2 DJ S4",
        ],
      },
    },
    {
      concept: "mightySuit",
      asked: { kind: "mighty" },
      game: {
        ...G38,
        tricks: [
          "S3 S4 S2 C3 S8",
          "D3 D4 C7 DK DA",
          "CA H2 C2 C4 C10",
          "CK H3 C5 C8 D2",
          "S6 S9 C6 C9",
        ],
      },
    },
  ],
};

/** 퀴즈 단계마다 판정 자료(시험이 읽는다) */
export const VOID_STEP_DATA = new Map<
  Step,
  VoidProblem & { scene: RecordScene }
>();

function quizStep(problem: VoidProblem): Step {
  const scene = sceneOf(problem.game);
  const { asked } = problem;
  const options = voidOptions(scene, asked);
  const step: Step = {
    kind: "quiz",
    question: questionOf(scene, asked),
    record: scene.record,
    options,
    answer: options.indexOf(voidOption(asked, voidValue(scene, asked))),
    explain: explainVoid(scene, asked),
  };
  VOID_STEP_DATA.set(step, { ...problem, scene });
  return step;
}

/* ---------- 설명 ---------- */

/** 설명에 쓰는 판과 그 판에서 짚는 것 */
export const VOID_EXAMPLES = {
  /** 따라 내지 않은 무늬, 조커로 시작한 턴 */
  follow: {
    hands: [
      "DQ DK D9 C5 S6 SA C9 DJ D6 CQ",
      "DA HA C3 D2 H6 S2 S9 H3 C6 SQ",
      "C2 C7 D10 H7 CK D4 H9 H8 H2 D3",
      "C4 H4 CJ SK H5 C10 HQ S3 HK CA",
      "JK S7 S4 S5 C8 D8 SJ D7 H10 HJ",
    ],
    kitty: "S8 D5 S10",
    declarer: 0,
    goal: "D13",
    buried: "C5 S6 S8",
    friend: "JK",
    tricks: [
      "C9 C3 CK CA C8",
      "S3 S4 S10 SQ D3",
      "C2 C4 D7 CQ C6",
      "JK>D D5 D2 D4 H4",
      "S5",
    ],
  },
  /** 기루다를 따라 내지 않은 사람 */
  kiruda: {
    hands: [
      "D10 DA D5 S5 HK C9 HQ CJ DQ H8",
      "H7 H9 JK H10 HJ H4 C3 SQ S3 S4",
      "H2 CQ S10 HA S9 H5 D8 D3 D6 H3",
      "SJ S8 D7 H6 CK D9 S6 C10 DJ C4",
      "C2 DK C6 C5 S7 C7 D4 SA CA S2",
    ],
    kitty: "C8 SK D2",
    declarer: 4,
    goal: "C14",
    buried: "S2 D2 D4",
    friend: "JK",
    tricks: [
      "S7 S5 S3 S9 SJ",
      "H6 C2 H8 H4 H2",
      "CA C9 C3 CQ C4",
      "C8 CJ S4 D3 CK",
      "S6 SK",
    ],
  },
  /** 마이티나 조커를 내서 따라 내지 않은 사람 */
  free: {
    hands: [
      "D9 DJ CK SK C5 S8 DQ CQ D10 D8",
      "C4 S2 S6 SJ D5 S9 S4 D3 H6 H2",
      "SA DA S10 HQ S7 H8 C7 C2 C3 H9",
      "C6 HJ H4 C10 CJ DK H10 C9 H5 S5",
      "H3 HK JK HA C8 D7 D6 H7 D2 D4",
    ],
    kitty: "CA SQ S3",
    declarer: 0,
    goal: "D13",
    buried: "S3 C5 S8",
    friend: "SA",
    tricks: ["CA C4 C2 C6 C8", "DQ D3 DA DK JK"],
  },
  /** 조커콜 */
  joker: {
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
      "DA D2 SA DK D7",
      "HK C2 HA H2 H3",
      "C3! C10 CK",
    ],
  },
  /** 마이티 무늬를 따라 내지 않은 사람 */
  mighty: {
    hands: [
      "H9 S2 CQ H8 C8 HJ C5 C9 H3 D6",
      "S9 C7 C10 SA SQ D10 S5 SJ C2 DA",
      "HA DQ SK D3 D9 H6 H10 H7 CA S8",
      "D8 S10 CJ H5 CK S6 HQ C3 D7 HK",
      "D5 C4 DJ S7 D2 C6 H4 JK S3 D4",
    ],
    kitty: "H2 S4 DK",
    declarer: 1,
    goal: "S13",
    buried: "H2 C2 C7",
    friend: "JK",
    tricks: [
      "C10 CA C3 C4 C5",
      "D3 D7 DJ D6 DK",
      "SA S8 S6 S3 S2",
      "SQ SK S10 JK H3",
      "D2 H8 D10 DQ D8",
      "D9 CJ D4",
    ],
  },
} satisfies Record<string, RecordGame>;

function buildSteps(): Step[] {
  const follow = sceneOf(VOID_EXAMPLES.follow);
  const kiruda = sceneOf(VOID_EXAMPLES.kiruda);
  const free = sceneOf(VOID_EXAMPLES.free);
  const joker = sceneOf(VOID_EXAMPLES.joker);
  const mighty = sceneOf(VOID_EXAMPLES.mighty);
  return [
    {
      kind: "explain",
      title: "따라 내지 않은 무늬",
      body: [
        "선 무늬가 있으면 반드시 따라 내야 해요. 그래서 **선 무늬를 따라 내지 않은 사람은 그 무늬가 없어요.** 다른 무늬 카드를 냈든 간을 쳤든 같아요.",
        `이 판의 2턴과 3턴을 볼게요. ${sureOf(follow, 2)} ${sureOf(follow, 4)} 두 사람이 낸 카드는 ◆지만, 없는 무늬는 그 턴의 선 무늬예요.`,
        "판 도중에 카드를 새로 받지 않으니, 한 번 없으면 판이 끝날 때까지 없어요. 앞 단원처럼 세어서 13장이 모두 보인 무늬도 누구에게나 없어요.",
        "없는 무늬를 알면 그 무늬로 시작할지 정할 수 있어요. 상대에게 없는 무늬로 시작하면 그 사람이 간을 칠 수 있고, 같은 편에게 없는 무늬로 시작하면 같은 편이 간을 쳐서 턴을 가져올 수 있어요.",
        "이 단원에서는 이어서 기루다가 없는 사람, 마이티나 조커를 낸 사람, 조커로 시작한 턴, 조커가 없는 사람, 마이티가 없는 사람을 차례로 알아내요.",
      ],
      record: follow.record,
    },
    ...VOID_PROBLEMS.follow.map(quizStep),
    {
      kind: "explain",
      title: "기루다가 없는 사람",
      body: [
        "선이 기루다로 시작한 턴도 똑같아요. 기루다를 따라 내지 않은 사람은 기루다가 없어요.",
        "기루다가 없는 사람은 이제 간을 칠 수 없어요. 상대에게 모두 기루다가 없으면 내 높은 카드를 기루다로 이길 상대가 없어요.",
        `이 판의 기루다는 ♣예요. ${explainVoid(kiruda, { kind: "suit", suit: "C" })}`,
      ],
      record: kiruda.record,
    },
    ...VOID_PROBLEMS.kiruda.map(quizStep),
    {
      kind: "explain",
      title: "마이티나 조커를 냈을 때",
      body: [
        "마이티와 조커는 선 무늬가 손에 있어도 낼 수 있어요. 그래서 마이티나 조커를 내서 따라 내지 않은 사람은 **그 무늬가 없는지 알 수 없어요.**",
        `이 판의 2턴은 선 무늬가 ◆예요. ${explainVoid(free, { kind: "suit", suit: "D" })}`,
        "이것을 없다고 잘못 알면, 그 사람이 따라 낼 수 있는데도 간을 칠 거라고 보고 엉뚱한 무늬로 시작하게 돼요.",
      ],
      record: free.record,
    },
    ...VOID_PROBLEMS.free.map(quizStep),
    {
      kind: "explain",
      title: "조커나 마이티로 시작한 턴",
      body: [
        "조커로 시작한 턴은 **부른 무늬가 선 무늬**예요. 표에서 조커 위에 「선 ♥」처럼 보이는 무늬예요. 그 무늬를 따라 내지 않은 사람은 그 무늬가 없어요.",
        `이 판의 4턴을 볼게요. ${sureOf(follow, 3)}`,
        "조커를 낸 선은 아무 무늬나 부를 수 있어요. 그 사람에게 부른 무늬가 있는지는 알 수 없어요.",
        "마이티로 시작한 턴은 마이티의 무늬가 선 무늬예요. 마이티 ♠A로 시작했으면 ♠가 있는 사람은 ♠를 따라 내야 해요.",
        "조커로 기루다를 부른 턴을 보면 누가 이제 간을 칠 수 없는지 알 수 있어요.",
      ],
      record: follow.record,
    },
    ...VOID_PROBLEMS.named.map(quizStep),
    {
      kind: "explain",
      title: "조커가 없는 사람",
      body: [
        "조커콜을 당하면 조커가 있는 사람은 반드시 조커를 내야 해요. 그래서 **조커콜에 조커를 내지 않은 사람은 조커가 없어요.** 첫 턴의 조커콜도 같아요.",
        `이 판의 4턴을 볼게요. ${explainVoid(joker, { kind: "joker" })}`,
        "「조커콜」을 외치지 않고 낸 조커콜 카드는 보통 카드와 같아서 알려 주는 것이 없어요. 표에는 「조커콜」 대신 「선」이 있어요.",
        "조커콜이 없어도 한 번은 알 수 있어요. 마지막인 10턴에는 조커를 낼 수 없어서, 조커가 있으면 바로 앞인 **9턴에는 반드시 조커를 내야 해요.** 9턴에 다른 카드를 낸 사람은 선이라도 조커가 없어요.",
        "그 밖의 턴에 조커를 내지 않은 것으로는 알 수 없어요. 아껴 두었을 수도 있고, 첫 턴에는 조커콜을 당했을 때 말고는 낼 수도 없어요.",
        "조커가 없는 사람을 알면 내 높은 카드를 누가 조커로 이길 수 있는지 좁힐 수 있어요.",
      ],
      record: joker.record,
    },
    ...VOID_PROBLEMS.joker.map(quizStep),
    {
      kind: "explain",
      title: "마이티가 없는 사람",
      body: [
        "마이티는 꼭 내야 하는 때가 거의 없어서 끝까지 아껴 둘 수 있어요. **마이티를 내지 않았다고 마이티가 없는 것은 아니에요.**",
        "그래도 알 수 있는 때가 있어요. 마이티 ♠A도 ♠ 카드예요. ♠가 마이티 한 장뿐이어도 ♠로 시작한 턴에는 마이티나 조커를 내야 해요. 그래서 **마이티 무늬를 따라 내지 않은 사람은 마이티도 없어요.**",
        `기루다가 ♠면 마이티는 ◆A라서 ◆로 시작한 턴을 봐요. ${explainVoid(mighty, { kind: "mighty" })}`,
        "프렌드로 부른 카드는 주공에게 없어요. 주공은 자기에게 없는 카드만 부를 수 있어서, 마이티나 조커를 프렌드로 불렀다면 주공에게는 그 카드가 없어요.",
        "마이티가 없는 사람이 늘수록 누가 마이티를 쥐었는지 좁혀져요. 내 조커와 기루다를 이길 사람이 누구인지 알 수 있어요.",
      ],
      record: mighty.record,
    },
    ...VOID_PROBLEMS.mighty.map(quizStep),
  ];
}

/**
 * id는 정답 화면 자리를 정하는 씨앗이기도 하다(answer-slots.ts). 바꾸면 다른 단원의 자리도 함께 움직여, 프렌드 퀴즈 셋의
 * 지름길 시험(basics.test.ts)이 깨질 수 있다
 */
export const voidLesson = (): Lesson =>
  lazyLesson<Lesson>(
    {
      id: "void-read",
      title: "없는 무늬 알아내기",
      summary: "따라 내지 않은 기록에서 누구에게 무엇이 없는지 찾기",
    },
    buildSteps,
  );
