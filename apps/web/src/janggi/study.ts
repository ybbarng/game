import { janggiExpertBot } from "@game/janggi-ai";
import {
  endgameDistance,
  fastestMoves,
  longestDefense,
  winningMoves,
} from "@game/janggi-ai/endgame-table";
import {
  type Action,
  applyMove,
  attacked,
  type Bikjang,
  type Board,
  createJanggiScenario,
  forcesMateAfter,
  inCheck,
  isCheckmate,
  type JanggiState,
  type Kind,
  kingsFacing,
  legalMoves,
  type Move,
  materialScore,
  PIECE_VALUE,
  palaceOf,
  step as playMove,
  pointAt,
  pointName,
  pseudoTargets,
  STANDARD_RULES,
  viewOf,
  xyOf,
} from "@game/janggi-engine";
import { adviseWith } from "@/game/bot-runner";
import { obj, ro, subj, topic, wa } from "@/lib/josa";

import { explainBarred, explainFacing } from "./bikjang";
import { threatenedPieces } from "./danger";
import { diagonalWay, pieceAt, pieceName, wayTo } from "./piece-words";
import type { JanggiPuzzle } from "./puzzles";
import { ladderMoves } from "./rook-ladder";

/** 문제 장면에서 시작하는 판. 늘 초(나, 0번 자리)가 둘 차례다. 끝내기 연습은 그 연습의 빅장 규칙으로 둔다 */
export function puzzleState(puzzle: JanggiPuzzle): JanggiState {
  return createJanggiScenario({
    pieces: puzzle.pieces,
    me: "c",
    ...(puzzle.kind === "endgame"
      ? { rules: { ...STANDARD_RULES, bikjang: puzzle.rule } }
      : {}),
  });
}

/** 한 궁이 외통인가(빅장 금지면 빅장이 되는 수는 피할 길이 아니다) */
function hanMated(board: Board, rule: Bikjang): boolean {
  return (
    inCheck(board, "h") &&
    legalMoves(board, "h", rule === "forbidden").length === 0
  );
}

/**
 * 끝내기 연습에서 이 수가 외통하는 길을 지키나: 외통이거나, 둔 뒤 한이 어떻게 받아도 외통되는 판(승패표).
 * 빅장이 되는 수(점수 규칙)는 판이 점수로 끝나 지키지 못한다
 */
export function keepsWin(board: Board, move: Move, rule: Bikjang): boolean {
  const after = applyMove(board, move);
  if (hanMated(after, rule)) return true;
  if (rule === "score" && kingsFacing(after)) return false;
  return endgameDistance(after, "h", rule) !== null;
}

/**
 * 끝내기 연습의 내 수 판정
 * - solved: 외통했다
 * - next: 외통하는 길을 지키고, 한이 받은 뒤에도 판이 이어진다
 * - lost: 둔 뒤 한이 끝까지 외통을 피할 길이 생긴다(승패표). 내 수로 두 궁 사이가 비어 빅장이 되는 수(점수 규칙,
 *   판이 그 자리에서 점수로 끝남)와 엔진이 받지 않는 수(둘 수 없는 수)도 여기에 든다
 * - ended: 외통하는 길은 지켜도, 내 수나 한의 받기(승패표에서 가장 오래 버티는 수)로 같은 판 세 번·200수가 되어
 *   판이 점수로 끝난다(표 밖 규칙, docs/60 2-4절). 같은 판 세 번과 200수째는 대개 한의 받기에서 생기므로 받기까지 내다본다
 */
export type EndgameVerdict = "solved" | "next" | "lost" | "ended";

export function endgameVerdict(
  state: JanggiState,
  move: Move,
  rule: Bikjang,
): EndgameVerdict {
  if (!keepsWin(state.board, move, rule)) return "lost";
  const mine = playMove(state, 0, { type: "move", ...move });
  if (!mine.ok) return "lost";
  if (mine.state.result?.kind === "checkmate") return "solved";
  if (mine.state.phase !== "play") return "ended";
  const reply = playMove(mine.state, 1, endgameDefense(mine.state, rule));
  if (!reply.ok || reply.state.phase !== "play") return "ended";
  return "next";
}

/** 끝내기 연습에서 초 차례 판의 외통까지 가장 빠른 초의 수(외통하지 못하면 null) */
export function endgameMovesLeft(board: Board, rule: Bikjang): number | null {
  const plies = endgameDistance(board, "c", rule);
  return plies === null ? null : Math.ceil(plies / 2);
}

/** 끝내기 연습의 한 받기: 승패표에서 외통까지 가장 먼 수(쉬기 포함) */
export function endgameDefense(state: JanggiState, rule: Bikjang): Action {
  const { move } = longestDefense(state.board, rule);
  return move ? { type: "move", ...move } : { type: "pass" };
}

/**
 * 끝내기 연습의 힌트·수 보기가 고르는 수. 표는 지나온 수를 몰라 표의 가장 빠른 수가 같은 판 세 번이 되기도 한다
 * (endgame-practice-c.test.ts 상과 졸 17번). 그래서 판정(`endgameVerdict`)이 맞다고 하는 수 가운데
 * ① 표의 가장 빠른 수 ② 외통까지 남은 수가 줄어드는 수(가까운 것부터) ③ 외통하는 길만 지키는 수 차례로 첫 수를 고른다.
 * 그런 수가 하나도 없으면(모든 수가 길을 놓치거나 판이 점수로 끝나면) null이고, 화면은 힌트를 숨기고
 * 수 보기는 처음 판에서 보인다
 */
export function endgameBest(state: JanggiState, rule: Bikjang): Move | null {
  const fine = (m: Move) => {
    const v = endgameVerdict(state, m, rule);
    return v === "solved" || v === "next";
  };
  const closer = winningMoves(state.board, rule)
    .sort((a, b) => a.left - b.left)
    .map((m) => m.move);
  const legal = legalMoves(state.board, "c", rule === "forbidden");
  return (
    fastestMoves(state.board, rule).find(fine) ??
    closer.find(fine) ??
    legal.find(fine) ??
    null
  );
}

/** "19-39" → 수 */
export function parseMove(text: string): Move {
  const [from, to] = text.split("-");
  return { from: pointAt(from ?? ""), to: pointAt(to ?? "") };
}

export const sameMove = (a: Move, b: Move) =>
  a.from === b.from && a.to === b.to;

/**
 * 내 수를 판정한다. 양수겸장은 정답 수만 맞다.
 * 외통 문제의 마지막 수는 외통이면 어느 수든 정답, 그 앞 수는 문제의 정답 수만
 */
