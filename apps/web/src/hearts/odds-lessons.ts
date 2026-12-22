/*
 * 하트 중급 3 「♠Q와 남은 카드의 확률」(docs/60-curriculum-hearts.md 중급 3). 못 본 카드가 누구 손에 있을지를 칸으로 셈하고, 무늬마다 못
 * 본 장수와 쥘 수 있는 사람을 견줘 시작할 카드를 고른다. 셈하는 법과 낱말(칸·확률·조합·몰리다·갈리다)은 마이티 「바닥 카드와 남은 카드의 확률」과 같다. 정답·보기·풀이
 * 속 수는 odds-quiz.ts의 셈이고, 시험이 될 수 있는 판을 모두 세어(hearts-exact-suite.ts) 같은지 본다.
 */
import { type Card, type Suit, suitOf } from "@game/mighty-engine";

import { cardLabel, SUIT_SYMBOL } from "@/game/terms";
import { copula, ro, subj, topic } from "@/lib/josa";
import { lazyLesson } from "@/tutorial/lazy-lesson";
import { about, shareOptionTexts } from "@/tutorial/odds-options";
import {
  cardList,
  notIn,
  suitObj,
  suitSubj,
  suitTopic,
} from "@/tutorial/record-count";
import { inSuit } from "@/tutorial/trick-record";

import { type HeartsGame, type HeartsScene, sceneOf } from "./hearts-record";
import {
  COMBO_CHOICES,
  type CompareAsked,
  compareAnswer,
  compareOptions,
  compareValues,
  holdersOf,
  isCompare,
  type Layout,
  layoutOf,
  looseIn,
  type OddsAsked,
  type OddsConcept,
  OPPOSITE,
  pilesOf,
  type ShareAsked,
  shareOptions,
  shareValue,
} from "./odds-quiz";
import { ODDS_EXAMPLES, ODDS_GAMES } from "./odds-scenes";
import type { HeartsLesson } from "./tutorial";
import { SEAT_NAMES } from "./tutorial-tricks";
import { missesIn } from "./void-quiz";

type Step = HeartsLesson["steps"][number];

/* ---------- 문제 ---------- */

export interface OddsProblem {
  concept: OddsConcept;
  /** 물음이 미리 알려 준 앞 개념 */
  tells?: readonly OddsConcept[];
  asked: OddsAsked;
  game: HeartsGame;
  /** ♠Q를 끌어내려고 시작하는 내 ♠ */
  lead?: Card;
  /** 보기로 쓰지 않는 틀린 셈의 이름 */
  leave?: readonly string[];
}

const G = ODDS_GAMES;
/** 설명 쪽마다 바로 뒤에 두는 문제 */
export const ODDS_PROBLEMS = {
  size: [
    {
      concept: "size",
      asked: { kind: "seat", card: "D8", seat: 1 },
      game: G.sizeA,
    },
    {
      concept: "size",
      asked: { kind: "seat", card: "S5", seat: 3 },
      game: G.sizeB,
    },
  ],
  passed: [
    {
      concept: "kept",
      // 받지 않은 사람을 묻는다. 넘긴 카드를 못 본 카드 장수에서 빼지 않으면 33%로 틀린다
      asked: { kind: "seat", card: "SQ", seat: 1 },
      game: G.kept,
    },
    {
      concept: "gone",
      asked: { kind: "seat", card: "SQ", seat: 1 },
      game: G.gone,
      leave: [OPPOSITE],
    },
  ],
  void: [
    {
      concept: "void",
      asked: { kind: "seat", card: "SQ", seat: 3 },
      game: G.void,
      leave: [OPPOSITE],
    },
  ],
  filled: [
    {
      concept: "filled",
      tells: ["void"],
      asked: { kind: "seat", card: "SQ", seat: 3 },
      game: G.filled,
    },
  ],
  none: [
    {
      concept: "none",
      asked: { kind: "none", cards: ["C7", "CQ"], seat: 3 },
      game: G.noneA,
    },
    {
      concept: "next",
      asked: { kind: "none", cards: ["H2", "H4", "H5"], seat: 2 },
      game: G.noneB,
      leave: [OPPOSITE],
    },
  ],
  two: [
    {
      concept: "next",
      asked: { kind: "apart", cards: ["S3", "S4"] },
      game: G.two,
    },
  ],
  three: [
    {
      concept: "who",
      asked: { kind: "together", cards: ["C7", "C9", "CJ"] },
      game: G.gather,
    },
    {
      concept: "next",
      asked: { kind: "apart", cards: ["C7", "C10", "CJ"] },
      game: G.apart,
    },
  ],
  pair: [
    {
      concept: "which",
      asked: { kind: "pair", cards: ["C6", "CQ", "CA"] },
      game: G.pair,
    },
  ],
  forced: [
    {
      concept: "forced",
      asked: { kind: "forced", cards: ["S6"] },
      lead: "S5",
      game: G.forcedA,
    },
    {
      concept: "forced",
      asked: { kind: "forced", cards: ["S6", "S7", "S8", "S10"] },
      lead: "S2",
      game: G.forcedB,
    },
  ],
  dump: [
    {
      concept: "left",
      asked: { kind: "dump", cards: ["CA", "DK"] },
      game: G.dumpA,
    },
    {
      concept: "left",
      asked: { kind: "dump", cards: ["C9", "DA"] },
      game: G.dumpB,
    },
  ],
  dumpVoid: [
    {
      concept: "void",
      tells: ["left"],
      asked: { kind: "dump", cards: ["CA", "DQ"] },
      game: G.dumpVoid,
    },
  ],
  dumpKept: [
    {
      concept: "kept",
      tells: ["left"],
      asked: { kind: "dump", cards: ["CK", "DK"] },
      game: G.dumpKept,
    },
  ],
} satisfies Record<string, readonly OddsProblem[]>;

