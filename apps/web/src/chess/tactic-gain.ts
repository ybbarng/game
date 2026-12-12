// 전술 문제의 이득이 어디서 나오는지, 해설에 쓴 사실이 판과 맞는지 엔진으로 본다(시험 tactics-suite.ts가 쓴다. 화면은 쓰지 않는다).
// 지키는 기물 없애기·과부하는 이득이 잡은 기물이 아니라 판정이 짚은 대상(지킴이 무너진 기물)에서 나와야 한다.
import {
  evaluate,
  material,
  negamax,
  newContext,
  see,
  VALUE,
} from "@game/chess-ai";
import {
  applyMove,
  type Board,
  inCheck,
  type Kind,
  legalMoves,
  type Move,
  moveToSan,
  type Position,
  type Side,
  squareName,
} from "@game/chess-engine";

import {
  asTurn,
  attacksFrom,
  bestCaptureSee,
  between,
  explainTactic,
  type Tactic,
  tacticsOf,
  trappedEscapes,
} from "./tactics";

/** 백이 이 수를 둔 뒤 세 수(흑·백·흑) 앞과 잡기 끝까지 읽은 백 쪽 값(폰 100, 기물 값 + 자리 값) */
export const scoreAfter = (pos: Position, move: Move) =>
  -negamax(applyMove(pos, move), 3, -Infinity, Infinity, newContext());

/**
 * 이 수의 값이 limit 이하인지만 판정한다(같은 깊이, 좁은 창). negamax는 fail-soft 알파베타라
 * 상대 쪽 값이 -limit 이상으로 나오면 참값도 그 이상, 곧 이 수는 limit 이하다.
 * 정확한 값을 다 읽지 않아 빠르다.
 */
export const atMost = (pos: Position, move: Move, limit: number) =>
  negamax(applyMove(pos, move), 3, -limit - 1, -limit, newContext()) >= -limit;

/** 기물 값만 센 탐색이 정답 뒤 읽는 수(흑·백·흑·백) */
export const MATERIAL_GAIN_PLIES = 4;

/** 메이트 값(기물 값만 센 탐색에서 어느 기물 차보다 크다). 이것의 절반을 넘으면 메이트로 끝나는 수순이다 */
export const MATERIAL_MATE = 1_000_000;

/** 잡는 수(와 승급)만 이어 기물 값만 센다. 둘 차례 편에서 본 값 */
function materialQuiesce(
  pos: Position,
  alpha: number,
  beta: number,
  depth: number,
): number {
  const stand = material(pos.board, pos.turn);
  if (stand >= beta || depth === 0) return stand;
  let a = Math.max(alpha, stand);
  for (const m of legalMoves(pos)) {
    if (pos.board[m.to] === "" && !m.promotion) continue;
    const score = -materialQuiesce(applyMove(pos, m), -beta, -a, depth - 1);
    if (score >= beta) return score;
    if (score > a) a = score;
  }
  return a;
}

/** 자리 값 없이 기물 값만 세는 알파베타(둘 차례 편에서 본 값). 메이트·스테일메이트는 규칙대로 */
function materialSearch(
  pos: Position,
  depth: number,
  alpha: number,
  beta: number,
  ply: number,
): number {
  const moves = legalMoves(pos);
  if (moves.length === 0)
    return inCheck(pos.board, pos.turn) ? -MATERIAL_MATE + ply : 0;
  if (depth <= 0) return materialQuiesce(pos, alpha, beta, 8);
  let best = Number.NEGATIVE_INFINITY;
  let a = alpha;
  for (const m of moves) {
    const score = -materialSearch(
      applyMove(pos, m),
      depth - 1,
      -beta,
      -a,
      ply + 1,
    );
    if (score > best) best = score;
    if (best > a) a = best;
    if (a >= beta) break;
  }
  return best;
}

/**
 * 이 수로 백이 기물 값만 세어 얼마를 얻는가(폰 100): 수 뒤 `MATERIAL_GAIN_PLIES`수 앞과 잡기 끝까지 기물 값만 센 탐색의 값에서
 * 처음 판의 기물 차를 뺀다. 흑의 모든 받기를 읽으니 흑이 가장 좋게 받은 수순의 값이다. 판 값 차(`scoreAfter`)는 자리 값까지 세어,
 * 전술이 말하는 이득(갇힌 기물을 실제로 잡음 등)이 일어나지 않아도 자리 값만으로 기준을 채울 수 있어 이것을 함께 본다
 */
export const materialGain = (pos: Position, move: Move) =>
  -materialSearch(
    applyMove(pos, move),
    MATERIAL_GAIN_PLIES,
    Number.NEGATIVE_INFINITY,
    Number.POSITIVE_INFINITY,
    1,
  ) - material(pos.board, "w");

