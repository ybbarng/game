/*
 * 마이티 입문 4 「마이티와 조커」·「조커콜」에 더하는 쪽(docs/60-curriculum-mighty.md 입문 4). 두 단원의 미션 앞에 끼운다.
 * 조커를 선으로 냈을 때, 첫 턴과 마지막 턴에 낼 수 없는 카드, 조커콜을 당했을 때와 통하지 않을 때를 묻는다.
 *
 * 판과 정답은 손으로 적고, 시험(`joker-lessons.test.ts`)이 엔진으로 낼 수 있는 카드와 이긴 카드를 다시 구해 견준다. 오답마다
 * 어떤 틀린 생각에서 나오는지도 시험이 이름을 붙여 그 생각대로 다시 구한다.
 */
import { type Card, isJoker, type Suit, suitOf } from "@game/mighty-engine";

import { cardLabel, SUIT_SYMBOL } from "@/game/terms";
import { wa } from "@/lib/josa";

import type { Step } from "./lessons";
import { type AsksStandard, asStandard } from "./standard-rules";

export type JokerConcept =
  /** 조커를 선으로 내며 부른 무늬가 선 무늬다 */
  | "calledSuit"
  /** 조커는 선으로 나와도 마이티 다음으로 세다 */
  | "leadPower"
  /** 부른 무늬가 없으면 아무 카드나 낸다 */
  | "voidFree"
  /** 첫 턴에는 조커를 낼 수 없다 */
  | "jokerFirst"
  /** 마이티는 첫 턴에도 낸다 */
  | "mightyFirst"
  /** 아홉째 턴에 조커가 있으면 조커만 낼 수 있다 */
  | "jokerStuck"
  /** 여덟째 턴까지는 조커를 낼지 고른다 */
  | "jokerFree"
  /** 마이티는 마지막 턴에도 힘이 그대로다 */
  | "mightyLast"
  /** 첫 턴의 선은 기루다를 낼 수 없다 */
  | "kirudaLead"
  /** 선이 아니면 첫 턴에도 기루다를 낼 수 있다 */
  | "kirudaFollow"
  /** 낼 수 있는 카드가 하나도 없으면 아무 카드나 낸다 */
  | "noCard"
  /** 조커콜을 당하면 마이티를 대신 낼 수 없다 */
  | "noSwap"
  /** 조커가 없으면 평소처럼 선 무늬를 따라 낸다 */
  | "noJoker"
  /** 첫 턴에도 조커콜을 당하면 조커를 낸다 */
  | "calledFirst"
  /** 끌려 나온 조커는 가장 약하다 */
  | "calledWeak"
  /** 외치지 않은 조커콜 카드는 보통 카드다 */
  | "notCalled"
  /** 조커가 이미 나왔으면 외칠 수 없다 */
  | "gone"
  /** 외친 사람이 조커를 쥐고 있으면 나오는 조커가 없다 */
  | "own"
  /** 첫 턴에도 외칠 수 있다 */
  | "callFirst"
  /** 선만 외칠 수 있다 */
  | "leadOnly"
  /** 주공이 버린 조커는 나온 것이 아니라서 외칠 수는 있지만 나올 조커가 없다 */
  | "buried";

export interface TrickScene {
  kiruda: Suit;
  /** 몇 번째 턴인가(1부터) */
  turn: number;
  /** 지금까지 이 턴에 나온 카드(첫 장이 선) */
  played: readonly Card[];
  /** 선이 조커를 내며 부른 무늬 */
  suit?: Suit;
  /** 선이 조커콜을 외쳤다 */
  called?: boolean;
}

export type JokerProblem = {
  concept: JokerConcept;
  scene: TrickScene;
  /** 판 상황을 말하는 글 */
  setting: string;
  explain: string;
} & AsksStandard &
  (
    | {
        ask: "playable";
        hand: readonly Card[];
        /** 낼 수 있는 카드(첫째가 정답, 나머지는 틀린 생각대로 고른 카드) */
        choices: readonly (readonly Card[])[];
      }
    | { ask: "winner"; choices: readonly Card[] }
    | {
        ask: "call";
        /** 조커가 있는 곳 */
        joker: "played" | "mine" | "other" | "buried";
        right: CallOutcome;
      }
  );

