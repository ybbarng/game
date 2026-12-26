/*
 * 마이티 초급 1 「공약 어림하기」 단원(docs/60-curriculum-mighty.md 초급 1). 공약이 뜻하는 장수 → 기루다마다 다른 마이티 → 내 높은
 * 카드를 이길 수 있는 카드 세기(기루다 A, 이어진 K·Q, 기루다 밖 A) → 간 칠 자리 → 프렌드 → 노기루다 → 고수 컴퓨터로 잰 득점 표 →
 * 부를 만한 범위와 그 쓰임 → 패 하나를 끝까지 어림하기 차례다.
 *
 * 퀴즈의 답과 보기는 모두 `bid-count-quiz.ts`의 셈에서 나오고 시험이 엔진으로 다시 센다. 공약 숫자는 정답이 하나가 아니라서 묻지
 * 않는다. 표의 수는 bench 기록(`bid-cells-a.json`·`bid-cells-b.json`)에서 `bid-table.ts`가 셈한다.
 */
import {
  type Card,
  countPoints,
  type Kiruda,
  mightyOf,
  RANKS,
  type Suit,
  suitOf,
} from "@game/mighty-engine";

import { cardLabel, SUIT_SYMBOL } from "@/game/terms";
import { copula, obj, ra, ro, subj, topic } from "@/lib/josa";

import { plainGoal, sortedHand } from "./basics";
import { kirudaCount, strongCount } from "./bid-cells";
import {
  BID_RULES,
  type BidAsked,
  type BidProblem,
  beaterCards,
  beatersOf,
  bidAnswer,
  bidOptions,
  cardName,
  ofSuit,
  sheets,
  shortSuits,
} from "./bid-count-quiz";
import {
  averageTable,
  averageText,
  CELL_ROUNDS,
  cellAt,
  HIGHER_BID,
  rangeTable,
  rangeText,
} from "./bid-table";
import { lazyLesson } from "./lazy-lesson";
import type { Lesson, Step } from "./lessons";

export const BID_COUNT_LESSON_ID = "bid-count";

const hand = (kiruda: Suit, cards: string): Card[] =>
  sortedHand(cards.split(" ") as Card[], kiruda);
const symbol = (s: Suit) => SUIT_SYMBOL[s];

/* ---------- 문제 ---------- */

