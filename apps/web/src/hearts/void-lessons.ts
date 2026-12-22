/*
 * 하트 중급 2 「없는 무늬와 넘긴 카드로 알아내기」(docs/60-curriculum-hearts.md). 판 기록 표에서 누구에게 어느 무늬가 없는지, 못 본 카드를
 * 누가 쥐고 있는지 알아내고, 그 무늬로 시작하면 누가 점수 카드를 버릴 수 있는지 본다. 정답·보기는 장면에서 계산하고(void-quiz.ts),
 * 시험(void-lessons.test.ts)이 내 화면이 똑같은 판을 빠짐없이 따져 정답을 따로 구한다.
 */
import { type Card, type Suit, suitOf } from "@game/mighty-engine";

import { cardLabel, SUIT_SYMBOL } from "@/game/terms";
import { copula, obj, ro, subj, topic } from "@/lib/josa";
import { lazyLesson } from "@/tutorial/lazy-lesson";
import {
  cardList,
  suitCards,
  suitObj,
  suitRo,
  suitSubj,
  suitTopic,
} from "@/tutorial/record-count";
import { inSuit, playsOf } from "@/tutorial/trick-record";

import { receiverOf } from "./count-quiz";
import {
  atMyTurn,
  type HeartsGame,
  type HeartsScene,
  sceneOf,
} from "./hearts-record";
import type { HeartsLesson } from "./tutorial";
import { SEAT_NAMES } from "./tutorial-tricks";
import {
  countedOut,
  hasSuit,
  heartLeads,
  keptBy,
  missesIn,
  OTHERS,
  onlyKept,
  spared,
  unseenIn,
  type VoidAsked,
  type VoidConcept,
  voidOption,
  voidOptions,
  voidValue,
  wonBack,
} from "./void-quiz";
import { VOID_GAMES } from "./void-scenes";

type Step = HeartsLesson["steps"][number];
type Miss = ReturnType<typeof missesIn>[number];

/* ---------- 풀이: 표에 보이는 사실만으로 따라간다 ---------- */

const join = (parts: readonly string[]) => parts.filter(Boolean).join(" ");
const nameOf = (seat: number) => SEAT_NAMES[seat] as string;
const names = (seats: readonly number[]) => seats.map(nameOf).join("·");
const symbol = (suit: Suit) => SUIT_SYMBOL[suit];

/** 사람·무늬마다 마지막으로 따라 내지 않은 기록(가장 뚜렷하다) */
const lastMisses = (misses: readonly Miss[]): Miss[] =>
  misses.filter(
    (m, i) =>
      !misses.slice(i + 1).some((o) => o.seat === m.seat && o.suit === m.suit),
  );

/** 「7턴은 ♠로 시작했는데 서연은 ◆A, 지호는 ♥J를 냈어요.」 */
function missLines(misses: readonly Miss[]): string {
  const turns = [...new Set(misses.map((m) => m.turn))];
  return join(
    turns.map((turn) => {
      const group = misses.filter((m) => m.turn === turn);
      const played = group.map(
        (m) => `${topic(nameOf(m.seat))} ${cardLabel(m.card)}`,
      );
      const suit = symbol(group[0]?.suit as Suit);
      return `${turn}턴은 ${suitRo(suit)} 시작했는데 ${obj(played.join(", "))} 냈어요.`;
    }),
  );
}

/** 없는 무늬가 든 턴을 그 뒤에 먹었어도 없다는 말 */
function staysLine(scene: HeartsScene, misses: readonly Miss[]): string {
  return join(
    misses.map((m) => {
      const turn = wonBack(scene, m.seat, m.suit, m.turn);
      const won = turn === null ? null : scene.record.tricks[turn - 1];
      if (!won) return "";
      const cards = inSuit(
        won.plays.map((p) => p.card),
        m.suit,
      );
      return `그 뒤 ${turn}턴에 ${subj(nameOf(m.seat))} ${subj(cardList(cards))} 든 턴을 먹었지만, 먹은 카드는 손에 넣지 않으니 여전히 없어요.`;
    }),
  );
}

/** 13장이 모두 보인 무늬 */
function countLine({ record }: HeartsScene, suit: Suit): string {
  const out = inSuit(
    playsOf(record).map((p) => p.card),
    suit,
  ).length;
  const mine = inSuit(record.hand, suit).length;
  const where =
    mine > 0
      ? `나온 것이 ${out}장, 내 손에 ${mine}장이라 더하면 13장이에요.`
      : "13장이 모두 나왔어요.";
  return `${suitTopic(symbol(suit))} ${where} 그러니 다른 세 사람에게는 ${suitSubj(symbol(suit))} 없어요.`;
}