/** 조합의 가짓수를 묻는 문제. 판 없이 칸 수만으로 묻는다 */
export const COMBO_QUESTION =
  "세 사람이 3장씩 들고 있어서 모두 9칸이고, 못 본 ◆가 2장이에요. ◆ 2장이 들어갈 칸의 조합은 **모두 몇 가지**일까요?";

/* ---------- 풀이 ---------- */

const nameOf = (seat: number) => SEAT_NAMES[seat] as string;
const total = (ns: readonly number[]) => ns.reduce((a, b) => a + b, 0);
const symbolOf = (card: Card) => SUIT_SYMBOL[suitOf(card) as Suit];
const COUNT_WORDS = ["", "한", "두", "세", "네"];
const join = (parts: readonly string[]) => parts.filter(Boolean).join(" ");
/** 「15/19 × 10/18」 */
const product = (n: number, part: (i: number) => [number, number]) =>
  Array.from({ length: n }, (_, i) => part(i).join("/")).join(" × ");

/** 없는 무늬를 알게 된 까닭. 처음 따라 내지 않은 턴을 짚는다 */
export function voidReason(scene: HeartsScene, seat: number, suit: Suit) {
  const miss = missesIn(scene).find((m) => m.seat === seat && m.suit === suit);
  if (!miss) throw new Error(`${nameOf(seat)}: 따라 내지 않은 턴이 없다`);
  const s = SUIT_SYMBOL[suit];
  return `${topic(nameOf(seat))} ${miss.turn}턴에 ${suitObj(s)} 따라 내지 않아서 ${suitSubj(s)} 없어요.`;
}

/** 내가 넘긴 카드가 받은 사람 손에 있는지 */
function passedLine(l: Layout): string {
  if (l.receiver === null || l.kept.length === 0) return "";
  const to = nameOf(l.receiver);
  const out = notIn(l.passed, new Set(l.kept));
  return join([
    `내가 ${to}에게 넘긴 카드 가운데 ${topic(cardList(l.kept))} 아직 나오지 않았으니 ${to} 손에 있어요.`,
    out.length > 0 ? `${topic(cardList(out))} 이미 나왔으니 빼지 않아요.` : "",
  ]);
}

function explainSeat(
  l: Layout,
  scene: HeartsScene,
  asked: Extract<ShareAsked, { kind: "seat" }>,
): string {
  const suit = suitOf(asked.card) as Suit;
  const card = cardLabel(asked.card);
  const name = nameOf(asked.seat);
  const piles = pilesOf(l);
  const mine = piles.find((p) => p.seat === asked.seat)?.cells ?? 0;
  const holders = holdersOf(l, suit);
  const all = total(holders.map((p) => p.cells));
  const end = (cells: number) =>
    `${mine} ÷ ${cells}, ${copula(about(shareValue(l, asked)))}.`;
  if (holders.length < piles.length) {
    const reasons = l.voids
      .filter((v) => v.suit === suit)
      .map((v) => voidReason(scene, v.seat, suit));
    return `${reasons.join(" ")} ${topic(card)} 나머지 ${COUNT_WORDS[holders.length]} 사람의 ${all}칸 가운데 하나에 있고, 그중 ${name}의 칸은 ${mine}칸이에요. ${end(all)}`;
  }
  const empty = l.voids.find((v) => v.seat === asked.seat);
  if (empty) {
    const s = SUIT_SYMBOL[empty.suit];
    const gone = looseIn(l, empty.suit).length;
    return `못 본 카드 ${all}장 가운데 ${suitTopic(s)} ${gone}장이에요. ${name}의 ${mine}칸에는 ${suitSubj(s)} 들어갈 수 없으니, 나머지 ${all} − ${gone} = ${all - gone}장 가운데 ${mine}장이 있어요. ${topic(card)} 그 ${all - gone}장 가운데 하나예요. ${end(all - gone)}`;
  }
  const hands = piles.map((p) => `${nameOf(p.seat)} ${p.cells}칸`).join(", ");
  const passed = passedLine(l);
  return join([
    passed,
    `${passed ? "무엇이 들었는지 모르는" : "못 본 카드가 있을"} 칸은 ${hands}, 모두 ${all}칸이에요.`,
    `${name}의 칸은 ${mine}칸이니 ${end(all)}`,
  ]);
}