export const BID_PROBLEMS = {
  room: [
    { concept: "edge", asked: { kind: "room", goal: 17, side: "max" } },
    { concept: "edge", asked: { kind: "room", goal: 15, side: "min" } },
  ],
  mighty: [
    {
      concept: "mightySuit",
      asked: {
        kind: "strong",
        kiruda: "S",
        hand: hand("S", "SA SQ S9 S6 S3 DA D8 JK H7 C4"),
      },
    },
    {
      concept: "mightySuit",
      asked: {
        kind: "holds",
        suits: ["S", "D"],
        hand: hand("S", "SK SJ S8 S4 S2 DA DQ D7 D3 C9"),
      },
    },
  ],
  ace: [
    {
      concept: "kirudaTop",
      asked: {
        kind: "beat",
        kiruda: "H",
        card: "HA",
        hand: hand("H", "HA HJ H8 H6 H2 SK S5 D9 D4 C7"),
      },
    },
    {
      concept: "mine",
      asked: {
        kind: "beat",
        kiruda: "C",
        card: "CA",
        hand: hand("C", "CA C10 C7 C5 C3 SA JK HQ H4 D6"),
      },
    },
  ],
  run: [
    {
      concept: "run",
      asked: {
        kind: "beat",
        kiruda: "D",
        card: "DQ",
        hand: hand("D", "DA DK DQ D8 D4 HJ H5 C9 C2 S7"),
      },
    },
    {
      concept: "gap",
      asked: {
        kind: "beat",
        kiruda: "H",
        card: "HK",
        hand: hand("H", "HK H10 H9 H5 H2 SQ S6 DJ D3 C8"),
      },
    },
  ],
  side: [
    {
      concept: "ruffable",
      asked: {
        kind: "beat",
        kiruda: "H",
        card: "DA",
        hand: hand("H", "HK HQ H9 H6 H4 H3 DA S8 C10 C4"),
      },
    },
    {
      concept: "follow",
      asked: {
        kind: "can",
        kiruda: "C",
        lead: "DA",
        card: "C9",
        hand: ["C9", "D6", "HJ"],
      },
    },
    {
      concept: "ruffable",
      asked: {
        kind: "can",
        kiruda: "S",
        lead: "HA",
        card: "S4",
        hand: ["S4", "DK", "C8"],
      },
    },
  ],
  seats: [
    {
      concept: "single",
      asked: {
        kind: "seats",
        kiruda: "D",
        hand: hand("D", "JK DA DJ D9 D6 D5 D2 HK S9 S3"),
      },
    },
    {
      concept: "follow",
      asked: {
        kind: "when",
        kiruda: "S",
        suit: "D",
        hand: hand("S", "SK SQ S8 S7 S2 DJ D5 H9 H6 H3"),
      },
    },
  ],
  friend: [
    {
      concept: "friendOurs",
      asked: {
        kind: "opponents",
        kiruda: "C",
        card: "CK",
        friend: "SA",
        hand: hand("C", "CK CQ C9 C6 C4 HQ H8 D10 D3 S5"),
      },
    },
    {
      concept: "friendOurs",
      asked: {
        kind: "opponents",
        kiruda: "D",
        card: "DK",
        friend: "JK",
        hand: hand("D", "DK DQ D10 D7 D3 SA S9 H6 C8 C5"),
      },
    },
  ],
  noKiruda: [
    {
      concept: "noRuff",
      asked: {
        kind: "can",
        kiruda: "NT",
        lead: "DA",
        card: "CA",
        hand: ["CA", "CK", "S6"],
      },
    },
    {
      concept: "mine",
      asked: {
        kind: "beat",
        kiruda: "NT",
        card: "DA",
        hand: hand("D", "SA SK S10 DA DK DJ D9 D8 HA C6"),
      },
    },
  ],
  table: [
    {
      concept: "mightySuit",
      asked: {
        kind: "cell",
        kiruda: "S",
        hand: hand("S", "JK SK SQ S8 S6 S4 DA D7 H10 C3"),
      },
    },
    {
      concept: "cell",
      asked: {
        kind: "cell",
        kiruda: "H",
        hand: hand("H", "JK HA HJ H8 H5 S9 S6 D10 D7 C4"),
      },
    },
    {
      concept: "cell",
      asked: {
        kind: "cell",
        kiruda: "C",
        hand: hand("C", "CA CK C8 C4 C3 HQ H7 D9 D5 SJ"),
      },
    },
  ],
  range: [
    { concept: "raise", asked: { kind: "bids", bid: 15, range: [15, 16] } },
  ],
} satisfies Record<string, readonly BidProblem[]>;

/** 퀴즈 쪽마다 판정 자료(시험이 읽는다) */
export const BID_STEP_DATA = new Map<Step, BidProblem>();

const planLine = (kiruda: Kiruda) =>
  kiruda === "NT"
    ? "이 패로 **노기루다**를 하려고 해요."
    : `이 패로 기루다를 **${ro(symbol(kiruda))}** 하려고 해요.`;

function questionOf(asked: BidAsked): string {
  switch (asked.kind) {
    case "room": {
      const bid = `공약이 ${copula(`**${asked.goal}**`)}.`;
      return asked.side === "max"
        ? `${bid} **야당이 몇 장까지** 가져가도 여당이 이길까요?`
        : `${bid} **야당이 적어도 몇 장**을 가져가야 야당이 이길까요?`;
    }
    case "strong":
      return `${planLine(asked.kiruda)} 내 패에 있는 **마이티와 조커**는 무엇일까요?`;
    case "holds": {
      const [a, b] = asked.suits.map(symbol) as [string, string];
      return `기루다를 ${ro(a)} 할지 ${ro(b)} 할지 고르고 있어요. **마이티가 내 패에 있는 것**은 기루다가 무엇일 때일까요?`;
    }
    case "beat":
      return `${planLine(asked.kiruda)} 내가 둘째 턴에 선으로 ${obj(cardLabel(asked.card))} 낸다면, 내 패에 없는 카드 가운데 **${obj(cardLabel(asked.card))} 이길 수 있는 카드**는 모두 몇 장일까요?`;
    case "can":
      return `${asked.kiruda === "NT" ? "노기루다 판이에요." : `기루다는 ${copula(symbol(asked.kiruda))}.`} 내가 선으로 ${obj(cardLabel(asked.lead))} 냈어요. 서연의 손에는 아래 세 장이 남았어요. 서연이 **${ro(cardLabel(asked.card))} 이 턴을 이길 수 있을까요?**`;
    case "seats":
      return `${planLine(asked.kiruda)} 이 패 그대로 판을 시작하고 나온 무늬를 그때마다 따라 낸다면, 기루다가 아닌 세 무늬 가운데 **선 무늬로 두 번째 나왔을 때 간을 칠 수 있는 무늬**는 몇 개일까요? 처음 나올 때부터 칠 수 있는 무늬도 넣어서 세요.`;
    case "when":
      return `${planLine(asked.kiruda)} 이 패 그대로 판을 시작하고 ${subj(symbol(asked.suit))} 나올 때마다 따라 낸다면, 나는 ${subj(symbol(asked.suit))} **몇 번째로 선 무늬가 될 때부터** 간을 칠 수 있을까요?`;
    case "opponents": {
      const { hand: h, kiruda, card, friend } = asked;
      const names = beaterCards(beatersOf(h, kiruda, card))
        .map((c) => cardName(kiruda, c))
        .join("·");
      return `${planLine(kiruda)} 내 ${obj(cardLabel(card))} 이길 수 있는 카드는 ${copula(names)}. 주공이 된 내가 **${obj(cardName(kiruda, friend))} 프렌드로 부르면**, 이 가운데 **야당**이 가질 수 있는 카드는 무엇일까요?`;
    }
    case "cell":
      return `${planLine(asked.kiruda)} 이 패는 표의 **어느 칸**일까요?`;
    case "bids": {
      const [from, to] = asked.range;
      return `내 패로 부를 만한 범위가 ${copula(`**${from}~${to}**`)}. 내 차례가 오기 전에 남이 ${obj(plainGoal({ kiruda: "S", score: asked.bid }))} 불렀어요. **내 범위 안에서 내가 부를 수 있는 숫자**는 무엇일까요?`;
    }
  }
}

