/*
 * 하트 입문 5의 옵션 규칙 셈(docs/60-curriculum-hearts.md 입문 5): 옵션 하나를 바꾼 게임에서 무엇이 달라지나.
 *
 * 문제마다 바꾼 옵션(`rules`)과 묻는 것(`asked`)을 두고, 답을 「아는 개념 묶음」으로 센다. 개념을 모두 알면 그 옵션을 켠 엔진과
 * 같고(시험이 실제 게임으로 본다), 하나를 모르면 기본 규칙대로 답하거나 옵션을 넘겨짚은 답이 된다. 오답은 그 틀린 답과
 * 이름 붙은 틀린 생각(`OPTION_WRONG`)에서만 나온다.
 */
import {
  type HeartsRules,
  isHeart,
  isPenaltyCard,
  type PassDirection,
  playableCards,
  QUEEN_OF_SPADES,
  trickWinner,
  WINDOWS_RULES,
} from "@game/hearts-engine";
import { type Card, suitOf } from "@game/mighty-engine";

import { cardLabel } from "@/game/terms";
import { DIRECTION_NAME, roundName } from "./pass-quiz";
import { type ScoreBoard, signedPoints, type Taken } from "./score-quiz";
import {
  SEAT_NAMES,
  seatOf,
  type TrickScene,
  trickOf,
} from "./tutorial-tricks";

export type OptionConcept =
  /** 늘 왼쪽: 쉬는 판이 없다 */
  | "passLeft"
  /** 안 넘김: 어느 판에도 넘기지 않는다 */
  | "passNone"
  /** 하트 깨기를 끄면 처음부터 하트로 시작할 수 있다 */
  | "breakOff"
  /** 하트 깨기를 꺼도 따라 내기는 그대로다 */
  | "breakFollow"
  /** ♠Q가 나오면 하트가 깨진다 */
  | "queenOut"
  /** ♠Q가 나오기 전에는 깨지지 않는다 */
  | "queenWait"
  /** 첫 턴에도 하트와 ♠Q를 버릴 수 있다 */
  | "firstAny"
  /** 첫 턴 옵션을 켜도 따라 내기는 그대로다 */
  | "firstFollow"
  /** 문 슛을 한 사람은 26점을 뺀다 */
  | "moonSelf"
  /** 그때 다른 세 사람은 그대로다 */
  | "moonSelfOther"
  /** 점수가 0점 아래로 내려간다 */
  | "belowZero"
  /** 문 슛이 없으면 모두 먹어도 먹은 만큼 받는다 */
  | "moonOff"
  /** ◆J의 −10점은 낸 사람이 아니라 먹은 사람 것 */
  | "jackTaker"
  /** ◆J를 먹으면 이 판 점수에서 10점을 뺀다 */
  | "jack"
  /** 문 슛을 한 사람도 ◆J의 10점을 뺀다 */
  | "jackMoonMine"
  /** 남이 문 슛을 한 판에도 ◆J를 먹었으면 10점을 뺀다 */
  | "jackMoonOther"
  /** 끝 점수 50점 */
  | "endShort"
  /** 끝 점수 150점 */
  | "endLong";

export type OptionAsked =
  /** 두 판에서 카드를 넘기는 방향(판 번호는 1부터) */
  | { kind: "pass"; rounds: readonly [number, number] }
  /** 내가 낼 수 있는 카드 */
  | { kind: "play"; scene: TrickScene & { hand: Card[] } }
  /** ◆J의 −10점을 받는 자리 */
  | { kind: "taker"; scene: TrickScene }
  /** 네 사람이 이 판에서 받는 점수 */
  | { kind: "points"; board: ScoreBoard }
  /** 내가 이 판에서 받는 점수 */
  | { kind: "round"; board: ScoreBoard }
  /** 이 판까지 더한 내 점수 */
  | { kind: "sum"; board: ScoreBoard }
  /** 게임이 끝나나 */
  | { kind: "end"; board: ScoreBoard };

export type OptionValue =
  | { directions: readonly PassDirection[] }
  | { cards: readonly Card[] }
  | { seat: number }
  | { points: readonly number[] }
  | { score: number }
  | { ends: boolean };

type Knows = (concept: OptionConcept) => boolean;

const MOON = 26;
const JACK = 10;
const CYCLE: readonly PassDirection[] = ["left", "right", "across", "none"];
const cycled = (round: number) => CYCLE[(round - 1) % 4] as PassDirection;

const takenIn = (board: ScoreBoard, seat: number): Taken =>
  board[seat]?.taken ?? { hearts: 0, queen: false };
const beforeIn = (board: ScoreBoard) => board[0].before as number;

function directionBy(
  rules: HeartsRules,
  round: number,
  knows: Knows,
): PassDirection {
  if (rules.passing === "left" && knows("passLeft")) return "left";
  if (rules.passing === "none" && knows("passNone")) return "none";
  return cycled(round);
}

