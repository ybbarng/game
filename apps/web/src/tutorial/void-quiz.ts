/*
 * 마이티 중급 2 「없는 무늬 알아내기」 문제의 셈(docs/60-curriculum-mighty.md 중급 2). 판 기록만으로 누가 어느 무늬가 없는지,
 * 누가 조커·마이티가 없는지 확실한 것만 고른다.
 * 정답은 모든 개념을 아는 셈(`FULL`), 오답은 개념 하나만 모르는 셈과 이름 붙은 틀린 생각이 낸 답뿐이다.
 */
import {
  type Card,
  isJoker,
  jokerCallOf,
  lastTrickIndex,
  mightyOf,
  SUITS,
  type Suit,
  suitOf,
} from "@game/mighty-engine";

import { SUIT_SYMBOL } from "@/game/terms";
import {
  ME,
  RECORD_RULES,
  type RecordScene,
  SEAT_NAMES,
} from "./mighty-record";
import { missedFollows, playsOf } from "./trick-record";

/**
 * 가르치는 개념
 * - follow: 선 무늬를 따라 내지 않은 사람은 그 무늬가 없다(기루다가 선일 때도 같다)
 * - free: 마이티·조커는 무늬가 있어도 낼 수 있어, 낸 사람의 무늬를 알려 주지 않는다
 * - named: 조커가 선이면 부른 무늬가 선 무늬다 · mightyLead: 마이티가 선이면 마이티의 무늬가 선 무늬다
 * - counted: 나온 것과 내 손, 내가 묻은 것을 더해 다 보인 무늬(나 조커·마이티)는 다른 사람에게 없다
 * - answer: 조커콜에는 조커가 있으면 반드시 내야 한다 · declared: 외치지 않은 조커콜 카드는 조커콜이 아니다
 * - ninth: 막구에는 조커를 낼 수 없어, 그 바로 앞 턴에는 조커가 있으면 반드시 내야 한다
 * - keep: 마이티를 내지 않은 것은 마이티가 없다는 뜻이 아니다
 * - mightySuit: 마이티도 제 무늬 카드라, 그 무늬를 따라 내지 않은 사람은 마이티도 없다
 * - friendCard: 주공은 자기에게 없는 카드만 프렌드로 부르니, 조커나 마이티를 불렀으면 주공에게는 그 카드가 없다
 *
 * 첫 턴을 기루다로 시작한 사람에게 다른 무늬가 없는 것은 드물어 설명만 하고 여기서는 셈하지 않는다. 그런 판을 문제로 쓰면
 * 정답을 따로 구하는 시험이 다르다고 알린다
 */
export const VOID_CONCEPTS = [
  "follow",
  "counted",
  "free",
  "named",
  "mightyLead",
  "answer",
  "declared",
  "ninth",
  "keep",
  "mightySuit",
  "friendCard",
] as const;
export type VoidConcept = (typeof VOID_CONCEPTS)[number];
export type Knows = ReadonlySet<VoidConcept>;
export const FULL: Knows = new Set(VOID_CONCEPTS);
export const without = (c: VoidConcept): Knows =>
  new Set(VOID_CONCEPTS.filter((x) => x !== c));

/** 묻는 것: 그 무늬가 없는 사람, 그 사람에게 없는 무늬, 조커가 없는 사람, 마이티가 없는 사람 */
export type VoidAsked =
  | { kind: "suit"; suit: Suit }
  | { kind: "seat"; seat: number }
  | { kind: "joker" }
  | { kind: "mighty" };

/** 문제의 개념이 딛고 서는 앞 개념. 이것을 모르면 그 문제도 풀 수 없다 */
export function buildsOn(
  concept: VoidConcept,
  asked: VoidAsked,
): readonly VoidConcept[] {
  const lead: readonly VoidConcept[] = ["free", "named", "mightyLead"];
  // 마이티를 물으면 「아껴 둘 수 있다」부터 알아야 하고, 선 무늬에서 찾는 문제는 마이티 무늬를 봐야 한다
  if (asked.kind === "mighty" && concept !== "keep")
    return lead.includes(concept)
      ? ["keep", "follow", "mightySuit"]
      : concept === "mightySuit"
        ? ["keep", "follow"]
        : ["keep"];
  return lead.includes(concept) ? ["follow"] : [];
}