export type CallOutcome = "cannot" | "pulls" | "nothing";

export const CALL_OPTIONS: Record<CallOutcome, string> = {
  cannot: "조커콜을 외칠 수 없어요",
  pulls: "다른 사람이 조커를 내야 해요",
  nothing: "외칠 수 있지만 조커가 나오지 않아요",
};

/** 손에서 고른 카드를 부르는 말. 두 장까지는 카드 이름, 그보다 많으면 무늬로 */
export function choiceLabel(
  hand: readonly Card[],
  chosen: readonly Card[],
): string {
  if (chosen.length === 0) return "카드를 내지 않고 건너뛰어요";
  if (chosen.length === hand.length) return "모든 카드";
  if (chosen.length <= 2) return chosen.map(cardLabel).join("·");
  const kindOf = (c: Card) =>
    isJoker(c) ? "조커" : SUIT_SYMBOL[suitOf(c) as Suit];
  const rest = hand.filter((c) => !chosen.includes(c));
  const left = new Set(rest.map(kindOf));
  const kinds = [...new Set(chosen.map(kindOf))];
  const whole = (kind: string) => !left.has(kind);
  if (left.size === 1 && kinds.every(whole))
    return `${[...left][0]}만 빼고 모두`;
  if (kinds.length === 1 && whole(kinds[0] as string)) return `${kinds[0]}만`;
  // 한 무늬 모두와 다른 카드 한 장(「◆와 ♠A」)
  const full = kinds.filter(whole);
  const single = chosen.filter((c) => !full.includes(kindOf(c)));
  const suit = chosen
    .map(suitOf)
    .find((s) => s && full.includes(SUIT_SYMBOL[s]));
  const withSuit = (other: string) =>
    suit && `${wa(SUIT_SYMBOL[suit])} ${other}`;
  const other =
    full.length === 1 && single.length === 1
      ? cardLabel(single[0] as Card)
      : full.length === 2 && full.includes("조커")
        ? "조커"
        : null;
  const label = other && withSuit(other);
  if (label) return label;
  throw new Error(`부를 말이 없는 묶음: ${chosen.join(" ")}`);
}

/* ---------- 문제 ---------- */

export const JOKER_PROBLEMS: Record<
  "lead" | "edge" | "first" | "called" | "fails" | "buried",
  readonly JokerProblem[]