/** 하트가 깨지기 전에 하트로 시작한 사람 */
function unbrokenLine(scene: HeartsScene, seat: number): string {
  const lead = heartLeads(scene).find((l) => l.seat === seat && !l.broken);
  if (!lead) return "";
  const card = scene.record.tricks[lead.turn - 1]?.plays[0]?.card as Card;
  return `${lead.turn}턴에 ${subj(nameOf(seat))} ${ro(cardLabel(card))} 시작했는데, 그 전에는 하트가 나온 적이 없어요. 하트가 깨지기 전에 하트로 시작할 수 있는 것은 손에 하트만 남았을 때뿐이에요. 그러니 ${nameOf(seat)}에게는 ♣·◆·♠가 없어요.`;
}

/** 하트가 이미 깨진 뒤에 하트로 시작한 사람 */
function brokenLine(scene: HeartsScene, seat: number): string {
  const { tricks } = scene.record;
  const lead = heartLeads(scene).find((l) => l.seat === seat && l.broken);
  if (!lead) return "";
  const first = tricks.findIndex((t) =>
    t.plays.some((p) => suitOf(p.card) === "H"),
  );
  const heart = tricks[first]?.plays.find((p) => suitOf(p.card) === "H");
  const card = tricks[lead.turn - 1]?.plays[0]?.card as Card;
  const by = heart?.seat === 0 ? "내가" : subj(nameOf(heart?.seat ?? 0));
  return `${topic(nameOf(seat))} ${lead.turn}턴에 ${ro(cardLabel(card))} 시작했어요. 하지만 ${first + 1}턴에 ${by} ${obj(cardLabel(heart?.card as Card))} 버려서 하트가 이미 깨져 있었어요. 그때부터는 다른 무늬가 있어도 하트로 시작할 수 있으니, 없는 무늬를 알 수 없어요.`;
}

/** 못 본 그 무늬가 내가 넘긴 카드뿐일 때 */
function lastLine(scene: HeartsScene, suit: Suit): string {
  const to = receiverOf(scene) as number;
  const left = inSuit(unseenIn(scene), suit);
  const mine = inSuit(scene.record.hand, suit).length;
  const out = 13 - left.length - mine;
  const rest = OTHERS.filter((s) => s !== to);
  const s = symbol(suit);
  return `${suitTopic(s)} 나온 것이 ${out}장${mine > 0 ? `, 내 손에 ${mine}장` : ""}이라 못 본 것은 ${left.length}장이에요. 내가 ${nameOf(to)}에게 넘긴 ${subj(cardList(left))} 아직 나오지 않았으니, 바로 그 카드예요. 남은 ${suitSubj(s)} 모두 ${nameOf(to)} 손에 있으니 ${names(rest)}에게는 ${suitSubj(s)} 없어요.`;
}

/** 그 사람이 그 무늬를 마지막으로 낸 기록 */
const lastOwn = (scene: HeartsScene, seat: number, suit: Suit) =>
  scene.record.tricks
    .flatMap((t, i) =>
      t.plays.map((p) => ({ ...p, turn: i + 1, lead: t.leadSuit })),
    )
    .findLast((p) => p.seat === seat && suitOf(p.card) === suit);

/** 하트나 ♠Q를 버릴 수 있었는데 다른 카드를 버린 것으로는 모른다는 말 */
function sparedLine(m: Miss, what: string): string {
  const did = `${topic(nameOf(m.seat))} ${m.turn}턴에 ${suitObj(symbol(m.suit))} 따라 내지 않고 ${obj(cardLabel(m.card))} 버렸어요.`;
  return m.turn === 1
    ? `${did} 첫 턴에는 하트와 ♠Q가 있어도 버릴 수 없으니, ${what} 없다는 뜻이 아니에요.`
    : `${did} 어떤 카드를 버릴지는 스스로 고르니, ${what} 없다는 뜻이 아니에요.`;
}

