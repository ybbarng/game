// 전술 문제의 이득이 어디서 나오는지, 해설에 쓴 사실이 판과 맞는지 엔진으로 본다(시험 tactics-suite.ts가 쓴다. 화면은 쓰지 않는다).
// 지키는 기물 없애기·과부하는 이득이 잡은 기물이 아니라 판정이 짚은 대상(지킴이 무너진 기물)에서 나와야 한다.
import { evaluate, negamax, newContext, see, VALUE } from "@game/chess-ai";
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
import { materialLine } from "./material-line";
import {
  asTurn,
  attacksFrom,
  bestCaptureSee,
  between,
  explainTactic,
  type MainLine,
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

/**
 * 정답 뒤 흑이 잡아 이득을 보는(흑의 잡기 손익이 0보다 큰) 백 기물(킹 말고) 칸들. 이런 기물이 있으면 흑이 갇힌 기물을 두고 그
 * 기물을 잡는 수순이 생겨, 해설이 말하는 「갇힌 기물을 잡는다」와 다른 수순이 주된 수순이 되기 쉽다(2026-12-12 HQ 리뷰, b7 Bxb7
 * Rxe6). 전술 더하기 둘째 묶음은 이런 판을 쓰지 않는다
 */
export function exposedAfter(pos: Position, move: Move): string[] {
  const after = applyMove(pos, move);
  return after.board.flatMap((c, at) =>
    c[0] === "w" && c[1] !== "K" && bestCaptureSee(after, at) > 0
      ? [squareName(at)]
      : [],
  );
}

/**
 * 전술이 말하는 이득이 일어나는 흑 기물 칸들(정답 뒤 판 기준): 그 전술이 노린다고 말하는 기물이다.
 * - 포크·발견 공격: 함께 노린 기물들(발견 공격은 길이 열려 노린 기물과 비킨 기물이 노리는 기물 모두)
 * - 핀·스큐어: 줄 앞 기물과 줄 뒤 기물
 * - 지키는 기물 없애기·사이에 끼우기·중간 수: 지킴을 잃은 기물, 남겨 둔 기물
 * - 과부하: 혼자 지키던 다른 기물(되잡은 뒤 지킴이 무너진 기물)
 * - 갇힌 기물: 갇힌 기물
 */
function toldSquares(pos: Position, move: Move, tactic: Tactic): number[] {
  const shape = tacticsOf(pos, move).find((s) => s.tactic === tactic);
  if (!shape) return [];
  const after = applyMove(pos, move).board;
  switch (tactic) {
    case "overload":
      return shape.targets.slice(1);
    case "pin":
    case "skewer":
      return [...shape.targets, shape.back as number];
    case "discovered":
      return [
        ...shape.targets,
        ...attacksFrom(after, move.to).filter((t) => {
          const c = after[t] ?? "";
          return c[0] === "b" && c[1] !== "K" && c[1] !== "P";
        }),
      ];
    default:
      return shape.targets;
  }
}

/**
 * 주된 수순(흑의 받기 `reply`, 백의 수 `follow`)에서 전술이 말하는 이득이 일어나는가.
 * - 길 비우기: 백의 수가 비운 칸을 쓰는 그 기물(`helper`)의 수다
 * - 그 밖: 백의 수가 전술이 노린다고 말한 흑 기물(`toldSquares`, 흑이 그 기물을 옮겼으면 옮긴 칸)을 잡는다. 지키는 기물
 *   없애기·과부하에서 흑이 되잡지 않고 다른 수를 두는 수순도 같다(해설 줄이 「흑 ○를 잡아요」로 말할 수 있게)
 */
export function lineTells(
  pos: Position,
  move: Move,
  tactic: Tactic,
): (reply: Move, follow: Move) => boolean {
  const shape = tacticsOf(pos, move).find((s) => s.tactic === tactic);
  const told = toldSquares(pos, move, tactic);
  const after = applyMove(pos, move);
  return (reply, f) => {
    if (tactic === "clearance")
      return (
        f.from === shape?.helper &&
        (f.to === move.from || between(f.from, f.to).includes(move.from))
      );
    const next = applyMove(after, reply);
    const moved = told.map((t) => (reply.from === t ? reply.to : t));
    return moved.includes(f.to) && next.board[f.to]?.[0] === "b";
  };
}

/** 주된 수순에서 일어나야 하는 이득(어긋남 글) */
const TOLD: Partial<Record<Tactic, string>> = {
  trapped: "갇힌 기물을 잡는 수",
  clearance: "비운 칸을 쓰는 그 기물의 수",
};

/**
 * 문제 자료에 적은 주된 수순(`line`)이 맞는지. 어긋난 곳을 글로 돌려준다(없으면 빈 목록).
 * - 기물 값만 센 탐색이 고른 수순(`materialLine`)과 같다
 * - 그 수순에서 전술이 말하는 이득이 일어난다(`lineTells`: 갇힌 기물을 잡음, 비운 칸을 쓰는 그 기물의 수, 포크한 기물 가운데
 *   하나를 잡음 등)
 * - 해설이 그 수순을 한 줄로 말한다
 */
export function lineProblems(
  pos: Position,
  move: Move,
  tactic: Tactic,
  line: MainLine | undefined,
): string[] {
  if (!line) return ["주된 수순이 자료에 없음"];
  const tells = lineTells(pos, move, tactic);
  const found = materialLine(pos, move, tells);
  if (!found) return ["주된 수순을 찾지 못함"];
  const after = applyMove(pos, move);
  const next = applyMove(after, found.reply);
  const want: MainLine = [
    moveToSan(after, found.reply),
    moveToSan(next, found.follow),
  ];
  const out: string[] = [];
  if (want[0] !== line[0] || want[1] !== line[1])
    out.push(`자료 수순 ${line.join(" ")} · 탐색 수순 ${want.join(" ")}`);
  if (!tells(found.reply, found.follow))
    out.push(
      `${want.join(" ")} · 백의 가장 좋은 수 가운데 없음 · ${TOLD[tactic] ?? "전술이 노린 기물을 잡는 수"}`,
    );
  const text = explainTactic(pos, move, tactic, line);
  if (!text.some((t) => t.includes(`(${line[0]})`) && t.includes(line[1])))
    out.push("해설에 주된 수순 줄 없음");
  return out;
}

/**
 * 정답 뒤 흑이 두면 백이 바로 스테일메이트(둘 수가 없는데 체크가 아님)가 되는 받기들(기보). 기물 값만 센 탐색은 스테일메이트를 0으로
 * 세어, 기물이 모자란 백에게는 흑이 그 받기를 피하는 것이 「이득」처럼 보인다(2026-12-13 독자 점검: Qe6+ 뒤 Qxe6이 스테일메이트라
 * 흑이 퀸을 버리고 피함). 이런 판은 전술이 아니라 스테일메이트 덕에 얻는 판이라 쓰지 않는다
 */
export function stalemateReplies(pos: Position, move: Move): string[] {
  const after = applyMove(pos, move);
  return legalMoves(after).flatMap((r) => {
    const next = applyMove(after, r);
    return legalMoves(next).length === 0 && !inCheck(next.board, "w")
      ? [moveToSan(after, r)]
      : [];
  });
}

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
    case "pin": {
      // 뒤에 킹이 있을 때 「앞 기물은 아예 움직일 수 없어」: 그 기물의 합법 수가 없다. 합법 수가 있으면 해설은 「그 줄을 벗어날 수
      // 없어요. 줄을 따라 옮겨도 백이 그 칸에서 잡아요」라서, 옮긴 칸마다 백 기물이 그 칸을 노린다
      const said = explainTactic(pos, move, tactic)[1] ?? "";
      const moves = legalMoves(after).filter((x) => x.from === target);
      if (said.includes("아예 움직일 수 없어") && moves.length > 0)
        out.push(
          `${name(target)} · 움직일 수 없다는 해설과 다름(${moves.map((r) => moveToSan(after, r)).join("·")})`,
        );
      if (said.includes("줄을 따라 옮겨도"))
        for (const r of moves) {
          const board = applyMove(after, r).board;
          if (guardsOf(board, r.to, "w").length === 0)
            out.push(
              `${moveToSan(after, r)} 뒤: ${name(r.to)} · 줄을 따라 옮긴 기물을 백이 잡는다는 해설과 다름`,
            );
        }
      break;
    }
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
      // 해설이 남겨 둔 기물 모두를 말하므로 하나하나 본다
      for (const t of shape.targets) {
        const cell = pos.board[t];
        if (!legalMoves(pos).some((m) => m.to === t && see(pos.board, m) > 0))
          out.push(`처음 판: ${name(t)} · 잡아서 이득인 수 없음`);
        for (const r of legalMoves(after)) {
          const board = applyMove(after, r).board;
          if (board[t] !== cell || guardsOf(board, t, "w").length === 0)
            out.push(
              `${moveToSan(after, r)} 뒤: ${name(t)} · 남아서 백이 잡는다는 해설과 다름`,
            );
        }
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
      // 「흑이 어떻게 두어도 백 H가 비운 칸을 써서 기물을 얻어요」(주된 수순 한 줄은 `lineProblems`가 본다)
      const helper = shape.helper as number;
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
