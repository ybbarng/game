/*
 * 마이티 입문 8 「점수 계산」의 판과 셈(docs/60-curriculum-mighty.md 입문 8).
 *
 * 판 하나(`ScoreScene`)는 공약·득점·주공·프렌드와 판을 시작할 때의 돈이다. 묻는 것(`ScoreAsked`)의 답을 「아는 개념 묶음」으로 센다.
 * 모든 개념을 알면 엔진 `scoreRound`와 같고(시험이 본다), 하나를 모르면 그 자리에서 흔히 하는 틀린 셈이 된다. 오답은 그 틀린 셈과
 * 이름 붙은 틀린 생각(`SCORE_WRONG`)에서만 나온다.
 */
import type { Goal } from "@game/mighty-engine";

import { shownMoney } from "@/game/shown-money";
import type { AsksStandard } from "./standard-rules";

/** 자리 번호 순서의 이름. 0번이 나 */
export const SEATS = ["나", "민준", "서연", "지호", "하린"] as const;

/** 게임을 시작할 때 한 사람이 가진 점수(엔진 `STARTING_MONEY`) */
export const START = 100;
/** 점수 1이 화면에서 얼마인가 */
export const COIN = shownMoney(1);

export interface ScoreScene {
  goal: Goal;
  /** 여당이 가져온 점수 카드 장수 */
  points: number;
  declarer: number;
  /** 노프렌드면 null */
  friend: number | null;
  /** 판을 시작할 때 자리마다 가진 점수. 없으면 모두 100 */
  money?: readonly number[];
}

export type ScoreConcept =
  /** 득점이 공약과 같아도 여당이 이긴다 */
  | "even"
  /** 이긴 판의 기본 점수 */
  | "win"
  /** 진 판의 기본 점수 */
  | "lose"
  /** 주공은 야당 한 사람의 2배 */
  | "declarer"
  /** 프렌드는 야당 한 사람과 같은 만큼 */
  | "friend"
  /** 노프렌드면 야당 넷의 몫이 모두 주공 것 */
  | "alone"
  /** 런 승리는 공약이 20이 아니어도 2배 */
  | "run"
  /** 노기루다 승리는 2배 */
  | "noKiruda"
  /** 2배가 둘이면 4배. 모르면 2배마다 기본 점수를 한 번씩만 더한다(12 + 12 + 12 = 36) */
  | "both"
  /** 초구 프렌드를 골랐는데 주공이 첫 턴을 이기면 프렌드가 없다 */
  | "firstTrick"
  /** 노기루다로 지면 2배가 아니다 */
  | "plainLoss"
  /** 백런은 표준 규칙에서 2배가 아니다 */
  | "reverse"
  /** 화면의 돈은 점수의 10배 */
  | "coin"
  /** 돈이 0이 된 사람이 생기면 게임이 끝난다 */
  | "over"
  /** 진 사람의 돈은 0에서 멈춘다 */
  | "stop"
  /** 여당이 이기면 못 낸 돈만큼 주공이 덜 받는다 */
  | "absorb"
  /** 그때도 프렌드는 다 받는다 */
  | "friendKeeps"
  /** 주공의 돈은 0 밑으로도 내려간다 */
  | "below"
  /** 야당이 이기면 못 낸 돈만큼 야당이 나눠 덜 받는다 */
  | "split"
  /** 나누고 남은 돈은 맨 뒤 야당이 떠안는다 */
  | "remainder"
  /** 맨 뒤 야당은 여당을 빼고 센다. 모르면 맨 뒤 사람(하린)이 여당이어도 하린을 고른다 */
  | "last"
  /** 이긴 야당의 돈도 줄 수 있다. 모르면 덜 받아도 줄지는 않는다고 본다 */
  | "lastDown";

export type ScoreAsked =
  /** 누가 이겼나 */
  | { kind: "winner" }
  /** 기본 점수 */
  | { kind: "base" }
  /** 초구 프렌드를 골랐는데 주공이 첫 턴을 이기면 누가 프렌드인가 */
  | { kind: "friend" }
  /** 똑같이 나누고 남은 돈을 떠안는 야당 */
  | { kind: "last" }
  /** 야당 한 사람이 내거나 받는 점수 */
  | { kind: "each" }
  /** 그 자리가 내거나 받는 점수 */
  | { kind: "pay"; seat: number }
  /** 야당 한 사람의 돈이 화면에서 바뀌는 만큼 */
  | { kind: "coin" }
  /** 돈이 0이 된 뒤 게임이 어떻게 되나 */
  | { kind: "over" }
  /** 그 자리의 판 끝 돈 */
  | { kind: "left"; seat: number }
  /** 그 자리가 받는 돈 */
  | { kind: "gain"; seat: number };

type Knows = (concept: ScoreConcept) => boolean;

export const isRuling = (scene: ScoreScene, seat: number) =>
  seat === scene.declarer || seat === scene.friend;

export const oppositionOf = (scene: ScoreScene): number[] =>
  SEATS.map((_, i) => i).filter((s) => !isRuling(scene, s));