> = {
  lead: [
    {
      ask: "playable",
      concept: "calledSuit",
      scene: { kiruda: "S", turn: 7, played: ["JK"], suit: "H" },
      setting: "기루다는 ♠예요. 민준이 조커를 선으로 내며 ♥를 불렀어요.",
      hand: ["SK", "H5", "D9", "C2"],
      choices: [["H5"], ["SK", "H5", "D9", "C2"], ["SK", "H5"]],
      explain:
        "부른 무늬 ♥가 선 무늬예요. 손에 ♥가 있으니 ♥5를 내야 해요. 기루다도 ♥가 없을 때만 낼 수 있어요.",
    },
    {
      ask: "winner",
      concept: "leadPower",
      scene: {
        kiruda: "H",
        turn: 5,
        played: ["JK", "CA", "H2", "CK", "C4"],
        suit: "C",
      },
      setting:
        "기루다는 ♥예요. 선이 조커를 내며 ♣를 불렀고, 이어서 ♣A, ♥2, ♣K, ♣4가 나왔어요.",
      choices: ["JK", "CA", "H2"],
      explain:
        "조커는 마이티 다음으로 세요. 이 턴에 마이티가 나오지 않았으니 기루다 ♥2도 ♣A도 조커를 이기지 못해요.",
    },
    {
      ask: "playable",
      concept: "voidFree",
      scene: { kiruda: "S", turn: 6, played: ["JK"], suit: "D" },
      setting: "기루다는 ♠예요. 서연이 조커를 선으로 내며 ◆를 불렀어요.",
      hand: ["S9", "S7", "S4", "HK", "C10"],
      choices: [
        ["S9", "S7", "S4", "HK", "C10"],
        ["S9", "S7", "S4"],
        ["HK", "C10"],
      ],
      explain:
        "손에 ◆가 없으니 아무 카드나 낼 수 있어요. 기루다를 내도 되고, 내지 않아도 돼요.",
    },
  ],
  edge: [
    {
      ask: "playable",
      concept: "jokerFirst",
      standard: true,
      scene: { kiruda: "H", turn: 1, played: ["DQ"] },
      setting: "첫 턴이에요. 선이 ◆Q를 냈어요.",
      hand: ["JK", "SK", "S9", "S8", "S5", "S2", "CJ", "C10", "C7", "C4"],
      choices: [
        ["SK", "S9", "S8", "S5", "S2", "CJ", "C10", "C7", "C4"],
        ["JK", "SK", "S9", "S8", "S5", "S2", "CJ", "C10", "C7", "C4"],
        ["JK"],
      ],
      explain:
        "◆가 없어서 아무 카드나 낼 수 있지만, 첫 턴이라 조커만은 낼 수 없어요.",
    },
    {
      ask: "playable",
      concept: "mightyFirst",
      scene: { kiruda: "H", turn: 1, played: ["DJ"] },
      setting: "첫 턴이에요. 기루다는 ♥이고, 선이 ◆J를 냈어요.",
      hand: ["SA", "SQ", "S7", "HJ", "H3", "D9", "D4", "CK", "C8", "C6"],
      choices: [["D9", "D4", "SA"], ["D9", "D4"], ["SA"]],
      explain:
        "선 무늬 ◆를 따라 낼 수 있고, 마이티인 ♠A도 낼 수 있어요. 첫 턴에 막히는 것은 조커이고, 마이티는 막히지 않아요.",
    },
    {
      ask: "playable",
      concept: "jokerStuck",
      standard: true,
      scene: { kiruda: "H", turn: 9, played: ["CJ"] },
      setting:
        "아홉째 턴이에요. 기루다는 ♥예요. 선이 ♣J를 냈고, 내 손에는 두 장이 남았어요.",
      hand: ["JK", "C4"],
      choices: [["JK"], ["C4"], ["JK", "C4"]],
      explain:
        "마지막 턴에는 조커를 낼 수 없으니 이번 턴에 조커를 내야 해요. 선 무늬인 ♣4가 있어도 조커만 낼 수 있어요.",
    },
    {
      ask: "playable",
      concept: "jokerFree",
      scene: { kiruda: "H", turn: 8, played: ["DK"] },
      setting: "여덟째 턴이에요. 선이 ◆K를 냈고, 내 손에는 세 장이 남았어요.",
      hand: ["JK", "S5", "D8"],
      choices: [["JK", "D8"], ["JK"], ["D8"]],
      explain:
        "선 무늬인 ◆8을 내도 되고, 선 무늬가 있어도 낼 수 있는 조커를 내도 돼요. 조커를 꼭 내야 하는 것은 다음인 아홉째 턴이에요.",
    },
    {
      ask: "winner",
      concept: "mightyLast",
      scene: {
        kiruda: "H",
        turn: 10,
        played: ["HK", "H9", "SA", "CJ", "H6"],
      },
      setting:
        "마지막 턴이에요. 기루다는 ♥예요. ♥K, ♥9, ♠A, ♣J, ♥6이 나왔어요.",
      choices: ["SA", "HK"],
      explain:
        "마이티는 마지막 턴에도 힘이 그대로예요. 기루다 ♥K도 마이티 ♠A를 이기지 못해요.",
    },
  ],
  first: [
    {
      ask: "playable",
      concept: "kirudaFollow",
      scene: { kiruda: "H", turn: 1, played: ["C9"] },
      setting: "첫 턴이에요. 기루다는 ♥이고, 선이 ♣9를 냈어요.",
      hand: ["SQ", "S10", "S6", "HA", "H8", "H4", "DK", "D7", "D5", "D2"],
      choices: [
        ["SQ", "S10", "S6", "HA", "H8", "H4", "DK", "D7", "D5", "D2"],
        ["SQ", "S10", "S6", "DK", "D7", "D5", "D2"],
        ["HA", "H8", "H4"],
      ],
      explain:
        "첫 턴이라서 기루다를 못 내는 사람은 선뿐이에요. 나는 선이 아니고 ♣도 없으니 ♥를 내도 돼요.",
    },
    {
      ask: "playable",
      concept: "kirudaLead",
      standard: true,
      scene: { kiruda: "H", turn: 1, played: [] },
      setting: "첫 턴이에요. 기루다는 ♥이고, 내가 선이에요.",
      hand: ["SK", "S8", "HA", "HQ", "HJ", "H9", "H5", "DA", "D6", "C7"],
      choices: [
        ["SK", "S8", "DA", "D6", "C7"],
        ["SK", "S8", "HA", "HQ", "HJ", "H9", "H5", "DA", "D6", "C7"],
        ["HA", "HQ", "HJ", "H9", "H5"],
      ],
      explain:
        "첫 턴의 선은 기루다를 낼 수 없어요. ♥ 다섯 장을 뺀 나머지에서 골라요. 둘째 턴부터는 선도 기루다를 낼 수 있어요.",
    },
    {
      ask: "playable",
      concept: "noCard",
      scene: { kiruda: "H", turn: 1, played: [] },
      setting:
        "첫 턴이에요. 기루다는 ♥이고, 내가 선이에요. 내 손은 모두 ♥예요.",
      hand: ["HA", "HK", "HQ", "HJ", "H10", "H9", "H8", "H6", "H4", "H2"],
      choices: [
        ["HA", "HK", "HQ", "HJ", "H10", "H9", "H8", "H6", "H4", "H2"],
        [],
        ["H2"],
      ],
      explain:
        "첫 턴의 선은 기루다를 낼 수 없는데 손에 다른 무늬가 없어요. 낼 수 있는 카드가 하나도 없을 때는 건너뛰지 않고 아무 카드나 내요.",
    },
  ],
  called: [
    {
      ask: "playable",
      concept: "noSwap",
      standard: true,
      scene: { kiruda: "H", turn: 5, played: ["C3"], called: true },
      setting: "기루다는 ♥예요. 선이 ♣3을 내며 조커콜을 외쳤어요.",
      hand: ["JK", "SA", "H9", "D7", "D2", "C8"],
      choices: [["JK"], ["JK", "SA"], ["C8"]],
      explain:
        "조커콜을 당했으니 조커만 낼 수 있어요. 마이티인 ♠A를 대신 낼 수도, ♣8로 무늬를 따라 낼 수도 없어요.",
    },
    {
      ask: "playable",
      concept: "noJoker",
      scene: { kiruda: "D", turn: 6, played: ["C3"], called: true },
      setting: "기루다는 ◆예요. 선이 ♣3을 내며 조커콜을 외쳤어요.",
      hand: ["S8", "HK", "D10", "CJ", "C5"],
      choices: [["CJ", "C5"], ["S8", "HK", "D10", "CJ", "C5"], ["D10"]],
      explain:
        "내 손에는 조커가 없으니 평소와 같아요. 선 무늬 ♣가 있으니 ♣를 내야 해요.",
    },
    {
      ask: "playable",
      concept: "calledFirst",
      standard: true,
      scene: { kiruda: "C", turn: 1, played: ["S3"], called: true },
      setting: "첫 턴이에요. 기루다는 ♣이고, 선이 ♠3을 내며 조커콜을 외쳤어요.",
      hand: ["JK", "SJ", "S9", "S6", "HQ", "H7", "DK", "D8", "D4", "C5"],
      choices: [["JK"], ["SJ", "S9", "S6"], ["JK", "SJ", "S9", "S6"]],
      explain:
        "첫 턴에는 원래 조커를 낼 수 없지만, 조커콜을 당하면 첫 턴에도 조커를 내야 해요.",
    },
    {
      ask: "winner",
      concept: "calledWeak",
      standard: true,
      scene: {
        kiruda: "H",
        turn: 4,
        played: ["C3", "JK", "C9", "SK", "C7"],
        called: true,
      },
      setting:
        "기루다는 ♥예요. 선이 ♣3을 내며 조커콜을 외쳤고, 이어서 조커, ♣9, ♠K, ♣7이 나왔어요.",
      choices: ["C9", "JK", "SK"],
      explain:
        "끌려 나온 조커는 힘을 잃어요. 기루다도 마이티도 나오지 않았으니 선 무늬 ♣에서 가장 높은 ♣9가 이겨요. ♠K는 선 무늬가 아니에요.",
    },
    {
      ask: "playable",
      concept: "notCalled",
      scene: { kiruda: "H", turn: 5, played: ["C3"] },
      setting:
        "다섯째 턴이에요. 기루다는 ♥예요. 선이 조커콜을 외치지 않고 ♣3을 냈어요.",
      hand: ["JK", "S4", "H7", "DQ", "D6", "C10"],
      choices: [["JK", "C10"], ["JK"], ["C10"]],
      explain:
        "외치지 않은 ♣3은 보통 카드예요. 선 무늬인 ♣10을 내도 되고, 선 무늬가 있어도 낼 수 있는 조커를 내도 돼요.",
    },
  ],
  fails: [
    {
      ask: "call",
      concept: "gone",
      scene: { kiruda: "H", turn: 6, played: [] },
      joker: "played",
      setting:
        "여섯째 턴이에요. 기루다는 ♥예요. 선인 내가 ♣3을 쥐고 있고, 조커는 셋째 턴에 나왔어요.",
      right: "cannot",
      explain:
        "끌어낼 조커가 이미 나왔으니 조커콜을 외칠 수 없어요. ♣3은 보통 카드로만 낼 수 있어요.",
    },
    {
      ask: "call",
      concept: "own",
      scene: { kiruda: "H", turn: 5, played: [] },
      joker: "mine",
      setting:
        "다섯째 턴이에요. 기루다는 ♥예요. 선인 내가 ♣3과 조커를 함께 쥐고 있어요.",
      right: "nothing",
      explain:
        "조커가 아직 나오지 않아서 외칠 수는 있어요. 하지만 조커는 내 손에 있고 나는 ♣3을 냈으니, 다른 사람에게서 나올 조커가 없어요.",
    },
    {
      ask: "call",
      concept: "callFirst",
      standard: true,
      scene: { kiruda: "D", turn: 1, played: [] },
      joker: "other",
      setting:
        "첫 턴이에요. 기루다는 ◆예요. 선인 내가 ♣3을 쥐고 있고, 조커는 지호가 쥐고 있어요.",
      right: "pulls",
      explain:
        "표준 규칙에서는 첫 턴에도 조커콜이 통해요. 지호는 이번 턴에 조커를 내야 해요.",
    },
    {
      ask: "call",
      concept: "leadOnly",
      scene: { kiruda: "S", turn: 4, played: ["CJ"] },
      joker: "other",
      setting:
        "넷째 턴이에요. 기루다는 ♠예요. 선인 하린이 ♣J를 냈고, 다음은 내 차례예요. 조커는 민준이 쥐고 있어요.",
      right: "cannot",
      explain:
        "조커콜은 선만 외칠 수 있어요. 나는 선이 아니라서 ♣3을 보통 카드로만 낼 수 있어요.",
    },
  ],
  buried: [
    {
      ask: "call",
      concept: "buried",
      scene: { kiruda: "H", turn: 3, played: [] },
      joker: "buried",
      setting:
        "셋째 턴이에요. 기루다는 ♥예요. 선인 내가 ♣3을 쥐고 있고, 조커는 주공이 바닥에 버렸어요.",
      right: "nothing",
      explain:
        "조커가 턴에 나온 적은 없어서 외칠 수는 있어요. 하지만 버린 조커는 나오지 않아요.",
    },
  ],
};

