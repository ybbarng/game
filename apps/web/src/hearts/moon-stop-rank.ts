/*
 * 하트 고급 3의 순위 문제: 남은 점수를 한 사람이 모두 먹으면 게임이 끝나는지, 끝나면 누가 이기는지 셈한다. 두 사람 이상이 점수 카드를
 * 먹은 판만 쓰므로 문 슛은 나오지 않는다. 점수판이 실제 게임에서 나온 것인지와 셈이 엔진과 같은지는 시험이 본다.
 */
import { copula, hasBatchim, subj } from "@/lib/josa";

import { ME } from "./hearts-record";
import {
  boardFrom,
  END_SCORE,
  type FourSeats,
  type ScoreBoard,
  type Taken,
} from "./score-quiz";
import { SEAT_NAMES } from "./tutorial-tricks";

/**
 * 순위 문제가 가르치는 개념. `win` 이기며 끝나는 것이 이어지는 것보다 좋다, `delay` 지며 끝나는 것보다 이어지는 것이 좋다,
 * `end` 게임이 끝나는지는 남은 점수까지 더해야 안다, `pass` 남은 점수로 1등이 바뀔 수 있다
 */
export type RankConcept = "win" | "delay" | "end" | "pass";

/** 점수판: 지난 판까지의 점수와 이 판에서 지금까지 먹은 카드 */
export interface RankBoard {
  before: FourSeats<number>;
  taken: FourSeats<Taken>;
}

export interface RankProblem extends RankBoard {
  concept: RankConcept;
  /**
   * 있으면 그 자리가 남은 점수를 모두 먹을 때 어떻게 되는지 묻고, 없으면 누가 먹는 것이 좋은지 묻는다. 누가 먹는 것이 좋은지는
   * 「내가 지금 가장 낮으면 가장 높은 사람, 아니면 가장 낮은 사람」으로 셈 없이 늘 맞으므로, 어떻게 되는지 묻는 문제를 함께 둔다
   */
  eater?: Eater;
}

const ate = (hearts: number, queen = false): Taken => ({ hearts, queen });

export const RANK_EXAMPLES: Record<"lowest" | "behind", RankBoard> = {
  lowest: {
    before: [48, 81, 53, 78],
    taken: [ate(1), ate(0), ate(1), ate(3, true)],
  },
  behind: {
    before: [52, 90, 79, 39],
    taken: [ate(1), ate(1), ate(0, true), ate(0)],
  },
};

export const RANK_PROBLEMS: readonly RankProblem[] = [
  {
    concept: "end",
    eater: 1,
    before: [28, 77, 35, 68],
    taken: [ate(0), ate(3, true), ate(4), ate(0)],
  },
  {
    concept: "win",
    before: [18, 86, 80, 76],
    taken: [ate(1), ate(0), ate(0, true), ate(4)],
  },
  {
    concept: "end",
    eater: 3,
    before: [63, 43, 48, 80],
    taken: [ate(1), ate(0), ate(0), ate(6)],
  },
  {
    concept: "delay",
    before: [42, 31, 97, 90],
    taken: [ate(4), ate(4), ate(0), ate(2)],
  },
  {
    concept: "pass",
    eater: 2,
    before: [46, 99, 44, 71],
    taken: [ate(5), ate(4), ate(4), ate(0)],
  },
];

const ROUND_POINTS = 26;
const pointsOf = ({ hearts, queen }: Taken) => hearts + (queen ? 13 : 0);

/** 지난 점수에 이 판에서 먹은 점수를 더한 지금 점수 */
export const totalsOf = ({ before, taken }: RankBoard): number[] =>
  before.map((b, seat) => b + pointsOf(taken[seat] as Taken));

/** 아직 아무도 먹지 않은 점수 */
export const restOf = ({ taken }: RankBoard): number =>
  taken.reduce((left, t) => left - pointsOf(t), ROUND_POINTS);