function explainNone(
  l: Layout,
  asked: Extract<ShareAsked, { kind: "none" }>,
): string {
  const piles = pilesOf(l);
  const all = total(piles.map((p) => p.cells));
  const mine = piles.find((p) => p.seat === asked.seat)?.cells ?? 0;
  const n = asked.cards.length;
  const name = nameOf(asked.seat);
  const steps = product(n, (i) => [all - mine - i, all - i]);
  return `세 사람에게 ${mine}칸씩, 모두 ${all}칸이고 나머지 두 사람의 칸은 ${all - mine}칸이에요. ${COUNT_WORDS[n]} 장이 모두 그 칸에 있어야 해요. 한 장씩 넣을 때마다 칸이 하나씩 줄어드니 ${steps}, ${copula(about(shareValue(l, asked)))}. 한 장씩 ${name}에게 있을 확률을 더해서 100%에서 빼면, ${name}에게 두 장 이상 함께 있는 경우를 겹쳐 빼게 돼요.`;
}

function explainSplit(
  l: Layout,
  asked: { kind: "apart" | "together" | "pair"; cards: readonly Card[] },
): string {
  const piles = pilesOf(l);
  const h = piles[0]?.cells ?? 0;
  const all = total(piles.map((p) => p.cells));
  const n = asked.cards.length;
  const cells = `세 사람에게 ${h}칸씩, 모두 ${all}칸이에요.`;
  const end = copula(about(shareValue(l, asked)));
  switch (asked.kind) {
    case "together":
      return `${cells} 첫 장은 누구에게 있어도 괜찮아요. 둘째 장과 셋째 장이 그 사람의 남은 칸에 있어야 하니 ${product(n - 1, (i) => [h - 1 - i, all - 1 - i])}, ${end}.`;
    case "apart": {
      const steps = product(n - 1, (i) => [all - h * (i + 1), all - 1 - i]);
      return n === 2
        ? `${cells} 첫 장이 한 칸을 차지하면 ${all - 1}칸이 남고, 그중 다른 두 사람의 칸은 ${all - h}칸이에요. ${steps}, ${end}.`
        : `${cells} 둘째 장은 첫 장이 없는 두 사람에게, 셋째 장은 나머지 한 사람에게 있어야 해요. ${steps}, ${end}.`;
    }
    case "pair": {
      const [a, b, c] = asked.cards.map(cardLabel);
      return `${cells} ${a}·${subj(b as string)} 한 사람에게, ${subj(c as string)} 다른 사람에게 있을 확률은 ${h - 1}/${all - 1} × ${all - h}/${all - 2}, ${copula(about(shareValue(l, asked) / 3))}. 따로 떨어지는 카드는 세 장 가운데 어느 것이든 되니 3을 곱해요. ${end}.`;
    }
  }
}

function explainForced(
  l: Layout,
  asked: { kind: "forced"; cards: readonly Card[] },
): string {
  const piles = pilesOf(l);
  const h = piles[0]?.cells ?? 0;
  const all = total(piles.map((p) => p.cells));
  const n = asked.cards.length;
  const steps = product(n, (i) => [all - h - i, all - 1 - i]);
  return `♠Q 말고 못 본 ♠는 ${cardList(asked.cards)} ${COUNT_WORDS[n]} 장이에요. ♠Q를 쥔 사람에게 ${n === 1 ? "이 카드가 없어야" : "이 가운데 한 장도 없어야"} ♠Q를 낼 수밖에 없어요. 모두 ${all}칸에서 ♠Q가 한 칸을 차지하면 ${all - 1}칸이 남고, 그중 다른 두 사람의 칸은 ${all - h}칸이에요. ${steps}, ${copula(about(shareValue(l, asked)))}.`;
}