const followingIn = ({ plays, hand = [] }: TrickScene) =>
  hand.filter((c) => suitOf(c) === suitOf(plays[0] as Card));

function playableBy(
  rules: HeartsRules,
  scene: TrickScene & { hand: Card[] },
  knows: Knows,
): Card[] {
  const { hand, plays } = scene;
  const follows = plays.length > 0 && followingIn(scene).length > 0;
  const also = (extra: (card: Card) => boolean) => {
    const cards = followingIn(scene);
    return hand.filter((c) => cards.includes(c) || extra(c));
  };
  if (follows && !rules.heartsBreak && !knows("breakFollow"))
    return also(isHeart);
  if (follows && rules.firstTrickPoints && !knows("firstFollow"))
    return also(isPenaltyCard);
  if (rules.queenBreaksHearts && !scene.queenOut && !knows("queenWait"))
    return [...hand];
  return playableCards(
    {
      ...rules,
      heartsBreak: rules.heartsBreak || !knows("breakOff"),
      firstTrickPoints: rules.firstTrickPoints && knows("firstAny"),
    },
    hand,
    trickOf(scene),
    scene.first ? 0 : 13 - hand.length,
    (scene.heartsBroken ?? false) ||
      (rules.queenBreaksHearts &&
        (scene.queenOut ?? false) &&
        knows("queenOut")),
  );
}

function pointsBy(
  rules: HeartsRules,
  board: ScoreBoard,
  seat: number,
  knows: Knows,
): number {
  const { hearts, queen, jack } = takenIn(board, seat);
  const minus = jack && knows("jack") ? JACK : 0;
  const eaten = hearts + (queen ? 13 : 0);
  const shooter = board.findIndex((_, s) => {
    const t = takenIn(board, s);
    return t.hearts === 13 && t.queen;
  });
  if (shooter < 0 || (rules.moon === "off" && knows("moonOff")))
    return eaten - minus;
  if (seat === shooter)
    return (
      (rules.moon === "self" && knows("moonSelf") ? -MOON : 0) -
      (knows("jackMoonMine") ? minus : 0)
    );
  return (
    (rules.moon === "self" && knows("moonSelfOther") ? 0 : MOON) -
    (knows("jackMoonOther") ? minus : 0)
  );
}

/** 표에 이 판 점수가 적혀 있으면 그 점수, 없으면 먹은 카드로 센다 */
const roundBy = (rules: HeartsRules, board: ScoreBoard, knows: Knows) =>
  board[0].points ?? pointsBy(rules, board, 0, knows);

function valueBy(
  { rules: changed, asked }: Pick<OptionProblem, "rules" | "asked">,
  knows: Knows,
): OptionValue {
  const rules = { ...WINDOWS_RULES, ...changed };
  switch (asked.kind) {
    case "pass":
      return {
        directions: asked.rounds.map((r) => directionBy(rules, r, knows)),
      };
    case "play":
      return { cards: playableBy(rules, asked.scene, knows) };
    case "taker":
      return {
        seat: knows("jackTaker")
          ? trickWinner(trickOf(asked.scene))
          : jackSeat(asked.scene),
      };
    case "points":
      return {
        points: asked.board.map((_, s) =>
          pointsBy(rules, asked.board, s, knows),
        ),
      };
    case "round":
      return { score: roundBy(rules, asked.board, knows) };
    case "sum": {
      const sum = beforeIn(asked.board) + roundBy(rules, asked.board, knows);
      return { score: knows("belowZero") ? sum : Math.max(0, sum) };
    }
    case "end": {
      const known = knows(rules.endScore < 100 ? "endShort" : "endLong");
      const end = known ? rules.endScore : WINDOWS_RULES.endScore;
      return { ends: asked.board.some((row) => (row.after as number) >= end) };
    }
  }
}

const jackSeat = (scene: TrickScene) =>
  seatOf(scene, scene.plays.indexOf("DJ"));

export const optionValue = (
  problem: Pick<OptionProblem, "rules" | "asked">,
): OptionValue => valueBy(problem, () => true);

/** 그 개념 하나만 모르는 답 */
export const withoutOption = (
  problem: Pick<OptionProblem, "rules" | "asked">,
  concept: OptionConcept,
): OptionValue => valueBy(problem, (c) => c !== concept);

const boardOf = (asked: OptionAsked) => (asked as { board: ScoreBoard }).board;
const sceneOf = (asked: OptionAsked) =>
  (asked as { scene: TrickScene & { hand: Card[] } }).scene;
const roundsOf = (asked: OptionAsked) =>
  (asked as { rounds: readonly [number, number] }).rounds;

