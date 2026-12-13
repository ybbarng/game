/*
 * 기물 값만 세는 탐색(자리 값 없음). 전술 문제의 이득이 자리 값이 아니라 기물에서 나오는지 보고(`materialGain`, 시험·문제 고르기
 * 도구), 그 주된 수순(`materialLine`)을 해설이 말한다(`tactics.ts` 갇힌 기물·길 비우기). 판 값(`@game/chess-ai` `evaluate`)은
 * 자리 값까지 세어, 전술이 말하는 이득이 일어나지 않아도 자리 값만으로 폰 둘을 채울 수 있어 따로 둔다(docs/26 6절).
 */
import { material } from "@game/chess-ai";
import {
  applyMove,
  inCheck,
  legalMoves,
  type Move,
  type Position,
} from "@game/chess-engine";

/** 기물 값만 센 탐색이 정답 뒤 모든 받기를 읽는 수(흑·백·흑·백) */
export const MATERIAL_GAIN_PLIES = 4;

/** 메이트 값(어느 기물 차보다 크다). 이것의 절반을 넘으면 메이트로 끝나는 수순이다 */
export const MATERIAL_MATE = 1_000_000;

/** 잡기만 이어 보는 끝 탐색의 깊이 상한(잡기·체크 받기가 이만큼 이어지면 그 자리 기물 값으로 멈춘다) */
const QUIESCE_PLIES = 8;

/**
 * 잡는 수(와 승급)만 이어 기물 값만 센다. 둘 차례 편에서 본 값.
 * 체크를 받은 편은 그 자리에서 멈춰 기물 값을 받을 수 없고(stand-pat 없음) 모든 받기를 본다. 받을 수가 없으면 메이트다.
 * 근사로 남는 곳: 잡기·체크 받기가 `QUIESCE_PLIES`번 넘게 이어지면 그 자리 기물 값으로 멈춘다. 체크를 거는 조용한 수는
 * 끝 탐색에서 보지 않는다(체크로 이어지는 메이트·이득은 넉 수 안에서만 본다)
 */
function materialQuiesce(
  pos: Position,
  alpha: number,
  beta: number,
  depth: number,
  ply: number,
): number {
  const moves = legalMoves(pos);
  const checked = inCheck(pos.board, pos.turn);
  if (moves.length === 0) return checked ? -MATERIAL_MATE + ply : 0;
  const stand = material(pos.board, pos.turn);
  if (depth === 0) return stand;
  let a = alpha;
  let best = Number.NEGATIVE_INFINITY;
  if (!checked) {
    if (stand >= beta) return stand;
    a = Math.max(alpha, stand);
    best = stand;
  }
  for (const m of moves) {
    if (!checked && pos.board[m.to] === "" && !m.promotion) continue;
    const score = -materialQuiesce(
      applyMove(pos, m),
      -beta,
      -a,
      depth - 1,
      ply + 1,
    );
    if (score > best) best = score;
    if (score >= beta) return score;
    if (score > a) a = score;
  }
  return best;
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
  if (depth <= 0) return materialQuiesce(pos, alpha, beta, QUIESCE_PLIES, ply);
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

/** 그 판의 기물 값만 센 값(둘 차례 편에서 본 값, `depth`수 앞까지 모든 수와 그 뒤 잡기 끝까지) */
export const materialValue = (pos: Position, depth: number) =>
  materialSearch(
    pos,
    depth,
    Number.NEGATIVE_INFINITY,
    Number.POSITIVE_INFINITY,
    1,
  );

/**
 * 이 수로 백이 기물 값만 세어 얼마를 얻는가(폰 100): 수 뒤 `MATERIAL_GAIN_PLIES`수 앞과 잡기 끝까지 기물 값만 센 탐색의 값에서
 * 처음 판의 기물 차를 뺀다. 넉 수 안에서는 흑의 모든 받기를 읽고, 그 뒤는 잡기(체크를 받으면 모든 받기)만 이어 보는 근사다
 * (`materialQuiesce` 주석의 남는 곳)
 */
export const materialGain = (pos: Position, move: Move) =>
  -materialSearch(
    applyMove(pos, move),
    MATERIAL_GAIN_PLIES,
    Number.NEGATIVE_INFINITY,
    Number.POSITIVE_INFINITY,
    1,
  ) - material(pos.board, "w");

/** 둘 차례 편이 기물 값만 센 탐색으로 고르는 수와 그 값(값이 같으면 둘 수 있는 수 차례에서 먼저 나온 수) */
function materialBest(
  pos: Position,
  depth: number,
  ply: number,
): { move: Move; score: number } | null {
  let best: { move: Move; score: number } | null = null;
  for (const m of legalMoves(pos)) {
    const bound: number = best ? -best.score : Number.POSITIVE_INFINITY;
    const score: number = -materialSearch(
      applyMove(pos, m),
      depth - 1,
      Number.NEGATIVE_INFINITY,
      bound,
      ply + 1,
    );
    if (!best || score > best.score) best = { move: m, score };
  }
  return best;
}

/** 이 수의 값이 `value` 이상인가(좁은 창으로 판정한다. 같은 값의 다른 가장 좋은 수를 찾는 데 쓴다) */
function reaches(
  pos: Position,
  m: Move,
  depth: number,
  ply: number,
  value: number,
): boolean {
  return (
    -materialSearch(
      applyMove(pos, m),
      depth - 1,
      -value - 1,
      -value + 1,
      ply + 1,
    ) >= value
  );
}

/**
 * `materialGain`이 읽는 주된 수순의 첫 두 수: 정답 뒤 흑의 가장 좋은 받기(값이 같으면 둘 수 있는 수 차례에서 먼저 나온 수)와,
 * 그 뒤 백의 가장 좋은 수(같은 깊이의 기물 값만 센 탐색). 백의 가장 좋은 수가 여럿이면 `prefer`에 맞는 수를 먼저 고른다(갇힌
 * 기물을 잡는 수, 비운 칸을 쓰는 수처럼 해설이 말할 수). 해설의 「흑이 ○로 받으면 …」 줄이 이 수순을 말하고, 시험이 그 수순에서
 * 전술이 말하는 이득이 일어나는지 본다
 */
export function materialLine(
  pos: Position,
  move: Move,
  prefer: (reply: Move, follow: Move) => boolean = () => false,
): { reply: Move; follow: Move } | null {
  const after = applyMove(pos, move);
  const reply = materialBest(after, MATERIAL_GAIN_PLIES, 1)?.move;
  if (!reply) return null;
  const next = applyMove(after, reply);
  const best = materialBest(next, MATERIAL_GAIN_PLIES - 1, 2);
  if (!best) return null;
  const preferred = legalMoves(next).find(
    (f) =>
      prefer(reply, f) &&
      reaches(next, f, MATERIAL_GAIN_PLIES - 1, 2, best.score),
  );
  return { reply, follow: preferred ?? best.move };
}
