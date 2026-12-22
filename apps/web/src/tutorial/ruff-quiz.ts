/*
 * 마이티 초급 5 「간과 흘리기, 점수 싣기」 문제의 셈(docs/60-curriculum-mighty.md 초급 5). 지금 하는 턴 하나만 본다: 내가 이 카드를
 * 내면 이 턴을 어느 편이 가져가고, 점수 카드가 몇 장 오가나. 뒤 턴까지 봐야 하는 판단은 여기서 셈하지 않는다.
 * 정답은 모든 개념을 아는 셈(`FULL`), 오답은 개념 하나만 모르는 셈과 이름 붙은 틀린 생각이 낸 답뿐이다.
 */
import {
  type Card,
  fullDeck,
  isJoker,
  isPointCard,
  type Kiruda,
  leadSuitOf,
  mightyOf,
  playableCards,
  rankOf,
  rankPower,
  suitOf,
  trickWinnerIndex,
} from "@game/mighty-engine";

import { cardLabel } from "@/game/terms";
import { ME, RECORD_RULES, type RecordScene } from "./mighty-record";
import { playsOf, type RecordedPlay } from "./trick-record";

/**
 * 가르치는 개념
 * - pot: 이긴 편은 상대편이 낸 점수 카드까지 그 턴의 점수 카드를 모두 가져간다
 * - own: 내가 낸 점수 카드도 이긴 편이 가져간다(같은 편이 이기면 우리 것, 상대편이 이기면 상대 것)
 * - beat: 지금 이기는 카드보다 높기만 하면 이긴다(가장 높은 카드일 필요가 없다)
 * - overcut: 앞사람이 기루다를 냈으면 그보다 높은 기루다라야 이긴다
 * - side: 같은 편이 이기면 우리 편이 가져간다
 * - chief: 프렌드가 드러나기 전에도 주공은 여당이다 · hidden: 드러나기 전에는 다른 사람이 같은 편인지 모를 수 있다
 * - self: 프렌드 카드가 내 손에 있으면 나는 내가 프렌드인 것을 안다 · alone: 노프렌드면 주공 말고는 모두 야당이다
 * - behind: 뒤에 남은 사람이 더 센 카드를 내면 이기는 사람이 바뀐다
 * - top: 마이티는 뒤에 누가 남아도 이긴다
 * - mates: 뒤에 남은 사람이 모두 지금 이기는 사람과 한편이면 어느 편이 가져갈지는 바뀌지 않는다
 */
export const RUFF_CONCEPTS = [
  "pot",
  "own",
  "beat",
  "overcut",
  "side",
  "chief",
  "hidden",
  "self",
  "alone",
  "behind",
  "top",
  "mates",
] as const;
export type RuffConcept = (typeof RUFF_CONCEPTS)[number];
export type Knows = ReadonlySet<RuffConcept>;
export const FULL: Knows = new Set(RUFF_CONCEPTS);
/** 그 개념만 모르는 앎. 물음이 알려 준 개념(`tells`)은 누구나 안다 */
export const without = (
  c: RuffConcept,
  tells: readonly RuffConcept[] = [],
): Knows => new Set(RUFF_CONCEPTS.filter((x) => x !== c || tells.includes(x)));

/**
 * 묻는 것
 * - points: 그 카드를 내면 우리 편이 이 턴에서 가져가는 점수 카드 장수 · cheapest: 이 턴을 이기는 카드 가운데 가장 낮은 것
 * - carry: 내면 우리 편이 이 턴을 가져가는 카드 모두 · best: 이 턴의 점수 카드만 볼 때 우리 편에 가장 좋은 카드 모두
 * - side: 그 카드를 내면 이 턴을 가져가는 편
 */
export type RuffAsked =
  | { kind: "points"; card: Card }
  | { kind: "cheapest" }
  | { kind: "carry" }
  | { kind: "best" }
  | { kind: "side"; card: Card };

export type Side = "ours" | "theirs" | "unsure";
export type RuffValue = number | readonly Card[] | Side;

export const SIDE_TEXT: Record<Side, string> = {
  ours: "우리 편",
  theirs: "상대편",
  unsure: "아직 알 수 없어요",
};

/* ---------- 지금 턴 ---------- */

export const kirudaIn = ({ view }: RecordScene): Kiruda =>
  view.goal?.kiruda ?? "NT";
export const mightyIn = (scene: RecordScene): Card =>
  mightyOf(RECORD_RULES, kirudaIn(scene));

const ctxOf = (scene: RecordScene) => ({
  rules: RECORD_RULES,
  kiruda: kirudaIn(scene),
  trickIndex: scene.view.trickIndex,
});