export function judgeMove(
  puzzle: JanggiPuzzle,
  state: JanggiState,
  move: Move,
  step: number,
): "solved" | "next" | "wrong" {
  if (puzzle.kind === "endgame") {
    const verdict = endgameVerdict(state, move, puzzle.rule);
    return verdict === "solved" || verdict === "next" ? verdict : "wrong";
  }
  if (puzzle.kind === "rooks") {
    // 끝내기 「차 둘로 외통」: 방법이 고르는 수면 맞다(여럿이면 어느 것이든). 외통이 되면 푼 것이다
    if (!ladderMoves(state.board).moves.some((m) => sameMove(m, move)))
      return "wrong";
    return isCheckmate(applyMove(state.board, move), "h") ? "solved" : "next";
  }
  if (puzzle.kind !== "mate")
    return sameMove(move, parseMove(puzzle.solution)) ? "solved" : "wrong";
  const after = applyMove(state.board, move);
  if (isCheckmate(after, "h")) return "solved";
  const last = step >= puzzle.mateIn - 1;
  if (last) return "wrong";
  if (step === 0)
    return sameMove(move, parseMove(puzzle.solution)) ? "next" : "wrong";
  // 세 수 문제의 가운데 수: 남은 수 안에 외통이 되면 어느 수든 맞다.
  return forcesMateAfter(after, "c", puzzle.mateIn - step - 1)
    ? "next"
    : "wrong";
}

/** 상대(한)의 받는 수: 고수가 가장 오래 버티는 수를 고른다. 같은 문제는 늘 같은 수 */
export function defenseFor(state: JanggiState) {
  return janggiExpertBot.decide(viewOf(state, 1), { seed: 7 });
}

/** `defenseFor`와 같은 수를 웹 워커에서 센다(문제 화면이 멈추지 않게) */
export function defenseOffThread(state: JanggiState): Promise<Action> {
  return adviseWith<Action>(
    { game: "janggi", name: "advisor" },
    viewOf(state, 1),
    7,
    // 워커가 실패하면 같은 수를 화면 스레드에서 센다(문제 화면이 「받는 중」에 멈추지 않게)
    () => defenseFor(state),
  );
}

/** 이 자리를 노리는 그 편 기물들(판의 칸 글자) */
function attackers(board: Board, at: number, side: "c" | "h" = "c"): string[] {
  return board.filter(
    (cell, from) =>
      cell.startsWith(side) && pseudoTargets(board, from).includes(at),
  );
}

const names = (cells: readonly string[]) =>
  [...new Set(cells.map(pieceName))].join("·");

const nameAt = (board: Board, at: number) => pieceName(board[at] as string);

/** 막는 것의 이름(「~을」까지). 마·상은 멱이 막히고, 그 밖의 기물은 `way`가 막힌다 */
const blocked = (aimers: readonly string[], way: string) =>
  aimers.every((c) => c[1] === "N" || c[1] === "E")
    ? `멱(${subj(names(aimers))} 지나는 칸)을`
    : obj(way);

/**
 * 외통이 된 판을 말로 풀어 준다: 누가 장군을 불렀고, 궁이 갈 수 있는 곳을 누가 지키나.
 * 장면에서 엔진으로 만들어 문제 데이터와 어긋나지 않는다
 */
export function explainMate(board: Board, move: Move): string[] {
  const after = applyMove(board, move);
  const king = after.indexOf("hK");
  const lines = [`${obj(nameAt(after, move.to))} ${wayTo(board, move)}: 장군!`];
  const checkers = attackers(after, king);
  if (checkers.length > 1)
    lines.push(`${subj(names(checkers))} 함께 궁을 노려요(양수겸장).`);
  const escapes = pseudoTargets(after, king);
  const guarded = new Map<string, string[]>();
  for (const to of escapes) {
    const moved = applyMove(after, { from: king, to });
    const who = names(attackers(moved, to));
    if (!who) continue;
    guarded.set(who, [...(guarded.get(who) ?? []), pointName(to)]);
  }
  for (const [who, squares] of guarded)
    lines.push(`궁이 피할 ${topic(squares.join("·"))} ${subj(who)} 지켜요.`);
  if (escapes.length === 0)
    lines.push("궁 둘레가 막혀 궁이 움직일 곳이 없어요.");
  lines.push("막거나 잡을 수도 없어 외통이에요.");
  return lines;
}

/** 양수겸장을 말로 풀어 준다: 옮긴 기물이 노리는 상대 기물들 */
export function explainFork(board: Board, move: Move): string[] {
  const after = applyMove(board, move);
  const king = after.indexOf("hK");
  const targets = pseudoTargets(after, move.to)
    .filter((t) => after[t]?.startsWith("h"))
    .sort((a, b) => (b === king ? 1 : 0) - (a === king ? 1 : 0));
  // "차(26)와 궁(15)을"처럼 앞 낱말 받침에 맞춰 와/과, 끝 낱말에 맞춰 을/를을 붙인다.
  const list = targets
    .map((t, i) => {
      const word = pieceAt(after, t);
      return i === targets.length - 1 ? obj(word) : wa(word);
    })
    .join(" ");
  const check = targets.includes(king);
  return [
    `${obj(nameAt(after, move.to))} ${wayTo(board, move)}: ${list} 함께 노려요.`,
    check
      ? "장군이라 한은 장군부터 풀어야 해요. 그사이 함께 노린 다른 기물을 잡을 수 있어요."
      : "한이 하나를 지키거나 피하면 다른 하나를 잡아요.",
  ];
}

/**
 * 잡을까 말까를 말로 풀어 준다: 정답 잡기가 왜 이득인지, 함정 잡기는 누가 다시 잡거나 그사이 무엇을 잃는지.
 * 그사이 잃는 기물은 두기 전부터 노려지고 있었으면 그렇다고 말하고, 정답을 두면 왜 괜찮은지 덧붙인다.
 * 장면에서 엔진으로 만들어 문제 데이터와 어긋나지 않는다
 */
export function explainTrade(board: Board, move: Move, trap: Move): string[] {
  const after = applyMove(board, move);
  const take = `${ro(nameAt(after, move.to))} ${diagonalWay(board, move)}${obj(nameAt(board, move.to))} 잡아요(${valueAt(board, move.to)}점).`;
  const recapture = names(attackers(after, move.to, "h"));
  const lines = [
    recapture
      ? `${take} ${subj(recapture)} ${obj(withValue(after, move.to))} 다시 잡아도 이득이에요.`
      : `${take} 지키는 기물이 없어 공짜예요.`,
  ];
  const bait = `${pointName(trap.to)}의 ${obj(nameAt(board, trap.to))}`;
  const trapAfter = applyMove(board, trap);
  const trapper = nameAt(trapAfter, trap.to);
  const guard = names(attackers(trapAfter, trap.to, "h"));
  const hit = biggestHit(trapAfter);
  if (guard)
    lines.push(
      `${bait} ${ro(trapper)} 잡으면 ${subj(guard)} 다시 잡아 ${obj(trapper)} 잃어요.`,
    );
  else if (hit) {
    const at = hit.move.to;
    const by = nameAt(trapAfter, hit.move.from);
    const points = `(${valueAt(trapAfter, at)}점)`;
    const aimers = hanAimers(board, at);
    if (aimers.length === 0)
      lines.push(
        `${bait} ${ro(trapper)} 잡으면 한의 ${subj(by)} 내 ${obj(pieceAt(trapAfter, at))} 잡아요${points}.`,
      );
    else
      lines.push(
        `한의 ${subj(aimers.map((from) => pieceAt(board, from)).join("·"))} 처음부터 내 ${obj(pieceAt(board, at))} 노리고 있었어요. ${
          aimers.length > 1
            ? `${bait} ${ro(trapper)} 잡아도 ${subj(by)} 그사이 ${obj(nameAt(board, at))} 잡아요${points}.`
            : `${bait} ${ro(trapper)} 잡으면 그사이 ${obj(nameAt(board, at))} 잃어요${points}.`
        }`,
        ...whySafe(board, move, at, aimers),
      );
  }
  const other = biggerBait(board, move, trap);
  if (other)
    lines.push(
      `${pointName(other.to)}의 ${obj(nameAt(board, other.to))} 잡아도 그사이 내 ${obj(pieceAt(board, other.lost))} 잃어 이득이 없어요.`,
    );
  return lines;
}