/** 그 칸을 노리는(지키는) 한 편 기물 칸들. 그 칸에 선 기물 자신은 빼고, 지금 판의 줄 막힘대로 센다 */
function guardsOf(board: Board, at: number, side: Side): number[] {
  return board.flatMap((cell, from) =>
    from !== at && cell[0] === side && attacksFrom(board, from).includes(at)
      ? [from]
      : [],
  );
}

/**
 * 해설(`explainTactic`)이 쓴 사실을 판에서 다시 센다. 어긋난 문장을 글로 돌려준다(없으면 빈 목록).
 * - 과부하 「잡은 흑 A와 B, 두 기물을 흑 G가 혼자서 지키고 있었어요」: 처음 판에서 A·B를 지키는 흑 기물이 G 하나뿐.
 *   「G가 되잡으러 가면 B는 지키는 흑 기물 없이 백에게 노려져요」: G가 되잡은 판에서 B를 지키는 흑 기물이 없고 백이 노림
 * - 지키는 기물 없애기 「T를 지키던 흑 G를 잡아요」: 처음 판에서 G가 T를 지킴.
 *   「이제 T는 지키는 흑 기물이 없는데, 백이 노리고 있어요」: 정답 뒤 판에서 그대로
 * - 사이에 끼우기 「흑 G와 T 사이에 끼어들어, 지키던 줄을 끊어요」: 처음 판에서 G가 T를 지키고 정답 뒤에는 못 지킴.
 *   「이제 T는 지키는 흑 기물이 없는데, 백이 노리고 있어요」: 정답 뒤 판에서 그대로
 * - 중간 수 「지금 잡으면 이득인 흑 X」: 처음 판에서 X를 잡는 합법 수 가운데 잡기 손익(`see`)이 0보다 큰 수가 있음.
 *   「흑이 체크를 어떻게 풀어도 X는 그 자리에 남아 백이 잡을 수 있어요」: 흑의 모든 합법 응수 뒤 그대로
 */
