/*
 * 시험 도우미: 판정 자료 없이 정답 자리를 손으로 적은 마이티 문제의 답을 엔진에 다시 물어 구한다. 물음 글과 보이는 카드를 그대로 읽어
 * 셈하므로, 글이나 카드를 고치면 답도 다시 구해진다.
 */
import {
  type Card,
  createMatch,
  createScenario,
  decisionFor,
  type Goal,
  isPointCard,
  isValidGoalChange,
  jokerCallOf,
  type Kiruda,
  mightyOf,
  presetRules,
  type RuleSet,
  type Suit,
  scoreRound,
  step,
  suitOf,
  trickWinnerIndex,
} from "@game/mighty-engine";

import { cardLabel } from "@/game/terms";
import type { Step } from "./lessons";

export type Quiz = Extract<Step, { kind: "quiz" }>;

const STANDARD = presetRules("standard5");

const SUITS: Record<string, Suit> = { "♠": "S", "♥": "H", "◆": "D", "♣": "C" };
const suitAt = (symbol: string | undefined): Suit => {
  const suit = SUITS[symbol ?? ""];
  if (!suit) throw new Error(`무늬가 아니다: ${symbol}`);
  return suit;
};
/** 글에 나온 카드(「♥10」, 「조커」)를 나온 차례대로 */
const cardsIn = (text: string): Card[] =>
  [...text.matchAll(/([♠♥◆♣])(10|[2-9JQKA])|조커/g)].map(([all, suit, rank]) =>
    all === "조커" ? "JK" : (`${suitAt(suit)}${rank}` as Card),
  );

/** 둘째 턴에 차례로 낸 카드들 가운데 이긴 카드 */
export const winnerOf = (
  kiruda: Kiruda,
  cards: Card[],
  rules: RuleSet = STANDARD,
) =>
  cards[
    trickWinnerIndex(
      { rules, kiruda, trickIndex: 1 },
      { cards, jokerSuit: null, jokerCalled: false },
    )
  ] as Card;

/** 여당이 그만큼 가져왔을 때 여당이 이기나(엔진 정산) */
export const rulingWins = (
  goal: number,
  points: number,
  rules: RuleSet = STANDARD,
) =>
  scoreRound({
    rules,
    goal: { kiruda: "H", score: goal },
    players: [0, 1, 2, 3, 4],
    declarer: 0,
    friend: 1,
    noFriendDeclared: false,
    scoredBySeat: [points, 0, 20 - points, 0, 0],
    discardedPoints: 0,
    money: [100, 100, 100, 100, 100],
  }).rulingWon;

/** 앞사람이 그 공약을 불렀을 때 다음 사람이 부를 수 있는 공약 */
export function bidsAfter(
  score: number,
  rules: RuleSet = STANDARD,
  kiruda: Kiruda = "S",
): readonly Goal[] {
  const { state } = createMatch({ rules, seed: 1 });
  const bid = step(state, state.round.turn as number, {
    type: "bid",
    goal: { kiruda, score },
  });
  if (!bid.ok) throw new Error(bid.error);
  const decision = decisionFor(bid.state, bid.state.round.turn as number);
  if (decision?.kind !== "election") throw new Error("선거가 아니다");
  return decision.bids;
}

/** 주공이 이 손으로 이 카드를 프렌드로 부를 수 있나 */
function callsFriend(hand: Card[], card: Card, rules: RuleSet): boolean {
  const state = createScenario({
    rules,
    phase: "friend",
    declarer: 0,
    goal: { kiruda: "H", score: 15 },
    hands: [hand, [], [], [], []],
  });
  const decision = decisionFor(state, 0);
  if (decision?.kind !== "friend") throw new Error("프렌드 차례가 아니다");
  return decision.options.some((o) => o.kind === "card" && o.card === card);
}