const valueAt = (board: Board, at: number) =>
  PIECE_VALUE[(board[at] as string)[1] as Kind];

const withValue = (board: Board, at: number) =>
  `${nameAt(board, at)}(${valueAt(board, at)}점)`;

/** 그 자리를 다음 수에 잡을 수 있는 한의 기물 자리 */
const hanAimers = (board: Board, at: number) =>
  legalMoves(board, "h")
    .filter((m) => m.to === at)
    .map((m) => m.from);

/** 처음부터 노려지던 내 기물(`at`)이 있어도 정답이 괜찮은 까닭. 셋 가운데 하나가 아니면 비운다 */
function whySafe(
  board: Board,
  move: Move,
  at: number,
  aimers: readonly number[],
): string[] {
  const mine = nameAt(board, at);
  const taken = nameAt(board, move.to);
  if (move.from === at)
    return [`${ro(mine)} ${obj(taken)} 잡으면 ${mine}도 함께 피해요.`];
  const spot = `${pointName(move.to)}의 ${obj(taken)}`;
  if (aimers.every((from) => from === move.to))
    return [`${spot} 잡으면 ${mine}도 안전해요.`];
  return inCheck(applyMove(board, move), "h")
    ? [
        `${spot} 잡으면 장군이에요. 한이 장군을 푸느라 내 ${obj(mine)} 못 잡으니, 다음 차례에 내 ${obj(mine)} 옮기면 돼요.`,
      ]
    : [];
}

/** 정답·함정보다 큰 기물을 다시 잡히지 않고 잡을 수 있지만, 그사이 그만큼 잃는 수 */
function biggerBait(
  board: Board,
  move: Move,
  trap: Move,
): { to: number; lost: number } | null {
  const least = Math.max(valueAt(board, move.to), valueAt(board, trap.to));
  for (const { from, to } of legalMoves(board, "c")) {
    if (board[to] === "" || valueAt(board, to) <= least) continue;
    const after = applyMove(board, { from, to });
    const hit = biggestHit(after);
    if (hit && hit.move.to !== to && hit.gain >= valueAt(board, to))
      return { to, lost: hit.move.to };
  }
  return null;
}

/** 한이 바로 다음 수에 잡아 가장 많이 얻는 수와 그 값. 초가 되잡을 수 있으면 잡은 기물의 값을 뺀다 */
export function biggestHit(board: Board): { move: Move; gain: number } | null {
  const value = (at: number) =>
    PIECE_VALUE[(board[at] as string)[1] as Kind] ?? 0;
  let best: { move: Move; gain: number } | null = null;
  for (const move of legalMoves(board, "h")) {
    if (board[move.to] === "") continue;
    const back = legalMoves(applyMove(board, move), "c").some(
      (m) => m.to === move.to,
    );
    const gain = value(move.to) - (back ? value(move.from) : 0);
    if (gain > (best?.gain ?? 0)) best = { move, gain };
  }
  return best;
}

/**
 * 장군 풀기를 말로 풀어 준다: 누가 장군을 불렀고, 정답이 잡기·막기·비키기 가운데 무엇인지.
 * 장면에서 엔진으로 만들어 문제 데이터와 어긋나지 않는다
 */
export function explainEscape(board: Board, move: Move): string[] {
  const king = board.indexOf("cK");
  const checkers = attackers(board, king, "h");
  const by = names(checkers);
  const mover = nameAt(board, move.from);
  const target = board[move.to] ?? "";
  let how: string;
  const taken =
    target === ""
      ? null
      : { name: pieceName(target), value: PIECE_VALUE[target[1] as Kind] };
  const way = diagonalWay(board, move);
  // 잡은 기물이 장군을 부른 기물인가(아니면 그 기물을 잡으며 장군 길을 막은 것이다)
  const takesChecker =
    target !== "" && pseudoTargets(board, move.to).includes(king);
  if (move.from === king)
    how = taken
      ? `궁으로 ${obj(taken.name)} 잡으며 ${ro(pointName(move.to))} 비켜요(${taken.value}점)`
      : `궁을 ${ro(pointName(move.to))} 비켜요`;
  else if (taken && takesChecker)
    how = `${ro(mover)} ${way}장군 부른 ${obj(taken.name)} 잡아요(${taken.value}점)`;
  else if (taken)
    how = `${ro(mover)} ${way}${obj(taken.name)} 잡으며 장군 길을 막아요(${taken.value}점)`;
  else {
    // 장군 부른 포와 궁 사이에서 비킨 기물이면 포의 다리를 치운 것이다.
    const bridge = board.some(
      (cell, at) =>
        cell === "hC" &&
        pseudoTargets(board, at).includes(king) &&
        between(at, king, move.from),
    );
    how = bridge
      ? `${obj(mover)} ${wayTo(board, move)} 옮겨 포의 다리를 치워요`
      : `${obj(mover)} ${wayTo(board, move)} 옮겨 ${blocked(checkers, "길")} 막아요`;
  }
  return [
    `${subj(by)} 장군을 불렀어요.`,
    `${how}. 풀고 나서 무엇을 잃는지까지 견줘 골라요.`,
    ...alsoSaved(board, move).map((t) =>
      alsoSavedLine(board, move, t, "이 수로 장군을 풀면서"),
    ),
  ];
}

/**
 * 두기 전에는 공짜로 잡힐 위험이던 내 큰 기물 가운데, 이 수로 그 위험이 없어진 것(옮긴 기물도 센다).
 * `told`는 해설이 이미 지킨다고 말한 기물 자리
 */
export function alsoSaved(
  board: Board,
  move: Move,
  told: readonly number[] = [],
): { at: number; attackers: number[] }[] {
  const left = hangingPieces(applyMove(board, move)).map((t) => t.at);
  return hangingPieces(board).filter(
    (t) =>
      !told.includes(t.at) &&
      !left.includes(t.at === move.from ? move.to : t.at),
  );
}