const wonBy = (scene: ScoreScene, knows: Knows) =>
  knows("even")
    ? scene.points >= scene.goal.score
    : scene.points > scene.goal.score;

const winBase = ({ goal, points }: ScoreScene) =>
  (goal.score - 13) * 2 + (points - goal.score);

function baseBy(scene: ScoreScene, knows: Knows): number {
  const { goal, points } = scene;
  if (wonBy(scene, knows))
    return knows("win") ? winBase(scene) : points - goal.score;
  return knows("lose") ? goal.score - points : winBase(scene);
}

function timesBy(scene: ScoreScene, knows: Knows): number {
  const { goal, points } = scene;
  const noKiruda = goal.kiruda === "NT";
  if (wonBy(scene, knows)) {
    const doubles = [
      points === 20 && knows("run"),
      noKiruda && knows("noKiruda"),
    ].filter(Boolean).length;
    return doubles === 2 ? (knows("both") ? 4 : 3) : doubles + 1;
  }
  const reverse = 20 - points >= goal.score;
  return (noKiruda && !knows("plainLoss")) || (reverse && !knows("reverse"))
    ? 2
    : 1;
}

/** 돈이 모자라지 않을 때 그 자리가 내거나 받을 점수(부호 없음) */
function dueBy(scene: ScoreScene, seat: number, knows: Knows): number {
  const each = baseBy(scene, knows) * timesBy(scene, knows);
  if (seat === scene.declarer) {
    if (scene.friend === null) return each * (knows("alone") ? 4 : 2);
    return each * (knows("declarer") ? 2 : 1);
  }
  if (seat === scene.friend) return each * (knows("friend") ? 1 : 2);
  return each;
}

/** 그 자리의 판 끝 점수 */
function leftBy(scene: ScoreScene, seat: number, knows: Knows): number {
  const money = scene.money ?? SEATS.map(() => START);
  const won = wonBy(scene, knows);
  const due = (s: number) => dueBy(scene, s, knows);
  const have = (s: number) => money[s] as number;
  if (isRuling(scene, seat) !== won) {
    const rest = have(seat) - due(seat);
    return knows("stop") ? Math.max(0, rest) : rest;
  }
  // 이긴 편: 진 편이 못 낸 만큼 덜 받는다
  const short = SEATS.map((_, s) => s)
    .filter((s) => isRuling(scene, s) !== won)
    .reduce((sum, s) => sum + Math.max(0, due(s) - have(s)), 0);
  const full = have(seat) + due(seat);
  if (seat === scene.friend)
    return knows("friendKeeps") ? full : full - Math.trunc(short / 3);
  if (seat === scene.declarer) {
    const rest = knows("absorb") ? full - short : full;
    return knows("below") ? rest : Math.max(0, rest);
  }
  if (!knows("split")) return full;
  const opposition = oppositionOf(scene);
  const share = Math.trunc(short / opposition.length);
  const last = seat === lastBy(scene, knows) && knows("remainder");
  const rest = full - (last ? short - share * (opposition.length - 1) : share);
  return knows("lastDown") ? rest : Math.max(have(seat), rest);
}

const lastBy = (scene: ScoreScene, knows: Knows) =>
  knows("last") ? (oppositionOf(scene).at(-1) as number) : SEATS.length - 1;

/** 답: 누가 이겼는지·게임이 끝나는지·프렌드가 없는지는 참거짓, 맨 뒤 야당은 자리, 나머지는 화면에 보이는 수(점수 또는 10배 한 돈) */
export type ScoreValue = boolean | number;

function valueBy(
  scene: ScoreScene,
  asked: ScoreAsked,
  knows: Knows,
): ScoreValue {
  switch (asked.kind) {
    case "winner":
      return wonBy(scene, knows);
    case "base":
      return baseBy(scene, knows);
    case "friend":
      return scene.friend === null && knows("firstTrick");
    case "last":
      return lastBy(scene, knows);
    case "each":
      return baseBy(scene, knows) * timesBy(scene, knows);
    case "pay":
      return dueBy(scene, asked.seat, knows);
    case "coin":
      return (
        baseBy(scene, knows) *
        timesBy(scene, knows) *
        (knows("coin") ? COIN : 1)
      );
    case "over":
      return knows("over")
        ? SEATS.some((_, s) => leftBy(scene, s, knows) <= 0)
        : false;
    case "left":
      return leftBy(scene, asked.seat, knows) * COIN;
    case "gain":
      return (
        (leftBy(scene, asked.seat, knows) -
          ((scene.money?.[asked.seat] as number | undefined) ?? START)) *
        COIN
      );
  }
}

export const scoreValue = (scene: ScoreScene, asked: ScoreAsked): ScoreValue =>
  valueBy(scene, asked, () => true);

/** 그 개념 하나만 모르는 셈 */
export const without =
  (concept: ScoreConcept) =>
  (scene: ScoreScene, asked: ScoreAsked): ScoreValue =>
    valueBy(scene, asked, (c) => c !== concept);

