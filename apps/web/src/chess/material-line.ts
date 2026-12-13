/*
 * 기물 값만 세는 탐색(자리 값 없음). 기물을 얻는 전술 문제 모두(포크~중간 수, 전술 더하기 둘째 묶음, 74문제)의 이득이 자리 값이
 * 아니라 기물에서 나오는지 보고(`materialGain`, 시험·문제 고르기 도구), 주된 수순을 고르는 값(`replyValue`·`followValue`)을 준다
 * (수순 고르기는 `tactic-gain.ts` `tacticLine`, 해설은 `tactics.ts`). 판 값(`@game/chess-ai` `evaluate`)은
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

/**
 * 둘 차례가 아닌 편의 폰이 다음 수에 승급할 수 있는가(그 편 기준 7번째 가로줄에 있고, 앞 칸이 비었거나 대각선 앞에 잡을 기물이
 * 있다). 그러면 둘 차례 편은 그 자리에서 멈출 수 없다
 */
export function promotionThreat(pos: Position): boolean {
  const them = pos.turn === "w" ? "b" : "w";
  const rank = them === "w" ? 1 : 6;
  const step = them === "w" ? -8 : 8;
  return pos.board.some((c, at) => {
    if (c !== `${them}P` || at >> 3 !== rank) return false;
    const ahead = at + step;
    if (pos.board[ahead] === "") return true;
    return [-1, 1].some((dx) => {
      const x = (at & 7) + dx;
      return x >= 0 && x < 8 && pos.board[ahead + dx]?.[0] === pos.turn;
    });
  });
}

/** 잡기만 이어 보는 끝 탐색의 깊이 상한(잡기·체크 받기가 이만큼 이어지면 그 자리 기물 값으로 멈춘다) */
const QUIESCE_PLIES = 8;

/**
 * 잡는 수(와 승급)만 이어 기물 값만 센다. 둘 차례 편에서 본 값.
 * 체크를 받은 편은 그 자리에서 멈춰 기물 값을 받을 수 없고(stand-pat 없음) 모든 받기를 본다. 받을 수가 없으면 메이트다.
 * 상대 폰이 다음 수에 승급할 수 있을 때(`promotionThreat`)도 체크처럼 멈출 수 없고 모든 수를 본다. 예전에는 넉 수 끝에서 백이
 * 체크를 두면 흑은 체크만 풀고 백이 그 자리에서 멈춰, 흑 폰의 승급이 깊이 밖으로 밀렸다(2026-12-13 HQ 리뷰: interference-1 후보
 * Nd6+ Kg4 Bxa6 뒤 흑 g3 폰이 승급).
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
  const threat = !checked && promotionThreat(pos);
  const forced = checked || threat;
  // 승급 위협으로 모든 수를 볼 때는 그 아래를 얕게(상대 승급과 새 퀸 되잡기까지) 본다. 끝 탐색 깊이 끝까지 모든 수를 보면
  // 위협이 남는 판에서 수가 폭발한다(2026-12-13 다시 고르기에서 판 하나가 20분 넘게 걸림)
  const childDepth = threat ? Math.min(depth - 1, 2) : depth - 1;
  let a = alpha;
  let best = Number.NEGATIVE_INFINITY;
  if (!forced) {
    if (stand >= beta) return stand;
    a = Math.max(alpha, stand);
    best = stand;
  }
  for (const m of moves) {
    if (!forced && pos.board[m.to] === "" && !m.promotion) continue;
    const score = -materialQuiesce(
      applyMove(pos, m),
      -beta,
      -a,
      childDepth,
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

/**
 * 정답 뒤 흑의 받기 하나의 값(백 쪽 절대 기물 값, `materialGain`과 같은 깊이: 받기 뒤 백·흑·백과 잡기 끝까지). 흑은 이 값이 가장
 * 작은 받기를 고른다
 */
export const replyValue = (after: Position, reply: Move) =>
  materialSearch(
    applyMove(after, reply),
    MATERIAL_GAIN_PLIES - 1,
    Number.NEGATIVE_INFINITY,
    Number.POSITIVE_INFINITY,
    2,
  );

/** 흑의 받기 뒤 백의 수 하나의 값(백 쪽 절대 기물 값, 그 뒤 흑·백과 잡기 끝까지) */
export const followValue = (next: Position, follow: Move) =>
  -materialSearch(
    applyMove(next, follow),
    MATERIAL_GAIN_PLIES - 2,
    Number.NEGATIVE_INFINITY,
    Number.POSITIVE_INFINITY,
    3,
  );