const trickOf = ({ view }: RecordScene, more: readonly Card[] = []) => ({
  cards: [...(view.trick?.plays ?? []).map((p) => p.card), ...more],
  jokerSuit: view.trick?.jokerSuit ?? null,
  jokerCalled: view.trick?.jokerCalled ?? false,
});

/** 이번 턴에 나온 카드 */
export const playsNow = ({ view }: RecordScene): readonly RecordedPlay[] =>
  view.trick?.plays ?? [];

export const leadSuitIn = (scene: RecordScene) => leadSuitOf(trickOf(scene));

/** 지금 낼 수 있는 카드(표에 보이는 손 차례) */
export function playableIn(scene: RecordScene): Card[] {
  const can = playableCards(ctxOf(scene), scene.view.hand, trickOf(scene));
  return scene.record.hand.filter((c) => can.includes(c));
}

/** 나 다음에 낼 사람들 */
export const behindIn = (scene: RecordScene): number[] => {
  const seats = scene.record.seats.map((_, i) => i);
  const done = playsNow(scene).map((p) => p.seat);
  return seats.filter((s) => s !== ME && !done.includes(s));
};

/** 내가 내기 전에 이기고 있는 카드 */
export function holderNow(scene: RecordScene): RecordedPlay {
  const trick = trickOf(scene);
  return playsNow(scene)[trickWinnerIndex(ctxOf(scene), trick)] as RecordedPlay;
}

const truePlay = (scene: RecordScene, card: Card): RecordedPlay =>
  trickWinnerIndex(ctxOf(scene), trickOf(scene, [card])) ===
  playsNow(scene).length
    ? { seat: ME, card }
    : holderNow(scene);

/** 내가 그 카드를 낸 뒤 이기고 있는 카드 */
export function holderAfter(
  scene: RecordScene,
  card: Card,
  knows: Knows = FULL,
): RecordedPlay {
  const now = holderNow(scene);
  const kiruda = kirudaIn(scene);
  const special = (c: Card) => isJoker(c) || c === mightyIn(scene);
  if (
    !knows.has("overcut") &&
    suitOf(card) === kiruda &&
    leadSuitIn(scene) !== kiruda &&
    !special(now.card)
  )
    return { seat: ME, card };
  const after = truePlay(scene, card);
  if (knows.has("beat") || after.seat !== ME || special(card)) return after;
  if (suitOf(card) !== leadSuitIn(scene)) return after;
  // 선 무늬를 따라 낼 때는 손에서 가장 높은 카드라야 이긴다고 본다
  const higher = playableIn(scene).some(
    (c) =>
      !special(c) &&
      suitOf(c) === suitOf(card) &&
      rankPower(c) > rankPower(card),
  );
  return higher ? now : after;
}

/** 뒤에 낼 사람이 이기는 길: 마이티, 조커, (더 높은) 기루다, 더 높은 선 무늬 */
export type BeaterKind = "mighty" | "joker" | "kiruda" | "lead";
const BEATER_KINDS: readonly BeaterKind[] = [
  "mighty",
  "joker",
  "kiruda",
  "lead",
];

/**
 * 내가 그 카드를 낸 뒤 뒤에 낼 사람이 내면 이기는 카드를, 그래서 가져가는 편이 바뀔 수 있는 것(`turn`)과 이겨도 가져가는 편은
 * 그대로인 것(`keep`)으로 나눈다. 프렌드 카드를 내면 그 사람이 프렌드인 것이 드러난다. 내가 본 카드(내 손, 이미 나온 카드,
 * 내가 묻은 카드)와 첫 턴·끝 턴에 낼 수 없는 조커는 뺀다
 */
export function beatersIn(
  scene: RecordScene,
  card: Card,
): { turn: BeaterKind[]; keep: BeaterKind[] } {
  const { view, record } = scene;
  const kiruda = kirudaIn(scene);
  const seen = new Set<Card>([
    ...view.hand,
    ...(record.buried ?? []),
    ...playsOf(record).map((p) => p.card),
  ]);
  const edge = view.trickIndex === 0 || view.trickIndex === 9;
  const kindOf = (c: Card): BeaterKind => {
    if (c === mightyIn(scene)) return "mighty";
    if (isJoker(c)) return "joker";
    return suitOf(c) === kiruda ? "kiruda" : "lead";
  };
  const friend = view.friendDeclaration;
  const friendSide: Side = amRuling(scene) ? "ours" : "theirs";
  const sideWith = (c: Card, seat: number): Side =>
    friend?.kind === "card" && friend.card === c
      ? friendSide
      : sideOf(scene, seat);
  const now = sideOf(scene, holderAfter(scene, card).seat);
  const beaters = fullDeck()
    .filter((c) => !seen.has(c) && !(edge && isJoker(c)))
    .filter(
      (c) =>
        trickWinnerIndex(ctxOf(scene), trickOf(scene, [card, c])) ===
        playsNow(scene).length + 1,
    );
  const turn = new Set(
    beaters
      .filter((c) => behindIn(scene).some((s) => sideWith(c, s) !== now))
      .map(kindOf),
  );
  const all = new Set(beaters.map(kindOf));
  return {
    turn: BEATER_KINDS.filter((k) => turn.has(k)),
    keep: BEATER_KINDS.filter((k) => all.has(k) && !turn.has(k)),
  };
}