/**
 * "한의 마(93)가 내 차(74)도 노리고 있었어요. 이 수로 내 차도 구해요."
 * 옮긴 기물이 다른 기물을 구했으면 어떻게 구했는지(멱 막기·길 막기·지키기) 말한다. `plain`은 그 밖의 경우의 말머리
 */
export function alsoSavedLine(
  board: Board,
  move: Move,
  threat: { at: number; attackers: number[] },
  plain: string,
): string {
  const mine = `내 ${nameAt(board, threat.at)}`;
  const aimed = `한의 ${subj(threat.attackers.map((at) => pieceAt(board, at)).join("·"))} 내 ${pieceAt(board, threat.at)}도 노리고 있었어요.`;
  return `${aimed} ${savedHow(board, move, threat) ?? plain} ${mine}도 구해요.`;
}

/** 옮긴 기물이 그 자리에서 다른 기물을 구한 방법. 구한 기물이 스스로 움직였거나 하나로 말할 수 없으면 null */
function savedHow(
  board: Board,
  move: Move,
  threat: { at: number; attackers: number[] },
): string | null {
  const [by] = threat.attackers;
  if (by === undefined || threat.attackers.length > 1) return null;
  if (threat.at === move.from) return null;
  const after = applyMove(board, move);
  const saver = `${pointName(move.to)}의 ${subj(nameAt(after, move.to))}`;
  if (pseudoTargets(after, by).includes(threat.at)) {
    // 한이 잡을 수 있고, 옮긴 기물이 그 자리를 되잡을 때만 지킨 것이다
    const take = { from: by, to: threat.at };
    if (!legalMoves(after, "h").some((m) => sameMove(m, take))) return null;
    const back = { from: move.to, to: threat.at };
    return legalMoves(applyMove(after, take), "c").some((m) =>
      sameMove(m, back),
    )
      ? `${saver} 지켜서`
      : null;
  }
  const lifted = [...after];
  lifted[move.to] = "";
  if (!pseudoTargets(lifted, by).includes(threat.at)) return null;
  const aimer = nameAt(board, by);
  return aimer === "마" || aimer === "상"
    ? `${saver} 그 ${aimer}의 멱을 막아`
    : `${saver} 그 ${aimer}의 길을 막아`;
}

/** 한 궁성의 대각선 위 점(모서리 넷과 가운데) */
const HAN_PALACE_DIAGONAL = new Set(["14", "16", "25", "34", "36"]);

/** 차·포·졸이 한 궁성 대각선을 따라 움직이는 수인가(가로·세로 수는 아니다) */
export function palaceDiagonalMove(board: Board, move: Move): boolean {
  const kind = board[move.from]?.[1];
  if (kind !== "R" && kind !== "C" && kind !== "P") return false;
  if (
    !HAN_PALACE_DIAGONAL.has(pointName(move.from)) ||
    !HAN_PALACE_DIAGONAL.has(pointName(move.to))
  )
    return false;
  const [fx, fy] = xyOf(move.from);
  const [tx, ty] = xyOf(move.to);
  return fx !== tx && fy !== ty;
}

/** 궁성 공격을 말로 풀어 준다: 대각선으로 간 길과, 그 수로 얻는 것. 장면에서 엔진으로 만든다 */
export function explainPalace(board: Board, move: Move): string[] {
  const after = applyMove(board, move);
  const moverKind = (board[move.from] as string)[1] as Kind;
  const mover = nameAt(board, move.from);
  const [fx] = xyOf(move.from);
  const [tx] = xyOf(move.to);
  // 모서리에서 모서리로 가면 가운데(25)를 지난다. 포는 그 기물을 넘는다.
  const jumped = Math.abs(tx - fx) === 2 ? (board[pointAt("25")] ?? "") : "";
  const path =
    moverKind === "C" && jumped !== ""
      ? `가운데 ${obj(pieceName(jumped))} 넘어`
      : "";
  const lines = [
    `${obj(mover)} ${pointName(move.from)}에서 ${ro(pointName(move.to))}: 궁성 대각선을 따라 ${path ? `${path} ` : ""}가요.`,
  ];
  const taken = board[move.to] ?? "";
  const check = attackers(after, after.indexOf("hK")).length > 0;
  if (isCheckmate(after, "h")) {
    lines.push("장군! 궁이 피할 곳도, 막거나 잡을 길도 없어 외통이에요.");
  } else if (taken !== "") {
    lines.push(
      `${obj(pieceName(taken))} 잡아요(${PIECE_VALUE[taken[1] as Kind]}점).${check ? " 장군도 함께 불러요." : ""}`,
    );
  } else {
    const next = pseudoTargets(after, move.to)
      .map((t) => after[t] ?? "")
      .filter((c) => c.startsWith("h") && c !== "hK" && isBig(c));
    const word = names(next);
    lines.push(
      word
        ? `장군! ${obj(word)} 함께 노려서, 한이 궁을 지키는 사이 잡아요.`
        : "장군! 한이 궁을 지키는 사이 다른 기물을 얻어요.",
    );
  }
  lines.push("차·포·졸은 궁성 안에서 선이 그어진 대각선으로도 다녀요.");
  return lines;
}

/**
 * 공짜로 잡힐 내(초) 큰 기물(차·포·마): 한이 잡을 수 있는데 다시 잡을 기물이 없거나,
 * 노리는 기물이 더 싸서 잡고 바꿔도 한이 이득인 것. `attackers`는 노리는 한 기물 자리
 */
export function hangingPieces(
  board: Board,
): { at: number; attackers: number[] }[] {
  // 계산은 화면의 잡힐 위험 표시와 같은 것(danger.ts)을 쓰고, 문제에서는 큰 기물만 본다.
  return threatenedPieces(board, "c").filter(
    (t) => PIECE_VALUE[(board[t.at] as string)[1] as Kind] >= 5,
  );
}

/**
 * 잡힐 기물 지키기를 말로 풀어 준다: 누가 무엇을 노리고, 정답이 비키기·지키기·막기 가운데 무엇인지.
 * 장면에서 엔진으로 만든다
 */
