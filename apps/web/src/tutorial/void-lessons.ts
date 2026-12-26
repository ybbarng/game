/*
 * 마이티 중급 2 「없는 무늬 알아내기」 단원(docs/60-curriculum-mighty.md 중급 2). 장면은 컴퓨터끼리 둔 판에서 내 차례를 골라
 * 나눠 준 패와 낸 카드만 적었고, 엔진이 다시 두어 만든다(mighty-record.ts). 정답·보기는 void-quiz.ts의 셈이고, 풀이는 화면에
 * 보이는 기록만으로 정답과 틀린 보기의 까닭을 말한다.
 */
import { type Card, isJoker, type Suit, suitOf } from "@game/mighty-engine";

import { cardLabel, SUIT_SYMBOL } from "@/game/terms";
import { copula, obj, ra, ro, subj, topic } from "@/lib/josa";

import { lazyLesson } from "./lazy-lesson";
import type { Lesson, Step } from "./lessons";
import {
  type RecordGame,
  type RecordScene,
  SEAT_NAMES,
  sceneOf,
} from "./mighty-record";
import { type AsksStandard, asStandard } from "./standard-rules";
import { playsOf, type RecordedPlay } from "./trick-record";
import {
  callCardIn,
  callerOf,
  countedOut,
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

/** 같은 턴의 기록끼리 묶는다 */
function byTurn<T extends { turn: number }>(items: readonly T[]): T[][] {
  const turns = [...new Set(items.map((m) => m.turn))];
  return turns.map((turn) => items.filter((m) => m.turn === turn));
}

const played = (plays: readonly RecordedPlay[]) =>
  plays.map((p) => `${topic(nameOf(p.seat))} ${obj(cardLabel(p.card))}`);

/** 따라 내지 않은 기록: 「2턴의 선 무늬는 ♥인데 하린은 ♠7을 냈어요.」 */
export function missLines(
  scene: RecordScene,
  misses: ReturnType<typeof missesIn>,
): string[] {
  return byTurn(misses).map((group) => {
    const [first] = group;
    if (!first) return "";
    const lead = scene.record.tricks[first.turn - 1]?.plays[0]?.card;
    const suit = symbol(first.suit);
    const what =
      lead && isJoker(lead)
        ? `${first.turn}턴은 조커로 시작했고 정한 무늬가 ${suit}`
        : lead === mightyIn(scene)
          ? `${first.turn}턴은 마이티 ${ro(cardLabel(lead))} 시작해서 선 무늬가 ${suit}`
          : `${first.turn}턴의 선 무늬는 ${suit}`;
    return `${what}인데 ${played(group).join(", ")} 냈어요.`;
  });
}

/** 세어서 아는 무늬: 13장이 어디에 보이는지 */
function countLine({ record }: RecordScene, suit: Suit): string {
  const s = symbol(suit);
  const of = (cards: readonly Card[]) =>
    cards.filter((c) => suitOf(c) === suit).length;
  const places: [string, number][] = [
    ["나온 것이", of(playsOf(record).map((p) => p.card))],
    ["내 손에", of(record.hand)],
    ["내가 묻은 것이", of(record.buried ?? [])],
  ];
  const parts = places
    .filter(([, n]) => n > 0)
    .map(([where, n]) => `${where} ${n}장`);
  return `${topic(s)} ${ra(parts.join(", "))} 더하면 13장이에요. 모두 보였으니 다른 사람에게는 ${subj(s)} 없어요.`;
}

/**
 * 그 사람에게 그 무늬가 없다고 말할 수 없는 까닭. 그 무늬를 마지막으로 낸 턴을 말한다. `told`는 그 사람이 따라 내지 않은 턴을
 * 앞에서 이미 말했을 때
 */
function unsureLine(
  scene: RecordScene,
  seat: number,
  suit: Suit,
  told = false,
): string {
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
  const own = plays.findLast((p) => suitOf(p.card) === suit);
  const free = plays.findLast(
    (p) =>
      !p.first &&
      p.lead === suit &&
      suitOf(p.card) !== suit &&
      (isJoker(p.card) || p.card === mightyIn(scene)),
  );
  if (free) {
    const mighty = isJoker(free.card) ? "" : " 마이티라";
    return `${subj(who)} ${free.turn}턴에 낸 ${topic(cardLabel(free.card))}${mighty} ${subj(s)} 있어도 낼 수 있어서, ${subj(s)} 없는지 알 수 없어요.`;
  }
  if (!own)
    return `${topic(who)} 아직 ${obj(s)} 낸 적은 없지만, ${subj(s)} 선 무늬인 턴에 다른 무늬를 낸 적도 없어요. 그래서 알 수 없어요.`;
  const card = cardLabel(own.card);
  const more = `${subj(s)} 더 있는지는 알 수 없어요.`;
  if (own.first || own.lead === suit || own.lead === null)
    return `${topic(who)} ${own.turn}턴에 ${obj(card)} 냈어요. ${more}`;
  const missed = symbol(own.lead);
  if (own.card === mightyIn(scene))
    return `${subj(who)} ${own.turn}턴에 낸 ${topic(card)} 마이티라 ${subj(missed)} 있어도 낼 수 있어요. ${more}`;
  if (told) return `${own.turn}턴에 ${obj(card)} 냈지만 ${more}`;
  return `${topic(who)} ${own.turn}턴에 ${obj(missed)} 따라 내지 않고 ${obj(card)} 냈어요. 없는 무늬는 ${missed}이고, ${more}`;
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
  if (countedOut(scene).includes(suit)) {
    const missed = OTHERS.filter((o) => shown.some((m) => m.seat === o));
    const rest = OTHERS.filter((o) => !missed.includes(o));
    return [
      countLine(scene, suit),
      missed.length > 0 && rest.length > 0
        ? `${obj(s)} 따라 내지 않은 ${names(missed)}만이 아니라 ${names(rest)}에게도 없어요.`
        : "",
    ]
      .filter(Boolean)
      .join(" ");
  }
  return [
    ...missLines(scene, shown),
    seats.length > 0
      ? `${subj(s)} 있으면 따라 내야 하니 ${names(seats)}에게는 ${subj(s)} 없어요.`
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
  const missed = suits.filter((s) => misses.some((m) => m.suit === s));
  const list = subj(missed.map(symbol).join("·"));
  return [
    ...missLines(scene, misses),
    missed.length > 0
      ? `${list} 있으면 따라 내야 하니 ${nameOf(seat)}에게는 ${list} 없어요.`
      : "",
    ...suits.filter((s) => !missed.includes(s)).map((s) => countLine(scene, s)),
  ]
    .filter(Boolean)
    .join(" ");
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
    ...wrong.map((suit) => unsureLine(scene, seat, suit, true)),
  ]
    .filter(Boolean)
    .join(" ");
}

/** 주공이 그 카드를 프렌드로 불렀으면 주공에게 없다는 말 */
function callerLine(scene: RecordScene, card: Card): string {
  const [caller] = callerOf(scene, card);
  if (caller === undefined) return "";
  const what = isJoker(card) ? "조커" : `마이티 ${cardLabel(card)}`;
  return `주공인 ${subj(nameOf(caller))} ${obj(what)} 프렌드로 불렀어요. 주공은 자기에게 없는 카드만 부를 수 있으니 ${nameOf(caller)}에게는 ${subj(isJoker(card) ? "조커" : "마이티")} 없어요.`;
}

function explainJoker(scene: RecordScene): string {
  const { tricks } = scene.record;
  // 나는 묻는 대상이 아니다
  const denials = jokerDenials(scene).filter((d) => OTHERS.includes(d.seat));
  const known = voidValue(scene, { kind: "joker" }) as readonly number[];
  const lines = byTurn(denials).map((group) => {
    const turn = group[0]?.turn ?? 1;
    const plays = tricks[turn - 1]?.plays ?? [];
    const waiting = OTHERS.filter(
      (s) => !plays.some((p) => p.seat === s) && !known.includes(s),
    );
    const called = group.filter((d) => d.why === "called");
    const ninth = group.filter((d) => d.why === "ninth");
    const mighty = called.find((d) => d.card === mightyIn(scene));
    const leader = plays[0]?.seat ?? 0;
    const none = (ds: typeof group) =>
      `${played(ds).join(", ")} 냈으니 ${names(ds.map((d) => d.seat))}에게는 조커가 없어요.`;
    return [
      called.length > 0
        ? `${turn}턴에 ${subj(nameOf(leader))} 조커콜을 외쳤어요. 조커가 있으면 반드시 내야 하는데 ${none(called)}`
        : "",
      mighty
        ? `${subj(nameOf(mighty.seat))} 낸 ${topic(cardLabel(mighty.card))} 마이티지만, 조커콜을 당하면 조커 대신 마이티를 낼 수도 없어요.`
        : "",
      ninth.length > 0
        ? `마지막인 10턴에는 조커를 낼 수 없어서, 조커가 있으면 그 바로 앞인 ${turn}턴에 반드시 내야 해요. ${none(ninth)}`
        : "",
      called.length > 0 && OTHERS.includes(leader) && !known.includes(leader)
        ? `조커콜을 외친 ${topic(nameOf(leader))} 조커를 내지 않아도 되니 알 수 없어요.`
        : "",
      waiting.length > 0
        ? `${topic(names(waiting))} 아직 내지 않아서 알 수 없어요.`
        : "",
    ]
      .filter(Boolean)
      .join(" ");
  });
  const caller = callerLine(scene, "JK");
  if (lines.length > 0) return [caller, ...lines].filter(Boolean).join(" ");
  const quiet = tricks.findIndex(
    (t) => t.plays[0]?.card === callCardIn(scene) && !t.called,
  );
  const lead = tricks[quiet]?.plays[0];
  const others = OTHERS.filter((s) => s !== lead?.seat);
  const all = missesIn(scene);
  const missed = wrongSeats(scene, { kind: "joker" }).filter((s) =>
    all.some((m) => m.seat === s),
  );
  return [
    caller,
    lead
      ? `${quiet + 1}턴의 ${topic(cardLabel(lead.card))} 조커콜 카드지만 「조커콜」을 외치지 않고 냈어요. 외치지 않았으면 조커가 있어도 내지 않아도 되니, ${names(others)}에게 조커가 있을 수도 있어요.`
      : "",
    missed.length > 0
      ? `${topic(names(missed))} 선 무늬를 따라 내지 않은 적이 있지만, 조커는 어느 무늬도 아니라서 조커가 없다는 뜻이 아니에요.`
      : "",
    caller
      ? "다른 사람은 조커를 아껴 두었을 수 있어서 알 수 없어요."
      : "다른 턴에서도 조커는 아껴 둘 수 있으니, 내지 않은 것으로는 누구에게 없는지 알 수 없어요.",
  ]
    .filter(Boolean)
    .join(" ");
}

function explainMighty(scene: RecordScene): string {
  const mighty = mightyIn(scene);
  const suit = suitOf(mighty) as Suit;
  const s = symbol(suit);
  const which =
    scene.view.goal?.kiruda === "S"
      ? "기루다가 ♠라서 마이티는 ♠A가 아니라 ◆A예요."
      : `이 판의 마이티는 ${copula(cardLabel(mighty))}.`;
  const shown = scene.record.tricks.flatMap((t, i) =>
    t.plays.flatMap((p) =>
      p.card === mighty ? [{ turn: i + 1, seat: p.seat }] : [],
    ),
  )[0];
  if (shown) {
    const text = wrongText(scene, { kind: "mighty" });
    const others = missesIn(scene).filter(
      (m) => m.suit !== suit && text.includes(nameOf(m.seat)),
    );
    return [
      `${which} ${subj(nameOf(shown.seat))} ${shown.turn}턴에 이미 냈어요. 마이티는 한 장뿐이니 네 사람 모두에게 마이티가 없어요.`,
      ...others.map(
        (m) =>
          `${subj(nameOf(m.seat))} ${m.turn}턴에 ${obj(symbol(m.suit))} 따라 내지 않은 것은 마이티가 없는 까닭이 아니에요. 마이티는 ${symbol(m.suit)} 카드가 아니라 ${s} 카드예요.`,
      ),
    ].join(" ");
  }
  const seats = voidValue(scene, { kind: "mighty" }) as number[];
  const all = missesIn(scene);
  const missed = all.filter((m) => m.suit === suit && seats.includes(m.seat));
  const missedSeats = seats.filter((o) => missed.some((m) => m.seat === o));
  const suitTurns = scene.record.tricks.flatMap((t, i) =>
    t.leadSuit === suit ? [{ turn: i + 1, plays: t.plays }] : [],
  );
  const jokered = suitTurns.some((t) =>
    t.plays.slice(1).some((p) => isJoker(p.card)),
  );
  const others = wrongSeats(scene, { kind: "mighty" }).flatMap((seat) => {
    const joker = suitTurns.find((t) =>
      t.plays.slice(1).some((p) => p.seat === seat && isJoker(p.card)),
    );
    if (joker)
      return [
        `${topic(nameOf(seat))} ${joker.turn}턴에 ${obj(s)} 따라 내지 않았지만 조커를 냈어요. 조커는 ${subj(s)} 있어도 낼 수 있으니, 마이티를 가지고 있을 수도 있어요.`,
      ];
    const miss = all.find((m) => m.seat === seat);
    return miss
      ? [
          `${subj(nameOf(seat))} ${miss.turn}턴에 따라 내지 않은 무늬는 ${ra(symbol(miss.suit))}서 마이티와 상관없어요.`,
        ]
      : [];
  });
  return [
    which,
    callerLine(scene, mighty),
    ...missLines(scene, missed),
    missedSeats.length > 0
      ? `마이티도 ${s} 카드라 있으면 따라 내야 했어요. 그래서 ${names(missedSeats)}에게는 마이티가 없어요.`
      : "",
    seats.length > 0
      ? "나머지 사람은 마이티를 아껴 두었을 수 있어서 알 수 없어요."
      : `마이티는 아껴 둘 수 있어서, 내지 않은 것으로는 알 수 없어요. ${
          suitTurns.length > 0
            ? `${subj(s)} 선 무늬인 턴에 ${obj(s)} 따라 내지 않은 사람도 ${jokered ? "조커를 낸 사람 말고는 " : ""}아직 없어요.`
            : `아직 ${subj(s)} 선 무늬인 턴이 없어서, ${subj(s)} 없는 사람도 알 수 없어요.`
        }`,
    ...others,
  ]
    .filter(Boolean)
    .join(" ");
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
      return `다른 네 사람 가운데 **${subj(what)} 없는 것이 확실한 사람**은 누구일까요?`;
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

export interface VoidProblem extends AsksStandard {
  concept: VoidConcept;
  /** 물음 앞 문장이 알려 주는 앞 개념. 이 문제는 `concept` 하나로만 갈린다 */
  tells?: readonly VoidConcept[];
  asked: VoidAsked;
  game: RecordGame;
}

/**
 * 앞에서 배운 것을 알려 주는 문장. 볼 곳만 말하고, 거기서 없는 무늬를 알 수 있다고 하지는 않는다(예외인 마이티·조커 때문에 틀릴 수
 * 있고, 「확실한 사람이 없어요」가 표를 보지 않아도 지워진다). 문장이 있고 없음이 답을 가리키지 않게, 같은 문장을 보이는 문제끼리 답이
 * 섞이도록 문제를 둔다(aside-shortcuts-suite.ts)
 */
function tellText(
  scene: RecordScene,
  asked: VoidAsked,
  tells: readonly VoidConcept[],
): string {
  const mighty = cardLabel(mightyIn(scene));
  const suit = symbol(suitOf(mightyIn(scene)) as Suit);
  return [
    // 어느 카드가 마이티인지는 「남은 카드 세기」에서 배운 것이라 이 문제의 갈림이 되지 않게 늘 알려 준다
    asked.kind === "mighty" ? `이 판의 마이티는 ${copula(mighty)}.` : "",
    tells.includes("keep") ? "마이티는 내지 않고 아껴 둘 수 있어요." : "",
    tells.includes("mightySuit") ? `마이티도 ${suit} 카드예요.` : "",
    tells.includes("follow")
      ? "없는 무늬가 있는지는 선 무늬를 따라 내지 않은 기록을 보고 판단해요."
      : "",
  ]
    .filter(Boolean)
    .join(" ");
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
  "follow" | "kiruda" | "free" | "named" | "called" | "uncalled" | "mighty",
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
    {
      concept: "counted",
      asked: { kind: "suit", suit: "S" },
      game: {
        hands: [
          "D4 S2 S3 C7 SQ CA DQ SJ S4 SK",
          "S5 H8 HA D8 HJ C6 H3 D7 CQ S6",
          "H5 CK D2 H4 SA C5 C4 D10 HK HQ",
          "C10 DK D9 H10 H6 H7 C2 D5 D3 DJ",
          "S9 C9 C8 S10 S8 CJ S7 H2 DA H9",
        ],
        kitty: "C3 D6 JK",
        declarer: 0,
        goal: "S13",
        buried: "C3 D4 D6",
        friend: "DA",
        tricks: [
          "CA C6 C4 C2 CJ",
          "JK>S S5 SA D3 S10",
          "SK S6 D2 D5 S7",
          "SQ H3 H4 H6 S8",
          "SJ D7 H5 H7 S9",
        ],
      },
    },
  ],
  free: [
    {
      concept: "free",
      tells: ["follow"],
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
      tells: ["follow"],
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
        // 조커를 낸 지호가 뒤에 ♣를 내면 조커 예외를 몰라도 지호를 뺄 수 있어, ♣를 다시 내지 않은 판을 쓴다
        tricks: ["DA D6 D2 D3 D5", "CA C3 C6 H5 JK", "D7 DK"],
      },
    },
    {
      concept: "free",
      tells: ["follow"],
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
      tells: ["follow"],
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
      tells: ["follow"],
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
    {
      concept: "mightyLead",
      tells: ["follow"],
      asked: { kind: "suit", suit: "S" },
      game: {
        hands: [
          "S8 S6 S9 C6 S5 C9 D10 SK D8 HQ",
          "C4 C3 SJ CA H4 S4 D2 D4 SQ D5",
          "HJ DA SA S2 HK H8 H3 H6 H2 HA",
          "S10 S3 JK H9 CK D3 S7 D7 C10 CQ",
          "CJ DK C2 C8 C7 D6 D9 DQ C5 H5",
        ],
        kitty: "H10 DJ H7",
        declarer: 2,
        goal: "H13",
        buried: "S2 DJ DA",
        friend: "JK",
        tricks: ["SA S10 C2 S5 S4", "HA H9 H5 HQ H4", "HK S3 C5"],
      },
    },
  ],
  called: [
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
          "H4 C5 SJ H3 C7 DA S8 C10 C8 D2",
          "D8 DK D7 D10 HJ HA H2 H6 HK S7",
          "DJ S2 H7 SA D6 H10 JK C3 C4 C2",
          "S5 C6 S3 CJ S10 D3 C9 S9 SK SQ",
          "H5 H9 CQ H8 CA DQ D4 D5 S4 CK",
        ],
        kitty: "HQ D9 S6",
        declarer: 3,
        goal: "S14",
        buried: "S3 D3 S5",
        friend: "DA",
        tricks: [
          "C6 CQ C5 S7 C2",
          "HA H7 HQ H5 DA",
          "SJ H2 SA S6 S4",
          "C3 C9 CK C7 D10",
          "CA",
        ],
      },
    },
    {
      // 조커콜에 마이티를 낸 사람(기루다가 ♣라 조커콜 카드는 ♠3)
      concept: "answer",
      standard: true,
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
  ],
  uncalled: [
    {
      concept: "ninth",
      standard: true,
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
    {
      concept: "friendCard",
      asked: { kind: "joker" },
      game: {
        hands: [
          "S4 C10 S7 SJ C4 CQ C7 CJ S2 D6",
          "C9 HA C2 S3 D4 S5 D5 H7 H2 H9",
          "C8 D8 JK D3 C6 DQ DJ DK H10 SQ",
          "CA C3 SA D10 H4 C5 H3 HK D7 HQ",
          "D2 H6 S8 D9 H5 S6 DA S9 SK HJ",
        ],
        kitty: "CK H8 S10",
        declarer: 3,
        goal: "H14",
        buried: "C3 H3 H4",
        friend: "JK",
        tricks: ["CA H5 C4 C2 C6", "S6 S7 S3 SQ SA", "HK H6"],
      },
    },
  ],
  mighty: [
    {
      concept: "keep",
      tells: ["mightySuit", "follow"],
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
      // 서연만 마이티 무늬를 따라 내지 않았다. 지호가 따라 내지 않은 무늬는 마이티와 상관없다
      concept: "keep",
      tells: ["mightySuit", "follow"],
      asked: { kind: "mighty" },
      game: {
        hands: [
          "D6 H3 H9 HK C6 SK D3 S2 H6 D10",
          "DA S7 S5 D4 JK CA C3 S4 SQ H2",
          "D8 S3 D2 D5 C9 CJ H5 D9 C4 HA",
          "S8 CK CQ H4 S6 C10 H7 DK DQ SA",
          "H8 C8 H10 SJ C5 D7 HJ C7 S9 DJ",
        ],
        kitty: "C2 S10 HQ",
        declarer: 3,
        goal: "C13",
        buried: "H4 H7 HQ",
        friend: "JK",
        tricks: ["S6 S9 SK S4 S3", "S2 S5 C4 S8 SJ", "HA C2 H8"],
      },
    },
    {
      concept: "mightySuit",
      tells: ["keep", "follow"],
      asked: { kind: "mighty" },
      game: {
        hands: [
          "S10 D10 C7 HQ D7 SA C6 H2 HJ C8",
          "H8 HA S5 DA D3 SJ CA SK CJ C2",
          "D4 SQ DQ C4 C3 D2 C9 H5 CK C5",
          "H10 DJ JK S6 H6 S2 H7 D5 D8 S9",
          "H4 S4 S8 S3 H9 H3 D6 CQ S7 HK",
        ],
        kitty: "DK C10 D9",
        declarer: 1,
        goal: "S13",
        buried: "H8 D3 C10",
        friend: "JK",
        // 지호는 2턴에 ♣를 따라 내지 않았지만 마이티 무늬 ◆와는 상관없다
        tricks: [
          "HA H5 H10 H3 H2",
          "CA C3 H6 CQ C6",
          "SK SQ S6 S3 SA",
          "D7 D9 DQ D8 D6",
          "D2 DJ S4",
        ],
      },
    },
    {
      // 마이티가 이미 나왔다
      concept: "counted",
      tells: ["keep", "follow"],
      asked: { kind: "mighty" },
      game: {
        hands: [
          "H10 C8 S4 HA H8 D2 DJ D6 H6 S3",
          "SA SQ S5 D10 H4 DQ DK D8 C5 HJ",
          "H9 SJ H5 D5 CA D4 C2 HQ S8 D7",
          "H2 H7 S7 SK CK C6 JK C10 H3 S2",
          "S6 C7 CQ DA C9 S9 CJ HK C4 S10",
        ],
        kitty: "D9 C3 D3",
        declarer: 1,
        goal: "D13",
        buried: "H4 HJ C5",
        friend: "JK",
        tricks: ["C3 CA C6 C4 C8", "S8 SK S6 S3 SA", "DK D4 H2 DA"],
      },
    },
    {
      // 마이티 무늬 턴에 조커를 낸 사람은 마이티를 쥐고 있을 수 있다
      concept: "free",
      tells: ["keep", "mightySuit", "follow"],
      asked: { kind: "mighty" },
      game: {
        hands: [
          "S3 D7 C5 DJ DQ D6 C2 S8 HJ DK",
          "H4 HQ HA CK S6 C7 DA D9 D4 H8",
          "H5 HK S4 S5 H6 CQ JK SQ H9 C9",
          "H7 S2 H10 CJ D8 D3 S9 SJ H3 SK",
          "C10 CA D10 C4 C3 S10 SA D2 H2 C8",
        ],
        kitty: "S7 D5 C6",
        declarer: 4,
        goal: "C13",
        buried: "H2 D2 D5",
        friend: "JK",
        tricks: ["S7 S8 S6 SQ SK", "S2 S10 S3 C7 JK", "CQ CJ C3"],
      },
    },
    {
      // 마이티 무늬를 따라 내지 않은 사람이 조커를 낸 민준뿐이라 확실한 사람이 없다
      concept: "free",
      tells: ["keep", "mightySuit", "follow"],
      asked: { kind: "mighty" },
      game: {
        hands: [
          "S3 C9 SQ DK H8 D3 H9 H4 DQ S5",
          "S9 H2 D10 CJ H3 JK S2 S4 C5 S8",
          "D5 HA S7 H5 HK C4 H10 SA HJ C6",
          "SK DA C10 D8 CA CQ SJ D4 S10 CK",
          "C2 D7 D2 C7 D6 C3 S6 C8 H6 DJ",
        ],
        kitty: "HQ D9 H7",
        declarer: 3,
        goal: "S13",
        buried: "H7 D4 HQ",
        friend: "JK",
        tricks: [
          "CA C2 C9 CJ C4",
          "SK S6 S3 S2 SA",
          "D5 D8 DJ DQ JK",
          "S9 S7 S10 D2",
        ],
      },
    },
    {
      concept: "mightySuit",
      tells: ["keep", "follow"],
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
    {
      // 「마이티도 □ 카드예요」가 없는 문제에도 확실한 사람이 없는 판을 둔다. 서연과 지호가 따라 내지 않은 무늬는 ♥다
      concept: "keep",
      tells: ["follow"],
      asked: { kind: "mighty" },
      game: {
        hands: [
          "H4 HA HJ C6 H3 DQ SK D4 H10 HQ",
          "S9 D3 S4 S6 DA H2 D5 H5 H7 C3",
          "C5 CJ JK S5 S10 H8 DJ S8 D6 C7",
          "SQ CA S7 DK C4 SA C9 H9 CK SJ",
          "D2 D10 H6 C2 D8 C8 C10 S2 D9 CQ",
        ],
        kitty: "D7 HK S3",
        declarer: 3,
        goal: "C13",
        buried: "DK D7 H9",
        friend: "JK",
        tricks: ["S3 S2 SK S4 S5", "HA H2 H8 HK H6", "H3 H5 C5 C9"],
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
  const { asked, tells = [] } = problem;
  const options = voidOptions(scene, asked, tells);
  const step: Step = {
    kind: "quiz",
    question: asStandard(
      problem,
      [tellText(scene, asked, tells), questionOf(scene, asked)]
        .filter(Boolean)
        .join(" "),
    ),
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
  /** 따라 내지 않은 무늬 */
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
      "SQ C10 C6 CQ DJ H6 C9 D7 CA DQ",
      "H8 SJ H2 H4 C3 S2 C8 H5 S8 D4",
      "H9 S4 S10 HA CK S3 S6 HK C7 D9",
      "H3 S9 D2 S7 H7 D3 H10 DA SA D6",
      "DK C5 D5 D8 D10 CJ HQ S5 HJ SK",
    ],
    kitty: "C2 C4 JK",
    declarer: 0,
    goal: "C13",
    buried: "H6 SQ D7",
    friend: "SA",
    tricks: ["DJ D4 D9 D2 DK", "D5 DQ C3 C7 SA"],
  },
  /** 마이티로 시작한 턴(2턴)과 조커로 시작한 턴(4턴) */
  lead: {
    hands: [
      "S6 S7 SK D10 D3 SA CJ D2 S10 S4",
      "D8 CA HJ C5 S8 HA C2 C10 C8 SQ",
      "D4 S3 C4 S2 D9 H5 H4 D7 DJ CQ",
      "H9 JK S5 HK DA DQ H3 D5 DK HQ",
      "C6 SJ D6 S9 H7 H6 C7 C3 H10 H8",
    ],
    kitty: "CK H2 C9",
    declarer: 3,
    goal: "D14",
    buried: "CK C9 S5",
    friend: "SA",
    tricks: [
      "H2 H6 D2 HJ H4",
      "SA S8 S2 HQ S9",
      "D10 D8 DJ DQ D6",
      "JK>D C3 D3 C2 D4",
    ],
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
  /** 조커콜 없이 9턴까지 온 판. 주공이 조커를 프렌드로 불렀다 */
  ninth: {
    hands: [
      "H8 H4 D9 D8 H3 H5 C8 H10 D5 DQ",
      "CJ C7 HA S7 S10 DA HK SK SQ H9",
      "D7 S4 D3 H7 D10 C6 CK H6 DK CQ",
      "CA DJ C3 D4 D6 C10 D2 S5 S2 JK",
      "S3 C4 H2 C9 SA C5 SJ HJ S6 C2",
    ],
    kitty: "HQ S8 S9",
    declarer: 1,
    goal: "S13",
    buried: "C7 CJ H9",
    friend: "JK",
    tricks: [
      "HA H6 D2 H2 H3",
      "SK S4 S2 SA H4",
      "C2 C8 S7 C6 C10",
      "SQ D3 S5 S3 H5",
      "S10 D7 C3 SJ D5",
      "C4 H8 S8 CQ CA",
      "HQ H7 D4 HJ H10",
      "HK D10 D6 S6 D8",
      "C5",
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
  const lead = sceneOf(VOID_EXAMPLES.lead);
  const joker = sceneOf(VOID_EXAMPLES.joker);
  const ninth = sceneOf(VOID_EXAMPLES.ninth);
  const mighty = sceneOf(VOID_EXAMPLES.mighty);
  return [
    {
      kind: "explain",
      title: "따라 내지 않은 무늬",
      body: [
        "선 무늬가 있으면 반드시 따라 내야 해요. 그래서 **선 무늬를 따라 내지 않은 사람은 그 무늬가 없어요.** 다른 무늬 카드를 냈든 간을 쳤든 같아요. 마이티와 조커는 선 무늬가 있어도 낼 수 있어서 빼고 봐요. 이 두 장은 뒤에서 따로 볼게요.",
        `이 판의 2턴과 3턴을 볼게요. ${sureOf(follow, 2)} ${sureOf(follow, 4)} 두 사람이 낸 카드는 ◆지만, 없는 무늬는 그 턴의 선 무늬예요.`,
        "판 도중에 카드를 새로 받지 않으니, 한 번 없으면 판이 끝날 때까지 없어요. 앞 단원에서 배운 세기로도 알 수 있어요. 나온 것과 내 손, 내가 묻은 것을 더해 13장이면 **다른 사람에게는 그 무늬가 없어요.**",
        "없는 무늬를 알면 그 무늬로 시작할지 정할 수 있어요. 상대에게 없는 무늬로 시작하면 그 사람이 간을 칠 수 있고, 같은 편에게 없는 무늬로 시작하면 같은 편이 간을 쳐서 턴을 가져올 수 있어요.",
        "이 단원에서는 이어서 기루다가 없는 사람, 마이티나 조커를 낸 사람, 조커나 마이티로 시작한 턴, 조커가 없는 사람, 마이티가 없는 사람을 차례로 알아내요. 판은 모두 표준 규칙(옵션의 표준 5마)으로 둬요.",
      ],
      record: follow.record,
    },
    ...VOID_PROBLEMS.follow.map(quizStep),
    {
      kind: "explain",
      title: "기루다가 없는 사람",
      body: [
        "선이 기루다로 시작한 턴도 똑같아요. 기루다를 따라 내지 않은 사람은 마이티나 조커를 낸 사람만 빼고 기루다가 없어요.",
        "기루다가 없는 사람은 이제 간을 칠 수 없어요. 상대에게 모두 기루다가 없으면 내 높은 카드를 기루다로 이길 상대가 없어요.",
        `이 판의 기루다는 ♣예요. ${explainVoid(kiruda, { kind: "suit", suit: "C" })}`,
        "드물지만 첫 턴을 기루다로 시작한 사람이 있으면 반대로 알 수 있어요. 표준 규칙에서는 첫 턴에 다른 무늬가 하나라도 있으면 기루다로 시작할 수 없으니, 그 사람 손에는 기루다와 조커 말고는 없어요.",
      ],
      record: kiruda.record,
    },
    ...VOID_PROBLEMS.kiruda.map(quizStep),
    {
      kind: "explain",
      title: "마이티나 조커를 냈을 때",
      body: [
        "마이티와 조커는 선 무늬가 손에 있어도 낼 수 있어요. 그래서 마이티나 조커를 내서 따라 내지 않은 사람은 **그 무늬가 없는지 알 수 없어요.**",
        `이 판의 2턴을 볼게요. ${explainVoid(free, { kind: "suit", suit: "D" })}`,
        "이것을 없다고 잘못 알면, 그 사람이 따라 낼 수 있는데도 간을 칠 거라고 보고 엉뚱한 무늬로 시작하게 돼요.",
      ],
      record: free.record,
    },
    ...VOID_PROBLEMS.free.map(quizStep),
    {
      kind: "explain",
      title: "조커나 마이티로 시작한 턴",
      body: [
        "조커로 시작한 턴은 **조커를 낸 사람이 정한 무늬가 선 무늬**예요. 표에서 조커 위에 「선 ◆」처럼 보이는 무늬예요. 그 무늬를 따라 내지 않은 사람은 마이티를 낸 사람만 빼고 그 무늬가 없어요.",
        `이 판의 4턴을 볼게요. ${explainVoid(lead, { kind: "suit", suit: "D" })} 조커를 낸 지호는 아무 무늬로나 정할 수 있어서, ◆가 있는지 알 수 없어요.`,
        "마이티로 시작한 턴은 **마이티의 무늬가 선 무늬**예요. 마이티 ♠A로 시작한 턴에 ♠를 따라 내지 않은 사람은 조커를 낸 사람만 빼고 ♠가 없어요.",
        `이 판의 2턴이 그래요. ${sureOf(lead, 3)}`,
        "조커로 시작하며 무늬를 기루다로 정한 턴을 보면 누가 이제 간을 칠 수 없는지 알 수 있어요.",
      ],
      record: lead.record,
    },
    ...VOID_PROBLEMS.named.map(quizStep),
    {
      kind: "explain",
      title: "조커콜로 알기",
      body: [
        "표준 규칙에서는 조커콜을 당하면 조커가 있는 사람은 조커만 낼 수 있어요. 마이티도 대신 낼 수 없어요. 그래서 **조커콜에 조커를 내지 않은 사람은 조커가 없어요.** 조커 대신 마이티를 내도 되는 규칙이라면, 마이티를 낸 사람에게 조커가 없는지는 알 수 없어요.",
        "표준 규칙에서는 첫 턴에 조커를 낼 수 없지만, 조커콜을 당하면 첫 턴이라도 내야 해요.",
        `이 판의 4턴을 볼게요. ${explainVoid(joker, { kind: "joker" })}`,
        "「조커콜」을 외치지 않고 낸 조커콜 카드는 보통 카드와 같아서 알려 주는 것이 없어요. 표에는 「조커콜」 대신 「선」이 있어요.",
        "조커가 없는 사람을 알면 내 높은 카드를 누가 조커로 이길 수 있는지 좁힐 수 있어요.",
      ],
      record: joker.record,
    },
    ...VOID_PROBLEMS.called.map(quizStep),
    {
      kind: "explain",
      title: "조커콜 없이 알기",
      body: [
        "조커콜이 없어도 알 수 있는 턴이 하나 있어요. 표준 규칙에서는 마지막인 10턴에 조커를 낼 수 없어서, 조커가 있으면 바로 앞인 **9턴에는 반드시 조커를 내야 해요.** 9턴에 다른 카드를 낸 사람은 선이라도 조커가 없어요.",
        "주공이 프렌드로 부른 카드도 봐요. **주공은 자기에게 없는 카드만 부를 수 있어요.** 조커를 불렀으면 주공에게는 조커가 없어요.",
        `이 판에서 둘 다 볼 수 있어요. ${explainVoid(ninth, { kind: "joker" })}`,
        "조커가 이미 나왔거나 내 손에 있으면 다른 사람에게는 없어요.",
        "그 밖의 턴에는 조커를 아껴 두었을 수 있어서, 내지 않은 것으로는 알 수 없어요. 그래도 조커가 없는 사람을 하나씩 지워 가면 누가 조커로 턴을 가져갈 수 있는지 좁혀져요.",
      ],
      record: ninth.record,
    },
    ...VOID_PROBLEMS.uncalled.map(quizStep),
    {
      kind: "explain",
      title: "마이티가 없는 사람",
      body: [
        "마이티는 꼭 내야 하는 때가 거의 없어서 끝까지 아껴 둘 수 있어요. **마이티를 내지 않았다고 마이티가 없는 것은 아니에요.**",
        "그래도 알 수 있는 때가 있어요. 마이티 ♠A도 ♠ 카드예요. ♠가 마이티 한 장뿐이어도 ♠로 시작한 턴에는 마이티나 조커를 내야 해요. 그래서 **마이티 무늬를 따라 내지 않은 사람은 조커를 낸 사람만 빼고 마이티도 없어요.** 조커를 낸 사람은 마이티를 쥐고 있을 수 있어요.",
        `이 판을 볼게요. ${explainVoid(mighty, { kind: "mighty" })}`,
        "조커와 마찬가지로 주공이 마이티를 프렌드로 불렀으면 주공에게는 마이티가 없어요. 마이티가 이미 나왔거나 내 손에 있어도 다른 사람에게는 없어요.",
        "마이티가 없는 사람이 늘수록 누가 마이티를 쥐었는지 좁혀져요. 내 조커와 기루다를 이길 사람이 누구인지 알 수 있어요.",
      ],
      record: mighty.record,
    },
    ...VOID_PROBLEMS.mighty.map(quizStep),
  ];
}

/** id는 정답 화면 자리를 정하는 씨앗이기도 하다(answer-slots.ts) */
export const voidLesson = (): Lesson =>
  lazyLesson<Lesson>(
    {
      id: "void-read",
      title: "없는 무늬 알아내기",
      summary: "따라 내지 않은 기록에서 누구에게 무엇이 없는지 찾기",
    },
    buildSteps,
  );