export const JOKER_STEP_DATA = new Map<Step, JokerProblem>();

function quiz(problem: JokerProblem): Step {
  const { explain } = problem;
  const setting = asStandard(problem, problem.setting);
  const step = ((): Step => {
    if (problem.ask === "playable")
      return {
        kind: "quiz",
        question: `${setting} 내 손에서 **낼 수 있는 카드**는 무엇일까요?`,
        cards: [...problem.hand],
        options: problem.choices.map((c) => choiceLabel(problem.hand, c)),
        answer: 0,
        explain,
      };
    if (problem.ask === "winner")
      return {
        kind: "quiz",
        question: `${setting} **이긴 카드**는 무엇일까요?`,
        cards: [...problem.scene.played],
        options: problem.choices.map(cardLabel),
        answer: 0,
        explain,
      };
    const outcomes = Object.keys(CALL_OPTIONS) as CallOutcome[];
    return {
      kind: "quiz",
      question: `${setting} ♣3을 내며 **조커콜을 외치려고 하면** 어떻게 될까요?`,
      options: outcomes.map((o) => CALL_OPTIONS[o]),
      answer: outcomes.indexOf(problem.right),
      explain,
    };
  })();
  JOKER_STEP_DATA.set(step, problem);
  return step;
}

/* ---------- 단원에 끼우는 쪽 ---------- */