export function explainDefend(board: Board, move: Move): string[] {
  const threat = hangingPieces(board)[0];
  if (!threat) return [];
  const by = names(threat.attackers.map((at) => board[at] as string));
  const lines = [
    `한의 ${subj(by)} ${obj(pieceAt(board, threat.at))} 공짜로 노려요.`,
  ];
  const after = applyMove(board, move);
  const moved = `${obj(nameAt(board, move.from))} ${wayTo(board, move)}`;
  if (move.from === threat.at) {
    lines.push(`${moved} 비켜요.`);
  } else {
    const still = threat.attackers.some((from) =>
      pseudoTargets(after, from).includes(threat.at),
    );
    // 노리던 포와 기물 사이에서 비킨 기물이면 포의 다리를 치운 것이다.
    const bridge = threat.attackers.some(
      (from) => board[from] === "hC" && between(from, threat.at, move.from),
    );
    lines.push(
      still
        ? `${moved} 옮겨 지켜요. 잡으면 다시 잡아 한이 손해예요.`
        : bridge
          ? `${moved} 옮겨 포의 다리를 치워요.`
          : `${moved} 옮겨 ${blocked(
              threat.attackers.map((at) => board[at] as string),
              "노리는 길",
            )} 막아요.`,
    );
  }
  // 비킨 기물이 장군과 함께 노린 기물을 한이 어떻게 받아도 잡을 수 있을 때
  const prize = pseudoTargets(after, move.to).filter(
    (t) => after[t]?.startsWith("h") && after[t] !== "hK",
  );
  const [target] = prize;
  if (
    move.from === threat.at &&
    prize.length === 1 &&
    target !== undefined &&
    pseudoTargets(after, move.to).includes(after.indexOf("hK")) &&
    forkHolds(board, move)
  ) {
    const word = pieceAt(after, target);
    lines.push(
      `비키면서 장군을 부르고 ${word}도 함께 노려요. 한이 장군을 푸는 사이 ${obj(word)} 잡을 수 있어요.`,
    );
  }
  lines.push(
    move.from === threat.at
      ? "비킬 곳마다 또 잡히지 않는지, 다른 기물을 잃지 않는지 살펴요."
      : "지킨 뒤에 다른 기물을 잃지 않는지도 살펴요.",
  );
  return lines;
}

/** 푼 문제의 해설: 문제 종류에 맞는 풀이를 장면에서 만든다 */
export function explainSolved(
  puzzle: JanggiPuzzle,
  board: Board,
  move: Move,
): string[] {
  switch (puzzle.kind) {
    case "trade":
      return explainTrade(board, move, parseMove(puzzle.trap));
    case "fork":
      return explainFork(board, move);
    case "cannon":
      return explainCannon(board, move, puzzle.why);
    case "block":
      return explainBlock(board, move);
    case "facing":
      return explainFacing(board, move);
    case "mate":
      // 뒤진 판은 마지막 외통 앞에, 첫 수가 한의 빅장을 어떻게 막았는지부터 말한다
      return puzzle.behind
        ? [
            ...explainBarred(
              puzzleState(puzzle).board,
              parseMove(puzzle.solution),
            ).map((line) => `첫 수로 ${line}`),
            ...explainMate(board, move),
          ]
        : explainMate(board, move);
    case "rooks":
    case "endgame":
      return explainMate(board, move);
    case "pin":
      return explainPin(board, move);
    case "discover":
      return explainDiscovered(board, move);
    case "escape":
      return explainEscape(board, move);
    case "counter":
      return explainCounter(board, move);
    case "palace":
      return explainPalace(board, move);
    case "defend":
      return explainDefend(board, move);
  }
}

/** 큰 기물(차·포·마)이나 궁인가: 포 길·멱 문제에서 노리거나 지킬 만한 기물 */
export const isBig = (cell: string | undefined) => {
  const kind = cell?.[1] as Kind | undefined;
  return kind !== undefined && (kind === "K" || PIECE_VALUE[kind] >= 5);
};

/** `at`이 `a`와 `b` 사이 곧은 줄 위에 있나(끝은 빼고) */
function between(a: number, b: number, at: number): boolean {
  const [ax, ay] = xyOf(a);
  const [bx, by] = xyOf(b);
  const [x, y] = xyOf(at);
  if (ax === bx && x === ax)
    return y > Math.min(ay, by) && y < Math.max(ay, by);
  if (ay === by && y === ay)
    return x > Math.min(ax, bx) && x < Math.max(ax, bx);
  return false;
}

/**
 * 포 길 열기: 이 수로 내 포가 새로 상대 큰 기물(또는 궁)을 노리게 되나.
 * 옮긴 기물이 포가 넘을 다리가 되면 `bridge`, 비켜서 다리가 하나만 남으면 `bridge: false`.
 * 옮긴 기물이 포 자신이면 길 열기가 아니다
 */
export function cannonOpening(
  board: Board,
  move: Move,
): { cannon: number; target: number; bridge: boolean } | null {
  if (board[move.from] === "cC") return null;
  const after = applyMove(board, move);
  for (let at = 0; at < after.length; at++) {
    if (after[at] !== "cC") continue;
    const before = pseudoTargets(board, at);
    const target = pseudoTargets(after, at).find(
      (t) =>
        after[t]?.startsWith("h") && isBig(after[t]) && !before.includes(t),
    );
    if (target !== undefined)
      return { cannon: at, target, bridge: between(at, target, move.to) };
  }
  return null;
}

/**
 * 멱 막기: 이 수가 상대 마·상의 멱(지나는 칸)을 막아, 그 기물이 노리던 내 큰 기물을 지키나.
 * 막은 기물을 치우면 다시 노리는지까지 본다(정말 멱을 막아 지킨 것인지)
 */
export function legBlock(
  board: Board,
  move: Move,
): { attacker: number; saved: number[] } | null {
  const after = applyMove(board, move);
  const lifted = [...after];
  lifted[move.to] = "";
  for (let at = 0; at < after.length; at++) {
    const cell = after[at];
    if (cell !== "hN" && cell !== "hE") continue;
    const before = pseudoTargets(board, at).filter(
      (t) => t !== move.from && board[t]?.startsWith("c") && isBig(board[t]),
    );
    const now = pseudoTargets(after, at);
    const again = pseudoTargets(lifted, at);
    const saved = before.filter((t) => !now.includes(t) && again.includes(t));
    if (saved.length > 0) return { attacker: at, saved };
  }
  return null;
}

/** 포 길 열기를 말로 풀어 준다. 장면에서 엔진으로 만든다. `why`가 있으면 묶음 소개와 같은 둘째 줄 대신 보인다 */
export function explainCannon(
  board: Board,
  move: Move,
  why?: readonly string[],
): string[] {
  const open = cannonOpening(board, move);
  if (!open) return [];
  const after = applyMove(board, move);
  const mover = nameAt(after, move.to);
  const moved = `${obj(mover)} ${wayTo(board, move)}`;
  const target = obj(pieceAt(after, open.target));
  const cannon = subj(pieceAt(after, open.cannon));
  return [
    open.bridge
      ? `${moved}: ${subj(mover)} 다리가 되어 ${cannon} ${target} 노려요.`
      : `${moved} 비키면 다리가 하나만 남아 ${cannon} ${target} 노려요.`,
    ...(why ?? [
      after[open.target] === "hK"
        ? "포 장군이에요. 한은 궁부터 지켜야 해서 그사이 다른 기물을 얻어요."
        : "포는 꼭 기물 하나를 넘어야 움직여요. 다리를 놓거나 치우면 길이 열려요.",
    ]),
  ];
}

/**
 * 묶인 기물: 이 수 뒤 초가 노리는 한 큰 기물(차·포·마) 가운데, 갈 곳은 있는데 비키면 한 궁이 잡혀
 * 한 칸도 움직일 수 없는 것. `pinner`는 그 기물이 비키면 궁을 잡게 되는 초 기물
 */