/* ---------- 편 ---------- */

/** 그 사람이 나와 같은 편인가 */
export function sideOf(
  scene: RecordScene,
  seat: number,
  knows: Knows = FULL,
): Side {
  if (seat === ME) return "ours";
  const side = relation(scene, seat, knows);
  return side === "ours" && !knows.has("side") ? "theirs" : side;
}

/** 내 손에 프렌드 카드가 있어 나만 내가 프렌드인 것을 안다 */
export const secretFriend = ({ view }: RecordScene): boolean =>
  view.friendDeclaration?.kind === "card" &&
  view.hand.includes(view.friendDeclaration.card);

export const isAlone = ({ view }: RecordScene): boolean =>
  view.friendDeclaration?.kind === "none";

/** 나는 여당인가 */
export const amRuling = (scene: RecordScene): boolean =>
  scene.view.declarer === ME ||
  secretFriend(scene) ||
  (scene.view.friendRevealed && scene.view.friend === ME);

function relation(scene: RecordScene, seat: number, knows: Knows): Side {
  const { view } = scene;
  const ruling = amRuling(scene);
  const same = (theyRule: boolean): Side =>
    theyRule === ruling ? "ours" : "theirs";
  const chief = seat === view.declarer;
  if (isAlone(scene))
    return chief || knows.has("alone") ? same(chief) : "unsure";
  if (view.friendRevealed) return same(chief || seat === view.friend);
  if (secretFriend(scene)) return knows.has("self") ? same(chief) : "unsure";
  if (chief) return knows.has("chief") ? same(true) : "unsure";
  return knows.has("hidden") ? "unsure" : same(false);
}

/** 내가 그 카드를 내면 이 턴을 가져가는 편 */
export function takerOf(
  scene: RecordScene,
  card: Card,
  knows: Knows = FULL,
): Side {
  const holder = holderAfter(scene, card, knows);
  const side = sideOf(scene, holder.seat, knows);
  const behind = behindIn(scene);
  if (behind.length === 0 || !knows.has("behind")) return side;
  if (knows.has("top") && holder.card === mightyIn(scene)) return side;
  if (
    knows.has("mates") &&
    behind.every((s) => sideOf(scene, s, knows) === side)
  )
    return side;
  return "unsure";
}

/** 그 카드를 내면 이 턴에서 우리 편과 상대편이 가져가는 점수 카드 장수 */
export function pointsOf(
  scene: RecordScene,
  card: Card,
  knows: Knows = FULL,
): { ours: number; theirs: number } {
  const taker = takerOf(scene, card, knows);
  const out = { ours: 0, theirs: 0 };
  const add = (side: Side) => {
    if (side !== "unsure") out[side] += 1;
  };
  for (const p of playsNow(scene))
    if (isPointCard(p.card))
      add(knows.has("pot") ? taker : sideOf(scene, p.seat, knows));
  if (isPointCard(card) && knows.has("own")) add(taker);
  return out;
}

export function ruffValue(
  scene: RecordScene,
  asked: RuffAsked,
  knows: Knows = FULL,
): RuffValue {
  const cards = playableIn(scene);
  switch (asked.kind) {
    case "points":
      return pointsOf(scene, asked.card, knows).ours;
    case "cheapest": {
      const wins = cards.filter(
        (c) => holderAfter(scene, c, knows).seat === ME,
      );
      return wins.slice(-1);
    }
    case "carry":
      return cards.filter((c) => takerOf(scene, c, knows) === "ours");
    case "best": {
      const gain = (c: Card) => {
        const { ours, theirs } = pointsOf(scene, c, knows);
        return ours - theirs;
      };
      const top = Math.max(...cards.map(gain));
      return cards.filter((c) => gain(c) === top);
    }
    case "side":
      return takerOf(scene, asked.card, knows);
  }
}

