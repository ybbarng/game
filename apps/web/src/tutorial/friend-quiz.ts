/*
 * 마이티 중급 4 「프렌드는 누구일까」 문제의 셈(docs/60-curriculum-mighty.md 중급 4). 프렌드 카드가 아직 나오지 않은 판의 기록에서
 * 누가 프렌드일 수 있는지 좁히고, 남은 사람의 손에 있는 칸으로 확률을 셈한다.
 * 정답은 모든 개념을 아는 셈(`FULL`), 오답은 개념 하나만 모르는 셈과 이름 붙은 틀린 생각이 낸 답뿐이다.
 *
 * 규칙으로 확실한 것만 넣는다. 누가 왜 그 카드를 냈는지(점수를 실었다, 아껴 두었다)는 넣지 않는다. 다른 무늬가 없는 사람은 한 무늬까지만
 * 셈한다. 더 얽힌 판을 문제로 쓰면 정답을 따로 세는 시험이 다르다고 알린다.
 */
import { type Card, isJoker, isPointCard, suitOf } from "@game/mighty-engine";

import { ME, type RecordScene, SEAT_NAMES } from "./mighty-record";
import { separateValues } from "./odds-options";
import { type Layout, layoutOf } from "./odds-quiz";
import { inSuit } from "./trick-record";
import {
  jokerDenials,
  mightyIn,
  missesIn,
  OTHERS,
  FULL as VOID_FULL,
} from "./void-quiz";

/**
 * 가르치는 개념
 * - called: 주공은 자기 손에도 묻은 카드에도 없는 카드만 부른다. 주공은 프렌드가 아니고, 프렌드 카드는 묻히지 않았다
 * - mine: 프렌드 카드가 내 손에 있으면 내가 프렌드다
 * - follow: 마이티가 아닌 프렌드 카드의 무늬를 따라 내지 않은 사람은 프렌드가 아니다(마이티는 mightySuit)
 * - suit: 다른 무늬를 따라 내지 않은 것은 프렌드 카드와 상관없다
 * - free: 마이티나 조커를 내서 따라 내지 않은 사람은 그 무늬가 있을 수도 있다
 * - mightySuit: 마이티도 제 무늬 카드라, 그 무늬를 따라 내지 않은 사람은 마이티가 없다
 * - jokerSuit: 조커는 무늬가 없어, 무엇을 따라 내지 않았는지는 상관없다
 * - answer: 조커콜을 당하고 조커를 내지 않은 사람은 조커가 없다
 * - ninth: 9턴에 조커를 내지 않은 사람은 조커가 없다
 * - left: 다른 사람이 모두 아니면, 카드가 나오지 않았어도 남은 한 사람이 프렌드다
 * - act: 점수를 실어 준 것 같은 행동은 증거가 아니다
 * - size: 남은 사람의 손에 든 장수가 다르면 확률도 다르다
 * - filled: 다른 무늬가 없는 사람의 칸에는 프렌드 카드가 있기 더 쉽다
 */
export const FRIEND_CONCEPTS = [
  "called",
  "mine",
  "follow",
  "suit",
  "free",
  "mightySuit",
  "jokerSuit",
  "answer",
  "ninth",
  "left",
  "act",
  "size",
  "filled",
] as const;
export type FriendConcept = (typeof FRIEND_CONCEPTS)[number];
export type Knows = ReadonlySet<FriendConcept>;
export const FULL: Knows = new Set(FRIEND_CONCEPTS);
/** 그 개념만 모르는 앎. 물음이 알려 준 앞 개념(`tells`)은 누구나 안다 */
export const without = (
  c: FriendConcept,
  tells: readonly FriendConcept[] = [],
): Knows =>
  new Set(FRIEND_CONCEPTS.filter((x) => x !== c || tells.includes(x)));

/**
 * 묻는 것
 * - who: 지금 프렌드일 수 있는 사람 모두 · sure: 그 사람이 프렌드인가(맞다·아니다·알 수 없다)
 * - share: 그 사람이 프렌드일 확률 · more: 두 사람 가운데 프렌드일 확률이 더 높은 사람
 */