export function pinnedTarget(
  board: Board,
  move: Move,
): { pinned: number; pinner: number } | null {
  const after = applyMove(board, move);
  // 장군이면 어느 기물이든 장군을 풀어야 해서, 묶여서 못 움직이는 것과 가를 수 없다.
  if (inCheck(after, "h")) return null;
  const king = after.indexOf("hK");
  const legal = legalMoves(after, "h");
  for (let at = 0; at < after.length; at++) {
    const cell = after[at] ?? "";
    if (!cell.startsWith("h") || !isBig(cell) || cell === "hK") continue;
    if (!attacked(after, at, "c")) continue;
    if (pseudoTargets(after, at).length === 0) continue;
    if (legal.some((m) => m.from === at)) continue;
    const lifted = [...after];
    lifted[at] = "";
    const pinner = lifted.findIndex(
      (c, from) =>
        c.startsWith("c") && pseudoTargets(lifted, from).includes(king),
    );
    if (pinner >= 0) return { pinned: at, pinner };
  }
  return null;
}

/** 묶인 기물 노리기를 말로 풀어 준다. 장면에서 엔진으로 만든다 */
export function explainPin(board: Board, move: Move): string[] {
  const pin = pinnedTarget(board, move);
  if (!pin) return [];
  const after = applyMove(board, move);
  const king = after.indexOf("hK");
  const pinnedKind = (after[pin.pinned] as string)[1] as Kind;
  const pinnedName = nameAt(after, pin.pinned);
  const line = xyOf(king)[0] === xyOf(pin.pinned)[0] ? "세로줄" : "가로줄";
  const lines = [
    `${obj(nameAt(after, move.to))} ${wayTo(board, move)}: 한의 ${obj(pieceAt(after, pin.pinned))} 노려요.`,
    `${topic(pieceAt(after, pin.pinned))} 초 ${wa(pieceAt(after, pin.pinner))} 한의 궁(${pointName(king)}) 사이, 같은 ${line}에 서 있어요. 비키면 궁이 잡혀서 움직일 수 없어요.`,
  ];
  // 그 판의 사실: 한이 어떻게 받아도 잡은 뒤 다시 잡히지 않는지(문제는 그런 판만 고른다), 궁성 밖이라 궁·사가 못 오는지
  if (safeAfterEveryReply(after, pin.pinned)) {
    const [px, py] = xyOf(pin.pinned);
    const at = (kinds: string[]) =>
      after.flatMap((c, i) =>
        kinds.includes(c) && i !== pin.pinned ? [pointName(i)] : [],
      );
    const advisors = at(["hA"]);
    const others = after.flatMap((c, i) =>
      c.startsWith("h") && c !== "hK" && c !== "hA" && i !== pin.pinned
        ? [pieceAt(after, i)]
        : [],
    );
    // 그 판에서 지키러 오지 못하는 한의 기물을 짚는다(궁성 밖이면 궁·사, 그 밖의 기물은 이름과 자리)
    const why = [
      palaceOf(px, py) !== "h"
        ? `${topic(pinnedName)} 궁성 밖이라 한의 ${advisors.length > 0 ? `궁과 사(${advisors.join("·")})가` : "궁이"} 지키러 오지 못해요.`
        : "",
      others.length > 0
        ? `한의 다른 기물 ${others.join("·")}도 한 수 만에 지키러 오지 못해요.`
        : "",
    ].filter((s) => s !== "");
    lines.push(
      `${why.join(" ")}${why.length > 0 ? " " : ""}그래서 한이 무엇을 두어도 다음 수에 ${obj(pinnedName)} 다시 잡히지 않고 잡아요(${PIECE_VALUE[pinnedKind]}점).`,
    );
  }
  return lines;
}

/**
 * 이 칸에 초 기물이 서면 한 기물이 잡을 수 있나(지키는 기물). 자기 편이 선 칸은 `pseudoTargets`에 나오지 않아
 * 초 기물을 놓아 보고 센다
 */
function guarded(board: Board, at: number): boolean {
  const probe = [...board];
  probe[at] = "cP";
  return attacked(probe, at, "h");
}

/** 두 궁이 마주 본 판(빅장)은 그 자리에서 점수로 끝난다. 초가 점수로 이기나 */
const choWinsBikjang = (b: Board) =>
  materialScore(b, "c") > materialScore(b, "h");

/** 한이 다음 수에 빅장을 만들어 점수로 이길 수 있나 */
function hanWinsByBikjang(board: Board): boolean {
  return legalMoves(board, "h").some((m) => {
    const next = applyMove(board, m);
    return kingsFacing(next) && !choWinsBikjang(next);
  });
}

/**
 * 한의 모든 받는 수(장군이 아니면 쉬기도) 뒤 판. 빅장이 되는 받는 수는 판이 점수로 끝나므로
 * `bikjang`으로 따로 표시한다
 */
export function hanReplies(after: Board): { board: Board; bikjang: boolean }[] {
  const next: Board[] = legalMoves(after, "h").map((m) => applyMove(after, m));
  if (!inCheck(after, "h")) next.push(after);
  return next.map((board) => ({ board, bikjang: kingsFacing(board) }));
}

/**
 * 한이 어떻게 받아도(쉬기 포함) 이 자리의 한 기물이 남고, 초가 그것을 잡아도 다시 잡히지 않나.
 * 한이 빅장으로 받아 점수로 이기거나, 잡은 뒤에도 한이 점수로 앞서 빅장으로 빠져나갈 수 있으면 아니다
 */
export function safeAfterEveryReply(after: Board, at: number): boolean {
  const piece = after[at];
  return hanReplies(after).every(({ board: b, bikjang }) =>
    bikjang
      ? choWinsBikjang(b)
      : b[at] === piece &&
        !guarded(b, at) &&
        legalMoves(b, "c").some(
          (m) => m.to === at && !hanWinsByBikjang(applyMove(b, m)),
        ),
  );
}

/** 초 점수 − 한 점수(한의 덤 포함) */
const balance = (b: Board) => materialScore(b, "c") - materialScore(b, "h");

/**
 * 한이 어떻게 받아도(쉬기 포함) 초가 처음 판(`start`)보다 얻는 기물 점수의 가장 나쁜 값.
 * 받은 뒤 초는 잡는 수 하나를 더 둘 수 있고(`allow`로 좁힌다), 잡은 기물이 다시 잡히면 그 기물 값을 뺀다.
 * 잡지 않고 그대로 두어도 된다. 한이 빅장으로 받아 점수로 이기면 −∞, 초가 이기면 +∞
 */
