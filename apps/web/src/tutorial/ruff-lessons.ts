/*
 * 마이티 초급 5 「간과 흘리기, 점수 싣기」 단원(docs/60-curriculum-mighty.md 초급 5). 장면은 컴퓨터끼리 둔 판에서 내 차례를 골라
 * 나눠 준 패와 낸 카드만 적었고, 엔진이 다시 두어 만든다(mighty-record.ts). 노프렌드 판만 컴퓨터가 둔 판의 프렌드를 없음으로 바꿨다.
 * 정답·보기는 ruff-quiz.ts의 셈이다. 지금 턴 하나로 정해지는 것만 묻고, 뒤 턴까지 봐야 좋은지 아는 것은 정석이라고 설명한다.
 */
import { type Card, isJoker, isPointCard, suitOf } from "@game/mighty-engine";

import { cardLabel, SUIT_SYMBOL } from "@/game/terms";
import { copula, obj, ra, ro, subj, topic, wa } from "@/lib/josa";

import { lazyLesson } from "./lazy-lesson";
import type { Lesson, Step } from "./lessons";
import {
  ME,
  type RecordGame,
  type RecordScene,
  SEAT_NAMES,
  sceneOf,
} from "./mighty-record";
import {
  amRuling,
  type BeaterKind,
  beatersIn,
  behindIn,
  holderAfter,
  holderNow,
  isAlone,
  kirudaIn,
  leadSuitIn,
  mightyIn,
  playableIn,
  playsNow,
  type RuffAsked,
  type RuffConcept,
  ruffOptions,
  ruffValue,
  secretFriend,
  sideOf,
  takerOf,
} from "./ruff-quiz";
import { type AsksStandard, asStandard } from "./standard-rules";

/* ---------- 풀이 ---------- */

const nameOf = (seat: number) => SEAT_NAMES[seat] as string;
const list = (cards: readonly Card[]) => cards.map(cardLabel).join("·");
const SIDE_NAME = { ours: "우리 편", theirs: "상대편" } as const;

const friendCard = ({ view }: RecordScene): Card | null =>
  view.friendDeclaration?.kind === "card" ? view.friendDeclaration.card : null;

const cardName = (card: Card) =>
  isJoker(card) ? "프렌드 카드인 조커" : `프렌드 카드 ${cardLabel(card)}`;

/** 그 카드가 지금까지 나온 카드 가운데 가장 센 까닭 */
function strength(scene: RecordScene, card: Card): string {
  const label = cardLabel(card);
  if (card === mightyIn(scene)) return `마이티 ${ro(label)}`;
  if (isJoker(card)) return "조커로";
  if (suitOf(card) === kirudaIn(scene)) return `기루다 ${ro(label)}`;
  return ro(label);
}

/** 그 사람이 어느 편인지와 까닭 */
function sideLine(scene: RecordScene, seat: number): string {
  const { view } = scene;
  const who = nameOf(seat);
  const chief = view.declarer as number;
  const mine = amRuling(scene) ? "여당" : "야당";
  const card = friendCard(scene);
  if (isAlone(scene)) {
    if (chief === ME)
      return `노프렌드라 주공인 나 혼자 여당이에요. ${topic(who)} 야당이라 상대편이에요.`;
    return seat === chief
      ? `노프렌드라 주공인 ${who} 혼자 여당이에요. 나는 야당이라 ${topic(who)} 상대편이에요.`
      : `노프렌드라 주공인 ${nameOf(chief)} 말고는 모두 야당이에요. ${wa(who)} 나는 같은 편이에요.`;
  }
  if (view.friendRevealed) {
    const role =
      seat === chief ? "주공" : seat === view.friend ? "프렌드" : "야당";
    const same = sideOf(scene, seat) === "ours";
    if (same && role === "야당")
      return `${wa(who)} 나는 둘 다 야당이라 같은 편이에요.`;
    return `${topic(who)} ${role}, 나는 ${ra(chief === ME ? "주공" : mine)} ${copula(same ? "같은 편" : "상대편")}.`;
  }
  if (secretFriend(scene) && card)
    return `${subj(cardName(card))} 내 손에 있으니 내가 프렌드예요. ${
      seat === chief
        ? `주공인 ${topic(who)} 나와 같은 편이에요.`
        : `우리 편은 주공인 ${nameOf(chief)}뿐이라 ${topic(who)} 상대편이에요.`
    }`;
  if (seat === chief)
    return `프렌드는 아직 드러나지 않았지만 ${topic(who)} 주공이라 여당이에요. 나는 ${subj(cardName(card as Card))} 없으니 야당이고, ${topic(who)} 상대편이에요.`;
  return `${subj(cardName(card as Card))} 아직 나오지 않았어요. ${topic(who)} 프렌드일 수도 있고 야당일 수도 있어서, 우리 편인지 알 수 없어요.`;
}

/** 그 카드를 낸 뒤 누가 이기고 있나 */
function holderLine(scene: RecordScene, card: Card): string {
  const after = holderAfter(scene, card);
  const last = behindIn(scene).length === 0;
  if (after.seat === ME)
    return last
      ? `${obj(cardLabel(card))} 내면 내가 이겨요.`
      : `${obj(cardLabel(card))} 내면 지금은 내가 이기고 있어요.`;
  return last
    ? `${obj(cardLabel(card))} 내면 ${strength(scene, after.card)} ${subj(nameOf(after.seat))} 이겨요.`
    : `${obj(cardLabel(card))} 내도 지금은 ${strength(scene, after.card)} ${subj(nameOf(after.seat))} 이기고 있어요.`;
}

function explainSide(scene: RecordScene, card: Card): string {
  const { seat, card: top } = holderAfter(scene, card);
  const taker = takerOf(scene, card);
  const behind = behindIn(scene);
  const lines = [holderLine(scene, card)];
  if (behind.length === 0) {
    lines.push(sideLine(scene, seat));
    if (taker !== "unsure")
      lines.push(`그래서 ${subj(SIDE_NAME[taker])} 가져가요.`);
    return lines.join(" ");
  }
  const rest = behind.map(nameOf).join("·");
  if (top === mightyIn(scene))
    lines.push(
      `${subj(rest)} 뒤에 남았지만 마이티를 이길 카드는 없어요.`,
      sideLine(scene, seat),
      `그래서 ${subj(SIDE_NAME[taker as "ours"])} 가져가요.`,
    );
  else if (taker !== "unsure")
    lines.push(
      `뒤에 남은 사람은 ${copula(rest)}.`,
      ...behind.map((s) => sideLine(scene, s)),
      `${subj(rest)} 더 센 카드를 내서 이겨도 ${subj(SIDE_NAME[taker])} 가져가요.`,
    );
  else {
    const who = behind.map((s) =>
      sideOf(scene, s) === "unsure"
        ? `우리 편인지 모르는 ${nameOf(s)}`
        : `${SIDE_NAME[sideOf(scene, s) as "ours"]} ${nameOf(s)}`,
    );
    if (seat !== ME) lines.push(sideLine(scene, seat));
    lines.push(`그런데 뒤에 ${subj(who.join(", "))} 남았어요.`);
    lines.push(turnLine(scene, card, behind));
  }
  return lines.join(" ");
}