const seatOf = (asked: ScoreAsked) =>
  "seat" in asked ? asked.seat : Number.NaN;
const each = (scene: ScoreScene) =>
  scoreValue(scene, { kind: "each" }) as number;
/** 진 편이 못 낸 점수를 모두 더한 것 */
export const shortOf = (scene: ScoreScene): number => {
  const won = scoreValue(scene, { kind: "winner" });
  return SEATS.map((_, s) => s)
    .filter((s) => isRuling(scene, s) !== won)
    .reduce(
      (sum, s) =>
        sum +
        Math.max(
          0,
          (scoreValue(scene, { kind: "pay", seat: s }) as number) -
            (scene.money?.[s] ?? START),
        ),
      0,
    );
};

/** 개념 하나를 모르는 셈 말고, 사람이 흔히 하는 틀린 셈 */
export const SCORE_WRONG = {
  "공약 부분만 센다": (s) => (s.goal.score - 13) * 2,
  "13을 넘긴 장수를 모두 2배로 센다": (s) => (s.points - 13) * 2,
  "진 판의 기본 점수를 2배로 센다": (s) => (s.goal.score - s.points) * 2,
  "야당 셋의 몫을 주공이 다 가진다": (s) => each(s) * 3,
  "주공과 프렌드가 반씩 나눈다": (s) => each(s) * 1.5,
  "노프렌드인데 야당을 셋으로 센다": (s) => each(s) * 3,
  "노프렌드로 이기면 2배를 더 받는다": (s) => each(s) * 8,
  "2배 한 판을 한 번 더 2배로 센다": (s) =>
    (scoreValue(s, { kind: "base" }) as number) * 4,
  "공약 부분만 2배로 한다": (s) =>
    (s.goal.score - 13) * 2 * 2 + (s.points - s.goal.score),
  "주공 몫을 야당의 돈으로 센다": (s) => each(s) * 2 * COIN,
  "모자라면 내지 않는다": (s, a) => (s.money?.[seatOf(a)] ?? START) * COIN,
  "못 낸 돈을 주공과 프렌드가 반씩 떠안는다": (s) =>
    (each(s) * 2 - shortOf(s) / 2) * COIN,
  "못 낸 돈을 야당 셋이 나눈다": (s) => (each(s) - shortOf(s) / 3) * COIN,
  "못 낸 돈을 묻는 사람이 다 떠안는다": (s) => (each(s) - shortOf(s)) * COIN,
  "나머지를 맨 앞 야당이 떠안는다": (s) => oppositionOf(s)[0] as number,
} as const satisfies Record<
  string,
  (scene: ScoreScene, asked: ScoreAsked) => number
>;
export type ScoreWrong = keyof typeof SCORE_WRONG;

/** 보기 글 */
export function scoreOption(asked: ScoreAsked, value: ScoreValue): string {
  if (asked.kind === "winner") return value ? "여당" : "야당";
  if (asked.kind === "over")
    return value ? "게임이 끝나요" : "다음 판을 이어서 해요";
  if (asked.kind === "friend")
    return value ? "프렌드가 없어요" : "둘째 턴을 이긴 사람이에요";
  const n = value as number;
  if (asked.kind === "last") return SEATS[n] as string;
  const text = n < 0 ? `−${-n}` : `${n}`;
  return ["base", "each", "pay"].includes(asked.kind) ? `${text}점` : text;
}

export interface ScoreProblem extends AsksStandard {
  scene: ScoreScene;
  asked: ScoreAsked;
  /** 이 문제가 가르치는 개념 하나 */
  concept: ScoreConcept;
  /** 물음이 셈을 대신 해 주거나 규칙을 다시 알려 주는 앞 개념 */
  tells: readonly ScoreConcept[];
  /** 물음이 알려 준 앞 개념 가운데 하나를 그래도 놓친 셈도 오답으로 둔다 */
  missed?: ScoreConcept;
  /** 그 개념을 모르는 셈에 더하는 틀린 생각 */
  wrongs?: readonly ScoreWrong[];
  /** 수가 아닌 보기에 더하는 틀린 답 */
  also?: string;
}

/** 보기: 수는 작은 것부터(`ordered`), 글은 정답부터 */
export function scoreOptions(p: ScoreProblem): {
  options: string[];
  answer: number;
  ordered?: true;
} {
  const right = scoreValue(p.scene, p.asked);
  const values = [
    right,
    without(p.concept)(p.scene, p.asked),
    ...(p.missed ? [without(p.missed)(p.scene, p.asked)] : []),
    ...(p.wrongs ?? []).map((w) => SCORE_WRONG[w](p.scene, p.asked)),
  ];
  const text = (v: ScoreValue) => scoreOption(p.asked, v);
  if (typeof right === "boolean" || p.asked.kind === "last")
    return {
      options: [...values.map(text), ...(p.also ? [p.also] : [])],
      answer: 0,
    };
  const sorted = [...new Set(values as number[])].sort((a, b) => a - b);
  return {
    options: sorted.map(text),
    answer: sorted.indexOf(right),
    ordered: true,
  };
}