export type FriendAsked =
  | { kind: "who" }
  | { kind: "sure"; seat: number }
  | { kind: "share"; seat: number }
  | { kind: "more"; seats: readonly [number, number] };

/** 주공이 부른 프렌드 카드 */
export function friendCardOf({ view }: RecordScene): Card {
  const friend = view.friendDeclaration;
  if (friend?.kind !== "card") throw new Error("카드로 부른 프렌드가 아니다");
  return friend.card;
}

/** 프렌드 카드의 무늬로 시작한 턴에 다른 무늬를 낸 기록(마이티·조커를 낸 사람은 뺀다) */
export const friendMisses = (scene: RecordScene) => {
  const suit = suitOf(friendCardOf(scene));
  return suit === null
    ? []
    : missesIn(scene).filter((m) => m.suit === suit && m.seat !== ME);
};

/** 규칙으로 보아 프렌드 카드를 쥘 수 없는 사람들. 주공과 나는 넣지 않는다 */
function ruledOut(scene: RecordScene, knows: Knows): number[] {
  const card = friendCardOf(scene);
  const misses = missesIn(
    scene,
    knows.has("free")
      ? VOID_FULL
      : new Set([...VOID_FULL].filter((c) => c !== "free")),
  );
  if (isJoker(card)) {
    const denied = jokerDenials(scene).filter((d) =>
      knows.has(d.why === "called" ? "answer" : "ninth"),
    );
    return [...denied, ...(knows.has("jokerSuit") ? [] : misses)].map(
      (d) => d.seat,
    );
  }
  const own = knows.has(card === mightyIn(scene) ? "mightySuit" : "follow");
  return misses
    .filter((m) => (m.suit === suitOf(card) ? own : !knows.has("suit")))
    .map((m) => m.seat);
}

/** 지금 프렌드일 수 있는 사람 모두(자리 번호 차례) */
export function candidatesOf(
  scene: RecordScene,
  knows: Knows = FULL,
): number[] {
  if (knows.has("mine") && scene.record.hand.includes(friendCardOf(scene)))
    return [ME];
  const out = ruledOut(scene, knows);
  return OTHERS.filter(
    (s) =>
      !out.includes(s) && !(knows.has("called") && s === scene.view.declarer),
  );
}

/** 주공이 이긴 턴에 점수 카드를 낸 기록(주공은 뺀다). 끝나지 않은 턴은 보지 않는다 */
const allGifts = ({ record, view }: RecordScene) =>
  record.tricks.flatMap((t, i) =>
    t.winner === view.declarer
      ? t.plays.flatMap((p) =>
          p.seat !== view.declarer && isPointCard(p.card)
            ? [{ turn: i + 1, ...p }]
            : [],
        )
      : [],
  );
/** 나 말고 다른 사람이 주공에게 점수 카드를 낸 기록 */
export const gifts = (scene: RecordScene) =>
  allGifts(scene).filter((g) => g.seat !== ME);
/** 내가 주공에게 점수 카드를 낸 첫 기록 */
export const myGift = (scene: RecordScene) =>
  allGifts(scene).find((g) => g.seat === ME);
const gave = (scene: RecordScene, seat: number) =>
  gifts(scene).filter((g) => g.seat === seat).length;

export type Verdict = "friend" | "not" | "unsure";
export const VERDICT_TEXT: Record<Verdict, string> = {
  friend: "프렌드예요",
  not: "프렌드가 아니에요",
  unsure: "아직 알 수 없어요",
};

export function verdictOf(
  scene: RecordScene,
  seat: number,
  knows: Knows = FULL,
): Verdict {
  const all = candidatesOf(scene, knows);
  if (!all.includes(seat)) return "not";
  if (all.length === 1 && knows.has("left")) return "friend";
  return !knows.has("act") && gave(scene, seat) > 0 ? "friend" : "unsure";
}