function explainDump(
  l: Layout,
  scene: HeartsScene,
  asked: CompareAsked,
  concept: OddsConcept,
): string {
  const values = compareValues(l, asked).map(about);
  const suits = asked.cards.map((c) => suitOf(c) as Suit);
  const counts = suits.map(
    (s) => `${suitTopic(SUIT_SYMBOL[s])} ${inSuit(l.unseen, s).length}장`,
  );
  const shares = asked.cards.map(
    (c, i) => `${ro(cardLabel(c))} 시작하면 ${values[i]}`,
  );
  const result = `누군가 ♠Q를 버릴 수 있을 확률은 ${copula(shares.join(", "))}.`;
  const left = `못 본 ${copula(counts.join(", "))}.`;
  if (concept === "void") {
    const v = l.voids[0] as Layout["voids"][number];
    return `${left} 하지만 ${voidReason(scene, v.seat, v.suit)} ${topic(nameOf(v.seat))} ♠Q를 쥐고 있기만 하면 버릴 수 있어요. ${result}`;
  }
  if (concept === "kept") {
    const suit = suits.find((s) => inSuit(l.kept, s).length > 0) as Suit;
    const s = SUIT_SYMBOL[suit];
    const kept = inSuit(l.kept, suit);
    const to = nameOf(l.receiver as number);
    const loose = looseIn(l, suit).length;
    const other = suits.find((x) => x !== suit) as Suit;
    const many = inSuit(l.unseen, other).length;
    return `${left} 그런데 내가 넘긴 ${topic(cardList(kept))} ${to} 손에 있어요. ${topic(to)} ${suitObj(s)} 따라 내야 해서 ♠Q를 버리지 못하지만, 누가 들었는지 모르는 ${suitTopic(s)} ${loose}장뿐이에요. 한 장을 더해 ${loose + 1}장으로 봐도 ${SUIT_SYMBOL[other]} ${many}장보다 적어요. ${result}`;
  }
  return `${left} 두 무늬 다 누구에게 없는지 아직 몰라요. 못 본 카드가 많은 무늬일수록 ♠Q를 쥔 사람도 그 무늬를 들고 있어서, 따라 내야 할 때가 많아요. ${result}`;
}

function explainOf(l: Layout, scene: HeartsScene, p: OddsProblem): string {
  const { asked } = p;
  switch (asked.kind) {
    case "seat":
      return explainSeat(l, scene, asked);
    case "none":
      return explainNone(l, asked);
    case "forced":
      return explainForced(l, asked);
    case "dump":
      return explainDump(l, scene, asked, p.concept);
    default:
      return explainSplit(l, asked);
  }
}

/* ---------- 물음 ---------- */

/** 견주는 문제가 모두 알려 주는 조건과 볼 곳. 문제마다 다른 문장을 보이면 어느 문장인지가 답을 가리킨다 */
const DUMP_LOOK =
  "어느 카드로 시작해도 이 턴은 내가 먹어요. 무늬마다 못 본 카드가 몇 장인지, 누가 들고 있을 수 있는지 보세요.";

function questionOf(scene: HeartsScene, problem: OddsProblem): string {
  const { asked } = problem;
  switch (asked.kind) {
    case "seat": {
      const known = problem.tells?.includes("void")
        ? missesIn(scene).find((m) => m.seat === asked.seat)
        : undefined;
      const look = known
        ? `${known.turn}턴에 ${subj(nameOf(asked.seat))} 낸 카드를 보세요.`
        : "";
      return join([
        look,
        `못 본 ${subj(`**${cardLabel(asked.card)}**`)} **${nameOf(asked.seat)}**에게 있을 확률은 약 몇 %일까요?`,
      ]);
    }
    case "none":
      return `못 본 ${symbolOf(asked.cards[0] as Card)} 카드는 ${cardList(asked.cards)} ${COUNT_WORDS[asked.cards.length]} 장이에요. **${nameOf(asked.seat)}**에게 이 카드가 **하나도 없을** 확률은 약 몇 %일까요?`;
    case "apart":
      return `못 본 ${cardList(asked.cards)} ${COUNT_WORDS[asked.cards.length]} 장이 **모두 다른 사람**에게 있을 확률은 약 몇 %일까요?`;
    case "together":
      return `못 본 ${cardList(asked.cards)} ${COUNT_WORDS[asked.cards.length]} 장이 **모두 한 사람**에게 있을 확률은 약 몇 %일까요?`;
    case "pair":
      return `못 본 ${cardList(asked.cards)} 세 장이 **한 사람에게 두 장, 다른 사람에게 한 장** 있을 확률은 약 몇 %일까요?`;
    case "forced":
      return `내가 ${ro(cardLabel(problem.lead as Card))} 시작해요. ♠Q를 쥔 사람이 이번 턴에 **♠Q를 낼 수밖에 없을** 확률은 약 몇 %일까요?`;
    case "dump":
      return `${DUMP_LOOK} 누군가 ♠Q를 버릴 수 있을 확률이 **더 낮은** 카드는 무엇일까요?`;
  }
}

