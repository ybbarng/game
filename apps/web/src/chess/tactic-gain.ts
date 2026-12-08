// 전술 문제의 이득이 어디서 나오는지 엔진으로 본다(시험 tactics-suite.ts와 문제 고르기에서 쓴다. 화면은 쓰지 않는다).
// 지키는 기물 없애기·과부하는 이득이 잡은 기물이 아니라 판정이 짚은 대상(지킴이 무너진 기물)에서 나와야 한다.
import { evaluate, negamax, newContext } from "@game/chess-ai";
import {
  applyMove,
  legalMoves,
  type Move,
  moveToSan,
  type Position,
  squareName,
} from "@game/chess-engine";

import { type Tactic, tacticsOf } from "./tactics";

/** 둘 차례 편이 이 수를 둔 뒤 두 수 앞과 잡기 끝까지 읽은 그 편 값 */
const scoreOf = (pos: Position, move: Move) =>
  -negamax(applyMove(pos, move), 2, -Infinity, Infinity, newContext());

/** 둘 차례 편의 가장 좋은 수와 그 값 */
function best(pos: Position): { move: Move; score: number } | null {
  let found: { move: Move; score: number } | null = null;
  for (const move of legalMoves(pos)) {
    const score = scoreOf(pos, move);
    if (!found || score > found.score) found = { move, score };
  }
  return found;
}

/**
 * 처음 판에서 지키는 흑 기물 없이 백에게 노려진 흑 기물(킹·폰 말고): 백이 잡으면 흑이 그 칸을 되잡을 합법 수가 없다.
 * 정답 전에도 공짜로 얻을 수 있는 기물이다. 줄 뒤에서 지키는 기물(엑스레이)과 묶인 기물은 실제로 두어 보며 센다
 */
export function hangingAtStart(pos: Position): string[] {
  const squares = legalMoves(pos)
    .filter((m) => {
      const cell = pos.board[m.to] ?? "";
      if (cell[0] !== "b" || cell[1] === "P") return false;
      const after = applyMove(pos, m);
      return !legalMoves(after).some((r) => r.to === m.to);
    })
    .map((m) => squareName(m.to));
  return [...new Set(squares)];
}

/**
 * 잡는 전술(지키는 기물 없애기·과부하)의 이득이 판정 대상에서 나오는지. 어긋난 곳을 글로 돌려준다(없으면 빈 목록).
 * - 정답 칸을 되잡는 흑의 합법 수(킹 포함) 하나하나에 대해: 백의 가장 좋은 수가 대상을 잡는 수이고(같은 값이면 된다),
 *   대상을 잡은 뒤 흑이 가장 좋게 받아도 처음 판보다 폰 둘 이상 낫다(해설이 권하는 수를 실제로 두어도 이득이다).
 * - 되잡지 않는 흑 응수 가운데 흑에게 가장 좋은 수 뒤: 백의 가장 좋은 수가 무언가를 잡는다면 그것은 대상이거나
 *   흑이 방금 옮겨 내준 기물이다(되잡지 않으면 백은 잡은 기물을 그대로 가져, 더 잡지 않아도 된다).
 */
export function gainProblems(
  pos: Position,
  move: Move,
  tactic: Tactic,
): string[] {
  const shape = tacticsOf(pos, move).find((s) => s.tactic === tactic);
  if (!shape) return ["판정 모양 없음"];
  const targets =
    tactic === "overload" ? shape.targets.slice(1) : shape.targets;
  const start = evaluate(pos.board, "w");
  const after = applyMove(pos, move);
  const replies = legalMoves(after);
  const problems: string[] = [];
  for (const reply of replies.filter((r) => r.to === move.to)) {
    const next = applyMove(after, reply);
    const name = moveToSan(after, reply);
    const top = best(next);
    const takes = legalMoves(next).filter(
      (m) => targets.includes(m.to) && next.board[m.to] !== "",
    );
    const takeScore = Math.max(
      Number.NEGATIVE_INFINITY,
      ...takes.map((m) => scoreOf(next, m)),
    );
    if (!top || takeScore < top.score)
      problems.push(
        `${name} 뒤 백의 가장 좋은 수: ${top ? moveToSan(next, top.move) : "없음"} · 대상 ${targets.map(squareName).join("·")} 잡기 아님`,
      );
    if (takeScore < start + 200)
      problems.push(
        `${name} 뒤 대상을 잡아도 처음 판보다 폰 둘 이상 낫지 않음`,
      );
  }
  const others = replies.filter((r) => r.to !== move.to);
  let blackBest: { move: Move; score: number } | null = null;
  for (const reply of others) {
    const score = scoreOf(after, reply);
    if (!blackBest || score > blackBest.score)
      blackBest = { move: reply, score };
  }
  if (blackBest) {
    const next = applyMove(after, blackBest.move);
    const top = best(next);
    // 흑이 방금 옮겨 내준 기물을 잡는 것은 흑의 선택이라 센다
    if (
      top &&
      next.board[top.move.to] !== "" &&
      !targets.includes(top.move.to) &&
      top.move.to !== blackBest.move.to
    )
      problems.push(
        `되잡지 않는 응수 ${moveToSan(after, blackBest.move)} 뒤 백의 가장 좋은 수: ${moveToSan(next, top.move)} · 대상 아닌 기물 잡기`,
      );
  }
  return problems;
}