export const JOKER_STEPS: Step[] = [
  {
    kind: "explain",
    title: "조커를 선으로 내면",
    body: [
      "조커에는 무늬가 없어요. 그래서 조커를 선으로 내는 사람은 무늬 하나를 불러요. **부른 무늬가 그 턴의 선 무늬**예요.",
      "다른 사람은 부른 무늬가 손에 있으면 그 무늬를 내야 해요. 없으면 아무 카드나 내요. 마이티는 이때도 언제든 낼 수 있어요.",
      "선으로 나온 조커도 **마이티 다음으로** 세요.",
    ],
  },
  ...JOKER_PROBLEMS.lead.map(quiz),
  {
    kind: "explain",
    title: "첫 턴과 마지막 턴",
    body: [
      "표준 규칙에서는 첫 턴과 마지막 턴에 조커를 낼 수 없어요. 선 무늬가 손에 없을 때도 조커는 안 돼요.",
      "**마이티는 두 턴에도 낼 수 있고**, 힘도 그대로예요.",
      "조커를 아홉째 턴까지 쥐고 있으면, 남은 다른 카드가 마이티여도 아홉째 턴에는 **조커만** 낼 수 있어요. 마지막인 열째 턴에는 낼 수 없어서예요.",
      "둘째 턴부터 여덟째 턴까지는 조커를 낼지 아껴 둘지 골라요. 예외 하나는 다음 단원에서 배워요.",
    ],
  },
  ...JOKER_PROBLEMS.edge.map(quiz),
  {
    kind: "explain",
    title: "첫 턴의 기루다",
    body: [
      "첫 턴은 주공이 선이에요. 표준 규칙에서 **첫 턴의 선은 기루다를 낼 수 없어요**.",
      "선이 아닌 사람은 첫 턴에도 선 무늬가 손에 없으면 기루다를 낼 수 있어요.",
      "선의 손이 모두 기루다면 낼 수 있는 카드가 하나도 없어요. 이럴 때는 **아무 카드나** 내요.",
      "선의 손이 기루다와 조커뿐일 때도 낼 수 있는 카드가 없어요. 이때는 첫 턴이어도 조커까지 아무 카드나 낼 수 있어요.",
    ],
  },
  ...JOKER_PROBLEMS.first.map(quiz),
];