/** 답을 보기 글로 */
export function ruffOption(value: RuffValue): string {
  if (typeof value === "number") return `${value}장`;
  if (typeof value === "string") return SIDE_TEXT[value];
  return value.length === 0 ? "없어요" : value.map(cardLabel).join("·");
}

/* ---------- 이름 붙은 틀린 생각(개념 하나만 모르는 셈 말고) ---------- */

interface WrongIdea {
  name: string;
  value: (scene: RecordScene, asked: RuffAsked) => RuffValue | null;
}

const pick = (
  kinds: readonly RuffAsked["kind"][],
  choose: (scene: RecordScene, asked: RuffAsked) => RuffValue,
): WrongIdea["value"] => {
  return (scene, asked) =>
    kinds.includes(asked.kind) ? choose(scene, asked) : null;
};

export const RUFF_WRONG: readonly WrongIdea[] = [
  {
    name: "10을 점수 카드로 세지 않는다",
    value: pick(
      ["points"],
      (scene) =>
        playsNow(scene).filter(
          (p) => isPointCard(p.card) && rankOf(p.card) !== "10",
        ).length,
    ),
  },
  {
    name: "점수 카드만이 아니라 나온 카드를 모두 센다",
    value: pick(["points"], (scene) => playsNow(scene).length + 1),
  },
  {
    name: "이기는지 보지 않고 가장 낮은 카드를 고른다",
    value: pick(["cheapest"], (scene) => playableIn(scene).slice(-1)),
  },
  {
    name: "이길 수 있으면 이기는 것이 가장 좋다고 본다",
    value: pick(["best"], (scene) =>
      playableIn(scene).filter((c) => truePlay(scene, c).seat === ME),
    ),
  },
  {
    name: "점수 카드는 늘 내는 것이 좋다고 본다",
    value: pick(["best"], (scene) => playableIn(scene).filter(isPointCard)),
  },
  {
    name: "점수 카드는 늘 아끼는 것이 좋다고 본다",
    value: pick(["best"], (scene) =>
      playableIn(scene).filter((c) => !isPointCard(c)),
    ),
  },
  {
    name: "점수 카드를 내야 우리 편이 가져간다고 본다",
    value: pick(["carry"], (scene) => playableIn(scene).filter(isPointCard)),
  },
  {
    name: "아무 카드나 내도 된다고 본다",
    value: pick(["carry"], playableIn),
  },
  {
    name: "내가 이기지 못하거나 뒤에 사람이 남으면 상대편이 가져간다고 본다",
    value: pick(["side"], (scene, asked) =>
      asked.kind === "side" &&
      behindIn(scene).length === 0 &&
      truePlay(scene, asked.card).seat === ME
        ? "ours"
        : "theirs",
    ),
  },
  {
    name: "프렌드가 드러나지 않았거나 뒤에 사람이 남으면 늘 알 수 없다고 본다",
    value: pick(["side"], () => "unsure"),
  },
  {
    name: "야당의 눈으로만 봐서 주공만 상대편이라고 본다",
    value: pick(["side"], (scene, asked) =>
      asked.kind === "side" &&
      holderAfter(scene, asked.card).seat === scene.view.declarer
        ? "theirs"
        : "ours",
    ),
  },
  {
    name: "여당의 눈으로만 봐서 주공이 이기면 우리 편이라고 본다",
    value: pick(["side"], (scene, asked) =>
      asked.kind === "side" &&
      holderAfter(scene, asked.card).seat === scene.view.declarer
        ? "ours"
        : "theirs",
    ),
  },
];

/** 보기: 정답과 틀린 생각이 낸 답. 같은 글은 합친다. 장수는 작은 것부터, 그 밖은 정답이 먼저다(화면에서 섞는다) */
export function ruffOptions(
  scene: RecordScene,
  asked: RuffAsked,
  tells: readonly RuffConcept[] = [],
): { options: string[]; answer: number; ordered: boolean } {
  const right = ruffValue(scene, asked);
  const values = [
    right,
    ...RUFF_CONCEPTS.map((c) => ruffValue(scene, asked, without(c, tells))),
    ...RUFF_WRONG.map((w) => w.value(scene, asked)),
  ]
    .filter((v): v is RuffValue => v !== null)
    // 가장 좋은 카드를 묻는데 「없어요」는 보기가 되지 못한다(이길 카드가 없으면 이기려는 생각은 고를 카드가 없다)
    .filter((v) => asked.kind !== "best" || (v as readonly Card[]).length > 0);
  const ordered = typeof right === "number";
  if (ordered) values.sort((a, b) => Number(a) - Number(b));
  const options = [...new Set(values.map(ruffOption))];
  return { options, answer: options.indexOf(ruffOption(right)), ordered };
}