export interface RankResult {
  /** 판이 끝난 뒤 자리마다 점수 */
  after: number[];
  ends: boolean;
  /** 점수가 가장 낮은 자리. 고른 점수판에서는 늘 하나다 */
  first: number;
}

/** 남은 점수를 그 자리가 모두 먹었을 때 */
export function resultFor(problem: RankBoard, eater: number): RankResult {
  const after = totalsOf(problem).map(
    (n, seat) => n + (seat === eater ? restOf(problem) : 0),
  );
  return {
    after,
    ends: after.some((n) => n >= END_SCORE),
    first: after.indexOf(Math.min(...after)),
  };
}

/** 나에게 좋은 차례: 이기며 끝난다 2, 이어진다 1, 지며 끝난다 0 */
export const worthOf = ({ ends, first }: RankResult): number =>
  ends ? (first === ME ? 2 : 0) : 1;

/** 보기로 두는 자리: 나 말고 셋 */
export const EATERS = [1, 2, 3] as const;
type Eater = (typeof EATERS)[number];

export function bestEater(problem: RankProblem): Eater {
  const worth = EATERS.map((s) => worthOf(resultFor(problem, s)));
  return EATERS[worth.indexOf(Math.max(...worth))] as Eater;
}

/** 「어떻게 될까요?」의 보기. 나에게 좋은 차례 */
export const RANK_OUTCOMES = [
  "내가 이기며 끝남",
  "게임이 이어짐",
  "내가 지며 끝남",
] as const;
export const outcomeOf = (result: RankResult) =>
  RANK_OUTCOMES[2 - worthOf(result)] as (typeof RANK_OUTCOMES)[number];

export const boardOf = ({ before, taken }: RankBoard): ScoreBoard =>
  boardFrom(taken, (t, seat) => ({
    taken: t,
    before: before[seat] as number,
  }));

const nameOf = (seat: number) => SEAT_NAMES[seat] as string;
/** 「민준이나 지호」 */
const orOf = (a: string, b: string) =>
  `${a}${hasBatchim(a) ? "이나" : "나"} ${b}`;

/** 그 사람들이 먹었을 때의 결과 문장. 결과가 같은 두 사람은 한 문장으로 묶는다 */
function resultLine(problem: RankProblem, eaters: number[]): string {
  const [one = ME, two] = eaters;
  const { after, ends, first } = resultFor(problem, one);
  const alone = two === undefined;
  const who = alone ? nameOf(one) : orOf(nameOf(one), nameOf(two));
  const start = `${subj(who)} 먹으면 `;
  if (!ends)
    return `${start}${alone ? `${after[one]}점이 되고, ` : ""}100점 이상인 사람이 없어서 게임이 이어져요.`;
  const winner = `${after[first]}점으로 가장 낮은 ${subj(nameOf(first))} 이겨요.`;
  // 이미 끝나는 판이면 끝난다는 말을 앞에서 했다
  if (totalsOf(problem).some((n) => n >= END_SCORE))
    return `${start}${alone ? `${after[one]}점이 되고, ` : ""}${winner}`;
  return `${start}${alone ? `${after[one]}점이 되어 ` : ""}게임이 끝나고, ${winner}`;
}

export function explainRank(problem: RankProblem): string {
  const { eater } = problem;
  const best = eater ?? bestEater(problem);
  const totals = totalsOf(problem);
  const over = totals.findIndex((n) => n >= END_SCORE);
  return [
    `지금까지 더하면 ${copula(totals.map((n, s) => `${nameOf(s)}\u00a0${n}점`).join(", "))}.`,
    ...(over < 0
      ? []
      : [`${subj(nameOf(over))} 이미 100점 이상이라 이 판으로 게임이 끝나요.`]),
    resultLine(problem, [best]),
    ...(eater === undefined
      ? [
          resultLine(
            problem,
            EATERS.filter((s) => s !== best),
          ),
        ]
      : []),
  ].join(" ");
}