/** 그 사람에게 그 무늬가 있는지 모르는 까닭. `told`는 그 사람이 따라 내지 않은 턴을 앞에서 이미 말했을 때 */
function unsureLine(
  scene: HeartsScene,
  seat: number,
  suit: Suit,
  told = false,
): string {
  const s = symbol(suit);
  const own = lastOwn(scene, seat, suit);
  const last = spared(scene)
    .filter((m) => m.seat === seat)
    .at(-1);
  if (suit === "H" && last && !(own && own.turn > last.turn))
    return sparedLine(last, "하트가");
  if (suit === "H" && last && own)
    return `그때 하트를 버리지 않았지만, 어떤 카드를 버릴지는 스스로 골라요. ${topic(nameOf(seat))} ${own.turn}턴에 ${obj(cardLabel(own.card))} 냈고, 하트가 더 있는지는 알 수 없어요.`;
  if (told && own)
    return `${own.turn}턴에 ${obj(cardLabel(own.card))} ${own.lead === suit ? "냈" : "버렸"}지만, ${suitSubj(s)} 더 있는지는 알 수 없어요.`;
  if (!own)
    return `${topic(nameOf(seat))} 아직 ${suitObj(s)} 낸 적이 없지만, ${suitRo(s)} 시작한 턴에 다른 무늬를 낸 적도 없어요. 그래서 없다고 할 수 없어요.`;
  const card = cardLabel(own.card);
  const gone = inSuit(scene.record.passed ?? [], suit);
  if (receiverOf(scene) === seat && gone.length > 0) {
    const turns = gone.map(
      (c) =>
        `${topic(cardLabel(c))} ${scene.record.tricks.findIndex((t) => t.plays.some((p) => p.card === c)) + 1}턴`,
    );
    return `내가 ${nameOf(seat)}에게 넘긴 ${turns.join(", ")}에 이미 나왔어요. 넘긴 카드 말고도 ${suitSubj(s)} 있을 수 있으니, 더 있는지는 알 수 없어요.`;
  }
  if (own.lead !== suit && own.lead)
    return `${topic(nameOf(seat))} ${own.turn}턴에 ${suitObj(symbol(own.lead))} 따라 내지 않고 ${obj(card)} 버렸어요. 없는 무늬는 ${symbol(own.lead)}이고, ${suitSubj(s)} 더 있는지는 알 수 없어요.`;
  return `${topic(nameOf(seat))} ${own.turn}턴에 ${obj(card)} 냈어요. 그 카드가 마지막이었을 수도 있고 더 있을 수도 있어요.`;
}

/** 그 무늬를 버린 사람에게 없는 것은 버린 무늬가 아니라 선 무늬라는 말 */
function discardLine(scene: HeartsScene, seat: number, suit: Suit): string {
  const miss = missesIn(scene).findLast(
    (m) => m.seat === seat && suitOf(m.card) === suit,
  );
  if (!miss) return "";
  return `${topic(nameOf(seat))} ${miss.turn}턴에 ${obj(cardLabel(miss.card))} 버렸는데, 없는 무늬는 그 턴의 선 무늬인 ${symbol(miss.suit)}이고 버린 무늬가 아니에요.`;
}

/** 내가 넘긴 카드가 받은 사람 손에 있다는 말 */
const keptLine = (seat: number, cards: readonly Card[]) =>
  `내가 ${nameOf(seat)}에게 넘긴 ${topic(cardList(cards))} 아직 나오지 않았으니 ${nameOf(seat)} 손에 있어요.`;

const wrongOptions = (
  scene: HeartsScene,
  asked: VoidAsked,
  tells: readonly VoidConcept[],
) => voidOptions(scene, asked, tells).slice(1);

const missesOf = (scene: HeartsScene, seat: number, suit: Suit) =>
  lastMisses(missesIn(scene)).filter((m) => m.seat === seat && m.suit === suit);

function whoLine(
  scene: HeartsScene,
  suit: Suit,
  tells: readonly VoidConcept[],
): string {
  const asked: VoidAsked = { kind: "who", suit };
  const s = symbol(suit);
  const right = voidValue(scene, asked) as readonly number[];
  const misses = lastMisses(missesIn(scene)).filter((m) => m.suit === suit);
  const missed = OTHERS.filter((o) => misses.some((m) => m.seat === o));
  const rest = right.filter((o) => !missed.includes(o));
  if (countedOut(scene, suit))
    return join([
      countLine(scene, suit),
      missed.length > 0 && rest.length > 0
        ? `${suitObj(s)} 따라 내지 않은 ${names(missed)}만이 아니라 ${names(rest)}에게도 없어요.`
        : "",
    ]);
  const text = wrongOptions(scene, asked, tells)
    .filter((o) => o !== "세 사람 모두")
    .join("·");
  const wrong = OTHERS.filter(
    (o) => !right.includes(o) && text.includes(nameOf(o)),
  );
  return join([
    onlyKept(scene, suit) ? lastLine(scene, suit) : "",
    misses.length > 0 && !onlyKept(scene, suit)
      ? `${missLines(misses)} 선 무늬가 있으면 따라 내야 하니 ${names(missed)}에게는 ${suitSubj(s)} 없어요.`
      : "",
    tells.includes("follow") ? staysLine(scene, misses) : "",
    ...rest.map((o) => unbrokenLine(scene, o)),
    ...wrong.map((o) =>
      hasSuit(scene, o, suit) === "yes"
        ? discardLine(scene, o, suit)
        : unsureLine(scene, o, suit),
    ),
  ]);
}