/** 개념 하나를 모르는 답 말고, 사람이 흔히 하는 틀린 생각 */
export const OPTION_WRONG = {
  "네 번째 판에 쉬는 것은 그대로다": (asked) => ({
    directions: roundsOf(asked).map((r) => (r % 4 === 0 ? "none" : "left")),
  }),
  "첫 판만 넘기지 않는다": (asked) => ({
    directions: roundsOf(asked).map((r) => (r === 1 ? "none" : "left")),
  }),
  "하트부터 내야 한다": (asked) => ({
    cards: sceneOf(asked).hand.filter(isHeart),
  }),
  "아무 카드나 낼 수 있다": (asked) => ({ cards: sceneOf(asked).hand }),
  "하트를 깨려면 ♠Q부터 내야 한다": () => ({ cards: [QUEEN_OF_SPADES] }),
  "첫 턴에 하트만 풀린다": (asked) => ({
    cards: sceneOf(asked).hand.filter((c) => c !== QUEEN_OF_SPADES),
  }),
  "문 슛을 하면 26점을 받는다": (asked) => ({
    score: beforeIn(boardOf(asked)) + MOON,
  }),
  "남이 문 슛을 해도 26점을 뺀다": (asked) => ({
    score: beforeIn(boardOf(asked)) - MOON,
  }),
  "빼야 할 점수를 더한다": (asked) => ({
    score: beforeIn(boardOf(asked)) - (boardOf(asked)[0].points as number),
  }),
  "문 슛이 없으면 모두 먹은 사람이 26점을 뺀다": (asked) => ({
    points: boardOf(asked).map((row) => (row.taken?.queen ? -MOON : 0)),
  }),
  "◆J를 먹으면 먹은 하트를 세지 않는다": () => ({ score: -JACK }),
  "◆J를 먹은 사람은 26점에서 10점을 뺀다": () => ({ score: MOON - JACK }),
  "◆J를 놓치면 문 슛이 아니다": () => ({ score: -JACK }),
} as const satisfies Record<string, (asked: OptionAsked) => OptionValue>;
export type OptionWrong = keyof typeof OPTION_WRONG;

/** 카드 묶음을 보기 글로. 긴 묶음은 뺀 카드로 부른다 */
function cardsText(hand: readonly Card[], cards: readonly Card[]): string {
  if (cards.length === hand.length) return `${hand.length}장 모두`;
  const left = hand.filter((c) => !cards.includes(c));
  if (cards.length > 6)
    return left.length === 1
      ? `스페이드 Q만 뺀 ${cards.length}장`
      : `하트와 스페이드 Q를 뺀 ${cards.length}장`;
  return cards.map(cardLabel).join("·");
}

/** 보기 글 */
export function optionText(asked: OptionAsked, value: OptionValue): string {
  if ("directions" in value)
    return value.directions
      .map((d, i) => {
        const round = roundName(roundsOf(asked)[i] as number);
        return `${round}\u00a0${d === "none" ? "안\u00a0넘김" : DIRECTION_NAME[d]}`;
      })
      .join(", ");
  if ("cards" in value) return cardsText(sceneOf(asked).hand, value.cards);
  if ("seat" in value) return SEAT_NAMES[value.seat] as string;
  if ("points" in value)
    return value.points
      .map((p, seat) => `${SEAT_NAMES[seat]}\u00a0${signedPoints(p)}`)
      .join(", ");
  if ("score" in value) return signedPoints(value.score);
  return value.ends ? "게임이 끝나요" : "다음 판을 이어서 해요";
}

export interface OptionProblem {
  /** 기본 규칙에서 바꾼 옵션 */
  rules: Partial<HeartsRules>;
  asked: OptionAsked;
  /** 이 문제가 가르치는 개념 하나 */
  concept: OptionConcept;
  /** 물음이 다시 알려 주는 앞 개념 */
  tells?: readonly OptionConcept[];
  wrongs?: readonly OptionWrong[];
  /** 셈이 아닌 틀린 생각을 적은 보기 */
  also?: string;
}

/** 보기: 수는 작은 것부터(`ordered`), 사람은 네 자리 차례, 나머지는 정답부터 */
export function optionChoices(p: OptionProblem): {
  options: string[];
  answer: number;
  ordered?: true;
} {
  const right = optionValue(p);
  const text = (v: OptionValue) => optionText(p.asked, v);
  if ("seat" in right) return { options: [...SEAT_NAMES], answer: right.seat };
  const values = [
    right,
    withoutOption(p, p.concept),
    ...(p.wrongs ?? []).map((w) => OPTION_WRONG[w](p.asked)),
  ];
  if (!("score" in right))
    return {
      options: [...values.map(text), ...(p.also ? [p.also] : [])],
      answer: 0,
    };
  const scores = values.map((v) => (v as { score: number }).score);
  const sorted = [...new Set(scores)].sort((a, b) => a - b);
  return {
    options: sorted.map(signedPoints),
    answer: sorted.indexOf(right.score),
    ordered: true,
  };
}