/** 뒤에 낼 사람이 무엇을 내면 가져가는 편이 바뀌고, 무엇을 내면 이겨도 그대로인지 */
function turnLine(
  scene: RecordScene,
  card: Card,
  behind: readonly number[],
): string {
  const now = sideOf(scene, holderAfter(scene, card).seat);
  const flipped = SIDE_NAME[now === "ours" ? "theirs" : "ours"];
  const unknown = behind.filter((s) => sideOf(scene, s) === "unsure");
  const role = amRuling(scene) ? "야당이고" : "프렌드이고";
  const [only] = unknown;
  const turn = beaterText(scene, card, "turn");
  if (only === undefined || behind.length > 1)
    return `${subj(behind.map(nameOf).join("·"))} ${turn} 내면 ${subj(flipped)} 가져가니, 아직 알 수 없어요.`;
  const keep = beatersIn(scene, card).keep;
  return [
    `${subj(nameOf(only))} ${role} ${turn} 내면 ${subj(flipped)} 가져가요.`,
    keep.length > 0
      ? `${beaterText(scene, card, "keep")} 내면 프렌드라서 그대로 ${subj(SIDE_NAME[now as "ours"])} 가져가요.`
      : "",
    "그래서 아직 알 수 없어요.",
  ]
    .filter(Boolean)
    .join(" ");
}

/** 뒤에 낼 사람이 내면 이기는 카드. 여럿이면 「마이티·더 높은 기루다 가운데 하나를」 */
export function beaterText(
  scene: RecordScene,
  card: Card,
  which: "turn" | "keep",
): string {
  const top = holderAfter(scene, card).card;
  const lead = leadSuitIn(scene);
  const nameOfKind: Record<BeaterKind, string> = {
    mighty: "마이티",
    joker: "조커",
    kiruda: suitOf(top) === kirudaIn(scene) ? "더 높은 기루다" : "기루다",
    lead: `더 높은 ${lead ? SUIT_SYMBOL[lead] : ""}`,
  };
  const names = beatersIn(scene, card)[which].map((kind) => nameOfKind[kind]);
  if (names.length === 0) return "";
  return names.length > 1
    ? `${names.join("·")} 가운데 하나를`
    : obj(names.join());
}

const pointsOut = (scene: RecordScene) =>
  playsNow(scene)
    .map((p) => p.card)
    .filter(isPointCard);

function explainPoints(scene: RecordScene, card: Card): string {
  const out = pointsOut(scene);
  const now = holderNow(scene);
  const mates = playsNow(scene).filter(
    (p) => isPointCard(p.card) && sideOf(scene, p.seat) === "theirs",
  );
  return [
    `${topic(cardLabel(card))} 기루다라 지금 이기는 ${nameOf(now.seat)}의 ${cardLabel(now.card)}보다 세요. 내가 이겨서 우리 편이 이 턴을 가져와요.`,
    `나온 점수 카드는 ${list(out)} ${out.length}장이에요. ${mates.map((p) => `상대편 ${subj(nameOf(p.seat))} 낸 ${cardLabel(p.card)}`).join(", ")}도 이긴 편이 가져가요.`,
    isPointCard(card)
      ? ""
      : `내가 낸 ${topic(cardLabel(card))} 점수 카드가 아니라 더하지 않아요.`,
  ]
    .filter(Boolean)
    .join(" ");
}