export function explainFacts(
  pos: Position,
  move: Move,
  tactic: Tactic,
): string[] {
  const shape = tacticsOf(pos, move).find((s) => s.tactic === tactic);
  if (!shape) return ["판정 모양 없음"];
  const after = applyMove(pos, move);
  const out: string[] = [];
  const name = (at: number) => squareName(at);
  const alone = (board: Board, at: number, guard: number, where: string) => {
    const guards = guardsOf(board, at, "b");
    if (guards.length !== 1 || guards[0] !== guard)
      out.push(
        `${where}: ${name(at)} 지키는 흑 기물 ${guards.map(name).join("·") || "없음"} · 혼자 지킨다는 해설과 다름`,
      );
  };
  const unguarded = (board: Board, at: number, where: string) => {
    if (
      guardsOf(board, at, "b").length > 0 ||
      guardsOf(board, at, "w").length === 0
    )
      out.push(
        `${where}: ${name(at)} · 지키는 흑 기물 없이 백이 노린다는 해설과 다름`,
      );
  };
  const guard = shape.guard as number;
  const target = shape.targets[0] as number;
  switch (tactic) {
    case "overload": {
      const other = shape.targets[1] as number;
      alone(pos.board, move.to, guard, "처음 판");
      alone(pos.board, other, guard, "처음 판");
      const recapture = legalMoves(after).find(
        (r) => r.from === guard && r.to === move.to,
      );
      if (!recapture) out.push("지키는 기물이 되잡을 수 없음");
      else unguarded(applyMove(after, recapture).board, other, "되잡은 판");
      break;
    }
    case "undermining":
      if (!guardsOf(pos.board, target, "b").includes(guard))
        out.push(`처음 판: ${name(guard)} · ${name(target)} 지키지 않음`);
      unguarded(after.board, target, "정답 뒤 판");
      break;
    case "interference":
      if (!guardsOf(pos.board, target, "b").includes(guard))
        out.push(`처음 판: ${name(guard)} · ${name(target)} 지키지 않음`);
      if (guardsOf(after.board, target, "b").includes(guard))
        out.push(`정답 뒤 판: ${name(guard)} · 줄이 끊기지 않음`);
      unguarded(after.board, target, "정답 뒤 판");
      break;
    case "intermezzo": {
      const cell = pos.board[target];
      if (
        !legalMoves(pos).some((m) => m.to === target && see(pos.board, m) > 0)
      )
        out.push(`처음 판: ${name(target)} · 잡아서 이득인 수 없음`);
      for (const r of legalMoves(after)) {
        const board = applyMove(after, r).board;
        if (board[target] !== cell || guardsOf(board, target, "w").length === 0)
          out.push(
            `${moveToSan(after, r)} 뒤: ${name(target)} · 남아서 백이 잡는다는 해설과 다름`,
          );
      }
      break;
    }
    case "decoy": {
      // 「흑이 잡을 수 있는 칸으로 내줘요」·「Xx… 뒤에는 …」: 흑이 그 칸을 잡는 합법 수가 있고, 잡기 손익이 백에게 0보다 작고,
      // 해설이 든 흑의 잡는 수마다 다음 수가 있다
      if (see(pos.board, move) >= 0)
        out.push("정답 칸 잡기 손익이 백에게 손해가 아님");
      const recaptures = legalMoves(after).filter((r) => r.to === move.to);
      if (recaptures.length === 0) out.push("흑이 정답 칸을 잡을 수 없음");
      const line = explainTactic(pos, move, tactic)[1] ?? "";
      if (line.includes("노리는 수가 없어")) out.push("다음 수가 없는 해설");
      break;
    }
    case "xray": {
      // 「흑 G가 S를 지키지만, 그 뒤 같은 줄에 백 W가 있어요」·「G가 S에서 잡으면 길이 열려 W가 다시 잡아요」
      const w = shape.by;
      if (!guardsOf(after.board, move.to, "b").includes(guard))
        out.push(`정답 뒤 판: ${name(guard)} · ${name(move.to)} 지키지 않음`);
      const mid = between(w, move.to).filter((s) => after.board[s] !== "");
      if (mid.length !== 1 || mid[0] !== guard)
        out.push(
          `정답 뒤 판: ${name(w)}·${name(move.to)} 사이 · ${name(guard)} 하나가 아님`,
        );
      const r = legalMoves(after).find(
        (x) => x.from === guard && x.to === move.to,
      );
      if (!r) out.push(`${name(guard)} · ${name(move.to)} 잡는 수 없음`);
      else if (!attacksFrom(applyMove(after, r).board, w).includes(move.to))
        out.push(`${name(guard)} 잡은 뒤 ${name(w)} · 다시 잡지 못함`);
      break;
    }
    case "trapped": {
      // 「흑 T를 노려요」·「T가 갈 수 있는 칸 …은 모두 백이 잡아 흑이 손해를 봐요」
      if (!attacksFrom(after.board, move.to).includes(target))
        out.push(`정답 뒤 판: ${name(target)} 노리지 않음`);
      const escapes = trappedEscapes(pos, move, target);
      if (escapes.length === 0) out.push(`${name(target)} · 갈 칸 없음`);
      for (const to of escapes) {
        const r = legalMoves(after).find(
          (x) => x.from === target && x.to === to,
        ) as Move;
        const next = applyMove(after, r);
        const back =
          after.board[to] === "" ? 0 : VALUE[after.board[to]?.[1] as Kind];
        if (bestCaptureSee(asTurn(next, "w"), to) <= back)
          out.push(`${name(to)} 칸 · 흑이 손해 보지 않음`);
      }
      break;
    }
    case "clearance": {
      // 「흑이 어떻게 두어도 백 H가 비운 칸을 써서 기물을 얻어요」와 흑의 가장 좋은 받기 뒤 보기 한 줄
      const helper = shape.helper as number;
      if (explainTactic(pos, move, tactic).length < 3)
        out.push("흑의 가장 좋은 받기 뒤 비운 칸을 쓰는 보기 수가 없음");
      for (const r of legalMoves(after)) {
        const next = applyMove(after, r);
        const uses = legalMoves(next).filter(
          (f) =>
            f.from === helper &&
            (f.to === move.from || between(f.from, f.to).includes(move.from)),
        );
        if (uses.length === 0)
          out.push(
            `${moveToSan(after, r)} 뒤: ${name(helper)} · 비운 칸을 쓰는 수 없음`,
          );
      }
      break;
    }
    case "battery": {
      // 「백 F와 R이 한 줄로 겹쳐 흑 T를 노려요」·「F가 T를 잡고 되잡혀도 뒤에 선 R이 다시 잡아」
      const front = shape.helper as number;
      const rear = shape.by;
      const line = between(rear, front).filter((s) => after.board[s] !== "");
      if (line.length > 0) out.push("겹친 두 기물 사이에 기물이 있음");
      const take = { from: front, to: target };
      if (see(after.board, take) <= 0)
        out.push(`${name(front)} · ${name(target)} 잡아 이득 아님`);
      const alone = after.board.map((c, i) => (i === rear ? "" : c));
      if (see(alone, take) > 0)
        out.push(`${name(rear)} 없이도 ${name(target)} 잡아 이득`);
      break;
    }
    case "desperado": {
      // 「흑에게 잡힐 백 D로 흑 X를 먼저 잡아요」·「D는 S에서도 잡힐 수 있지만」
      if (bestCaptureSee(asTurn(pos, "b"), move.from) <= 0)
        out.push(`처음 판: ${name(move.from)} · 흑이 잡아 이득 아님`);
      if (!legalMoves(after).some((r) => r.to === move.to))
        out.push(`정답 뒤 판: ${name(move.to)} · 흑이 잡을 수 없음`);
      break;
    }
    default:
      break;
  }
  return out;
}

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
