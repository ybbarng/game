/*
 * 하트 중급 2 「없는 무늬와 넘긴 카드로 알아내기」 문제의 셈(docs/60-curriculum-hearts.md 중급 2). 판 기록 장면에서 누구에게 어느
 * 무늬가 없는지, 못 본 카드를 누가 쥘 수 있는지, 그래서 내가 시작하면 누가 점수 카드를 버릴 수 있는지를 정한다.
 * 정답은 모든 개념을 아는 셈(`FULL`), 오답은 개념 하나만 모르는 셈과 이름 붙은 틀린 셈이 낸 값뿐이다.
 */
import { heartsDeck, isPenaltyCard } from "@game/hearts-engine";
import { type Card, type Suit, suitOf } from "@game/mighty-engine";

import { SUIT_SYMBOL } from "@/game/terms";
import { notIn } from "@/tutorial/record-count";
import { inSuit, missedFollows, playsOf } from "@/tutorial/trick-record";

import { receiverOf } from "./count-quiz";
import { type HeartsScene, ME } from "./hearts-record";
import { SEAT_NAMES } from "./tutorial-tricks";

/**
 * 가르치는 개념
 * - follow: 선 무늬를 따라 내지 않은 사람은 그 무늬가 없다 · stays: 턴을 먹어도 카드가 손에 들어오지 않아 끝까지 없다
 * - more: 그 무늬를 낸 적이 있어도 더 있는지는 모른다 · choice: 하트나 ♠Q를 버리지 않은 것으로는 없는지 모른다
 * - counted: 13장이 다 보인 무늬는 세 사람 모두 없다 · unbroken: 하트가 깨지기 전에 하트로 시작한 사람은 하트만 남았다
 * - broken: 하트가 이미 깨진 뒤에 하트로 시작한 것은 아무것도 알려 주지 않는다
 * - alone: 못 본 카드는 그 무늬가 없는 사람을 뺀 나머지가 쥐고 있다
 * - passed: 내가 넘긴 카드가 아직 나오지 않았으면 받은 사람에게 그 무늬가 있다(이미 나왔으면 more와 같다)
 * - last: 그 무늬의 못 본 카드가 내가 넘긴 것뿐이면 받지 않은 두 사람에게는 그 무늬가 없다
 * - dump: 선 무늬가 없으면 점수 카드도 버릴 수 있다 · must: 선 무늬가 있으면 따라 내야 해서 버릴 수 없다
 */
export const VOID_CONCEPTS = [
  "follow",
  "stays",
  "more",
  "choice",
  "counted",
  "unbroken",
  "broken",
  "alone",
  "passed",
  "last",
  "dump",
  "must",
] as const;
export type VoidConcept = (typeof VOID_CONCEPTS)[number];
export type Knows = ReadonlySet<VoidConcept>;
export const FULL: Knows = new Set(VOID_CONCEPTS);

/** 그 개념만 모르는 앎. 물음이 알려 준 개념(`tells`)은 모를 수 없다 */
export const without = (
  concept: VoidConcept,
  tells: readonly VoidConcept[] = [],
): Knows =>
  new Set(VOID_CONCEPTS.filter((c) => c !== concept || tells.includes(c)));

/**
 * 묻는 것: 그 무늬가 없는 것이 확실한 사람(who), 그 사람에게 없는 것이 확실한 무늬(what), 그 사람에게 그 무늬가 있는지(has),
 * 못 본 카드를 쥐고 있을 수 있는 사람(card), 내가 그 무늬로 시작하면 그 사람이 쥔 점수 카드를 버릴 수 있는지(dump)
 */
export type VoidAsked =
  | { kind: "who"; suit: Suit }
  | { kind: "what"; seat: number }
  /** `won`: 그 사람이 그 무늬가 든 턴을 먹은 턴 번호. 물음이 이것을 말해 준다 */
  | { kind: "has"; seat: number; suit: Suit; won?: number }
  | { kind: "card"; card: Card }
  | { kind: "dump"; seat: number; suit: Suit; card: Card };

export type Sure = "yes" | "no" | "unsure";
/** 답: 자리 번호들, 무늬들, 있는지·버릴 수 있는지 */
export type VoidValue = readonly number[] | readonly Suit[] | Sure;