function explainCheapest(scene: RecordScene): string {
  const now = holderNow(scene);
  const cards = playableIn(scene);
  const wins = cards.filter((c) => holderAfter(scene, c).seat === ME);
  const loses = cards.filter((c) => !wins.includes(c));
  const best = wins.at(-1) as Card;
  return [
    `지금 이기는 카드는 ${nameOf(now.seat)}의 ${copula(cardLabel(now.card))}.`,
    `뒤에 낼 사람이 없으니 ${cardLabel(now.card)}보다 높기만 하면 이겨요. ${list(wins)} 가운데 가장 낮은 것은 ${copula(cardLabel(best))}.`,
    loses.length > 0
      ? `${topic(list(loses))} ${cardLabel(now.card)}보다 낮아서 이기지 못해요.`
      : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/** 낼 수 있는 카드를 내가 이기는 것과 지금 이기는 사람이 그대로 이기는 것으로 나눠 말한다 */
function explainCarry(scene: RecordScene): string {
  const now = holderNow(scene);
  const cards = playableIn(scene);
  const wins = cards.filter((c) => holderAfter(scene, c).seat === ME);
  const loses = cards.filter((c) => !wins.includes(c));
  const kiruda = kirudaIn(scene);
  const holder = nameOf(now.seat);
  const cut = suitOf(now.card) === kiruda && leadSuitIn(scene) !== kiruda;
  const low = loses.filter((c) => suitOf(c) === kiruda);
  const other = loses.filter((c) => suitOf(c) !== kiruda);
  if (cut)
    return [
      `${subj(holder)} 이미 기루다 ${ro(cardLabel(now.card))} 간을 쳤어요. ${sideLine(scene, now.seat)}`,
      `그보다 높은 기루다 ${obj(list(wins))} 내야 내가 이겨요.`,
      low.length > 0
        ? `${topic(list(low))} 기루다지만 ${cardLabel(now.card)}보다 낮아요.`
        : "",
      other.length > 0
        ? `${topic(list(other))} 기루다가 아니라서 이기지 못해요.`
        : "",
    ]
      .filter(Boolean)
      .join(" ");
  return [
    `${obj(list(wins))} 내면 내가 이기고, ${obj(list(loses))} 내면 ${strength(scene, now.card)} ${subj(holder)} 이겨요.`,
    sideLine(scene, now.seat),
    "그래서 무엇을 내도 우리 편이 가져가요.",
  ].join(" ");
}

/** 「점수 카드」 뒤에 붙인다: 한 장이면 「인 ◆A를」, 여럿이면 「인 ♣K·♣J 가운데 하나를」 */
const among = (cards: readonly Card[]) =>
  cards.length > 1
    ? `인 ${list(cards)} 가운데 하나를`
    : `인 ${obj(list(cards))}`;

function explainBest(scene: RecordScene): string {
  const now = holderNow(scene);
  const holder = nameOf(now.seat);
  const cards = playableIn(scene);
  const wins = cards.filter((c) => holderAfter(scene, c).seat === ME);
  const right = ruffValue(scene, { kind: "best" }) as readonly Card[];
  const points = cards.filter(isPointCard);
  const plain = cards.filter((c) => !isPointCard(c));
  const mate = sideOf(scene, now.seat) === "ours";
  const start = `지금은 ${subj(holder)} ${strength(scene, now.card)} 이기고 있어요. ${sideLine(scene, now.seat)}`;
  if (mate)
    return `${start} 내가 이기든 ${subj(holder)} 이기든 우리 편이 가져가요. 점수 카드${among(points)} 내면 1장이 더 우리 편 점수가 돼요. ${topic(list(plain))} 점수 카드가 아니라 더해지는 것이 없어요.`;
  if (wins.length === 0)
    return `${start} 내 카드로는 이길 수 없으니 무엇을 내도 상대편이 가져가요. 점수 카드${among(points)} 내면 1장을 더 내주게 되니, 점수 카드가 아닌 ${subj(list(right))} 좋아요.`;
  const lost = points.filter((c) => !wins.includes(c));
  const less = wins.filter((c) => !right.includes(c));
  return [
    start,
    `뒤에 낼 사람이 없어서 ${list(wins)} 가운데 어느 기루다로 간을 쳐도 내가 이겨요.`,
    `그 가운데 ${topic(list(right))} 점수 카드라 1장을 더 가져오고, ${topic(list(less))} 더해지는 것이 없어요.`,
    lost.length > 0
      ? `${list(lost)}도 점수 카드지만 이기지 못해서 상대편이 가져가요.`
      : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function explainRuff(scene: RecordScene, asked: RuffAsked): string {
  switch (asked.kind) {
    case "points":
      return explainPoints(scene, asked.card);
    case "cheapest":
      return explainCheapest(scene);
    case "carry":
      return explainCarry(scene);
    case "best":
      return explainBest(scene);
    case "side":
      return explainSide(scene, asked.card);
  }
}

function questionOf(asked: RuffAsked): string {
  switch (asked.kind) {
    case "points":
      return `${ro(cardLabel(asked.card))} 간을 치면 **우리 편이 이 턴에서 가져오는 점수 카드**는 몇 장일까요?`;
    case "cheapest":
      return "낼 수 있는 카드 가운데 **이 턴을 이기는 가장 낮은 카드**는 무엇일까요?";
    case "carry":
      return "**내면 우리 편이 이 턴을 가져가는 카드**를 모두 고르면 무엇일까요?";
    case "best":
      return "이 턴에 오가는 점수 카드만 볼 때 **우리 편에 가장 좋은 카드**를 모두 고르면 무엇일까요?";
    case "side":
      return `내가 ${obj(cardLabel(asked.card))} 내면 이 턴은 **어느 편이 가져갈까요?**`;
  }
}

/* ---------- 문제 ---------- */

export interface RuffProblem extends AsksStandard {
  concept: RuffConcept;
  /** 물음 앞 문장이 알려 주는 앞 개념. 이 문제는 `concept` 하나로만 갈린다 */
  tells?: readonly RuffConcept[];
  asked: RuffAsked;
  game: RecordGame;
}

/** 어느 편이 이기고 있는지는 말하지 않는다. 답이 다른 문제에도 같은 문장을 붙인다(시험이 문장만 보고 맞힐 수 있는지 본다) */
const tellText = (
  tells: readonly RuffConcept[],
  kind: RuffAsked["kind"],
): string =>
  [
    tells.includes("side") ? "턴은 이긴 사람의 편이 가져가요." : "",
    tells.includes("side") && kind === "best"
      ? "지금 누가 이기고 있는지 보세요."
      : "",
    tells.includes("behind")
      ? "뒤에 낼 사람이 더 센 카드를 내면 이기는 사람이 바뀔 수 있어요."
      : "",
  ]
    .filter(Boolean)
    .join(" ");

export const RUFF_PROBLEMS: Record<
  "cut" | "low" | "mate" | "hidden" | "behind" | "ten",
  readonly RuffProblem[]
> = {
  cut: [
    {
      concept: "pot",
      asked: { kind: "points", card: "D5" },
      game: {
        hands: [
          "D5 DA SQ DK HQ D6 CA CJ D10 CQ",
          "DQ S6 HA CK D2 SJ S9 JK C10 S2",
          "H4 C4 H6 C6 S10 SK C8 S4 HJ C5",
          "HK D3 H9 C9 D7 H8 H5 H3 S3 D8",
          "S8 SA D9 H2 C7 C2 DJ H7 S5 H10",
        ],
        kitty: "C3 S7 D4",
        declarer: 0,
        goal: "D13",
        buried: "S7 SQ HQ",
        friend: "SA",
        tricks: ["C3! JK C4 C9 SA", "DJ D4 DQ S10 D3", "HA HJ HK H2"],
      },
    },
  ],
  low: [
    {
      concept: "beat",
      asked: { kind: "cheapest" },
      game: {
        hands: [
          "DQ D8 D10 H6 H2 D5 S8 HK S6 DK",
          "SQ JK D7 SA S4 S5 D9 H8 C4 HJ",
          "S2 SK DJ C6 CK H7 H3 D4 DA H4",
          "CQ HA C10 D3 SJ HQ C3 C9 C7 H9",
          "S7 C8 CA C2 C5 S9 D2 H5 S10 S3",
        ],
        kitty: "D6 H10 CJ",
        declarer: 1,
        goal: "S13",
        buried: "C4 D6 CJ",
        friend: "DA",
        tricks: ["D7 D4 D3 D2"],
      },
    },
    {
      concept: "overcut",
      asked: { kind: "carry" },
      game: {
        hands: [
          "D2 D10 H6 C2 D8 C8 C10 S2 D9 CQ",
          "H4 HA HJ C6 H3 DQ SK D4 H10 HQ",
          "S9 D3 S4 S6 DA H2 D5 H5 H7 C3",
          "C5 CJ JK S5 S10 H8 DJ S8 D6 C7",
          "SQ CA S7 DK C4 SA C9 H9 CK SJ",
        ],
        kitty: "D7 HK S3",
        declarer: 4,
        goal: "C13",
        buried: "DK D7 H9",
        friend: "JK",
        tricks: ["S3 S2 SK S4 S5", "HA H2 H8 HK H6", "H3 H5 C5 C9"],
      },
    },
  ],
  mate: [
    {
      concept: "own",
      tells: ["side"],
      asked: { kind: "best" },
      game: {
        hands: [
          "HK D6 S3 S8 H2 H5 D7 D5 S10 CQ",
          "JK D2 S5 H4 HJ DK DA DJ SJ S9",
          "HQ C6 SK H10 H3 H6 C9 D3 CA C8",
          "C4 D8 D10 C10 C3 S2 S6 D9 C7 H7",
          "DQ H9 SQ D4 C5 C2 S4 S7 HA CK",
        ],
        kitty: "H8 SA CJ",
        declarer: 1,
        goal: "D13",
        buried: "H4 S5 CJ",
        friend: "HA",
        tricks: ["H8 H10 H7 HA"],
      },
    },
    {
      concept: "side",
      asked: { kind: "carry" },
      game: {
        hands: [
          "S5 H3 S4 S2 CJ SJ D3 D4 D9 H7",
          "S7 S9 S8 C6 H9 D10 S10 JK D2 CA",
          "H2 SQ C9 HA D8 H5 SK SA H8 D5",
          "S3 S6 DA HJ C5 C7 CQ C10 D7 H4",
          "DJ H6 CK DK C8 C4 HK D6 HQ DQ",
        ],
        kitty: "H10 C2 C3",
        declarer: 2,
        goal: "H13",
        buried: "D5 C2 D8",
        friend: "JK",
        tricks: ["C3 C5 C8 CJ CA", "JK>H H2 H4 H6 H3", "D2 C9 D7 D6"],
      },
    },
    {
      concept: "own",
      tells: ["side"],
      asked: { kind: "best" },
      game: {
        hands: [
          "CA SK H5 C10 JK D6 S5 H4 D8 H6",
          "C5 D10 C4 D3 S4 C7 CQ C2 S9 DK",
          "S6 H9 SA S10 HJ D9 S2 D7 H7 CJ",
          "D5 SJ S3 H8 DA DJ H3 HK DQ HA",
          "S8 S7 C3 D2 SQ CK H10 D4 HQ C8",
        ],
        kitty: "C9 C6 H2",
        declarer: 3,
        goal: "D13",
        buried: "C9 C6 S3",
        friend: "SA",
        tricks: ["HA H10 H4 D3 SA", "D9 D5 D2 D6 D10", "C2 CJ H2 CK"],
      },
    },
  ],
  hidden: [
    {
      concept: "hidden",
      tells: ["side"],
      asked: { kind: "side", card: "C3" },
      game: {
        hands: [
          "S9 C10 S2 C3 S10 HJ H10 SQ C4 HQ",
          "D4 D3 DA C6 D6 CK D2 S7 C7 DQ",
          "SA JK H5 H8 S4 S8 D10 CQ H6 H2",
          "D7 S3 HK H4 H7 H9 C9 CA C5 SJ",
          "SK D5 H3 CJ DK C2 S5 D9 HA C8",
        ],
        kitty: "D8 DJ S6",
        declarer: 1,
        goal: "D13",
        buried: "S6 S7 C6",
        friend: "SA",
        tricks: ["C7 CQ CA C2"],
      },
    },
    {
      concept: "chief",
      tells: ["side"],
      asked: { kind: "side", card: "C6" },
      game: {
        hands: [
          "C6 HJ H4 C10 CJ DK H10 C9 H5 S5",
          "H3 HK JK HA C8 D7 D6 H7 D2 D4",
          "D9 DJ CK SK C5 S8 DQ CQ D10 D8",
          "C4 S2 S6 SJ D5 S9 S4 D3 H6 H2",
          "SA DA S10 HQ S7 H8 C7 C2 C3 H9",
        ],
        kitty: "CA SQ S3",
        declarer: 1,
        goal: "H13",
        buried: "SQ S3 D2",
        friend: "SA",
        tricks: ["CA C5 C4 C2"],
      },
    },
    {
      concept: "self",
      tells: ["side"],
      asked: { kind: "side", card: "D3" },
      game: {
        hands: [
          "H9 JK CQ S5 D5 D3 H3 H10 D6 HJ",
          "C4 S9 C3 H4 D10 C10 C9 CA SA DA",
          "CJ H8 DQ C5 C2 DJ S3 D9 S10 S6",
          "D4 S8 C6 D2 H6 D8 HK SK CK HQ",
          "HA H7 C8 S2 S7 DK SQ SJ H5 S4",
        ],
        kitty: "C7 H2 D7",
        declarer: 1,
        goal: "C13",
        buried: "H2 H4 S9",
        friend: "JK",
        tricks: ["DA D9 D2 DK"],
      },
    },
    {
      concept: "self",
      tells: ["side"],
      asked: { kind: "side", card: "D3" },
      game: {
        hands: [
          "DK CA H3 D3 C6 C3 H2 SJ HA CK",
          "S7 S9 D5 D6 S5 SA SK H6 DA JK",
          "DJ C2 C10 C7 H8 CJ SQ C8 D8 D4",
          "S4 C4 CQ S6 S3 C5 D2 DQ H7 D10",
          "HJ HQ D9 HK S10 S2 S8 H5 H4 H10",
        ],
        kitty: "D7 H9 C9",
        declarer: 1,
        goal: "S14",
        buried: "H6 H9 C9",
        friend: "HA",
        tricks: ["D5 D8 D10 D9"],
      },
    },
    {
      concept: "alone",
      tells: ["side"],
      asked: { kind: "side", card: "D3" },
      game: {
        hands: [
          "C4 D8 C2 SA H9 D3 DJ C7 C9 CK",
          "H3 DA D9 S8 C6 DQ S7 S4 SQ S2",
          "JK S5 HJ HK S6 D10 S3 H4 HA C8",
          "H7 DK D6 SJ D7 H8 D4 H6 CJ C5",
          "H5 CA H2 D2 C3 S9 C10 S10 H10 CQ",
        ],
        kitty: "D5 SK HQ",
        declarer: 1,
        goal: "S13",
        buried: "H3 HQ C6",
        friend: "none",
        tricks: ["D5 D10 DK D2"],
      },
    },
    {
      concept: "hidden",
      tells: ["side"],
      asked: { kind: "side", card: "D4" },
      game: {
        hands: [
          "D2 H9 C4 C7 D4 S7 DA S3 SA SJ",
          "HA CA SQ H4 S2 S8 H10 H2 H5 SK",
          "JK C9 C3 CJ S6 C5 S4 DQ D9 S5",
          "D7 H8 C6 H6 CK D8 H3 D5 HQ C8",
          "DJ S9 HJ HK C2 D6 C10 S10 DK D3",
        ],
        kitty: "H7 D10 CQ",
        declarer: 0,
        goal: "S13",
        buried: "D2 H7 H9",
        friend: "JK",
        tricks: ["C4 CA C3 C6 C2", "HA S4 H3 HJ"],
      },
    },
    {
      concept: "alone",
      tells: ["side"],
      asked: { kind: "side", card: "D6" },
      game: {
        hands: [
          "HK D10 HJ H8 S10 HA S8 H6 C3 CK",
          "S2 D2 SJ C10 CA HQ S6 DQ CJ DA",
          "D8 H7 SA C4 D3 H5 C2 SK S5 DJ",
          "D4 S7 C5 D5 C9 H2 SQ H9 D7 C6",
          "D9 CQ H10 JK H3 S4 H4 C8 C7 S9",
        ],
        kitty: "S3 DK D6",
        declarer: 0,
        goal: "H13",
        buried: "S10 S8 S3",
        friend: "none",
        tricks: ["C3! C10 C2 C5 JK", "S2 S5 S7 S9"],
      },
    },
  ],
  behind: [
    {
      concept: "top",
      tells: ["side", "behind"],
      asked: { kind: "side", card: "S8" },
      game: {
        hands: [
          "S8 HJ D8 JK D3 H6 S4 HA D6 H9",
          "S3 H7 DA S6 S10 C7 C6 DJ D5 D9",
          "SK C9 C10 C8 S2 CA DQ C5 H2 D2",
          "D7 S5 HK H10 CQ SA H5 C2 CJ H8",
          "S7 S9 H4 C3 D4 HQ DK C4 SQ D10",
        ],
        kitty: "SJ H3 CK",
        declarer: 0,
        goal: "H13",
        buried: "D8 D3 D6",
        friend: "SA",
        tricks: ["S4 S6 SK S5 S7", "S2 SA S9"],
      },
    },
    {
      concept: "behind",
      tells: ["side"],
      asked: { kind: "side", card: "H10" },
      game: {
        hands: [
          "C8 SK H10 DQ D10 H6 H3 D9 S10 D6",
          "C3 SA SJ H5 CK H4 H9 H7 CA D4",
          "C5 DK HQ CQ S2 HJ C10 S9 D2 JK",
          "S6 S4 H8 D5 C6 HA SQ DJ DA S7",
          "CJ S8 C2 C7 D7 D3 S5 S3 D8 HK",
        ],
        kitty: "C4 C9 H2",
        declarer: 1,
        goal: "H13",
        buried: "D4 C4 SJ",
        friend: "JK",
        tricks: ["CA C10 C6 C2 C8", "H9 JK H8 HK H3", "HQ HA CJ"],
      },
    },
    {
      // 내가 마지막이라 뒤에 사람이 없다. 이 문제와 아래 `hidden`·`self`는 「뒤에 낼 사람이 …」 문장이 있든 없든 세 답이 모두
      // 나오게 한다(aside-shortcuts-suite.ts)
      concept: "chief",
      tells: ["side"],
      asked: { kind: "side", card: "S3" },
      game: {
        hands: [
          "S4 C9 C4 SK S3 SJ S6 D3 HK DQ",
          "D4 H10 C6 D6 H4 D9 H3 HA DA H5",
          "D2 H9 CK C7 SA S7 H7 C2 HQ HJ",
          "D5 C5 DJ S2 H6 S5 CQ SQ D10 S8",
          "JK CA C3 C10 D8 S9 CJ DK H2 H8",
        ],
        kitty: "C8 D7 S10",
        declarer: 1,
        goal: "H13",
        buried: "S10 C6 C8",
        friend: "SA",
        tricks: ["DA D2 D5 D8 D3", "HA H7 H6 H2 HK", "H10 H9 S2 H8"],
      },
    },
    {
      concept: "mates",
      tells: ["side", "behind"],
      asked: { kind: "side", card: "SQ" },
      game: {
        hands: [
          "SQ H9 D8 H3 CA C5 H4 D4 C3 D2",
          "D6 S2 S8 DJ C10 HA C4 H10 CK HQ",
          "H8 C6 S6 C9 DA S3 D7 C7 C2 CQ",
          "SA D9 S7 S10 S5 D5 S4 D10 D3 SJ",
          "SK H6 S9 HK HJ H5 DQ CJ JK H7",
        ],
        kitty: "DK H2 C8",
        declarer: 3,
        goal: "S13",
        buried: "H2 D3 C8",
        friend: "DA",
        tricks: ["D5 DQ D2 D6 DA", "S6 S4 S9"],
      },
    },
    {
      concept: "mates",
      tells: ["side", "behind"],
      asked: { kind: "side", card: "D6" },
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
    {
      concept: "hidden",
      tells: ["side", "behind"],
      asked: { kind: "side", card: "S2" },
      game: {
        hands: [
          "S9 C10 S2 C3 S10 HJ H10 SQ C4 HQ",
          "D4 D3 DA C6 D6 CK D2 S7 C7 DQ",
          "SA JK H5 H8 S4 S8 D10 CQ H6 H2",
          "D7 S3 HK H4 H7 H9 C9 CA C5 SJ",
          "SK D5 H3 CJ DK C2 S5 D9 HA C8",
        ],
        kitty: "D8 DJ S6",
        declarer: 1,
        goal: "D13",
        buried: "S6 S7 C6",
        friend: "SA",
        tricks: ["C7 CQ CA C2 C3", "S3 S5 S9 D2 S4", "DA JK D7 DK"],
      },
    },
    {
      // 첫 턴이라 마이티 ♠A가 힘을 잃는 방이 있다
      concept: "top",
      standard: true,
      tells: ["side", "behind"],
      asked: { kind: "side", card: "S8" },
      game: {
        hands: [
          "C10 C6 S8 HA H2 D7 S9 CQ SQ H9",
          "D3 DQ C2 S10 H3 SJ C9 DJ S2 HK",
          "H6 S4 S3 S6 D6 D5 CA C8 HJ C3",
          "S7 DK D4 SK CK D9 DA H5 D8 C4",
          "H10 D2 SA H7 CJ H8 C5 H4 D10 C7",
        ],
        kitty: "S5 HQ JK",
        declarer: 3,
        goal: "D13",
        buried: "H5 HQ C4",
        friend: "SA",
        tricks: ["S5 SA"],
      },
    },
    {
      concept: "self",
      tells: ["side"],
      asked: { kind: "side", card: "H9" },
      game: {
        hands: [
          "JK H10 C7 D8 SA C10 H9 CA S3 S6",
          "DK DQ D9 D10 DA H7 HK D6 S8 D2",
          "SJ H5 DJ S10 C2 D5 S7 C6 H4 C5",
          "S2 C3 SK HQ HJ H8 S5 C8 D3 CK",
          "H2 CQ SQ D7 H6 C9 C4 H3 CJ S4",
        ],
        kitty: "HA D4 S9",
        declarer: 1,
        goal: "D14",
        buried: "S8 S9 H7",
        friend: "SA",
        tricks: ["HA H4 H8 H2 H10", "DA D5 D3 D7 D8", "DK DJ S2 H3"],
      },
    },
  ],
  ten: [
    {
      concept: "own",
      tells: ["side"],
      asked: { kind: "best" },
      game: {
        hands: [
          "S6 H10 S2 H6 C5 S10 CJ SQ CA S4",
          "C9 C2 HQ C4 HA D3 DA SA DJ HJ",
          "DQ C7 H3 S8 D4 H9 H7 DK D8 CK",
          "D9 SJ CQ S5 HK S3 D2 H4 SK S9",
          "D10 H8 D5 C6 S7 D6 H5 H2 C8 C10",
        ],
        kitty: "C3 JK D7",
        declarer: 1,
        goal: "H13",
        buried: "C2 D3 C3",
        friend: "HK",
        tricks: ["DA D4 D2 D5"],
      },
    },
    {
      concept: "behind",
      tells: ["side"],
      asked: { kind: "side", card: "DJ" },
      game: {
        hands: [
          "SA S10 DQ D4 H9 D9 H4 DA S5 DJ",
          "DK D8 HA D6 D5 D2 H10 C5 D7 S8",
          "S3 D10 HK CQ SJ CJ JK H5 CA C9",
          "D3 C10 C4 H3 H8 CK C3 C2 SQ SK",
          "HJ S7 H7 C7 C8 C6 S4 H2 S9 S6",
        ],
        kitty: "HQ S2 H6",
        declarer: 0,
        goal: "D13",
        buried: "S2 H4 S5",
        friend: "JK",
        tricks: ["H6 H10 HK H3 H2", "CA C2 C6"],
      },
    },
  ],
};

export const RUFF_STEP_DATA = new Map<
  Step,
  RuffProblem & { scene: RecordScene }
>();

function quizStep(problem: RuffProblem): Step {
  const scene = sceneOf(problem.game);
  const { asked, tells = [] } = problem;
  const { options, answer, ordered } = ruffOptions(scene, asked, tells);
  const step: Step = {
    kind: "quiz",
    question: asStandard(
      problem,
      [tellText(tells, asked.kind), questionOf(asked)]
        .filter(Boolean)
        .join(" "),
    ),
    record: scene.record,
    options,
    answer,
    ...(ordered ? { ordered } : {}),
    explain: explainRuff(scene, asked),
  };
  RUFF_STEP_DATA.set(step, { ...problem, scene });
  return step;
}

/* ---------- 설명 ---------- */

/** 설명에 쓰는 판 */
export const RUFF_EXAMPLES = {
  /** 볼 것 셋: 같은 편 서연이 ♠10으로 이기고 있고 내가 마지막이다 */
  look: {
    hands: [
      "HK HQ H2 SK CA S5 D4 D7 D5 SJ",
      "JK H4 D8 C9 S2 C10 S4 C8 D3 DJ",
      "C5 C7 H8 S10 DQ H5 H3 D10 D2 D6",
      "DA H9 S9 D9 S7 SA HJ H6 H10 C4",
      "S8 HA SQ CQ DK C2 S3 H7 C3 C6",
    ],
    kitty: "S6 CJ CK",
    declarer: 3,
    goal: "H13",
    buried: "C4 CJ CK",
    friend: "JK",
    tricks: ["DA DK D4 DJ D2", "HJ HA H2 JK H3", "S2 S10 S6 S3"],
  },
  /** 간: 주공인 내가 ♥2로 점수 카드 2장을 가져온다 */
  cut: {
    hands: [
      "HJ H6 H2 CA HQ JK SQ S5 S2 H9",
      "S4 D7 DK C2 S8 S10 D2 DA CJ CK",
      "D3 DQ C7 C9 C4 C10 HA D6 H4 C8",
      "D4 D8 DJ D5 SK H7 HK S9 S7 H5",
      "S3 C3 D10 SA C6 SJ S6 D9 H8 CQ",
    ],
    kitty: "C5 H10 H3",
    declarer: 0,
    goal: "H13",
    buried: "SQ S5 S2",
    friend: "SA",
    tricks: ["CA C2 C4 H5 SA", "C3! JK CJ C10 DJ", "DA DQ D4 D9"],
  },
  /** 낮은 카드로 이기기: ♣Q로도 이긴다 */
  low: {
    hands: [
      "D6 D9 S6 C4 CA SK H4 HJ CQ H7",
      "C9 SA DA S3 DQ CK DK C10 S4 D2",
      "SQ HA H9 D4 H6 S10 C5 C6 C2 S8",
      "HK S2 S5 C3 HQ C7 H2 DJ D8 D5",
      "H3 D3 C8 H5 D10 S7 SJ S9 H10 D7",
    ],
    kitty: "H8 JK CJ",
    declarer: 1,
    goal: "D13",
    buried: "S3 H8 S4",
    friend: "HA",
    tricks: ["C9 C2 C3 C8"],
  },
  /** 흘리기와 점수 싣기: 같은 편 서연이 ♣Q로 이기고 있다 */
  mate: {
    hands: [
      "C5 CK S3 HK CJ H10 C7 H2 S5 D3",
      "S7 S10 H3 SJ C2 CA D6 JK S4 D10",
      "H5 DJ S6 S8 C10 DA D8 CQ SK D2",
      "H9 C4 D9 HJ SA HQ H6 C8 S2 HA",
      "D5 C6 H7 D7 DQ C3 S9 DK H4 SQ",
    ],
    kitty: "D4 C9 H8",
    declarer: 3,
    goal: "H13",
    buried: "D9 D4 S2",
    friend: "JK",
    tricks: ["C4 C6 C7 CA C10", "JK>H H5 H6 H4 H2", "C2 CQ C8 C3"],
  },
  /** 물패: ♥로 시작한 턴에 상대편 하린이 기루다로 이기고 있고, 나는 ♥를 따라 내야 해 이길 수 없다 */
  dump: {
    hands: [
      "H5 HK CJ HQ D4 D10 CQ S8 HJ JK",
      "H7 H3 D3 S3 C10 SQ D8 S9 DJ HA",
      "C8 S4 CA C9 C4 D9 S10 C2 S7 S2",
      "C5 D6 H4 H9 S5 H6 S6 C7 SA C3",
      "SJ DK SK DQ D2 H2 C6 CK D5 DA",
    ],
    kitty: "H10 D7 H8",
    declarer: 4,
    goal: "D13",
    buried: "H2 H10 H8",
    friend: "SA",
    tricks: ["C6 CJ C10 CA SA", "C3! CK JK DJ C2", "HA S2 H4 D2"],
  },
  /** 프렌드가 드러나기 전: 주공이 아닌 서연이 이기고 있다 */
  hidden: {
    hands: [
      "DJ HQ C9 S9 C5 C8 DQ S5 CQ H8",
      "H9 D10 S6 D9 JK D7 HK DK H3 D3",
      "D4 C2 CA CJ D2 HJ S7 S2 HA SJ",
      "C6 H4 S3 D5 H10 S4 D8 CK SA C3",
      "C7 C10 H2 H7 H6 S10 SK D6 H5 SQ",
    ],
    kitty: "C4 S8 DA",
    declarer: 1,
    goal: "D13",
    buried: "S6 S8 C4",
    friend: "SA",
    tricks: ["H3 HJ H4 H2"],
  },
  /** 내가 프렌드: 상대편 서연이 ♠3으로 간을 쳤다 */
  self: {
    hands: [
      "S9 D7 C10 S10 CK DK C8 D10 JK H6",
      "H5 S8 SQ C3 S2 DA S7 S4 D4 D2",
      "HA SK C2 H3 H10 CQ CJ C7 HJ S3",
      "D6 DQ CA D5 H7 S6 D9 SJ H2 D3",
      "S5 DJ HK SA C5 C4 C9 H9 C6 H4",
    ],
    kitty: "D8 HQ H8",
    declarer: 1,
    goal: "S13",
    buried: "H5 HQ H8",
    friend: "JK",
    tricks: ["D2 S3 D3 DJ"],
  },
  /** 뒤에 민준이 남아 이기는 사람이 바뀔 수 있다 */
  behind: {
    hands: [
      "DQ D5 HQ S6 DK C8 D7 DA HJ S2",
      "CA C7 C6 H9 D9 C9 D3 SJ H5 HK",
      "C3 C2 H6 S7 H8 JK CQ H2 D8 S10",
      "S4 SQ S9 S8 H7 C5 H10 D10 C10 D4",
      "CK CJ S3 C4 SA D6 H3 S5 DJ HA",
    ],
    kitty: "D2 SK H4",
    declarer: 0,
    goal: "D13",
    buried: "S2 C8 H4",
    friend: "SA",
    tricks: ["S6 SJ S7 SQ SA", "HA HJ H5 JK H10", "C2 C5 CJ"],
  },
  /** 뒤에 민준이 남아도 마이티를 낸 하린이 이긴다 */
  settled: {
    hands: [
      "D9 H4 S9 SK H9 CK CJ C10 S5 S7",
      "H2 DK D8 C6 H6 D3 DA CQ S4 S2",
      "H3 S10 DQ H5 JK HK D10 S6 DJ HQ",
      "D6 S8 SQ CA C5 D2 C3 D4 D5 HJ",
      "H10 C7 H7 C2 H8 C8 HA S3 SA C9",
    ],
    kitty: "SJ C4 D7",
    declarer: 2,
    goal: "H13",
    buried: "C4 S6 D7",
    friend: "SA",
    tricks: ["S10 SQ SA"],
  },
  /** ♣J로 간을 치면 점수 카드 1장을 더 가져온다 */
  ten: {
    hands: [
      "S3 S8 SQ H2 CJ SJ H4 H3 C8 C2",
      "HA CQ DA S5 H8 DK C5 CA H6 D6",
      "S6 C7 CK C6 SK DJ SA D9 H5 D8",
      "S2 HK S10 JK D5 S4 C4 D10 H10 HQ",
      "D7 HJ S9 C10 C3 D2 H7 D4 DQ C9",
    ],
    kitty: "S7 H9 D3",
    declarer: 1,
    goal: "C13",
    buried: "S5 S7 D3",
    friend: "SA",
    tricks: ["HA H5 H10 H7 H2", "DA D8 D5 D2"],
  },
} satisfies Record<string, RecordGame>;

/** 설명에서 셈으로 말하는 판과 그 판에서 짚는 것(시험이 엔진으로 따로 확인한다) */
export const RUFF_SHOWN = {
  cut: { kind: "points", card: "H2" },
  low: { kind: "cheapest" },
  mate: { kind: "best" },
  dump: { kind: "best" },
  hidden: { kind: "side", card: "H8" },
  self: { kind: "side", card: "D7" },
  behind: { kind: "side", card: "HQ" },
  settled: { kind: "side", card: "S5" },
  ten: { kind: "best" },
} satisfies Partial<Record<keyof typeof RUFF_EXAMPLES, RuffAsked>>;

function buildSteps(): Step[] {
  const scenes = Object.fromEntries(
    Object.entries(RUFF_EXAMPLES).map(([k, game]) => [k, sceneOf(game)]),
  ) as Record<keyof typeof RUFF_EXAMPLES, RecordScene>;
  const shown = (key: keyof typeof RUFF_SHOWN) =>
    explainRuff(scenes[key], RUFF_SHOWN[key]);
  return [
    {
      kind: "explain",
      title: "내기 전에 볼 것 셋",
      body: [
        "아래 표는 한 줄이 한 턴이고, 마지막 줄이 지금 하고 있는 턴이에요. 맨 처음 낸 카드 위에는 「선」이 있어요. 거기서 오른쪽으로 차례가 돌고, 하린 다음은 나예요.",
        "턴을 이긴 카드에는 노란 테두리가 있어요. 조커로 시작한 턴에는 「선 ♥」처럼 조커를 낸 사람이 정한 무늬가 함께 있고, 조커콜을 외친 턴에는 「선」 대신 「조커콜」이 있어요.",
        "내 차례가 되면 세 가지를 봐요. **내 뒤에 낼 사람이 남았는지, 지금 누가 이기고 있는지, 점수 카드가 나왔는지**예요.",
        "나와 같은 편을 **우리 편**, 나머지를 **상대편**이라고 할게요. 내가 여당이면 여당이, 야당이면 야당이 우리 편이에요.",
        `이 판을 볼게요. 네 사람이 모두 내서 내가 마지막이에요. 지금은 서연이 ♠10으로 이기고 있어요. ${sideLine(scenes.look, 2)} 나온 점수 카드는 ♠10 1장이에요. 판은 모두 표준 규칙(옵션의 표준 5마)으로 둬요.`,
      ],
      record: scenes.look.record,
    },
    {
      kind: "explain",
      title: "점수가 많이 실린 턴은 간 치기",
      body: [
        "점수 카드가 나온 턴을 「점수가 실린 턴」이라고 해요. **이긴 편은 상대편이 낸 점수 카드까지 모두 가져가요.**",
        "그래서 상대편이 이기고 있는데 점수가 많이 실렸고 나에게 선 무늬가 없으면, 간을 쳐서 가져오는 것이 정석이에요.",
        `이 판의 기루다는 ♥예요. ${shown("cut")}`,
      ],
      record: scenes.cut.record,
      terms: ["cut"],
    },
    ...RUFF_PROBLEMS.cut.map(quizStep),
    {
      kind: "explain",
      title: "이길 거면 낮은 카드로",
      body: [
        "내가 마지막으로 낼 때는 **지금 이기는 카드보다 세기만 하면** 이겨요. 가장 높은 카드를 낼 필요가 없어요.",
        `이 판을 볼게요. ${shown("low")} ♣A는 뒤 턴에 쓸 수 있게 남아요.`,
        "이기는 카드 가운데 가장 낮은 것으로 이기고 높은 카드를 남기는 것이 정석이에요.",
        "앞사람이 이미 기루다로 간을 쳤으면 **그보다 높은 기루다**나 마이티, 조커를 내야 이겨요. 더 낮은 기루다를 내면 이기지도 못하고 기루다만 한 장 줄어요.",
      ],
      record: scenes.low.record,
    },
    ...RUFF_PROBLEMS.low.map(quizStep),
    {
      kind: "explain",
      title: "같은 편이 이기면 흘리기",
      body: [
        "**내가 이기지 않아도 같은 편이 이기면 우리 편이 가져가요.** 이길 수 있어도 일부러 이기지 않고 턴을 넘겨주는 것을 **흘리기**라고 해요.",
        `이 판에서는 서연이 ♣Q로 이기고 있어요. ${sideLine(scenes.mate, 2)} ♣K를 내면 내가 이기고, ♣J나 ♣5를 내면 서연이 이겨요. 어느 쪽이든 우리 편이 가져가요.`,
        "뒤에 낼 사람이 없고 같은 편이 이기고 있으면 흘리는 것이 정석이에요. 높은 카드와 기루다를 아껴서 상대편이 이기는 턴에 쓸 수 있어요.",
        "턴을 이긴 사람이 다음 턴의 선이 돼요. 내가 다음 턴을 시작하고 싶으면 흘리지 않고 이기기도 해요.",
      ],
      record: scenes.mate.record,
      terms: ["duck"],
    },
    {
      kind: "explain",
      title: "같은 편이 이기면 점수 싣기",
      body: [
        "**내가 낸 점수 카드도 이긴 편이 가져가요.** 같은 편이 이기는 턴에 점수 카드를 내서 우리 편 점수로 만드는 것을 **점수 싣기**라고 해요.",
        `앞에서 본 판이에요. ${shown("mate")}`,
        "점수를 실으면서 높은 카드도 아끼려면 ♣K 대신 ♣J를 실으면 돼요. 턴은 서연에게 흘리고 점수는 우리 편이 가져가요.",
      ],
      record: scenes.mate.record,
    },
    {
      kind: "explain",
      title: "이길 수 없으면 물패 버리기",
      body: [
        "상대편이 이기고 있고 나는 이길 수 없으면, 내가 낸 점수 카드도 상대편이 가져가요. 이럴 때는 **점수 카드가 아니고 이길 수도 없는 낮은 카드, 곧 물패를 버려요.**",
        `이 판의 기루다는 ◆예요. ♥로 시작한 턴이라 나는 ♥를 따라 내야 해요. ${shown("dump")}`,
        "선 무늬가 없어서 아무 카드나 낼 수 있을 때도 점수 카드는 아껴요. 이때 장수가 적은 무늬의 물패를 버려 그 무늬를 비우면, 나중에 그 무늬로 시작한 턴에 간을 칠 수 있어요.",
      ],
      record: scenes.dump.record,
      terms: ["loser"],
    },
    ...RUFF_PROBLEMS.mate.map(quizStep),
    {
      kind: "explain",
      title: "프렌드가 드러나기 전",
      body: [
        "주공이 카드로 프렌드를 정한 판의 이야기예요. 프렌드 카드가 나오기 전에는 이기고 있는 사람이 우리 편인지 모를 때가 있어요.",
        "**주공은 처음부터 여당이에요.** 내가 주공이 아니고 프렌드 카드도 내 손에 없으면 나는 야당이에요. 그래서 주공이 이기면 상대편이 가져가요.",
        "**주공이 아닌 사람이 이기고 있으면 그 사람은 프렌드일 수도 있고 야당일 수도 있어요.** 내가 주공일 때도 누가 프렌드인지 아직 몰라요.",
        `이 판을 볼게요. ${shown("hidden")}`,
        "모르는 사람에게 점수를 실으면 상대편에게 내주게 될 수도 있어요.",
      ],
      record: scenes.hidden.record,
    },
    {
      kind: "explain",
      title: "처음부터 편을 아는 때",
      body: [
        "프렌드가 드러나지 않아도 편을 모두 아는 때가 둘 있어요.",
        "**프렌드 카드가 내 손에 있으면 내가 프렌드예요.** 다른 사람은 아직 몰라도 나는 알아요. 주공만 우리 편이고 나머지 세 사람은 상대편이에요.",
        `이 판을 볼게요. ${shown("self")}`,
        "**노프렌드면 주공 혼자 여당이에요.** 내가 주공이 아니면 주공을 뺀 모두가 우리 편이고, 내가 주공이면 네 사람 모두 상대편이에요.",
      ],
      record: scenes.self.record,
    },
    ...RUFF_PROBLEMS.hidden.map(quizStep),
    {
      kind: "explain",
      title: "뒤에 낼 사람이 남았을 때",
      body: [
        "이번 턴에 아직 카드를 내지 않은 사람이 내 뒤에 낼 사람이에요.",
        "**뒤에 낼 사람이 더 센 카드를 내면 이기는 사람이 바뀌어요.** 더 높은 카드를 낼 수도 있고, 선 무늬가 없으면 간을 칠 수도 있어요. 마이티나 조커를 낼 수도 있어요.",
        `이 판을 볼게요. ${shown("behind")}`,
        "이럴 때 점수를 실으면 그 점수까지 빼앗길 수 있어요. 뒤에 상대편이 남았는지 보고 실어요.",
      ],
      record: scenes.behind.record,
    },
    {
      kind: "explain",
      title: "뒤에 남아도 정해지는 때",
      body: [
        "뒤에 낼 사람이 남아도 어느 편이 가져갈지 정해지는 때가 있어요.",
        "**마이티가 나왔으면 뒤에 누가 남아도 마이티를 낸 사람이 이겨요.**",
        `이 판을 볼게요. ${shown("settled")}`,
        "**뒤에 남은 사람이 모두 지금 이기는 사람과 한편일 때**도 정해져요. 그 가운데 누가 더 센 카드를 내도 같은 편이 가져가요.",
        "우리 편이 가져가는 것이 정해졌으면 점수를 싣고, 상대편이 가져가는 것이 정해졌으면 물패를 버려요.",
      ],
      record: scenes.settled.record,
    },
    ...RUFF_PROBLEMS.behind.map(quizStep),
    {
      kind: "explain",
      title: "10·J로 간 치기",
      body: [
        "선 무늬가 없어서 간을 칠 때의 이야기예요. 기루다 10과 J도 점수 카드예요. 내가 마지막이고 앞에 기루다·마이티·조커가 나오지 않았으면, **낮은 기루다 대신 10이나 J로 간을 쳐서 점수를 한 장 더 가져올 수 있어요.**",
        `이 판의 기루다는 ♣예요. ${shown("ten")}`,
        "뒤에 낼 사람이 남았으면 더 높은 기루다로 다시 간을 치는 사람이 있을 수 있어요. 그러면 내가 낸 10이나 J까지 빼앗겨요. 그래서 주공은 이럴 때 가장 낮은 기루다로 간을 치는 것이 정석이에요.",
        "야당은 기루다가 한두 장뿐이면 뒤에 사람이 남아도 10이나 J로 간을 치는 것이 정석이에요. 아껴 두어도 나중에 여당의 높은 기루다에 빼앗기기 쉬워요.",
        "프렌드는 뒤에 상대편이 남았고 점수 카드가 2장 이상 나왔으면, 다른 사람이 더 높은 기루다를 낼 수 없는 기루다로 간을 치는 것이 정석이에요. 그런 기루다가 여럿이면 가장 낮은 것을 내요.",
      ],
      record: scenes.ten.record,
    },
    ...RUFF_PROBLEMS.ten.map(quizStep),
    {
      kind: "explain",
      title: "한눈에 정리",
      body: [
        "**같은 편이 가져갈 것이 확실하면** 흘리면서 점수를 실어요.",
        "**상대편이 이기고 있고 내가 이길 수 있으면** 점수가 많이 실린 턴을 이겨서 가져와요. 이기는 카드 가운데 가장 낮은 것을 내요. 간을 칠 때 뒤에 낼 사람이 없으면 기루다 10이나 J로 쳐요.",
        "**이길 수 없으면** 물패를 버리고 점수 카드는 아껴요.",
        "**누가 이길지, 이기는 사람이 우리 편인지 모르면** 실은 점수를 상대편이 가져갈 수도 있다는 것까지 생각하고 내요.",
      ],
    },
  ];
}

/** id는 정답 화면 자리를 정하는 씨앗이기도 하다(answer-slots.ts) */
export const ruffLesson = (): Lesson =>
  lazyLesson<Lesson>(
    {
      id: "ruff-duck",
      title: "간과 흘리기, 점수 싣기",
      summary: "따라 내는 자리에서 이길지, 흘릴지, 점수를 실을지 고르기",
    },
    buildSteps,
  );
