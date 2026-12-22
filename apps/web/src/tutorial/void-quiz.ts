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
 * - named: 조커가 선이면 부른 무늬가 선 무늬다
 * - answer: 조커콜에는 조커가 있으면 반드시 내야 한다 · declared: 외치지 않은 조커콜 카드는 조커콜이 아니다
 * - ninth: 막구에는 조커를 낼 수 없어, 그 바로 앞 턴에는 조커가 있으면 반드시 내야 한다
 * - keep: 마이티를 내지 않은 것은 마이티가 없다는 뜻이 아니다
 * - mightySuit: 마이티도 제 무늬 카드라, 그 무늬를 따라 내지 않은 사람은 마이티도 없다
 */
export const VOID_CONCEPTS = [
  "follow",
  "free",
  "named",
  "answer",
  "declared",
  "ninth",
  "keep",
  "mightySuit",
] as const;
export type VoidConcept = (typeof VOID_CONCEPTS)[number];
export type Knows = ReadonlySet<VoidConcept>;
export const FULL: Knows = new Set(VOID_CONCEPTS);
export const without = (c: VoidConcept): Knows =>
  new Set(VOID_CONCEPTS.filter((x) => x !== c));

/** 앞 개념 위에 서는 개념. 그 앞 개념을 모르면 이 개념의 문제도 풀 수 없다 */
export const BUILDS_ON: Partial<Record<VoidConcept, readonly VoidConcept[]>> = {
  free: ["follow"],
  named: ["follow"],
  mightySuit: ["follow", "keep"],
};

/** 묻는 것: 그 무늬가 없는 사람, 그 사람에게 없는 무늬, 조커가 없는 사람, 마이티가 없는 사람 */
export type VoidAsked =
  | { kind: "suit"; suit: Suit }
  | { kind: "seat"; seat: number }
  | { kind: "joker" }
  | { kind: "mighty" };

/** 답: 자리 번호들이나 무늬들(차례대로) */
export type VoidValue = readonly number[] | readonly Suit[];

export const OTHERS = SEAT_NAMES.map((_, i) => i).filter((s) => s !== ME);

export const mightyIn = ({ view }: RecordScene): Card =>
  mightyOf(RECORD_RULES, view.goal?.kiruda ?? "NT");
const callCardIn = ({ view }: RecordScene): Card =>
  jokerCallOf(RECORD_RULES, view.goal?.kiruda ?? "NT");

/** 그 앎으로 찾은, 선 무늬를 따라 내지 않은 기록 */
export function missesIn(scene: RecordScene, knows: Knows = FULL) {
  if (!knows.has("follow")) return [];
  const free = (c: Card) =>
    knows.has("free") && (isJoker(c) || c === mightyIn(scene));
  return missedFollows(scene.record, free).filter((m) => {
    const lead = scene.record.tricks[m.turn - 1]?.plays[0]?.card;
    return knows.has("named") || lead === undefined || !isJoker(lead);
  });
}

/** 조커를 내야만 하는 턴에 조커를 내지 않은 기록. `why`는 조커콜을 당했거나, 막구 바로 앞 턴이거나 */
export function jokerDenials(scene: RecordScene, knows: Knows = FULL) {
  return scene.record.tricks.flatMap((t, i) => {
    const called =
      t.called ||
      (!knows.has("declared") && t.plays[0]?.card === callCardIn(scene));
    const denied = (why: "called" | "ninth", from: number) =>
      t.plays
        .slice(from)
        .filter((p) => !isJoker(p.card))
        .map((p) => ({ turn: i + 1, seat: p.seat, card: p.card, why }));
    if (called && knows.has("answer")) return denied("called", 1);
    if (i === lastTrickIndex(RECORD_RULES) - 1 && knows.has("ninth"))
      return denied("ninth", 0);
    return [];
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
    seatsIn(misses.filter((m) => m.suit === suit).map((m) => m.seat));
  switch (asked.kind) {
    case "suit":
      return missedSuit(asked.suit);
    case "seat":
      return suitsIn(
        misses.filter((m) => m.seat === asked.seat).map((m) => m.suit),
      );
    case "joker":
      return seatsIn(jokerDenials(scene, knows).map((d) => d.seat));
    case "mighty":
      if (!knows.has("keep")) return OTHERS;
      return knows.has("mightySuit") ? missedSuit(suitOf(mightyIn(scene))) : [];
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