function whatLine(
  scene: HeartsScene,
  seat: number,
  tells: readonly VoidConcept[],
): string {
  const asked: VoidAsked = { kind: "what", seat };
  const right = voidValue(scene, asked) as readonly Suit[];
  const lead = unbrokenLine(scene, seat);
  const misses = lastMisses(missesIn(scene)).filter((m) => m.seat === seat);
  const missed = right.filter((s) => misses.some((m) => m.suit === s));
  const list = suitSubj(missed.map(symbol).join("·"));
  const text = wrongOptions(scene, asked, tells).join("·");
  const wrong = (["C", "D", "S", "H"] as const).filter(
    (s) => !right.includes(s) && text.includes(symbol(s)),
  );
  if (lead) return lead;
  if (right.length === 0) return brokenLine(scene, seat);
  return join([
    missed.length > 0
      ? `${missLines(misses)} 선 무늬가 있으면 따라 내야 하니 ${nameOf(seat)}에게는 ${list} 없어요.`
      : "",
    tells.includes("follow") ? staysLine(scene, misses) : "",
    ...right
      .filter((s) => !missed.includes(s))
      .map((s) =>
        onlyKept(scene, s) ? lastLine(scene, s) : countLine(scene, s),
      ),
    ...wrong.map((s) => unsureLine(scene, seat, s, misses.length > 0)),
  ]);
}

/** 있는지(없는지) 아는 까닭. 버릴 수 있는지 묻는 문제도 이것으로 시작한다 */
function hasLine(
  scene: HeartsScene,
  seat: number,
  suit: Suit,
  tells: readonly VoidConcept[],
): string {
  const s = symbol(suit);
  const has = hasSuit(scene, seat, suit);
  if (has === "unsure") return unsureLine(scene, seat, suit);
  if (has === "no") {
    const misses = missesOf(scene, seat, suit);
    if (countedOut(scene, suit)) return countLine(scene, suit);
    const before = scene.record.tricks.findIndex((t) =>
      t.plays.some((p) => p.seat === seat && suitOf(p.card) === suit),
    );
    if (tells.length === 0 && before >= 0)
      return `${topic(nameOf(seat))} ${before + 1}턴에는 ${suitObj(s)} 따라 냈어요. 하지만 ${missLines(misses)} 그때부터 ${nameOf(seat)}에게는 ${suitSubj(s)} 없어요.`;
    return join([
      `${missLines(misses)} ${nameOf(seat)}에게는 ${suitSubj(s)} 없어요.`,
      tells.includes("follow") ? staysLine(scene, misses) : "",
    ]);
  }
  const kept = keptBy(scene, seat, suit);
  if (kept.length > 0) return keptLine(seat, kept);
  const rest = OTHERS.filter((o) => o !== seat);
  const left = inSuit(unseenIn(scene), suit).length;
  return `${missLines(rest.flatMap((o) => missesOf(scene, o, suit)))} ${names(rest)}에게 ${suitSubj(s)} 없으니, 못 본 ${suitCards(suit)} ${left}장은 모두 ${nameOf(seat)} 손에 있어요.`;
}

function cardLine(scene: HeartsScene, card: Card): string {
  const suit = suitOf(card) as Suit;
  const name = cardLabel(card);
  const right = voidValue(scene, { kind: "card", card }) as readonly number[];
  const to = receiverOf(scene);
  const mine = inSuit(scene.record.passed ?? [], suit);
  if (mine.includes(card)) return keptLine(to as number, [card]);
  const misses = OTHERS.filter((o) => !right.includes(o)).flatMap((o) =>
    missesOf(scene, o, suit),
  );
  if (misses.length === 0) {
    return join([
      ...lastMisses(spared(scene)).map((m) => sparedLine(m, subj(name))),
      ...OTHERS.filter((o) => mine.length > 0 && o === to).map(
        (o) =>
          `내가 ${nameOf(o)}에게 넘긴 ${topic(suitCards(suit))} ${copula(cardList(mine))}. ${topic(name)} 넘기지 않았어요.`,
      ),
      `${suitObj(symbol(suit))} 따라 내지 않은 사람이 없으니 세 사람 모두 쥐고 있을 수 있어요.`,
    ]);
  }
  return join([
    missLines(misses),
    // 두 사람이면 「민준이나 지호」, 「서연이나 지호」, 「민준이나 서연」이라 앞 이름은 늘 받침이 있다
    `${names([...new Set(misses.map((m) => m.seat))])}에게는 ${suitSubj(symbol(suit))} 없으니, ${topic(name)} ${right.map(nameOf).join("이나 ")} 손에 있어요.`,
    mine.length > 0 && to !== null
      ? `내가 ${nameOf(to)}에게 넘긴 ${topic(suitCards(suit))} ${copula(cardList(mine))}. ${topic(name)} 넘기지 않았어요.`
      : "",
  ]);
}

