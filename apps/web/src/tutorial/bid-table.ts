/*
 * 「공약 어림하기」 단원의 득점 표. bench 기록 둘(`bid-cells-a.json`·`bid-cells-b.json`, 재는 법은 `bid-cells-suite.ts`)을 합쳐 칸마다
 * 평균, 넷 중 셋이 넘긴 장수, 평균(내림)에 못 미친 비율을 낸다. 두 기록이 서로 같은지와 이웃 칸이 정말 다른지는 시험이 본다.
 */

import { LENGTH_ROWS, type LengthRow } from "./bid-cells";
// 화면 시험(Playwright, Node ESM)도 이 파일을 불러 써서 JSON 불러오기 표시를 단다
import A from "./bid-cells-a.json" with { type: "json" };
import B from "./bid-cells-b.json" with { type: "json" };
import { BID_RULES, CELL_COLUMNS, ROW_LABELS } from "./bid-count-quiz";
import type { StepTable } from "./types";

type Points = readonly number[];

const pointsIn = (record: { cells: unknown }, key: string): Points => {
  const cell = (record.cells as Record<string, { points: number[] }>)[key];
  if (!cell) throw new Error(`기록에 없는 칸 ${key}`);
  return cell.points;
};

const total = (points: Points) => points.reduce((a, b) => a + b, 0);

/** 판 수, 평균, 평균의 표준 오차, 흩어짐(표준 편차) */
export function statsOf(points: Points) {
  const rounds = total(points);
  const average = points.reduce((sum, n, p) => sum + n * p, 0) / rounds;
  const spread = Math.sqrt(
    points.reduce((sum, n, p) => sum + n * (p - average) ** 2, 0) /
      (rounds - 1),
  );
  return { rounds, average, error: spread / Math.sqrt(rounds), spread };
}

/** 그 숫자를 불렀으면 이겼을 비율: 득점이 그 장수 이상인 판 */
export const winShare = (points: Points, goal: number) =>
  total(points.slice(goal)) / total(points);

/** 네 판 가운데 세 판 넘게 그 장수 이상을 가져온 가장 큰 장수 */
function safeOf(points: Points): number {
  let safe = 0;
  while (safe < 20 && winShare(points, safe + 1) >= 3 / 4) safe++;
  return safe;
}

const cellOf = (row: LengthRow, strong: number) => {
  const key = `${row}/${strong}`;
  const groups = [pointsIn(A, key), pointsIn(B, key)] as const;
  const points = groups[0].map((n, i) => n + (groups[1][i] ?? 0));
  const stats = statsOf(points);
  /** 평균에서 소수점 아래를 버린 숫자(범위의 큰 수) */
  const top = Math.floor(stats.average);
  return {
    row,
    strong,
    groups,
    points,
    ...stats,
    top,
    /** 득점이 `top`에 못 미친 비율 */
    misses: 1 - winShare(points, top),
    safe: safeOf(points),
  };
};
export type BidCell = ReturnType<typeof cellOf>;

/** 줄은 기루다 장수, 칸은 마이티·조커 장수 */
export const CELLS: readonly (readonly BidCell[])[] = LENGTH_ROWS.map((row) =>
  CELL_COLUMNS.map((_, strong) => cellOf(row, strong)),
);

export const cellAt = (row: LengthRow, strong: number): BidCell => {
  const cell = CELLS.flat().find((c) => c.row === row && c.strong === strong);
  if (!cell) throw new Error(`없는 칸 ${row}/${strong}`);
  return cell;
};

/** 칸마다 둔 판 수 */
export const CELL_ROUNDS = cellAt("5", 1).rounds;

const higher = A.higher.map((n, i) => n + (B.higher[i] ?? 0));
/**
 * 기루다 5장·센 카드 1장 칸의 같은 패를 공약 15로 둔 판(`bid-cells-suite.ts`의 `HIGHER`). 그 파일은 컴퓨터까지 불러와 화면이
 * 쓰지 않으므로 공약을 여기에도 적고, 같은지는 시험이 본다.
 */
export const HIGHER_BID = {
  goal: 15,
  rounds: total(higher),
  loses: 1 - winShare(higher, 15),
} as const;

/** 부를 만한 범위: 「넷 중 셋」 장수(13보다 작으면 13)부터 평균(내림)까지. 평균이 13에 못 미치면 없다 */
export function rangeOf({ safe, top }: BidCell): [number, number] | null {
  return top < BID_RULES.minGoal
    ? null
    : [Math.max(BID_RULES.minGoal, safe), top];
}

export const rangeText = (cell: BidCell): string => {
  const range = rangeOf(cell);
  if (!range) return "포기";
  const [from, to] = range;
  return from >= to ? `${to}` : `${from}~${to}`;
};

const table = (
  caption: string,
  text: (cell: BidCell) => string,
): StepTable => ({
  caption,
  columns: ["기루다", ...CELL_COLUMNS.map((c) => `센 카드 ${c}`)],
  rows: CELLS.map((row, i) => [ROW_LABELS[i] as string, ...row.map(text)]),
});

/** 한 표 안에서 자리가 같게 「14.0장」도 소수 첫째 자리까지 적는다 */
export const averageText = (cell: BidCell) => `${cell.average.toFixed(1)}장`;

export const averageTable = () =>
  table("여당 득점의 평균(공약 13, 가장 많은 무늬가 기루다)", averageText);
export const rangeTable = () =>
  table("부를 만한 범위(넷 중 셋이 넘긴 장수부터 평균까지)", rangeText);