export const JOKER_CALL_STEPS: Step[] = [
  {
    kind: "explain",
    title: "조커콜을 당하면",
    body: [
      "조커를 가진 사람은 **조커만** 낼 수 있어요. 조커 대신 마이티를 내도 되는 규칙도 있지만, 표준 규칙에서는 안 돼요.",
      "조커를 낼 수 없는 첫 턴에도, 조커콜을 당하면 조커를 내야 해요.",
      "조커가 없는 사람은 평소처럼 선 무늬를 따라 내요.",
      "조커콜 카드를 내면서 외치지 않을 수도 있어요. 그러면 보통 카드를 낸 것과 같아요.",
    ],
  },
  ...JOKER_PROBLEMS.called.map(quiz),
  {
    kind: "explain",
    title: "조커콜을 외칠 수 있는 때",
    body: [
      "조커콜은 **선만** 외칠 수 있어요. 선이 아닌 사람이 내는 ♣3은 보통 카드예요.",
      "조커가 **이미 나왔으면** 선도 조커콜을 외칠 수 없어요.",
      "**내가 조커를 쥐고 있으면** 외칠 수는 있지만, 다른 사람에게서 나올 조커가 없어요.",
      "표준 규칙에서는 첫 턴에도 조커콜이 통해요. 첫 턴에는 통하지 않게 하는 규칙도 있어요.",
    ],
  },
  ...JOKER_PROBLEMS.fails.map(quiz),
];

/** 바닥에 카드를 버리는 것을 배운 뒤 「주공이 되면」 단원에 끼운다 */
export const JOKER_BURIED_STEPS: Step[] = JOKER_PROBLEMS.buried.map(quiz);