export const OTHERS = SEAT_NAMES.map((_, i) => i).filter((s) => s !== ME);
/** 화면에서 무늬를 늘어놓는 차례 */
const SUIT_ORDER: readonly Suit[] = ["C", "D", "S", "H"];
const SUIT_SIZE = 13;

export const seenIn = ({ record }: HeartsScene): Set<Card> =>
  new Set([...playsOf(record).map((p) => p.card), ...record.hand]);

/** 못 본 카드(모두 다른 세 사람 손에 있다) */
export const unseenIn = (scene: HeartsScene): Card[] =>
  notIn(heartsDeck(), seenIn(scene));

/** 다른 세 사람이 선 무늬를 따라 내지 않은 기록 */
export function missesIn(scene: HeartsScene, knows: Knows = FULL) {
  if (!knows.has("follow")) return [];
  return missedFollows(scene.record).filter(
    (m) =>
      m.seat !== ME &&
      // 그 뒤에 그 무늬가 든 턴을 먹었으면 다시 생겼다고 여긴다
      (knows.has("stays") || !wonBack(scene, m.seat, m.suit, m.turn)),
  );
}

/** 그 턴 뒤에 그 무늬가 든 턴을 그 사람이 먹은 첫 턴(1부터) */
export function wonBack(
  { record }: HeartsScene,
  seat: number,
  suit: Suit,
  after: number,
): number | null {
  const at = record.tricks.findIndex(
    (t, i) =>
      i + 1 > after &&
      t.winner === seat &&
      t.plays.some((p) => suitOf(p.card) === suit),
  );
  return at < 0 ? null : at + 1;
}

/** 다른 사람이 하트로 시작한 턴. `broken`은 그 앞에 이미 하트가 나왔는지(하트가 깨졌는지) */
export function heartLeads({
  record,
}: HeartsScene): { seat: number; turn: number; broken: boolean }[] {
  const first = record.tricks.findIndex((t) =>
    t.plays.some((p) => suitOf(p.card) === "H"),
  );
  return record.tricks.flatMap((t, i) =>
    t.leadSuit === "H" && t.leader !== ME
      ? [{ seat: t.leader, turn: i + 1, broken: i > first }]
      : [],
  );
}

export const countedOut = (scene: HeartsScene, suit: Suit): boolean =>
  inSuit([...seenIn(scene)], suit).length === SUIT_SIZE;

/** 버릴 기회에 점수 카드가 아닌 카드를 버린 기록 */
export const spared = (scene: HeartsScene) =>
  missesIn(scene).filter((m) => !isPenaltyCard(m.card));

/** 그 무늬의 못 본 카드가 모두 내가 넘긴 것이다(받은 사람만 그 무늬를 쥔다) */
export function onlyKept(scene: HeartsScene, suit: Suit): boolean {
  const unseen = inSuit(unseenIn(scene), suit);
  return (
    unseen.length > 0 &&
    unseen.every((c) => scene.record.passed?.includes(c) ?? false)
  );
}

/** 그 사람에게 그 무늬가 없는 것이 확실한가 */
function lacks(
  scene: HeartsScene,
  seat: number,
  suit: Suit,
  knows: Knows,
): boolean {
  return (
    missesIn(scene, knows).some((m) => m.seat === seat && m.suit === suit) ||
    (knows.has("counted") && countedOut(scene, suit)) ||
    (knows.has("last") &&
      knows.has("passed") &&
      seat !== receiverOf(scene) &&
      onlyKept(scene, suit)) ||
    (knows.has("unbroken") &&
      suit !== "H" &&
      heartLeads(scene).some(
        (l) => l.seat === seat && !(knows.has("broken") && l.broken),
      )) ||
    (!knows.has("choice") &&
      suit === "H" &&
      spared(scene).some((m) => m.seat === seat))
  );
}

/** 내가 그 사람에게 넘긴 그 무늬 카드(아직 쥐고 있는 것만, 낸 것은 뺀다) */
export function keptBy(
  scene: HeartsScene,
  seat: number,
  suit: Suit,
  knows: Knows = FULL,
): Card[] {
  if (!knows.has("passed") || receiverOf(scene) !== seat) return [];
  return notIn(inSuit(scene.record.passed ?? [], suit), seenIn(scene));
}