export function worstGain(
  start: Board,
  after: Board,
  allow: (b: Board, m: Move) => boolean = () => true,
): number {
  let worst = Infinity;
  for (const { board: b, bikjang } of hanReplies(after)) {
    if (bikjang) {
      if (!choWinsBikjang(b)) return -Infinity;
      continue;
    }
    let take = 0;
    for (const m of legalMoves(b, "c")) {
      const taken = b[m.to] ?? "";
      if (taken === "" || !allow(b, m)) continue;
      const next = applyMove(b, m);
      if (kingsFacing(next)) {
        if (choWinsBikjang(next)) take = Infinity;
        continue;
      }
      // 잡은 뒤에도 한이 점수로 앞서면, 한은 빅장을 만들어 점수로 이기며 빠져나간다.
      if (hanWinsByBikjang(next)) continue;
      const back = legalMoves(next, "h").some((r) => r.to === m.to);
      const gain =
        PIECE_VALUE[taken[1] as Kind] -
        (back ? PIECE_VALUE[(b[m.from] as string)[1] as Kind] : 0);
      if (gain > take) take = gain;
    }
    worst = Math.min(worst, balance(b) - balance(start) + take);
  }
  return worst;
}

/**
 * 양수겸장이 한의 모든 받는 수(쉬기 포함)에 성립하나: 받은 뒤에도 옮긴 기물이 한의 기물을 잡아,
 * 다시 잡혀도 처음 판보다 기물 점수를 얻는다(잡은 뒤 한이 점수로 앞서 빅장으로 빠져나가면 얻은 것이 아니다).
 * 해설은 「하나를 살리면 다른 하나를 잡는다」만 말하므로, 한이 빅장으로 받아 판이 끝나는 수도 없어야 한다
 */
export function forkHolds(board: Board, move: Move): boolean {
  const after = applyMove(board, move);
  if (kingsFacing(after)) return false;
  if (hanReplies(after).some((r) => r.bikjang)) return false;
  return worstGain(board, after, (_b, m) => m.from === move.to) > 0;
}

/**
 * 비켜 부르는 장군: 이 수로 옮긴 기물은 장군을 부르지 않고, 그 기물이 막고 있던 초 차가 한 궁을 노린다.
 * 옮긴 기물은 한 큰 기물을 잡았거나 새로 노린다. `checker`는 길이 열린 차, `gain`은 잡거나 노리는 한 기물 자리
 */
export function discoveredCheck(
  board: Board,
  move: Move,
): { checker: number; gain: number; captured: boolean } | null {
  const after = applyMove(board, move);
  const king = after.indexOf("hK");
  if (pseudoTargets(after, move.to).includes(king)) return null;
  const checker = after.findIndex(
    (c, from) =>
      c === "cR" &&
      from !== move.to &&
      pseudoTargets(after, from).includes(king) &&
      !pseudoTargets(board, from).includes(king),
  );
  if (checker < 0) return null;
  const taken = board[move.to] ?? "";
  if (taken !== "" && isBig(taken))
    return { checker, gain: move.to, captured: true };
  const gain = pseudoTargets(after, move.to).find(
    (t) => after[t]?.startsWith("h") && after[t] !== "hK" && isBig(after[t]),
  );
  return gain === undefined ? null : { checker, gain, captured: false };
}

/** 비켜 부르는 장군을 말로 풀어 준다. 장면에서 엔진으로 만든다 */
export function explainDiscovered(board: Board, move: Move): string[] {
  const found = discoveredCheck(board, move);
  if (!found) return [];
  const after = applyMove(board, move);
  const moverKind = (after[move.to] as string)[1] as Kind;
  const mover = nameAt(after, move.to);
  const gained = (found.captured ? board : after)[found.gain] as string;
  const gainKind = gained[1] as Kind;
  const gain = pieceName(gained);
  // 그 판의 사실: 한이 장군을 푸는 길(궁 비키기·사이 막기·장군 부른 차 잡기)
  const king = after.indexOf("hK");
  const ways = new Set<number>(
    legalMoves(after, "h").map((m) =>
      m.from === king ? 0 : m.to === found.checker ? 2 : 1,
    ),
  );
  // 길마다 이어 쓰는 꼴과 끝 꼴: 「궁을 옮기거나 사이를 막아」
  const WAYS = [
    ["궁을 옮기거나", "궁을 옮겨"],
    ["사이를 막거나", "사이를 막아"],
    ["장군 부른 차를 잡거나", "장군 부른 차를 잡아"],
  ] as const;
  const open = [0, 1, 2].filter((w) => ways.has(w));
  const answer = open
    .map((w, i) => WAYS[w]?.[i === open.length - 1 ? 1 : 0])
    .join(" ");
  return [
    found.captured
      ? `${ro(mover)} ${diagonalWay(board, move)}${obj(pieceAt(board, found.gain))} 잡으며 비켜요(${PIECE_VALUE[gainKind]}점).`
      : `${obj(mover)} ${wayTo(board, move)} 비켜 한의 ${obj(pieceAt(after, found.gain))} 노려요.`,
    `${subj(pieceAt(board, move.from))} 막고 있던 길이 열려 ${subj(pieceAt(after, found.checker))} 장군을 불러요.`,
    found.captured
      ? `한은 ${answer} 장군부터 풀어야 해서, ${obj(mover)} 다시 잡을 틈이 없어요.`
      : safeAfterEveryReply(after, found.gain)
        ? `한은 ${answer} 장군부터 풀어야 해서, 그사이 ${obj(gain)} 공짜로 잡아요(${PIECE_VALUE[gainKind]}점).`
        : `한은 ${answer} 장군부터 풀어야 해서, 그사이 ${obj(gain)} 잡아요. 다시 잡혀도 ${PIECE_VALUE[moverKind]}점짜리 ${obj(mover)} 주고 ${PIECE_VALUE[gainKind]}점짜리 ${obj(gain)} 얻어 이득이에요.`,
  ];
}

/**
 * 막으며 장군 되받기: 초가 장군을 받은 판에서, 이 수가 기물을 사이(마·상이면 멱)로 옮겨 장군을 막고
 * 그 수로 한의 궁에 장군을 부르나. 장군을 부르는 초 기물이 하나뿐일 때만 센다.
 * - `checker`: 처음 판에서 초 궁에 장군을 부른 한 기물 자리(하나뿐일 때만)
 * - `giver`: 이 수 뒤 한 궁에 장군을 부르는 초 기물 자리
 * - `how`: 막은 기물 자신이 장군(`self`), 막은 기물이 포의 다리가 됨(`bridge`), 막은 기물이 떠난 자리로 길이 열림(`open`)
 * 잡는 수, 궁을 옮기는 수, 포의 다리를 치워 푸는 수는 막기가 아니다
 */
