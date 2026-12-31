// 시험 도우미(bench와 시험에서만 불러 쓴다): 끝내기 한 곳이 선수인지를 판으로 정한다.
//
// 선수의 뜻: `mover`가 둔 뒤 상대에게 **받는 자리 하나만 가장 좋고, 쉬기를 포함한 다른 모든 수는 2점 이상 손해**다.
// 「단수가 되는가」나 그 곳 안에서만 읽은 값으로는 모자란다. 따낸 돌이 다시 단수가 되어 이어야 하면 그 사이 상대가 다른 곳을
// 가져가, 받지 않아도 손해가 없다(2027-01-01, 그런 곳 셋을 선수라고 가르치던 것을 고쳤다).
//
// 받는 편이 흑이 되게 색을 맞춘 뒤 정답을 확인하는 읽기를 그대로 쓴다.
// - `readSente`: 판 전체를 끝까지 읽는다(`readWhole`). 작은 판만 된다
// - `settleSente`: 정한 자리와, 단수가 된 돌이 따내진 자리·그 둘레까지 넓힌 곳에서 응수마다의 값을 확정한다(`settleMoves`).
//   넓힌 곳 밖에 더 나은 응수가 있는지는 보지 못한다. `keep`이면 선수라는 답을, 이어 두는 상대가 판 어디에 두어도
//   지키는지까지 본다(`keepsWhole`). 장면이 상한을 넘거나 확정하지 못하면 「모름」이다. 통과로 치지 않는다
import {
  type Board,
  groupOf,
  neighbors,
  pointName,
  type Stone,
  tryPlace,
} from "@game/baduk-engine";

import { keepsWhole, settleMoves } from "./endgame-proof-suite";
import { readWhole } from "./endgame-whole-suite";
import { PUZZLE_SIZE } from "./study";

/** 선수라고 부르려면 받지 않는 수가 적어도 이만큼 손해여야 한다 */
export const SENTE_LOSS = 2;

export interface SenteCheck {
  verdict: "선수" | "후수" | "모름";
  /** 상대의 가장 좋은 응수. 여럿이면 모두 */
  best: string[];
  /** 가장 좋은 응수가 아닌 수 가운데 가장 나은 것이 잃는 점수. 가장 좋은 응수가 여럿이면 0 */
  loss: number;
}

const nameOf = (at: number | null) =>
  at === null ? "쉬기" : pointName(at, PUZZLE_SIZE);

/**
 * 응수마다의 값(큰 것이 받는 편에 좋다)으로 판정한다. 가장 좋은 응수가 `receives`(단수가 된 돌을 잇는 자리)가 아니라
 * 다른 큰 곳이면, 하나뿐이어도 받은 것이 아니니 후수다
 */
export function judgeSente(
  replies: readonly { at: number | null; score: number }[],
  receives: readonly number[],
): SenteCheck {
  const scores = replies.map((r) => r.score);
  const top = Math.max(...scores);
  const best = replies.filter((r) => r.score === top).map((r) => r.at);
  const next = Math.max(...scores.filter((s) => s < top));
  const loss = best.length > 1 ? 0 : top - next;
  const [only] = best;
  const received =
    only !== null && only !== undefined && receives.includes(only);
  return {
    verdict: received && loss >= SENTE_LOSS ? "선수" : "후수",
    best: best.map(nameOf),
    loss,
  };
}

/** `mover`가 `move`에 둔 뒤, 받는 편을 흑으로 본 판 */
function answerBoard(board: Board, move: number, mover: Stone): Board {
  const one = tryPlace(board, move, mover);
  if (!one.ok) throw new Error(`${nameOf(move)}에 둘 수 없다`);
  if (mover === 2) return one.board;
  return one.board.map((c) => (c === 0 ? 0 : c === 1 ? 2 : 1)) as Board;
}

export const readSente = (
  board: Board,
  move: number,
  mover: Stone,
  receives: readonly number[],
) => judgeSente(readWhole(answerBoard(board, move, mover)), receives);

/**
 * 정한 자리에, 단수인 흑 돌의 활로와 그 돌에 닿아 활로가 둘 이하인 백 돌의 활로를 더한 자리.
 * `retake`면 흑 돌이 따내진 자리에 다시 두는 수도 본다
 */
function widened(
  board: Board,
  area: readonly number[],
  retake: boolean,
): number[] {
  const out = new Set(area);
  board.forEach((c, p) => {
    if (c !== 1) return;
    const { stones, liberties } = groupOf(board, p);
    if (liberties.length !== 1) return;
    for (const q of retake ? [...stones, ...liberties] : liberties) out.add(q);
    for (const n of stones.flatMap((s) => [...neighbors(s, PUZZLE_SIZE)])) {
      if (board[n] !== 2) continue;
      const near = groupOf(board, n).liberties;
      if (near.length <= 2) for (const q of near) out.add(q);
    }
  });
  return [...out].sort((a, b) => a - b);
}

export function settleSente(
  board: Board,
  area: readonly number[],
  move: number,
  mover: Stone,
  limit: number,
  {
    receives,
    retake,
    keep,
  }: { receives: readonly number[]; retake: boolean; keep: boolean },
): SenteCheck {
  const start = answerBoard(board, move, mover);
  const wide = widened(start, area, retake);
  try {
    const { rows, guide } = settleMoves(start, wide, 1, limit);
    const told = judgeSente(
      rows.map((r) => ({ at: r.at, score: r.low })),
      receives,
    );
    if (!rows.every((r) => r.proven)) return { ...told, verdict: "모름" };
    if (!keep || told.verdict !== "선수") return told;
    // 두 편이 판 어디에 두어도, 받는 자리는 그 값을 지키고 다른 모든 수는 여전히 2점 이상 손해인지 본다
    const score = Math.max(...rows.map((r) => r.low));
    const best = rows.find((r) => r.low === score)?.at as number;
    const claim = { best, score, rest: score - SENTE_LOSS };
    const { lost } = keepsWhole(start, wide, claim, guide, limit);
    return lost.length === 0 ? told : { ...told, verdict: "모름" };
  } catch {
    return { verdict: "모름", best: [], loss: 0 };
  }
}