/** 답: 자리 번호들이나 무늬들(차례대로) */
export type VoidValue = readonly number[] | readonly Suit[];

export const OTHERS = SEAT_NAMES.map((_, i) => i).filter((s) => s !== ME);

export const mightyIn = ({ view }: RecordScene): Card =>
  mightyOf(RECORD_RULES, view.goal?.kiruda ?? "NT");
export const callCardIn = ({ view }: RecordScene): Card =>
  jokerCallOf(RECORD_RULES, view.goal?.kiruda ?? "NT");

/** 그 앎으로 찾은, 선 무늬를 따라 내지 않은 기록 */
export function missesIn(scene: RecordScene, knows: Knows = FULL) {
  if (!knows.has("follow")) return [];
  const free = (c: Card) =>
    knows.has("free") && (isJoker(c) || c === mightyIn(scene));
  return missedFollows(scene.record, free).filter((m) => {
    const lead = scene.record.tricks[m.turn - 1]?.plays[0]?.card;
    if (lead === undefined) return true;
    if (isJoker(lead)) return knows.has("named");
    return lead !== mightyIn(scene) || knows.has("mightyLead");
  });
}

/** 내가 볼 수 있는 카드: 나온 것, 내 손, 내가 묻은 것 */
export const seenIn = ({ record }: RecordScene): Card[] => [
  ...playsOf(record).map((p) => p.card),
  ...record.hand,
  ...(record.buried ?? []),
];

const SUIT_SIZE = 13;
/** 다 보여서 다른 사람에게 없는 무늬 */
export const countedOut = (scene: RecordScene): Suit[] =>
  SUITS.filter(
    (s) => seenIn(scene).filter((c) => suitOf(c) === s).length === SUIT_SIZE,
  );

/** 주공이 프렌드로 부른 카드가 이것이면 그 주공(내가 주공이면 물을 것이 없다) */
export function callerOf({ view }: RecordScene, card: Card): number[] {
  const friend = view.friendDeclaration;
  return friend?.kind === "card" &&
    friend.card === card &&
    view.declarer !== null &&
    view.declarer !== ME
    ? [view.declarer]
    : [];
}

/**
 * 조커를 내야만 하는 턴에 조커를 내지 않은 기록. `why`는 조커콜을 당했거나, 막구 바로 앞 턴이거나. 막구 바로 앞 턴에
 * 조커콜이 나오면 당한 사람은 조커콜로, 외친 선은 막구 규칙으로 안다
 */
export function jokerDenials(scene: RecordScene, knows: Knows = FULL) {
  return scene.record.tricks.flatMap((t, i) => {
    const called =
      t.called ||
      (!knows.has("declared") && t.plays[0]?.card === callCardIn(scene));
    const ninth = i === lastTrickIndex(RECORD_RULES) - 1 && knows.has("ninth");
    return t.plays.flatMap((p, at) => {
      if (isJoker(p.card)) return [];
      const why =
        called && knows.has("answer") && at > 0
          ? ("called" as const)
          : ninth
            ? ("ninth" as const)
            : null;
      return why ? [{ turn: i + 1, seat: p.seat, card: p.card, why }] : [];
    });
  });
}

const seatsIn = (seats: readonly number[]) =>
  OTHERS.filter((s) => seats.includes(s));
const suitsIn = (suits: readonly (Suit | null)[]) =>
  SUITS.filter((s) => suits.includes(s));

export function voidValue(
  scene: RecordScene,
  asked: VoidAsked,
  knows: Knows = FULL,
): VoidValue {
  const misses = missesIn(scene, knows);
  const missedSuit = (suit: Suit | null) =>
    misses.filter((m) => m.suit === suit).map((m) => m.seat);
  const counted = knows.has("counted") ? countedOut(scene) : [];
  const seen = (card: Card) =>
    knows.has("counted") && seenIn(scene).includes(card);
  const caller = (card: Card) =>
    knows.has("friendCard") ? callerOf(scene, card) : [];
  switch (asked.kind) {
    case "suit":
      return counted.includes(asked.suit)
        ? OTHERS
        : seatsIn(missedSuit(asked.suit));
    case "seat":
      return suitsIn([
        ...misses.filter((m) => m.seat === asked.seat).map((m) => m.suit),
        ...counted,
      ]);
    case "joker":
      if (seen("JK")) return OTHERS;
      return seatsIn([
        ...jokerDenials(scene, knows).map((d) => d.seat),
        ...caller("JK"),
      ]);
    case "mighty": {
      const mighty = mightyIn(scene);
      if (!knows.has("keep") || seen(mighty)) return OTHERS;
      return seatsIn([
        ...(knows.has("mightySuit") ? missedSuit(suitOf(mighty)) : []),
        ...caller(mighty),
      ]);
    }
  }
}