function dumpLine(
  scene: HeartsScene,
  asked: Extract<VoidAsked, { kind: "dump" }>,
  tells: readonly VoidConcept[],
): string {
  const { seat, suit, card } = asked;
  const s = symbol(suit);
  const name = cardLabel(card);
  const why = hasLine(scene, seat, suit, tells);
  switch (hasSuit(scene, seat, suit)) {
    case "no":
      return join([
        why,
        `선 무늬가 없으면 아무 카드나 버릴 수 있으니 ${name}도 버릴 수 있어요.`,
        !scene.view.heartsBroken && suitOf(card) === "H"
          ? "아직 하트가 깨지지 않았지만, 그때 못 하는 것은 하트로 시작하는 것이고 버리는 것은 할 수 있어요."
          : "",
      ]);
    case "yes":
      return `${why} ${suitSubj(s)} 있으면 따라 내야 하니 ${topic(name)} 버릴 수 없어요.`;
    case "unsure":
      return `${why} ${suitSubj(s)} 있으면 따라 내야 하고, 없으면 ${obj(name)} 버릴 수 있어요.`;
  }
}

export function explainOf(
  scene: HeartsScene,
  asked: VoidAsked,
  tells: readonly VoidConcept[],
): string {
  switch (asked.kind) {
    case "who":
      return whoLine(scene, asked.suit, tells);
    case "what":
      return whatLine(scene, asked.seat, tells);
    case "has":
      if (asked.won) {
        const s = suitSubj(symbol(asked.suit));
        const miss = missesOf(scene, asked.seat, asked.suit)[0] as Miss;
        return `먹은 카드는 옆에 모아 두고 손에 넣지 않아요. ${miss.turn}턴에 ${s} 한 장도 없었으니, ${asked.won}턴에 ${suitObj(symbol(asked.suit))} 먹었어도 ${nameOf(asked.seat)}에게는 ${s} 없어요.`;
      }
      return hasLine(scene, asked.seat, asked.suit, tells);
    case "card":
      return cardLine(scene, asked.card);
    case "dump":
      return dumpLine(scene, asked, tells);
  }
}

/** 물음 앞에서 알려 주는 앞 개념. 볼 곳만 말하고, 거기서 무엇을 알 수 있는지는 말하지 않는다 */
const TELL_TEXT: Partial<Record<VoidConcept, string>> = {
  follow: "없는 무늬가 있는지는 선 무늬를 따라 내지 않은 기록을 보고 판단해요.",
  passed: "내가 넘긴 카드도 함께 보고 판단해요.",
};

/** 버릴 수 있는지 묻는 문제가 모두 알려 주는 앞 개념. 문제마다 다른 문장을 보이면 어느 문장인지가 답을 가리킨다 */
export const DUMP_TELLS = ["follow", "passed", "counted"] as const;
const DUMP_TELL_TEXT =
  "누구에게 어느 무늬가 있는지는 선 무늬를 따라 내지 않은 기록, 내가 넘긴 카드, 13장이 모두 보였는지를 보고 판단해요.";

/** 물음 앞 도움 문장 */
function tellTexts({ asked, tells }: VoidProblem): string[] {
  if (asked.kind === "dump") return [DUMP_TELL_TEXT];
  // 먹은 턴을 묻는 물음은 규칙 대신 그 사람에게 있었던 일로 알려 준다
  if (asked.kind === "has" && asked.won) return [];
  return tells.map((c) => {
    const text = TELL_TEXT[c];
    if (!text) throw new Error(`알려 줄 문장이 없는 개념: ${c}`);
    return text;
  });
}