/** 시험이 문제의 장면과 개념을 읽는 곳 */
export const ODDS_STEP_DATA = new Map<
  Step,
  OddsProblem & { layout: Layout; scene: HeartsScene; values: number[] }
>();

function quizStep(problem: OddsProblem): Step {
  const { asked, concept, tells, leave } = problem;
  const scene = sceneOf(problem.game);
  const layout = layoutOf(scene);
  const share = isCompare(asked)
    ? null
    : shareOptions(layout, asked, concept, tells, leave);
  const options = isCompare(asked)
    ? compareOptions(asked)
    : shareOptionTexts(share?.values ?? []);
  const step: Step = {
    kind: "quiz",
    question: questionOf(scene, problem),
    record: scene.record,
    options,
    answer: isCompare(asked)
      ? options.indexOf(compareAnswer(layout, asked))
      : (share?.answer ?? -1),
    ...(share ? { ordered: true } : {}),
    explain: explainOf(layout, scene, problem),
  };
  ODDS_STEP_DATA.set(step, {
    ...problem,
    layout,
    scene,
    values: share?.values ?? [],
  });
  return step;
}

function comboStep(): Step {
  return {
    kind: "quiz",
    question: COMBO_QUESTION,
    options: COMBO_CHOICES.map((c) => `${c.ways}가지`),
    ordered: true,
    answer: COMBO_CHOICES.findIndex((c) => c.from === "정답"),
    explain:
      "칸을 하나씩 고르면 9 × 8 = 72가지예요. 고른 차례만 바꾼 것이 2가지씩 있으니 72 ÷ 2 = 36가지예요.",
  };
}

/* ---------- 설명 ---------- */