export function counterCheck(
  board: Board,
  move: Move,
): {
  checker: number;
  giver: number;
  how: "self" | "bridge" | "open";
} | null {
  const king = board.indexOf("cK");
  const checkers = board.flatMap((c, at) =>
    c.startsWith("h") && pseudoTargets(board, at).includes(king) ? [at] : [],
  );
  const checker = checkers[0];
  if (checker === undefined || checkers.length !== 1) return null;
  if (move.from === king || (board[move.to] ?? "") !== "") return null;
  const after = applyMove(board, move);
  if (inCheck(after, "c")) return null;
  // 옮긴 기물을 다시 들어내면 장군이 살아난다: 그 기물이 길(멱)을 막은 것이다.
  const lifted = [...after];
  lifted[move.to] = "";
  if (!pseudoTargets(lifted, checker).includes(king)) return null;
  const hanKing = after.indexOf("hK");
  const givers = after.flatMap((c, at) =>
    c.startsWith("c") && pseudoTargets(after, at).includes(hanKing) ? [at] : [],
  );
  const giver = givers[0];
  if (giver === undefined || givers.length !== 1) return null;
  if (giver === move.to) return { checker, giver, how: "self" };
  // 옮긴 기물이 아예 없어도 장군이면 떠난 자리로 길이 열린 것, 아니면 옮긴 기물이 다리다.
  if (pseudoTargets(lifted, giver).includes(hanKing))
    return { checker, giver, how: "open" };
  if (after[giver] !== "cC") return null;
  return { checker, giver, how: "bridge" };
}

/**
 * 막으며 장군 되받기 뒤 초가 얻는 한 기물. 해설은 「한은 장군을 푸느라 지킬 수 없어요. 다음 차례에 잡아요(n점)」만
 * 말하므로, 한의 받는 수 모두가 그대로여야 한다(양수겸장 `forkHolds`와 같이 받는 수 하나하나로 본다):
 * - 한이 빅장으로 받는 수가 하나도 없다(빅장이면 그 자리에서 점수로 끝나 잡을 차례가 오지 않는다)
 * - 한이 어떻게 받아도 막은 기물이 그 자리에 남는다(막은 기물을 잡으며 장군을 풀면 그만큼 잃는다)
 * - 한이 어떻게 받아도 초가 그 칸으로 가 잡을 수 있고, 잡은 뒤 다시 잡히거나 빅장으로 빠져나가지 못하며,
 *   처음 판보다 얻는 기물 점수가 그 기물 값과 같다(한의 받는 수가 초 기물을 잡으면 같지 않다)
 * 그런 한의 차·포·마 가운데 가장 값진 것의 자리
 */
export function counterTarget(board: Board, move: Move): number | null {
  const after = applyMove(board, move);
  const replies = legalMoves(after, "h").map((m) => applyMove(after, m));
  if (replies.length === 0 || replies.some((b) => kingsFacing(b))) return null;
  const blocker = after[move.to];
  if (replies.some((b) => b[move.to] !== blocker)) return null;
  let best: number | null = null;
  after.forEach((cell, at) => {
    if (!cell.startsWith("h") || cell === "hK" || !isBig(cell)) return;
    const value = PIECE_VALUE[cell[1] as Kind];
    const taken = replies.every(
      (b) =>
        b[at] === cell &&
        legalMoves(b, "c").some((m) => {
          if (m.to !== at) return false;
          const next = applyMove(b, m);
          return (
            !kingsFacing(next) &&
            !hanWinsByBikjang(next) &&
            !legalMoves(next, "h").some((r) => r.to === at) &&
            balance(next) - balance(board) === value
          );
        }),
    );
    if (!taken) return;
    if (
      best === null ||
      value > PIECE_VALUE[(after[best] as string)[1] as Kind]
    )
      best = at;
  });
  return best;
}

/** 막으며 장군 되받기를 말로 풀어 준다. 장면에서 엔진으로 만든다 */
export function explainCounter(board: Board, move: Move): string[] {
  const found = counterCheck(board, move);
  if (!found) return [];
  const after = applyMove(board, move);
  const mover = nameAt(board, move.from);
  const checkerKind = (board[found.checker] as string)[1] as Kind;
  const checker = pieceName(board[found.checker] as string);
  const to = wayTo(board, move);
  const hanKing = `한의 궁(${pointName(after.indexOf("hK"))})에`;
  // 초와 한에 같은 이름의 기물이 있어 초 기물은 「내」, 한 기물은 「한의」를 붙인다(「한 포」는 숫자 「하나」로 읽힌다).
  // 장기는 판의 기물을 옮겨 두니 「놓다」(새 기물을 올림) 대신 「옮기다」로 쓴다.
  const block =
    checkerKind === "C"
      ? `내 ${obj(mover)} ${to} 옮기면 한의 포가 넘을 기물이 둘이 되어 장군이 풀려요.`
      : checkerKind === "N" || checkerKind === "E"
        ? `내 ${obj(mover)} ${to} 옮겨 한의 ${checker}의 멱을 막아요.`
        : `내 ${obj(mover)} ${to} 옮겨 한의 ${subj(checker)} 오는 길을 막아요.`;
  const giver = subj(pieceAt(after, found.giver));
  const check =
    found.how === "self"
      ? `막은 ${subj(mover)} 바로 ${hanKing} 장군을 불러요.`
      : found.how === "bridge"
        ? `막은 ${subj(mover)} 다리가 되어 내 ${giver} ${hanKing} 장군을 불러요.`
        : `${subj(mover)} ${pointName(move.from)}에서 비키자, 그 자리를 지나는 내 ${giver} ${hanKing} 장군을 불러요.`;
  const lines = [
    `한의 ${subj(pieceAt(board, found.checker))} 장군을 불렀어요.`,
    block,
    check,
  ];
  const target = counterTarget(board, move);
  if (target !== null) {
    const kind = (after[target] as string)[1] as Kind;
    const name = nameAt(after, target);
    lines.push(
      `한은 장군을 푸느라 ${pointName(target)}의 ${obj(name)} 지킬 수 없어요. 다음 차례에 그 ${obj(name)} 잡아요(${PIECE_VALUE[kind]}점).`,
    );
  }
  lines.push("장군을 푸는 다른 수로는 한의 궁에 장군을 부를 수 없어요.");
  return lines;
}

/** 멱 막기를 말로 풀어 준다. 장면에서 엔진으로 만든다 */
export function explainBlock(board: Board, move: Move): string[] {
  const block = legBlock(board, move);
  if (!block) return [];
  const after = applyMove(board, move);
  const attackerKind = (after[block.attacker] as string)[1] as Kind;
  const saved = obj(block.saved.map((t) => pieceAt(after, t)).join("·"));
  return [
    `${obj(nameAt(after, move.to))} ${wayTo(board, move)}: 한의 ${pieceAt(after, block.attacker)}의 멱을 막아 ${saved} 지켜요.`,
    attackerKind === "N"
      ? "마는 곧게 한 칸 간 뒤 비스듬히 가요. 곧게 가는 첫 칸(멱)이 막히면 못 가요."
      : "상은 곧게 한 칸, 비스듬히 두 칸 가요. 지나는 칸 하나라도 막히면 못 가요.",
    ...alsoSaved(board, move, block.saved).map((t) =>
      alsoSavedLine(board, move, t, "이 수로"),
    ),
  ];
}