/** 후보 가운데 다른 무늬가 없는 것이 확실한 사람과 그 무늬 */
export const emptyCandidates = (scene: RecordScene, l: Layout) => {
  const all = candidatesOf(scene);
  const own = suitOf(friendCardOf(scene));
  return l.voids.filter((v) => all.includes(v.seat) && v.suit !== own);
};

/**
 * 후보마다 프렌드 카드가 있을 무게. 다른 무늬가 없는 사람이 없으면 손에 든 장수 그대로다. 어떤 무늬가 없는 사람들의 칸은 나머지 무늬로만
 * 차므로, 그 사람들의 한 칸은 (나머지 칸 ÷ 그 무늬가 아닌 카드 가운데 나머지 칸에 놓일 장수)만큼 무겁다
 */
export function weightsOf(
  scene: RecordScene,
  knows: Knows = FULL,
  seats: readonly number[] = candidatesOf(scene, knows),
): { seat: number; weight: number }[] {
  const l = layoutOf(scene);
  const empty = knows.has("filled") ? emptyCandidates(scene, l)[0] : undefined;
  const holds = (seat: number) =>
    empty !== undefined &&
    l.voids.some((v) => v.seat === seat && v.suit === empty.suit);
  const filled = l.seats
    .filter((p) => holds(p.seat))
    .reduce((n, p) => n + p.size, 0);
  const others = l.unseen.length - filled;
  const fits = empty ? others - inSuit(l.unseen, empty.suit).length : others;
  return seats.map((seat) => {
    const size = knows.has("size")
      ? (l.seats.find((p) => p.seat === seat)?.size ?? 0)
      : 1;
    return { seat, weight: holds(seat) ? (size * others) / fits : size };
  });
}

/** 그 사람이 프렌드일 확률 */
export function shareOf(
  scene: RecordScene,
  seat: number,
  knows: Knows = FULL,
): number {
  const all = weightsOf(scene, knows);
  const sum = all.reduce((n, w) => n + w.weight, 0);
  const own = all.find((w) => w.seat === seat)?.weight ?? 0;
  if (knows.has("called")) return own / sum;
  // 부르는 규칙을 모르면 주공이 묻은 칸에도 있을 수 있다고 본다
  return own / (sum + layoutOf(scene).faceDown);
}

export const SAME = "두 사람이 똑같아요";

/** 두 후보 가운데 확률이 더 높은 사람. 물음이 두 사람 모두 프렌드일 수 있다고 알려 주므로 후보를 좁히는 개념은 묻지 않는다 */
export function moreOf(
  scene: RecordScene,
  seats: readonly [number, number],
  knows: Knows = FULL,
): string {
  const all = weightsOf(scene, knows, candidatesOf(scene));
  const [a, b] = seats.map(
    (s) => all.find((w) => w.seat === s)?.weight ?? 0,
  ) as [number, number];
  const gap = Math.abs(a - b) < 1e-9 ? 0 : a - b;
  const act = knows.has("act")
    ? 0
    : gave(scene, seats[0]) - gave(scene, seats[1]);
  const lean = gap || act;
  return lean === 0 ? SAME : nameOf(seats[lean > 0 ? 0 : 1]);
}

const nameOf = (seat: number) => SEAT_NAMES[seat] as string;

/** 사람들을 보기 글로 */
export const peopleText = (seats: readonly number[]): string =>
  seats.length === OTHERS.length ? "네 사람 모두" : seats.map(nameOf).join("·");

/* ---------- 이름 붙은 틀린 생각 ---------- */

