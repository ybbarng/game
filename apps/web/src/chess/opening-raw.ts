/*
 * 체스 오프닝 수순 자료를 짧게 적는 도우미(openings-*.ts가 함께 쓴다).
 * "e4"처럼 수만 쓰거나 ["e5", "설명"]처럼 수와 설명을 함께 쓴다.
 */

import type { LineNode } from "@/study/line";

/** "e4", ["e5", "설명"] 꼴 */
export type Raw = string | readonly [string, string];

/** 갈래 하나: 적는 꼴(Raw)이거나 이미 만든 마디(안에 다시 갈래가 있는 갈래) */
export type Branch = readonly Raw[] | readonly LineNode[];

export const nodes = (moves: readonly Raw[]): LineNode[] =>
  moves.map((m) =>
    typeof m === "string" ? { move: m } : { move: m[0], note: m[1] },
  );

const isNodes = (branch: Branch): branch is readonly LineNode[] =>
  branch.every((m) => typeof m === "object" && !Array.isArray(m));

/** 줄기 `main`의 `at`번째 마디(0부터)에 갈래를 붙인다. 갈래 첫 마디가 그 자리의 다른 수다 */
export function withBranches(
  main: LineNode[],
  at: number,
  ...branches: Branch[]
): LineNode[] {
  const node = main[at];
  if (!node) throw new Error(`갈래 자리 없음: ${at}`);
  main[at] = {
    ...node,
    branches: branches.map((b) =>
      isNodes(b) ? [...b] : nodes(b as readonly Raw[]),
    ),
  };
  return main;
}

export const wiki = (page: string) => `https://en.wikipedia.org/wiki/${page}`;