/** 답을 보기 글로 */
export function voidOption(asked: VoidAsked, value: VoidValue): string {
  if (asked.kind === "seat")
    return value.length === 0
      ? "확실한 무늬가 없어요"
      : (value as readonly Suit[]).map((s) => SUIT_SYMBOL[s]).join("·");
  if (value.length === 0) return "확실한 사람이 없어요";
  if (value.length === OTHERS.length) return "네 사람 모두";
  return (value as readonly number[]).map((s) => SEAT_NAMES[s]).join("·");
}

interface WrongIdea {
  name: string;
  value: (scene: RecordScene, asked: VoidAsked) => VoidValue | null;
}

/** 이름 붙은 틀린 생각(개념 하나만 모르는 셈 말고) */
export const VOID_WRONG: readonly WrongIdea[] = [
  {
    name: "낸 카드의 무늬가 없다고 본다",
    value: (scene, asked) => {
      const misses = missesIn(scene);
      if (asked.kind === "suit")
        return seatsIn(
          misses
            .filter((m) => suitOf(m.card) === asked.suit)
            .map((m) => m.seat),
        );
      if (asked.kind !== "seat") return null;
      return suitsIn(
        misses.filter((m) => m.seat === asked.seat).map((m) => suitOf(m.card)),
      );
    },
  },
  {
    name: "아직 그 무늬를 낸 적이 없으면 없다고 본다",
    value: (scene, asked) => {
      const plays = playsOf(scene.record);
      const never = (seat: number, suit: Suit) =>
        !plays.some((p) => p.seat === seat && suitOf(p.card) === suit);
      if (asked.kind === "suit")
        return OTHERS.filter((s) => never(s, asked.suit));
      if (asked.kind !== "seat") return null;
      return SUITS.filter((s) => never(asked.seat, s));
    },
  },
  {
    name: "조커콜을 외친 사람도 조커가 없다고 본다",
    value: (scene, asked) =>
      asked.kind === "joker"
        ? seatsIn([
            ...jokerDenials(scene).map((d) => d.seat),
            ...scene.record.tricks.filter((t) => t.called).map((t) => t.leader),
          ])
        : null,
  },
  {
    name: "조커콜에 조커 대신 마이티를 낼 수 있다고 본다",
    value: (scene, asked) =>
      asked.kind === "joker"
        ? seatsIn(
            jokerDenials(scene)
              .filter((d) => d.card !== mightyIn(scene))
              .map((d) => d.seat),
          )
        : null,
  },
  {
    name: "내지 않은 사람은 모두 그 카드가 없다고 본다",
    value: (_scene, asked) =>
      asked.kind === "joker" || asked.kind === "mighty" ? OTHERS : null,
  },
  {
    name: "선 무늬를 한 번이라도 따라 내지 않은 사람은 조커나 마이티도 없다고 본다",
    value: (scene, asked) =>
      asked.kind === "joker" || asked.kind === "mighty"
        ? seatsIn(missesIn(scene).map((m) => m.seat))
        : null,
  },
];

/** 보기: 정답과 틀린 생각이 낸 답. 같은 글은 합치고 정답이 먼저다(화면에서 섞는다) */
export function voidOptions(scene: RecordScene, asked: VoidAsked): string[] {
  const values = [
    voidValue(scene, asked),
    ...VOID_CONCEPTS.map((c) => voidValue(scene, asked, without(c))),
    ...VOID_WRONG.map((w) => w.value(scene, asked)),
  ].filter((v): v is VoidValue => v !== null);
  return [...new Set(values.map((v) => voidOption(asked, v)))];
}