/** 없는 무늬가 든 턴을 먹은 사람을 묻는 물음. 따라 내지 않은 턴과 먹은 턴을 말해 주고, 먹은 카드가 손에 들어오는지만 남긴다 */
function wonQuestion(
  scene: HeartsScene,
  { seat, suit }: { seat: number; suit: Suit },
  won: number,
): string {
  const miss = missesOf(scene, seat, suit)[0] as Miss;
  const cards = inSuit(
    (scene.record.tricks[won - 1]?.plays ?? []).map((p) => p.card),
    suit,
  );
  return `${topic(nameOf(seat))} ${miss.turn}턴에 ${suitSubj(symbol(suit))} 없어서 ${obj(cardLabel(miss.card))} 버렸고, ${won}턴에는 ${subj(cardList(cards))} 든 턴을 먹었어요. 지금 ${nameOf(seat)}에게 ${suitSubj(`**${symbol(suit)}**`)} 있을까요?`;
}

function questionOf(scene: HeartsScene, asked: VoidAsked): string {
  switch (asked.kind) {
    case "who":
      return `**${suitSubj(symbol(asked.suit))} 없는 것이 확실한 사람**은 누구일까요?`;
    case "what":
      return `${nameOf(asked.seat)}에게 **없는 것이 확실한 무늬**는 무엇일까요?`;
    case "has":
      if (asked.won) return wonQuestion(scene, asked, asked.won);
      return `${nameOf(asked.seat)}에게 ${suitSubj(`**${symbol(asked.suit)}**`)} 있을까요?`;
    case "card":
      return `${topic(`**${cardLabel(asked.card)}**`)} 아직 나오지 않았어요. 누가 쥐고 있을 수 있을까요?`;
    case "dump":
      return `${topic(cardLabel(asked.card))} 내가 넘겨서 ${nameOf(asked.seat)} 손에 있어요. 내가 **${suitRo(symbol(asked.suit))} 시작하면** ${topic(nameOf(asked.seat))} ${obj(cardLabel(asked.card))} 버릴 수 있을까요?`;
  }
}

/* ---------- 문제 ---------- */

export interface VoidProblem {
  concept: VoidConcept;
  /** 이 문제를 푸는 데 필요하지만 가르치지는 않는 앞 개념. 물음이 문장으로 알려 주므로 몰라도 막히지 않는다 */
  tells: readonly VoidConcept[];
  asked: VoidAsked;
  game: HeartsGame;
}

const problem = (
  game: keyof typeof VOID_GAMES,
  turn: number,
  concept: VoidConcept,
  asked: VoidAsked,
  ...tells: VoidConcept[]
): VoidProblem => ({
  concept,
  tells,
  asked,
  game: atMyTurn(VOID_GAMES[game], turn),
});

/** 설명 쪽마다 이어지는 문제 */
export const VOID_PROBLEMS = {
  follow: [
    problem("followA", 8, "follow", { kind: "who", suit: "S" }),
    problem("followB", 6, "follow", { kind: "what", seat: 3 }),
    problem(
      "staysA",
      6,
      "stays",
      { kind: "has", seat: 2, suit: "S", won: 5 },
      "follow",
    ),
  ],
  unsure: [
    problem("moreA", 5, "more", { kind: "has", seat: 1, suit: "C" }),
    problem("later", 5, "follow", { kind: "has", seat: 3, suit: "C" }),
    problem("choiceB", 7, "choice", { kind: "what", seat: 3 }),
    problem("choiceA", 5, "choice", { kind: "card", card: "SQ" }),
    problem("firstTurn", 4, "choice", { kind: "has", seat: 1, suit: "H" }),
  ],
  counted: [
    problem("countedA", 6, "counted", { kind: "who", suit: "S" }),
    problem("countedB", 8, "counted", { kind: "what", seat: 2 }),
  ],
  hearts: [
    problem("unbrokenB", 7, "unbroken", { kind: "who", suit: "S" }),
    problem("broken", 5, "broken", { kind: "what", seat: 2 }),
    problem("unbrokenA", 9, "unbroken", { kind: "what", seat: 3 }),
  ],
  holders: [
    problem("aloneB", 5, "alone", { kind: "card", card: "CA" }, "follow"),
    problem(
      "aloneA",
      7,
      "alone",
      { kind: "has", seat: 2, suit: "H" },
      "follow",
    ),
  ],
  passed: [
    problem("passedA", 6, "passed", { kind: "has", seat: 3, suit: "C" }),
    problem("gone", 7, "more", { kind: "has", seat: 2, suit: "S" }),
    problem("passedB", 5, "passed", { kind: "card", card: "SJ" }),
    problem("lastA", 8, "last", { kind: "who", suit: "S" }, "passed"),
    problem("lastB", 6, "last", { kind: "what", seat: 2 }, "passed"),
    problem("aloneC", 7, "alone", { kind: "card", card: "SQ" }, "follow"),
  ],
  lead: [
    problem(
      "dumpHeart",
      6,
      "dump",
      { kind: "dump", seat: 1, suit: "D", card: "HA" },
      "follow",
    ),
    problem(
      "must",
      4,
      "must",
      { kind: "dump", seat: 2, suit: "D", card: "SQ" },
      "passed",
    ),
    problem("dumpUnsure", 6, "more", {
      kind: "dump",
      seat: 1,
      suit: "C",
      card: "SQ",
    }),
    problem(
      "dumpQueen",
      7,
      "dump",
      { kind: "dump", seat: 2, suit: "C", card: "SQ" },
      "counted",
    ),
  ],
} satisfies Record<string, VoidProblem[]>;