export function hasSuit(
  scene: HeartsScene,
  seat: number,
  suit: Suit,
  knows: Knows = FULL,
): Sure {
  if (lacks(scene, seat, suit, knows)) return "no";
  if (keptBy(scene, seat, suit, knows).length > 0) return "yes";
  const rest = OTHERS.filter((s) => s !== seat);
  if (
    knows.has("alone") &&
    inSuit(unseenIn(scene), suit).length > 0 &&
    rest.every((s) => lacks(scene, s, suit, knows))
  )
    return "yes";
  const played = playsOf(scene.record).some(
    (p) => p.seat === seat && suitOf(p.card) === suit,
  );
  return !knows.has("more") && played ? "yes" : "unsure";
}

function holders(scene: HeartsScene, card: Card, knows: Knows): number[] {
  const suit = suitOf(card) as Suit;
  const kept = OTHERS.filter((s) =>
    keptBy(scene, s, suit, knows).includes(card),
  );
  if (kept.length > 0) return kept;
  // ♠Q나 하트가 있었으면 버릴 기회에 버렸을 것이라고 여긴다
  const wouldDump = (seat: number) =>
    !knows.has("choice") &&
    isPenaltyCard(card) &&
    spared(scene).some((m) => m.seat === seat);
  return OTHERS.filter(
    (s) =>
      !(knows.has("alone") && lacks(scene, s, suit, knows)) && !wouldDump(s),
  );
}

export function voidValue(
  scene: HeartsScene,
  asked: VoidAsked,
  knows: Knows = FULL,
): VoidValue {
  switch (asked.kind) {
    case "who":
      return OTHERS.filter((s) => lacks(scene, s, asked.suit, knows));
    case "what":
      return SUIT_ORDER.filter((s) => lacks(scene, asked.seat, s, knows));
    case "has":
      // 먹은 카드가 손에 들어온다고 여긴다
      if (asked.won && !knows.has("stays")) return "yes";
      return hasSuit(scene, asked.seat, asked.suit, knows);
    case "card":
      return holders(scene, asked.card, knows);
    case "dump": {
      const has = hasSuit(scene, asked.seat, asked.suit, knows);
      if (has === "unsure") return "unsure";
      return has === "yes"
        ? knows.has("must")
          ? "no"
          : "yes"
        : knows.has("dump")
          ? "yes"
          : "no";
    }
  }
}

const SURE_TEXT: Record<"has" | "dump", Record<Sure, string>> = {
  has: { yes: "꼭 있어요", no: "꼭 없어요", unsure: "알 수 없어요" },
  dump: {
    yes: "버릴 수 있어요",
    no: "버릴 수 없어요",
    unsure: "알 수 없어요",
  },
};

export function voidOption(asked: VoidAsked, value: VoidValue): string {
  if (typeof value === "string")
    return SURE_TEXT[asked.kind === "dump" ? "dump" : "has"][value];
  if (asked.kind === "what")
    return value.length === 0
      ? "확실한 무늬가 없어요"
      : (value as readonly Suit[]).map((s) => SUIT_SYMBOL[s]).join("·");
  if (value.length === 0) return "확실한 사람이 없어요";
  if (value.length === OTHERS.length) return "세 사람 모두";
  return (value as readonly number[]).map((s) => SEAT_NAMES[s]).join("·");
}

interface WrongIdea {
  name: string;
  value: (scene: HeartsScene, asked: VoidAsked) => VoidValue | null;
}