/** 이길 수 있는 카드를 갈래마다 센 줄: 「♥A 1장, 마이티와 조커 2장이라 모두 3장이에요.」 */
export function countLine(h: readonly Card[], kiruda: Kiruda, card: Card) {
  const beaters = beatersOf(h, kiruda, card);
  const { higher, ruffs, strong } = beaters;
  const parts = [
    ...(higher.length > 0
      ? [`${higher.map(cardLabel).join("·")} ${sheets(higher.length)}`]
      : []),
    ...(ruffs.length > 0
      ? [`내 패에 없는 기루다 ${sheets(ruffs.length)}`]
      : []),
    ...(strong.length > 0
      ? [
          `${strong.map((c) => cardName(kiruda, c)).join("·")} ${sheets(strong.length)}`,
        ]
      : []),
  ];
  const all = beaterCards(beaters).length;
  if (all === 0) return "이길 수 있는 카드가 남아 있지 않아요.";
  return parts.length === 1
    ? `이길 수 있는 카드는 ${copula(parts[0] as string)}.`
    : `${ra(parts.join(", "))} 모두 ${copula(sheets(all))}.`;
}

function explainOf(asked: BidAsked): string {
  switch (asked.kind) {
    case "room": {
      const spare = 20 - asked.goal;
      const base = `점수 카드는 모두 20장이에요. 여당은 공약과 같은 ${sheets(asked.goal)}만 가져와도 이기니, 야당이 20 − ${asked.goal} = ${sheets(spare)}까지 가져가도 여당이 이겨요.`;
      return asked.side === "max"
        ? `${base} 야당이 ${obj(sheets(spare + 1))} 가져가면 여당은 ${ra(sheets(asked.goal - 1))} 져요.`
        : `${base} 야당이 이기려면 한 장 더 많은 ${obj(sheets(spare + 1))} 가져가야 해요.`;
    }
    case "strong":
      return `기루다가 ♠면 마이티는 ◆A예요. ♠A는 마이티가 아니라 가장 높은 기루다예요. 그래서 내 패의 마이티와 조커는 ${copula(bidAnswer(asked))}.`;
    case "holds":
      return "기루다가 ♠면 마이티는 ◆A이고, 내 패에 있어요. 기루다가 ◆면 마이티는 ♠A로 바뀌는데 내 패에 ♠A가 없어요. ◆A는 가장 높은 기루다가 돼요.";
    case "beat": {
      const { hand: h, kiruda, card } = asked;
      const suit = suitOf(card) as Suit;
      const { higher, strong } = beatersOf([], kiruda, card);
      const mine = [...higher, ...strong]
        .filter((c) => h.includes(c))
        .map((c) => cardName(kiruda, c));
      const has =
        mine.length > 0
          ? `${subj(mine.join("·"))} 내 패에 있어 남이 낼 수 없어요. `
          : "";
      const lead =
        kiruda === "NT"
          ? "노기루다에는 간이 없어요. "
          : suit === kiruda
            ? ""
            : `${topic(cardLabel(card))} 기루다가 아니라서 기루다에도 져요. 기루다 ${sheets(RANKS.length)} 가운데 ${subj(sheets(ofSuit(h, kiruda).length))} 내 패에 있어요. `;
      return `${lead}${has}${countLine(h, kiruda, card)}`;
    }
    case "can": {
      const lead = suitOf(asked.lead) as Suit;
      const follow = ofSuit(asked.hand, lead)[0];
      if (asked.kiruda === "NT")
        return `노기루다에는 기루다가 없어서 간을 칠 수 없어요. ${topic(cardLabel(asked.card))} A여도 선 무늬 ${subj(symbol(lead))} 아니라서 이기지 못해요.`;
      return follow
        ? `서연은 선 무늬인 ${obj(cardLabel(follow))} 가지고 있어서 ${obj(symbol(lead))} 따라 내야 해요. 기루다인 ${topic(cardLabel(asked.card))} 낼 수 없어요.`
        : `서연은 선 무늬인 ${subj(symbol(lead))} 한 장도 없어서 기루다를 낼 수 있어요. 가장 낮은 기루다도 다른 무늬의 A를 이겨요.`;
    }
    case "seats": {
      const { hand: h, kiruda } = asked;
      const empty = shortSuits(h, kiruda, 0);
      const single = shortSuits(h, kiruda, 1).filter((s) => !empty.includes(s));
      const two = shortSuits(h, kiruda, 2).filter(
        (s) => !empty.includes(s) && !single.includes(s),
      );
      const names = (suits: Suit[]) => topic(suits.map(symbol).join("·"));
      return `${names(empty)} 한 장도 없어서 처음 나올 때부터, ${names(single)} 한 장뿐이라 두 번째로 나올 때부터 간을 칠 수 있어요. 모두 ${empty.length + single.length}개예요. ${names(two)} 2장이라 세 번째부터예요.`;
    }
    case "when": {
      const s = symbol(asked.suit);
      const n = ofSuit(asked.hand, asked.suit).length;
      return `내 ${topic(s)} ${ra(sheets(n))} 두 번은 ${obj(s)} 따라 내야 해요. ${obj(s)} 다 내고 난 세 번째부터 기루다를 낼 수 있어요.`;
    }
    case "opponents": {
      const { kiruda, friend } = asked;
      const name = cardName(kiruda, friend);
      return `프렌드로 부른 ${topic(name)} 여당인 프렌드가 가지고 있어요. 그래서 야당이 가질 수 있는 것은 ${bidAnswer(asked)}뿐이에요.`;
    }
    case "cell": {
      const { hand: h, kiruda } = asked;
      const s = symbol(kiruda);
      const strong = h
        .filter((c) => c === "JK" || cardName(kiruda, c) === "마이티")
        // 마이티 먼저(「조커·마이티인 ◆A」는 조커가 마이티인 것처럼 읽힌다)
        .sort((a, b) => Number(a === "JK") - Number(b === "JK"))
        .map((c) => (c === "JK" ? "조커" : `마이티인 ${cardLabel(c)}`));
      const count = kirudaCount(BID_RULES, h, kiruda);
      const high = ofSuit(h, kiruda).filter((c) => /[AK]$/.test(c));
      const has =
        strong.length > 0
          ? `${subj(strong.join("·"))} 있어서 마이티·조커는 ${copula(sheets(strongCount(BID_RULES, h, kiruda)))}.`
          : `마이티인 ${cardLabel(mightyOf(BID_RULES, kiruda))}도 조커도 내 패에 없어서 마이티·조커는 0장이에요.`;
      return `기루다 ${topic(s)} ${sheets(count)}이고, ${has}${high.length > 0 ? ` ${topic(high.map(cardLabel).join("·"))} 기루다 장수에 이미 들어 있으니 또 세지 않아요.` : ""}`;
    }
    case "bids":
      return `누가 이미 불렀으면 그보다 큰 숫자만 부를 수 있어요. 남이 ${obj(`${asked.bid}`)} 불렀으니 나는 ${asked.bid + 1}부터예요. 내 범위는 ${asked.range[1]}까지라서 부를 수 있는 숫자는 ${bidAnswer(asked)}뿐이에요.`;
  }
}