/** 시험이 문제의 장면과 개념을 읽는 곳 */
export const VOID_STEP_DATA = new Map<
  Step,
  VoidProblem & { scene: HeartsScene }
>();

function quizStep(problem: VoidProblem): Step {
  const { asked, tells } = problem;
  const scene = sceneOf(problem.game);
  const options = voidOptions(scene, asked, tells);
  const step: Step = {
    kind: "quiz",
    question: join([...tellTexts(problem), questionOf(scene, asked)]),
    record: scene.record,
    options,
    answer: options.indexOf(voidOption(asked, voidValue(scene, asked))),
    explain: explainOf(scene, asked, tells),
  };
  VOID_STEP_DATA.set(step, { ...problem, scene });
  return step;
}

/* ---------- 단원 ---------- */

/** 설명 쪽이 표로 보이는 판(턴을 바꿔 가며 쓴다) */
export const VOID_EXAMPLE = {
  early: atMyTurn(VOID_GAMES.example, 5),
  late: atMyTurn(VOID_GAMES.example, 8),
};

function buildSteps(): Step[] {
  const early = sceneOf(VOID_EXAMPLE.early);
  const late = sceneOf(VOID_EXAMPLE.late);
  return [
    {
      kind: "explain",
      title: "따라 내지 않으면 없는 무늬",
      body: [
        "선 무늬가 손에 있으면 반드시 따라 내야 해요. 그래서 누가 다른 무늬를 냈다면, **그 사람에게는 선 무늬가 한 장도 없어요.**",
        "이 판의 2턴은 ♠로 시작했는데 지호는 ◆3을 냈어요. 지호에게 없는 것은 버린 ◆가 아니라 **선 무늬인 ♠**예요.",
        "한 번 없으면 **판이 끝날 때까지 없어요.** 지호는 6턴에 ♠K와 ♠J가 든 턴을 먹었지만, 먹은 카드는 옆에 모아 두고 손에 넣지 않으니 여전히 ♠가 없어요.",
        "한 무늬가 여러 사람에게 없을 수도 있어요. 6턴은 ♣로 시작했는데 민준은 ♠K, 서연은 ♠J를 냈으니 두 사람 모두 ♣가 없어요. 한 사람에게 여러 무늬가 없을 수도 있어서, 모든 턴을 살펴봐요.",
      ],
      record: late.record,
    },
    ...VOID_PROBLEMS.follow.map(quizStep),
    {
      kind: "explain",
      title: "없다고 할 수 없는 때",
      body: [
        "무늬를 따라 냈다고 해서 **그 무늬가 더 있다는 뜻은 아니에요.** 이 판의 4턴에 서연은 ♣5를 냈어요. 그 카드가 마지막이었을 수도 있고 더 있을 수도 있어요. 그 뒤에 따라 내지 않으면 그때 없다고 알게 돼요.",
        "다른 무늬 턴에 버린 카드도 같아요. 지호는 2턴에 ◆3을 버리고 3턴에 ◆A를 냈지만, ◆가 더 있는지는 이 표로 알 수 없어요.",
        "하트나 ♠Q를 **버리지 않았다고 해서 없다는 뜻도 아니에요.** 어떤 카드를 버릴지는 스스로 골라요. 지호는 2턴에 ◆3을 버렸지만, 하트가 있는데 아껴 두었을 수도 있어요.",
        "첫 턴에는 하트와 ♠Q를 버릴 수 없어요. 그래서 첫 턴에 다른 카드를 버린 것을 보고 하트가 없다고 하면 안 돼요.",
      ],
      record: early.record,
    },
    ...VOID_PROBLEMS.unsure.map(quizStep),
    {
      kind: "explain",
      title: "13장이 모두 보인 무늬",
      body: [
        "모두 따라 냈어도 없는 무늬를 알 수 있는 때가 있어요. 한 무늬는 13장이니, 나온 것과 내 손에 있는 것을 더해 **13장이면 다른 세 사람에게는 그 무늬가 없어요.**",
        `이 판을 볼게요. ${countLine(late, "C")}`,
      ],
      record: late.record,
    },
    ...VOID_PROBLEMS.counted.map(quizStep),
    {
      kind: "explain",
      title: "하트로 시작한 사람",
      body: [
        "하트가 깨지기 전에는 선일 때 하트를 낼 수 없지만, 손에 하트만 남았으면 낼 수 있어요. 그래서 **하트가 깨지기 전에 하트로 시작한 사람에게는 ♣·◆·♠가 모두 없어요.**",
        "이 판의 7턴에 지호가 ♥3으로 시작했어요. 그 전에는 하트가 한 장도 나오지 않았으니, 지호 손에는 하트만 있어요.",
        "**하트가 이미 깨진 뒤에 하트로 시작한 것으로는 없는 무늬를 알 수 없어요.** 그때는 다른 무늬가 있어도 하트로 시작할 수 있어요. 하트로 시작한 사람을 보면, 그 전에 하트가 나왔는지부터 봐요.",
      ],
      record: late.record,
    },
    ...VOID_PROBLEMS.hearts.map(quizStep),
    {
      kind: "explain",
      title: "못 본 카드를 쥔 사람",
      body: [
        "못 본 카드는 모두 다른 세 사람 손에 있어요. 거기서 **그 무늬가 없는 사람을 빼면** 쥐고 있을 수 있는 사람이 남아요.",
        "이 판에서 ♥K는 아직 나오지 않았고 내 손에도 없어요. 7턴은 ♥로 시작했는데 서연은 ♠8을 냈으니 서연에게는 ♥가 없어요. 그래서 ♥K는 민준이나 지호 손에 있어요.",
        "두 사람에게 그 무늬가 없으면 **못 본 그 무늬 카드는 모두 남은 한 사람 손에** 있어요.",
      ],
      record: late.record,
    },
    ...VOID_PROBLEMS.holders.map(quizStep),
    {
      kind: "explain",
      title: "넘긴 카드와 맞춰 보기",
      body: [
        "내가 넘긴 카드가 아직 나오지 않았으면 받은 사람 손에 있어요. 그러니 **받은 사람에게는 그 무늬가 꼭 있어요.** 이 판에서 서연에게 넘긴 ◆10이 아직 나오지 않았으니, 서연에게는 ◆가 있어요.",
        "넘긴 카드가 이미 나왔으면 더 있는지는 몰라요. 서연에게 넘긴 ♠A와 ♠J는 2턴과 6턴에 나왔고, 서연에게 ♠가 더 있는지는 이 표로 알 수 없어요.",
        "못 본 그 무늬 카드가 내가 넘긴 것뿐이면, **받지 않은 두 사람에게는 그 무늬가 없어요.** 못 본 ◆가 ◆10뿐이었다면 민준과 지호에게는 ◆가 없는 거예요.",
        "받은 사람도 선 무늬를 따라 내지 않으면 그 무늬가 없어요. 그때는 내가 넘긴 그 무늬 카드도 이미 다 나온 뒤예요.",
      ],
      record: late.record,
    },
    ...VOID_PROBLEMS.passed.map(quizStep),
    {
      kind: "explain",
      title: "내가 시작하면 누가 버릴까",
      body: [
        "내가 선일 때, 없는 무늬를 알면 누가 점수 카드를 버릴 수 있는지 미리 알 수 있어요. 시작할 무늬가 **없는 사람은 하트나 ♠Q도 버릴 수 있고, 있는 사람은 따라 내야 해서 버릴 수 없어요.** 있는지 모르면 버릴 수 있는지도 몰라요.",
        "이 판은 내가 선이에요. ◆4로 시작하면 서연은 내가 넘긴 ◆10을 쥐고 있으니 ◆를 내야 해요. 지호는 하트만 남았으니 하트를 버려요.",
        "첫 턴이 지나면 하트가 깨지기 전에도 하트를 버릴 수 있어요. 깨지기 전에 못 하는 것은 하트로 시작하는 것이에요.",
      ],
      record: late.record,
    },
    ...VOID_PROBLEMS.lead.map(quizStep),
  ];
}

/** id는 정답 화면 자리를 정하는 씨앗이기도 하다(tutorial/answer-slots.ts). 바꾸면 다른 단원의 자리도 함께 움직인다 */
export const heartsVoidLesson = (): HeartsLesson =>
  lazyLesson<HeartsLesson>(
    {
      id: "hearts-void",
      title: "없는 무늬와 넘긴 카드로 알아내기",
      summary: "누구에게 무슨 무늬가 없고, 못 본 카드를 누가 쥐었는지 찾기",
    },
    buildSteps,
  );