function buildSteps(): Step[] {
  const cells = sceneOf(ODDS_EXAMPLES.cells);
  const passed = sceneOf(ODDS_EXAMPLES.passed);
  const empty = sceneOf(ODDS_EXAMPLES.empty);
  const alone = sceneOf(ODDS_EXAMPLES.alone);
  const compare = sceneOf(ODDS_EXAMPLES.compare);
  const compareVoid = sceneOf(ODDS_EXAMPLES.compareVoid);
  const compareKept = sceneOf(ODDS_EXAMPLES.compareKept);
  /** ♣와 ◆로 시작했을 때 누군가 ♠Q를 버릴 수 있을 확률 */
  const dumps = (scene: HeartsScene) => {
    const [club, diamond] = compareValues(layoutOf(scene), {
      kind: "dump",
      cards: ["CA", "DA"],
    }).map(about);
    return `누군가 ♠Q를 버릴 수 있을 확률은 ♣가 ${club}, ◆가 ${copula(diamond as string)}.`;
  };
  return [
    {
      kind: "explain",
      title: "못 본 카드가 누구에게 있을까",
      body: [
        "못 본 카드를 세면 무엇이 남았는지는 알지만 누가 들었는지는 몰라요. 그래도 얼마나 그럴 법한지는 셈할 수 있어요. 그럴 법한 정도를 0%에서 100%까지의 수로 나타낸 것이 **확률**이에요.",
        "이 판은 11턴이고 지호가 ♥10으로 시작했어요. 민준과 서연은 3장씩, 지호는 2장을 들고 있어요. 카드 한 장이 들어갈 곳을 **칸**이라고 하면, 못 본 카드 8장이 있을 곳은 모두 8칸이에요. 아는 것이 이것뿐이면 ♠Q는 이 8칸 가운데 어디에나 똑같이 있을 수 있어요.",
        "그래서 ♠Q가 민준에게 있을 확률은 3 ÷ 8, 약 38%이고 지호에게 있을 확률은 2 ÷ 8, 25%예요. **그 사람이 든 장수 ÷ 못 본 카드 장수**예요. 이번 턴에 이미 카드를 낸 사람은 한 장 적게 들고 있어요.",
        "이 단원에서는 규칙으로 확실한 것만 셈에 넣어요. 누가 어떤 카드를 내거나 넘기기로 골랐는지에서 짐작한 것은 넣지 않아요. 짐작까지 하면 실제 판에서는 확률이 조금 달라져요.",
      ],
      record: cells.record,
    },
    ...ODDS_PROBLEMS.size.map(quizStep),
    {
      kind: "explain",
      title: "넘긴 카드가 차지한 칸",
      body: [
        "내가 넘긴 카드가 아직 나오지 않았으면 받은 사람 손에 있어요. 그 칸에는 다른 카드가 들어갈 수 없으니 **받은 사람의 칸에서 빼요.** 누가 들었는지 아는 카드라 못 본 카드 장수에서도 빼요.",
        "이 판은 오른쪽으로 넘겨서 지호가 받았어요. 세 사람이 4장씩, 모두 12장이에요. 그중 ◆K와 ◆Q는 지호 손에 있으니 지호의 남은 칸은 2칸이고, 누가 들었는지 모르는 카드는 10장이에요. ♠Q가 지호에게 있을 확률은 2 ÷ 10, 20%이고 민준에게 있을 확률은 4 ÷ 10, 40%예요.",
        "함께 넘긴 ♣A는 5턴에 나왔어요. **이미 나온 카드는 빼지 않아요.** 지호가 든 장수에서 벌써 빠졌어요.",
        "왼쪽으로 넘기는 판에서는 민준, 맞은편으로 넘기는 판에서는 서연의 칸에서 빼요. 안 넘기는 판에서는 뺄 카드가 없어요.",
      ],
      record: passed.record,
    },
    ...ODDS_PROBLEMS.passed.map(quizStep),
    {
      kind: "explain",
      title: "없는 무늬를 알 때",
      body: [
        "누구에게 어떤 무늬가 없는지 알면 확률이 바뀌어요. **그 무늬 카드를 찾을 때는 없는 사람의 칸을 빼요.**",
        `이 판은 8턴을 시작하기 전이고 세 사람이 6장씩 들고 있어요. ${voidReason(empty, 1, "D")} ◆A는 서연과 지호의 12칸 가운데 하나에 있으니, 서연에게 있을 확률은 6 ÷ 12, 50%예요.`,
      ],
      record: empty.record,
    },
    ...ODDS_PROBLEMS.void.map(quizStep),
    {
      kind: "explain",
      title: "손이 다른 무늬로 찬 사람",
      body: [
        "앞에서 본 판이에요. ◆가 없는 민준의 손은 **다른 무늬로 차 있어요.** 그래서 다른 무늬 카드가 민준에게 있을 확률은 올라가요.",
        "못 본 카드 18장에서 ◆ 4장을 빼면 14장이고, 민준의 6칸은 이 14장 가운데서 채워져요. ♠Q가 민준에게 있을 확률은 6 ÷ 18이 아니라 6 ÷ 14, 약 43%예요.",
        "그만큼 나머지 두 사람에게 있을 확률은 내려가요. 남은 약 57%를 서연과 지호가 6칸씩 똑같이 나누니 약 29%씩이에요.",
        "없는 무늬의 못 본 카드가 많을수록 크게 바뀌고, 한 장도 남지 않았으면 바뀌지 않아요.",
      ],
      record: empty.record,
    },
    ...ODDS_PROBLEMS.filled.map(quizStep),
    {
      kind: "explain",
      title: "경우를 세는 법",
      body: [
        "첫 턴이 지난 뒤에는, 시작한 무늬가 하나도 없는 사람이 하트나 ♠Q를 버릴 수 있어요. 그 무늬가 하나도 없을 확률은 있을 수 있는 경우를 세어 셈해요. 작은 수부터 해 볼게요.",
        "세 사람이 2장씩, 모두 6칸이고 못 본 ◆가 2장이에요. ◆가 들어갈 칸을 하나씩 고르면 6 × 5 = 30가지예요. 고른 차례만 바꾼 것이 2가지씩 있으니 30 ÷ 2 = 15가지예요. 이렇게 차례를 가리지 않고 몇 개를 고르는 가짓수를 **조합**이라고 해요.",
        "민준에게 ◆가 없으려면 두 칸 모두 서연과 지호의 4칸에서 골라야 해요. 4 × 3 ÷ 2 = 6가지이니 확률은 6 ÷ 15, 40%예요.",
        "한 장씩 넣어도 같은 값이 나와요. 첫 장이 두 사람의 칸에 있을 확률은 4 ÷ 6이에요. 앞으로는 이것을 4/6으로도 써요. 첫 장이 한 칸을 차지했으니 둘째 장은 남은 5칸 가운데 3칸에 있어야 해요. **이어서 일어나야 하는 일은 곱해요.** 4/6 × 3/5도 40%예요.",
      ],
    },
    comboStep(),
    ...ODDS_PROBLEMS.none.map(quizStep),
    {
      kind: "explain",
      title: "두 장이 몰릴까, 갈릴까",
      body: [
        "못 본 ◆ 두 장이 한 사람에게 몰려 있으면, ◆로 시작한 턴에 나머지 두 사람은 점수 카드를 버릴 수 있어요. 두 사람에게 갈려 있으면 버릴 수 있는 사람은 한 명이에요.",
        "세 사람이 5장씩 들고 있으면 모두 15칸이에요. 두 장을 차례로 넣어 봐요. 첫 장이 한 칸을 차지하면 누구에게 있든 남은 칸은 14칸이고, 그 사람의 칸은 4칸이 남아요. **한 사람에게 몰릴 확률은 4/14, 약 29%**예요. 셋 가운데 하나인 약 33%보다 낮아요.",
        "이 셈은 세 사람이 든 장수가 같고, 없는 무늬나 넘긴 카드로 아는 것이 없을 때 맞아요. 칸 수가 사람마다 다르면 사람마다 따로 셈해서 더해요.",
      ],
    },
    ...ODDS_PROBLEMS.two.map(quizStep),
    {
      kind: "explain",
      title: "세 장이 몰릴까, 갈릴까",
      body: [
        "세 장도 한 장씩 넣어 봐요. 세 사람이 5장씩 든 15칸에서 세 장이 모두 다른 사람에게 있을 확률이에요.",
        "첫 장은 어디에 있어도 괜찮아요. 둘째 장은 남은 14칸 가운데 다른 두 사람의 10칸에 있어야 해요. 셋째 장은 남은 13칸 가운데 나머지 한 사람의 5칸에 있어야 해요.",
        "둘째 장이 맞은 경우 가운데서 셋째 장까지 맞아야 하니 **차례로 곱해요.** 10/14 × 5/13, 약 27%예요.",
        "모두 한 사람에게 몰릴 확률도 같은 차례로 셈해요. 둘째 장과 셋째 장이 있어야 할 칸만 첫 장과 같은 사람의 칸으로 바뀌어요.",
      ],
    },
    ...ODDS_PROBLEMS.three.map(quizStep),
    {
      kind: "explain",
      title: "두 장과 한 장으로 갈릴 때",
      body: [
        "◆2·◆3·◆4가 한 사람에게 두 장, 다른 사람에게 한 장 있는 모양이에요. 이번에는 세 사람이 3장씩 든 9칸이에요.",
        "먼저 ◆2와 ◆3이 한 사람에게 있고 ◆4만 따로 있는 경우를 셈해요. ◆3은 남은 8칸 가운데 ◆2와 같은 사람의 2칸에, ◆4는 남은 7칸 가운데 다른 두 사람의 6칸에 있어야 하니 2/8 × 6/7이에요.",
        "그런데 **따로 떨어지는 카드는 셋 가운데 어느 것이든** 돼요. 세 경우의 확률이 모두 같으니 3을 곱해서 2/8 × 6/7 × 3, 약 64%예요.",
      ],
    },
    ...ODDS_PROBLEMS.pair.map(quizStep),
    {
      kind: "explain",
      title: "♠Q를 낼 수밖에 없을 때",
      body: [
        "♠Q가 내 손에 없을 때, ♠Q보다 낮은 ♠로 시작해 ♠Q를 쥔 사람이 ♠Q를 낼 수밖에 없게 만드는 것을 **퀸 사냥**이라고 해요. 내 카드가 ♠Q보다 낮으니 나온 ♠Q는 다른 사람이 먹어요.",
        "♠Q를 쥔 사람에게 다른 ♠가 있으면 그것을 대신 낼 수 있어요. **다른 ♠가 하나도 없어야** ♠Q를 낼 수밖에 없어요.",
        "이 판은 세 사람이 9장씩, 모두 27칸이고 ♠Q 말고 못 본 ♠는 ♠J와 ♠K예요. ♠Q가 한 칸을 차지하면 남은 26칸 가운데 다른 두 사람의 칸은 18칸이에요. ♠J와 ♠K가 모두 그 칸에 있을 확률은 18/26 × 17/25, 약 47%예요.",
        "누구에게 ♠가 없는지 모를 때는, 못 본 다른 ♠가 적을수록 퀸 사냥이 잘 통해요.",
      ],
      record: alone.record,
    },
    ...ODDS_PROBLEMS.forced.map(quizStep),
    {
      kind: "explain",
      title: "♠Q가 버려지지 않을 카드 고르기",
      body: [
        "그 무늬에 내 카드보다 높은 못 본 카드가 없으면, 그 카드로 시작한 턴은 꼭 내가 먹어요. 누가 ♠Q를 버리면 그것까지 먹어요. **이렇게 내가 먹을 카드로 시작할 때**는 누군가 ♠Q를 버릴 수 있을 확률이 낮은 무늬를 골라요.",
        "♠Q를 쥔 사람에게 그 무늬가 있으면 따라 내야 해서 ♠Q를 버리지 못해요. 누구에게 그 무늬가 없는지 모르고, 내가 넘긴 카드도 남아 있지 않으면 **못 본 카드가 많은 무늬가 더 안전해요.**",
        `이 판에서 못 본 ♣는 6장, ◆는 4장이고 내게는 ♣A와 ◆A가 있어요. 셈이 길어 값만 적으면, ${dumps(compare)}`,
        "그 무늬의 못 본 카드가 모두 내 카드보다 높으면 내가 먹지 않아요. 그때는 ♠Q가 버려져도 다른 사람이 먹어요.",
      ],
      record: compare.record,
    },
    ...ODDS_PROBLEMS.dump.map(quizStep),
    {
      kind: "explain",
      title: "시작할 무늬가 없는 사람이 있을 때",
      body: [
        `이 판도 ♣A와 ◆K 가운데 무엇으로 시작하든 내가 먹어요. 못 본 ♣는 8장, ◆는 5장이에요. 그런데 ${voidReason(compareVoid, 3, "C")}`,
        "**그 무늬가 없는 사람은 ♠Q를 쥐고 있기만 하면 버릴 수 있어요.** 지호의 9칸은 못 본 카드 27장에서 ♣ 8장을 뺀 19장 가운데서 채워져요. 지호에게 ♠Q가 있을 확률만 9 ÷ 19, 약 47%예요.",
        `${dumps(compareVoid)} 못 본 카드가 더 많아도, 없는 사람이 있는 무늬는 이렇게 더 위험할 수 있어요.`,
      ],
      record: compareVoid.record,
    },
    ...ODDS_PROBLEMS.dumpVoid.map(quizStep),
    {
      kind: "explain",
      title: "시작할 무늬에 넘긴 카드가 남아 있을 때",
      body: [
        "내가 넘긴 카드를 아직 쥐고 있는 사람은 그 무늬를 따라 내야 해서 ♠Q를 버리지 못해요. 대신 나머지 두 사람에게는 그 무늬가 그만큼 적어요.",
        `이 판도 ♣K와 ◆A 가운데 무엇으로 시작하든 내가 먹어요. 못 본 ♣와 ◆는 4장씩이에요. 그런데 ♣6·♣7·♣8은 내가 넘겨서 민준 손에 있으니, 누가 들었는지 모르는 ♣는 1장뿐이에요. ${dumps(compareKept)}`,
        "셈하지 않고 견줄 때는 **넘긴 카드를 뺀 장수에 한 장을 더하면** 대강 맞아요. 받은 사람이 ♠Q를 버리지 못하는 만큼 더 안전해서예요. 여기서는 ♣를 1 + 1 = 2장으로 보고 ◆ 4장과 견줘요.",
        "더한 장수가 다른 무늬와 같으면, 장수만으로는 어느 쪽이 안전한지 알 수 없어요.",
      ],
      record: compareKept.record,
    },
    ...ODDS_PROBLEMS.dumpKept.map(quizStep),
    {
      kind: "explain",
      title: "한눈에 정리",
      body: [
        "카드 한 장이 그 사람에게 있을 확률은 **그 사람의 칸 ÷ 카드가 있을 수 있는 칸**이에요. 받은 사람 손에 남은 넘긴 카드와 그 무늬가 없는 사람의 칸은 먼저 빼요.",
        "다른 무늬가 없는 사람은 그 무늬를 뺀 나머지 카드로 손이 차 있어서, 찾는 카드가 있을 확률이 올라가요.",
        "여러 장은 한 장씩 칸에 넣으며 곱해요. 한 장을 넣을 때마다 칸이 하나 줄어요.",
        "퀸 사냥은 ♠Q를 쥔 사람에게 다른 ♠가 없을 때 꼭 통해요. 누구에게 ♠가 없는지 모를 때는, 못 본 다른 ♠가 적을수록 그럴 확률이 높아요.",
        "내가 먹을 카드로 시작할 때는 못 본 카드가 많은 무늬일수록 ♠Q가 버려질 확률이 낮아요. 그 무늬가 없는 사람을 알거나 내가 넘긴 카드가 남아 있으면 그것까지 넣어 다시 견줘요.",
      ],
    },
  ];
}

export const ODDS_LESSON_ID = "hearts-odds";

export const heartsOddsLesson = (): HeartsLesson =>
  lazyLesson<HeartsLesson>(
    {
      id: ODDS_LESSON_ID,
      title: "♠Q와 남은 카드의 확률",
      summary: "못 본 카드가 누구에게 있을지 셈하기",
    },
    buildSteps,
  );