const NUMERIC = new Set<BidAsked["kind"]>(["room", "beat", "seats", "when"]);
const byNumber = (o: string) =>
  Number(/\d+/.exec(o)?.[0] ?? "첫두세네".indexOf(o.slice(0, 1)));

function quizStep(problem: BidProblem): Step {
  const { asked } = problem;
  const ordered = NUMERIC.has(asked.kind);
  const options = bidOptions(problem);
  if (ordered) options.sort((a, b) => byNumber(a) - byNumber(b));
  const step: Step = {
    kind: "quiz",
    question: questionOf(asked),
    ...("hand" in asked ? { cards: [...asked.hand] } : {}),
    options,
    answer: options.indexOf(bidAnswer(asked)),
    ...(ordered ? { ordered } : {}),
    explain: explainOf(asked),
  };
  BID_STEP_DATA.set(step, problem);
  return step;
}

/* ---------- 설명 ---------- */

/** 설명에 쓰는 패(문제와 겹치지 않는다) */
export const BID_EXAMPLES = {
  mighty: hand("S", "SA SK S9 S7 S5 HQ H9 H8 H4 C6"),
  ace: hand("H", "JK HA H10 H9 H7 H4 S8 D6 D2 C5"),
  run: hand("C", "CA CK CJ C8 C3 HK H6 S10 S2 D7"),
  side: hand("S", "SK SJ S8 S6 S5 HA H4 D10 D9 C7"),
  seats: hand("H", "HA HQ H8 H6 H5 S9 D10 D8 D7 D3"),
  friend: hand("H", "HA HK H8 H7 H2 SJ S4 D9 D5 C10"),
  whole: hand("H", "JK HA HK H9 H6 H3 DA DJ SJ S4"),
} as const;