/** 물음의 꼴마다, 보기 가운데 맞는 것을 모두 고르는 셈. 맞는 보기가 하나가 아니면 시험이 실패한다 */
const ANSWERS: readonly {
  asked: RegExp;
  right: (quiz: Quiz, found: RegExpMatchArray, rules: RuleSet) => string[];
}[] = [
  {
    asked: /점수 카드가 아닌/,
    right: ({ options }) =>
      options.filter((o) => !isPointCard(cardsIn(o)[0] as Card)),
  },
  {
    asked: /공약이 (\d+)인데 여당이 점수 카드 (\d+)장을 가져왔어요/,
    right: (_, [, goal, points], rules) => [
      rulingWins(Number(goal), Number(points), rules) ? "여당" : "야당",
    ],
  },
  {
    // 기루다를 말하지 않는 물음은 기루다를 배우기 전이라 기루다가 없는 판으로 본다
    asked: /^(?:기루다가 ([♠♥◆♣])예요\. )?.*나왔어요\. 누가 이길까요\?$/,
    right: ({ question, cards = [] }, [, kiruda], rules) => {
      const said = cardsIn(question);
      if (said.join() !== cards.join())
        throw new Error(`글의 카드 ${said}, 보이는 카드 ${cards}`);
      return [cardLabel(winnerOf(kiruda ? suitAt(kiruda) : "NT", said, rules))];
    },
  },
  {
    asked: /기루다가 ([♠♥◆♣])일 때 마이티는/,
    right: (_, [, kiruda], rules) => [
      cardLabel(mightyOf(rules, suitAt(kiruda))),
    ],
  },
  {
    asked: /기루다가 ([♠♥◆♣])일 때 조커콜 카드는/,
    right: (_, [, kiruda], rules) => [
      cardLabel(jokerCallOf(rules, suitAt(kiruda)) as Card),
    ],
  },
  {
    // 규칙이 아니라 단원이 가르친 요령(장수가 가장 많은 무늬)이라, 보이는 카드에서 세어 견준다
    asked: /어느 무늬를 기루다로 하면/,
    right: ({ options, cards = [] }) => {
      const count = (o: string) =>
        cards.filter((c) => suitOf(c) === suitAt(o)).length;
      const most = Math.max(...options.map(count));
      return options.filter((o) => count(o) === most);
    },
  },
  {
    asked: /앞사람이 ([♠♥◆♣])(\d+)를 불렀어요/,
    right: ({ options }, [, kiruda, score], rules) => {
      const bids = bidsAfter(Number(score), rules, suitAt(kiruda)).map(
        (g) => `${g.kiruda}${g.score}`,
      );
      return options.filter((o) => {
        const [, suit, n] = o.match(/^(노기루다 |[♠♥◆♣])(\d+)$/) ?? [];
        return bids.includes(
          `${suit === "노기루다 " ? "NT" : suitAt(suit)}${n}`,
        );
      });
    },
  },
  {
    asked: /([♠♥◆♣])(\d+)로 당선됐어요\. 기루다를 ([♠♥◆♣])로 바꾸려면 최소/,
    right: ({ options }, [, from, score, to], rules) =>
      options
        .filter((o) =>
          isValidGoalChange(
            rules,
            { kiruda: suitAt(from), score: Number(score) },
            { kiruda: suitAt(to), score: Number(o) },
          ),
        )
        .toSorted((a, b) => Number(a) - Number(b))
        .slice(0, 1),
  },
  {
    asked: /내 손에 마이티가 있어요\. 마이티 프렌드를 부를 수 있을까요/,
    right: (_, __, rules) => {
      const mighty = mightyOf(rules, "H");
      return [
        callsFriend([mighty, "HA", "HK"], mighty, rules) ? "있다" : "없다",
      ];
    },
  },
];

/** 물음을 읽어 구한 정답 보기. 읽을 줄 모르는 물음이면 null */
export function plainAnswer(
  quiz: Quiz,
  rules: RuleSet = STANDARD,
): string[] | null {
  for (const { asked, right } of ANSWERS) {
    const found = quiz.question.match(asked);
    if (found) return right(quiz, found, rules);
  }
  return null;
}