/** 프렌드일 수 있는 사람을 묻는 문제의 틀린 생각 */
export const WHO_WRONG: readonly {
  name: string;
  value: (scene: RecordScene) => number[];
}[] = [
  {
    name: "주공이 이긴 턴에 점수 카드를 낸 사람만 고른다",
    value: (scene) => OTHERS.filter((s) => gave(scene, s) > 0),
  },
  {
    name: "프렌드 카드의 무늬로 시작한 턴에 그 카드를 내지 않은 사람은 없다고 본다",
    value: (scene) => {
      const suit = suitOf(friendCardOf(scene));
      const kept = scene.record.tricks
        .filter((t) => suit !== null && t.leadSuit === suit)
        .flatMap((t) => t.plays.map((p) => p.seat));
      return kept.length === 0
        ? []
        : candidatesOf(scene).filter((s) => !kept.includes(s));
    },
  },
  {
    name: "선 무늬를 한 번이라도 따라 내지 않은 사람은 모두 뺀다",
    value: (scene) => {
      const missed = missesIn(scene).map((m) => m.seat);
      return missed.length === 0
        ? []
        : candidatesOf(scene).filter((s) => !missed.includes(s));
    },
  },
  {
    name: "프렌드가 아닌 사람을 고른다",
    value: (scene) => {
      const all = candidatesOf(scene);
      return OTHERS.filter(
        (s) => !all.includes(s) && s !== scene.view.declarer,
      );
    },
  },
  {
    name: "내가 주공이 이긴 턴에 점수 카드를 냈으니 내가 프렌드라고 본다",
    value: (scene) => (myGift(scene) ? [ME] : []),
  },
  {
    name: "조커콜을 외친 사람은 조커가 없다고 본다",
    value: (scene) => {
      const callers = scene.record.tricks
        .filter((t) => t.called)
        .map((t) => t.leader);
      return callers.length === 0
        ? []
        : candidatesOf(scene).filter((s) => !callers.includes(s));
    },
  },
];

/** 확률을 묻는 문제의 틀린 생각 */
export const SHARE_WRONG: readonly {
  name: string;
  value: (scene: RecordScene, seat: number) => number | null;
}[] = [
  {
    name: "프렌드이거나 아니거나 둘 중 하나라 절반으로 본다",
    value: () => 1 / 2,
  },
  {
    name: "아닌 사람을 빼지 않고 네 사람 가운데 하나로 본다",
    value: () => 1 / OTHERS.length,
  },
  {
    name: "묻은 3장의 칸도 넣는다",
    value: (scene, seat) => {
      const { faceDown } = layoutOf(scene);
      const all = weightsOf(scene);
      const own = all.find((w) => w.seat === seat)?.weight ?? 0;
      return faceDown === 0
        ? null
        : own / (all.reduce((n, w) => n + w.weight, 0) + faceDown);
    },
  },
  {
    name: "프렌드가 아닐 확률을 답한다",
    value: (scene, seat) => 1 - shareOf(scene, seat),
  },
  {
    name: "한 장을 못 본 카드 장수로 나눈다",
    value: (scene) => 1 / layoutOf(scene).unseen.length,
  },
];

/* ---------- 보기 ---------- */

/** 정답과 틀린 생각이 낸 답. 아무도 남지 않는 답과, 물음이 나를 뺐을 때(`called`를 알려 줌) 내가 든 답은 보기로 쓰지 않는다 */
export function whoOptions(
  scene: RecordScene,
  tells: readonly FriendConcept[] = [],
): string[] {
  const values = [
    candidatesOf(scene),
    ...FRIEND_CONCEPTS.map((c) => candidatesOf(scene, without(c, tells))),
    ...WHO_WRONG.map((w) => w.value(scene)),
  ].filter(
    (v) => v.length > 0 && !(tells.includes("called") && v.includes(ME)),
  );
  return [...new Set(values.map(peopleText))];
}

/** 확률 보기, 작은 것부터. `leave`는 뺄 틀린 생각의 이름(보기에 없는 값을 셈한 사람이 가장 가까운 보기를 고를 수 있게) */
export function friendShareOptions(
  scene: RecordScene,
  seat: number,
  concept: FriendConcept,
  tells: readonly FriendConcept[] = [],
  leave: readonly string[] = [],
): { values: number[]; answer: number } {
  return separateValues(shareOf(scene, seat), [
    shareOf(scene, seat, without(concept, tells)),
    ...SHARE_WRONG.filter((w) => !leave.includes(w.name)).map((w) =>
      w.value(scene, seat),
    ),
    ...FRIEND_CONCEPTS.map((c) => shareOf(scene, seat, without(c, tells))),
  ]);
}