const EX = BID_EXAMPLES;
/**
 * 같은 칸 안에서 나눠 본 장수. 좋은 패(기루다 A가 있고 점수 카드 5장 이상)와 나쁜 패(기루다 A가 없고 3장 이하)가 칸의 평균보다
 * 많은·적은 장수다. 판마다 남긴 기록(`bid-rounds-<묶음>.json`)이 커서 화면은 읽지 않고, 시험이 다시 센다.
 */
export const WITHIN = { good: 1.2, bad: 0.9 } as const;
/** 끝까지 어림하는 패의 칸 */
const EXAMPLE = cellAt("5", 1);
const percent = (share: number) => Math.round(share * 100);
type Explain = Extract<Step, { kind: "explain" }>;
const count = (h: readonly Card[], kiruda: Kiruda, card: Card) =>
  countLine(h, kiruda, card);

const pages: Record<string, () => Explain[]> = {
  room: () => [
    {
      kind: "explain",
      title: "공약은 몇 장을 내줘도 되는지예요",
      body: [
        "선거에서 숫자를 부르기 전에 내 패로 점수 카드를 몇 장 가져올지 어림해 봐요. 이 단원은 그 어림을 **내 패를 세어서** 하는 법이에요. 판은 모두 표준 규칙(옵션의 표준 5마)으로 둬요.",
        "점수 카드는 모두 20장이에요. 여당은 공약과 **같은 장수**만 가져와도 이겨요.",
        "그래서 **20에서 공약을 뺀 장수**까지는 야당이 가져가도 돼요. 공약이 13이면 7장, 16이면 4장까지 내줘도 이겨요.",
        "공약이 클수록 내줘도 되는 점수 카드가 적어요. 내가 이기지 못할 턴이 얼마나 되는지 보고 공약을 정해요.",
      ],
    },
  ],
  mighty: () => [
    {
      kind: "explain",
      title: "기루다를 고르면 마이티도 정해져요",
      body: [
        "기루다는 장수가 가장 많은 무늬로 하는 것이 정석이에요. 이때 마이티가 무엇이 되는지도 함께 봐요.",
        "기루다가 ♥·◆·♣면 마이티는 **♠A**예요. 기루다가 **♠면 마이티는 ◆A**예요.",
        "이 패는 ♠가 5장으로 가장 많아요. 그런데 기루다를 ♠로 하면 ♠A는 가장 높은 기루다가 되고, 마이티인 ◆A는 내 패에 없어요. 기루다를 ♥로 하면 4장이지만 ♠A가 마이티예요.",
        "이 패는 정석대로 장수가 더 많은 **♠**로 해요. 이때 기루다는 5장이고, 마이티와 조커는 내 패에 없다고 세요.",
      ],
      cards: [...EX.mighty],
    },
  ],
  ace: () => [
    {
      kind: "explain",
      title: "기루다 A를 이길 수 있는 카드",
      body: [
        "내 높은 카드가 얼마나 센지는 **그 카드를 이길 수 있는데 내 패에 없는 카드**를 세면 알 수 있어요. 적을수록 이길 때가 많아요.",
        "이 패로 기루다를 ♥로 하고 ♥A를 선으로 내 볼게요. 기루다 A보다 센 카드는 마이티와 조커뿐이에요.",
        `마이티나 조커가 **내 패에 있으면 빼고 세요.** 남이 낼 수 없으니까요. 이 패에는 조커가 있어서 ♥A를 ${count(EX.ace, "H", "HA")}`,
        "첫 턴에는 조커를 낼 수 없어서, 문제는 **둘째 턴**에 낸다고 하고 세요.",
        "이길 수 있는 카드가 남았다고 꼭 지는 것은 아니에요. 가진 사람이 아껴 둘 수도 있고, 같은 편인 프렌드가 가졌을 수도 있어요.",
      ],
      cards: [...EX.ace],
    },
  ],
  run: () => [
    {
      kind: "explain",
      title: "이어진 K와 Q도 A만큼 세요",
      body: [
        "기루다 K는 기루다 A에도 져요. 그런데 **A가 내 패에 있으면** 남이 A를 낼 수 없어요. 그래서 K를 이길 수 있는 카드는 A와 똑같이 마이티와 조커뿐이에요.",
        "A·K·Q처럼 **빠진 것 없이 이어지면** Q도 A만큼 세요.",
        `이 패는 기루다 ♣가 A·K·J예요. 사이의 ♣Q가 내 패에 없어서 ♣J는 ♣Q에도 져요. ♣J를 선으로 내면 ${count(EX.run, "C", "CJ")}`,
        "높은 카드 사이에 **내 패에 없는 카드**가 있으면 그 장수만큼 더해서 세요.",
      ],
      cards: [...EX.run],
    },
  ],
  side: () => [
    {
      kind: "explain",
      title: "기루다가 아닌 무늬의 A",
      body: [
        "기루다가 아닌 무늬의 A는 마이티와 조커뿐 아니라 **기루다에도** 져요.",
        `이 패로 기루다를 ♠로 하고 ♥A를 선으로 내 볼게요. 기루다는 13장인데 내 패에 5장이 있어요. ${count(EX.side, "S", "HA")}`,
        "많아 보이지만 **♥가 손에 있는 사람은 ♥를 따라 내야 해서 기루다를 낼 수 없어요.** ♥가 없는 사람만 간을 칠 수 있어요.",
        "같은 무늬가 여러 번 나올수록 그 무늬가 떨어진 사람이 늘어나요. 그래서 이런 A는 그 무늬가 **처음 나올 때** 이기기 쉬워요.",
      ],
      cards: [...EX.side],
    },
  ],
  seats: () => [
    {
      kind: "explain",
      title: "간 칠 자리",
      body: [
        "내 패에 **없는 무늬**가 선으로 나오면 낮은 기루다로도 간을 쳐서 이길 수 있어요. 이런 무늬를 **간 칠 자리**라고 해요.",
        "**한 장뿐인 무늬**도 곧 간 칠 자리가 돼요. 그 한 장을 내고 나면 비니까요.",
        "이 패로 기루다를 ♥로 하면 ♣는 없고 ♠는 1장이에요. ♣는 처음 나올 때부터, ♠는 두 번째로 나올 때부터 간을 칠 수 있어요. ◆는 4장이라 다 내려면 오래 걸려요.",
        "주공이 되면 바닥 카드 3장을 받고 3장을 묻으면서 간 칠 자리를 더 만들 수도 있어요. 다만 무엇을 받을지는 선거 때 알 수 없어요.",
      ],
      cards: [...EX.seats],
    },
  ],
  friend: () => [
    {
      kind: "explain",
      title: "없는 카드는 프렌드로 불러요",
      body: [
        "마이티가 내 패에 없어도 주공이 되면 **마이티 프렌드**를 부를 수 있어요. 그러면 마이티를 가진 사람이 여당이 돼요.",
        `이 패로 기루다를 ♥로 하면 ♥A를 이길 수 있는 카드는 마이티와 조커 2장이에요. 마이티 프렌드를 부르면 그중 **야당이 가질 수 있는 것은 조커뿐**이에요.`,
        "마이티가 내 패에 있으면 조커를, 둘 다 있으면 기루다 A처럼 다음으로 센 카드를 불러요. 8단원에서 배운 정석과 같아요.",
        "조커를 프렌드가 가졌을 수도 있어요. 그래서 여기서 세는 것은 야당이 **가질 수 있는** 카드예요.",
      ],
      cards: [...EX.friend],
    },
  ],
  noKiruda: () => [
    {
      kind: "explain",
      title: "노기루다를 걸 만한 패",
      body: [
        "노기루다에는 간이 없어요. 그래서 다른 무늬의 A도 **마이티와 조커에만** 져요. 마이티는 ♠A예요.",
        "대신 나도 간을 칠 수 없어요. 내 패에 없는 무늬가 나오면 마이티나 조커 말고는 그 턴을 가져올 길이 없어요.",
        "그래서 **한 무늬가 길고 높으면서**, 다른 무늬의 A나 마이티·조커처럼 **선을 되찾아 올 카드**가 여럿일 때 거는 것이 정석이에요. 다만 고수 컴퓨터끼리 비교해 보니 그런 패도 평균은 기루다로 했을 때 돈이 더 많았어요. 뒤에 나오는 「노기루다·노프렌드·런」 단원에서 까닭을 알려 줘요.",
        "이기면 돈이 2배지만, 뒤에 나오는 표는 기루다가 있는 공약만 잰 것이라 노기루다에는 쓸 수 없어요.",
      ],
    },
  ],
  table: () => [
    {
      kind: "explain",
      title: "두 숫자로 평균 득점 찾기",
      body: [
        "이길 수 있는 카드와 간 칠 자리는 **판을 둘 때** 써요. 공약 숫자는 더 간단하게, **기루다 장수**와 **마이티·조커 장수** 두 숫자로 찾아요.",
        "기루다 A와 K는 기루다 장수에만 넣어요. 마이티와 조커는 기루다 장수에 넣지 않아요.",
        `아래 표는 공약 13으로 했을 때 여당이 **평균 몇 장**을 가져왔는지 보여 줘요. 고수 컴퓨터 다섯이 칸마다 ${CELL_ROUNDS}판씩 둔 결과이고, 바닥 카드 3장과 프렌드의 몫도 들어 있어요.`,
        "잴 때는 **가장 많은 무늬를 기루다로** 했어요. 더 적은 무늬로 하면 얼마나 가져올지는 이 표로 알 수 없어요.",
        "가장 많은 무늬가 둘 이상이면 마이티가 내 패에 있게 되는 무늬를 골라요. 그것도 같으면 점수 카드가 많은 무늬를 골라요. 컴퓨터도 대체로 그렇게 골랐어요.",
      ],
      table: averageTable(),
    },
  ],
  range: () => [
    {
      kind: "explain",
      title: "평균만큼 부르면 자주 져요",
      body: [
        "표의 수는 평균이라 **실제 득점은 위아래로 3장쯤 흩어져요.** 같은 칸의 패라도 남의 패와 바닥 카드가 판마다 다르니까요.",
        `그래서 평균만큼 부르면 **열 판 가운데 서너 판**은 져요. 기루다 5장에 마이티·조커 1장인 칸에서 공약을 ${ro(`${HIGHER_BID.goal}`)} 두고 ${HIGHER_BID.rounds}판을 따로 재니, 100판 가운데 ${percent(HIGHER_BID.loses)}판꼴로 졌어요.`,
        "덜 지려면 평균보다 작게 불러야 해요. 그래서 부를 숫자는 **안전한 작은 수**와 **평균에 가까운 큰 수**, 둘로 잡아요.",
      ],
    },
    {
      kind: "explain",
      title: "칸마다 부를 만한 범위",
      body: [
        "**작은 수**는 네 판 가운데 세 판에서 그 장수 이상을 가져온 숫자예요. 공약은 13부터라서 13보다 작으면 13으로 적었어요.",
        "**큰 수**는 평균에서 소수점 아래를 버린 숫자예요.",
        "「13」만 적힌 칸은 13을 불러도 열 판 가운데 서너 판은 져요.",
        "「포기」는 평균이 13장에 못 미치는 칸이에요. 13을 불러도 두 판에 한 판꼴이나 그보다 자주 져요.",
      ],
      table: rangeTable(),
    },
    {
      kind: "explain",
      title: "큰 수까지 갈 패, 작은 수에서 멈출 패",
      body: [
        "같은 칸의 패도 **기루다 A**가 있는지와 **점수 카드**가 몇 장인지에 따라 다르게 가져왔어요.",
        `**좋은 패**는 기루다 A가 있고 점수 카드도 5장 이상인 패예요. 칸의 평균보다 ${sheets(WITHIN.good)} 더 가져왔어요. 그래서 평균에 가까운 **큰 수**까지 따라 올라갈 만해요.`,
        `**나쁜 패**는 기루다 A가 없고 점수 카드도 3장 이하인 패예요. 칸의 평균보다 ${sheets(WITHIN.bad)} 덜 가져왔어요. **작은 수**까지만 따라 올라가요.`,
        "이렇게 가르는 것은 **숫자가 둘인 칸**에서만이에요. 「13」만 적힌 칸의 나쁜 패는 13을 불러도 두 판에 한 판꼴로 져서 포기하는 쪽이에요.",
        "빈 무늬가 있는지는 뚜렷한 차이를 만들지 않았어요. 빈 무늬만 보고 더 크게 부르지는 않아요.",
      ],
    },
    {
      kind: "explain",
      title: "범위는 부르기를 멈출 기준이에요",
      body: [
        "표는 **남이 모두 포기한 판**만 잰 것이에요. 남이 높은 숫자를 불렀다면 그 사람의 패가 세기 쉬워서, 내가 표만큼 가져오지 못할 수도 있어요.",
        "큰 수는 「이보다 크게 부르면 손해」라는 뜻이 아니에요. **열 판 가운데 예닐곱 판은 이기는 데까지만** 부르기로 한 기준이에요. 이기고 질 때의 돈까지 따지는 법은 뒤에 나오는 「공약 높이기」 단원에서 배워요.",
        "고수 컴퓨터끼리 둔 결과라서, 마이티가 아직 익숙하지 않으면 **작은 수에 가깝게** 부르는 것이 좋아요.",
      ],
    },
  ],
  whole: () => [
    {
      kind: "explain",
      title: "패 하나를 처음부터 끝까지 어림하기",
      body: [
        "이 패로 해 볼게요. 가장 많은 무늬는 5장인 ♥예요. 기루다를 ♥로 하면 마이티는 ♠A이고 내 패에 없어요. 조커는 있어요.",
        `**이길 수 있는 카드 세기**: ♥A를 이길 수 있는 카드는 마이티 1장이고, 이어진 ♥K도 같아요. 마이티 프렌드를 부르면 야당은 이 둘을 이길 수 없어요. ◆A는 내 패에 없는 기루다 ${sheets(beatersOf(EX.whole, "H", "DA").ruffs.length)}에도 져요.`,
        "**간 칠 자리**: ♣가 없어서 ♣가 나오면 바로 간을 칠 수 있어요.",
        `**표의 칸**: 기루다 5장, 마이티·조커 1장이에요. 평균은 ${copula(averageText(EXAMPLE))}.`,
        `**부를 만한 범위**: 표에서 ${copula(rangeText(EXAMPLE))}. 이 패는 기루다 A가 있고 점수 카드도 ${ra(sheets(countPoints(EX.whole)))} 큰 수인 ${EXAMPLE.top}까지 따라 올라갈 만해요. 처음부터 ${obj(`${EXAMPLE.top}`)} 부르지는 않아요.`,
      ],
      cards: [...EX.whole],
    },
    {
      kind: "explain",
      title: "정리: 공약을 부르기 전에",
      body: [
        "**무늬 고르기**: 장수가 가장 많은 무늬를 고르고, 그때 마이티가 무엇인지 확인해요.",
        "**세기**: 높은 카드마다 이길 수 있는 카드가 몇 장 남았는지, 간 칠 자리가 어디인지 세어 두고 판을 둘 때 써요.",
        "**어림하기**: 기루다 장수와 마이티·조커 장수로 표의 칸을 찾아요. 범위는 처음부터 부를 숫자가 아니라 **어디까지 따라 올라갈지** 정하는 숫자예요. 숫자가 둘이면 좋은 패는 큰 수까지, 나쁜 패는 작은 수까지 가요. 「포기」 칸과 「13」만 적힌 칸의 나쁜 패는 포기해요.",
        `**부르기**: 아무도 부르지 않았으면 ${BID_RULES.minGoal}부터, 누가 불렀으면 그보다 1만 크게 불러요. 남이 ${obj(plainGoal({ kiruda: "S", score: 16 }))} 불렀는데 내 범위가 16까지라면, 17부터 부를 수 있으니 포기해요.`,
      ],
    },
  ],
};

/** 쪽 묶음 차례. 이름이 같은 문제 묶음이 있으면 그 뒤에 붙는다 */
const ORDER = [
  "room",
  "mighty",
  "ace",
  "run",
  "side",
  "seats",
  "friend",
  "noKiruda",
  "table",
  "range",
  "whole",
] as const;

export const bidCountLesson = (): Lesson =>
  lazyLesson<Lesson>(
    {
      id: BID_COUNT_LESSON_ID,
      title: "공약 어림하기",
      summary: "내 패를 세어 부를 만한 숫자 찾기",
    },
    () =>
      ORDER.flatMap((id) => [
        ...(pages[id]?.() ?? []),
        ...(
          (BID_PROBLEMS as Record<string, readonly BidProblem[]>)[id] ?? []
        ).map(quizStep),
      ]),
  );