/** 이름 붙은 틀린 생각(개념 하나만 모르는 셈 말고) */
export const VOID_WRONG: readonly WrongIdea[] = [
  {
    name: "버린 카드의 무늬가 없다고 본다",
    value: (scene, asked) => {
      const misses = missesIn(scene);
      const seats = (suit: Suit | null) =>
        OTHERS.filter((s) =>
          misses.some((m) => m.seat === s && suitOf(m.card) === suit),
        );
      if (asked.kind === "who") return seats(asked.suit);
      if (asked.kind === "what")
        return SUIT_ORDER.filter((s) => seats(s).includes(asked.seat));
      if (asked.kind !== "card") return null;
      const wrong = seats(suitOf(asked.card));
      return wrong.length === 0
        ? null
        : OTHERS.filter((s) => !wrong.includes(s));
    },
  },
  {
    name: "아직 그 무늬를 낸 적이 없으면 없다고 본다",
    value: (scene, asked) => {
      const plays = playsOf(scene.record);
      const never = (seat: number, suit: Suit) =>
        !plays.some((p) => p.seat === seat && suitOf(p.card) === suit);
      switch (asked.kind) {
        case "who":
          return OTHERS.filter((s) => never(s, asked.suit));
        case "what":
          return SUIT_ORDER.filter((s) => never(asked.seat, s));
        case "has":
          return never(asked.seat, asked.suit) ? "no" : null;
        default:
          return null;
      }
    },
  },
  {
    name: "그 무늬를 낸 적이 있으면 더 있다고 본다",
    value: (scene, asked) => {
      const played = (seat: number, suit: Suit | null) =>
        playsOf(scene.record).some(
          (p) => p.seat === seat && suitOf(p.card) === suit,
        );
      if (asked.kind === "has")
        return played(asked.seat, asked.suit) ? "yes" : null;
      if (asked.kind === "dump")
        return played(asked.seat, asked.suit) ? "no" : null;
      return null;
    },
  },
  {
    name: "낸 카드가 그 무늬의 마지막 한 장이었다고 본다",
    value: ({ record }, asked) => {
      if (asked.kind === "who" || asked.kind === "card") return null;
      const own = playsOf(record).filter((p) => p.seat === asked.seat);
      const last = own.at(-1);
      if (asked.kind === "what") return last ? [suitOf(last.card) as Suit] : [];
      if (!own.some((p) => suitOf(p.card) === asked.suit)) return null;
      return asked.kind === "has" ? "no" : "yes";
    },
  },
  {
    name: "아직 낸 적이 없으니 손에 남아 있다고 본다",
    value: ({ record }, asked) =>
      asked.kind === "has" &&
      !playsOf(record).some(
        (p) => p.seat === asked.seat && suitOf(p.card) === asked.suit,
      )
        ? "yes"
        : null,
  },
  {
    name: "내가 넘긴 카드를 냈으니 그 무늬가 이제 없다고 본다",
    value: (scene, asked) => {
      if (asked.kind !== "has" && asked.kind !== "dump") return null;
      const mine = inSuit(scene.record.passed ?? [], asked.suit);
      return receiverOf(scene) === asked.seat &&
        mine.length > 0 &&
        notIn(mine, seenIn(scene)).length === 0
        ? asked.kind === "has"
          ? "no"
          : "yes"
        : null;
    },
  },
  {
    name: "넘긴 카드의 무늬는 못 본 것까지 모두 받은 사람이 쥐고 있다고 본다",
    value: (scene, asked) => {
      const receiver = receiverOf(scene);
      if (asked.kind !== "card" || receiver === null) return null;
      return inSuit(scene.record.passed ?? [], suitOf(asked.card) as Suit)
        .length > 0
        ? [receiver]
        : null;
    },
  },
  {
    name: "♠Q는 ♠로 시작한 턴에만, 하트는 깨진 뒤에만 낼 수 있다고 본다",
    value: (_scene, asked) => (asked.kind === "dump" ? "no" : null),
  },
  {
    name: "점수 카드는 언제든 버릴 수 있다고 본다",
    value: (_scene, asked) => (asked.kind === "dump" ? "yes" : null),
  },
  {
    name: "남의 손은 볼 수 없으니 기록으로도 모른다고 본다",
    value: (_scene, asked) =>
      asked.kind === "has" || asked.kind === "dump"
        ? "unsure"
        : asked.kind === "card"
          ? OTHERS
          : [],
  },
];

const MAX_OPTIONS = 4;

/** 보기: 정답과 틀린 생각이 낸 답. 같은 글은 합치고 정답이 먼저다(화면에서 섞는다). 넘치면 개념 하나를 모르는 셈을 먼저 남긴다 */
export function voidOptions(
  scene: HeartsScene,
  asked: VoidAsked,
  tells: readonly VoidConcept[],
): string[] {
  const values = [
    voidValue(scene, asked),
    ...VOID_CONCEPTS.map((c) => voidValue(scene, asked, without(c, tells))),
    ...VOID_WRONG.map((w) => w.value(scene, asked)),
  ].filter((v): v is VoidValue => v !== null);
  return (
    [...new Set(values.map((v) => voidOption(asked, v)))]
      // 못 본 카드를 아무도 쥐지 않았다는 답은 말이 되지 않는다
      .filter((o) => asked.kind !== "card" || o !== "확실한 사람이 없어요")
      .slice(0, MAX_OPTIONS)
  );
}
