import {
  type Action,
  applyMove,
  attacked,
  type Board,
  type ChessState,
  createChessScenario,
  forcesMateAfter,
  isCheckmate,
  KIND_NAMES,
  type Kind,
  kingOf,
  legalMoves,
  type Move,
  moveToSan,
  type Position,
  sameMove,
  sanToMove,
  squareName,
  viewOf,
} from "@game/chess-engine";
import { adviseWith } from "@/game/bot-runner";
import { obj, ro, subj, topic, wa } from "@/lib/josa";

import { chessAdvisor } from "./advisor";
import type { ChessPuzzle } from "./puzzles";
import { attacksFrom, checkersAfter, moverName } from "./tactics";

/** 문제 장면에서 시작하는 판. 늘 백(나, 0번 자리)이 둘 차례다 */
export function puzzleState(puzzle: ChessPuzzle): ChessState {
  return createChessScenario({ fen: puzzle.fen, me: "w" });
}

/** 문제의 첫 정답 수 */
export function solutionMove(puzzle: ChessPuzzle): Move {
  const move = sanToMove(puzzleState(puzzle).position, puzzle.solution);
  if (!move) throw new Error(`둘 수 없는 정답: ${puzzle.id}`);
  return move;
}

/**
 * 내 수를 판정한다. 전술·끝내기 문제는 정답 수만 맞다.
 * 메이트 문제의 첫 수는 문제의 정답 수만, 가운데 수는 남은 수 안에 메이트가 되는 수, 마지막 수는 메이트면 어느 수든 정답
 */
export function judgeMove(
  puzzle: ChessPuzzle,
  state: ChessState,
  move: Move,
  step: number,
): "solved" | "next" | "wrong" {
  if (puzzle.kind !== "mate")
    return sameMove(move, solutionMove(puzzle)) ? "solved" : "wrong";
  const after = applyMove(state.position, move);
  if (isCheckmate(after)) return "solved";
  if (step >= puzzle.mateIn - 1) return "wrong";
  if (step === 0)
    return sameMove(move, solutionMove(puzzle)) ? "next" : "wrong";
  // 세 수 문제의 가운데 수: 남은 수 안에 메이트가 되면 어느 수든 맞다.
  return forcesMateAfter(after, puzzle.mateIn - step - 1) ? "next" : "wrong";
}

/** 상대(흑)의 받는 수: 고수(화면용 `chessAdvisor`)가 가장 오래 버티는 수를 고른다. 같은 문제는 늘 같은 수 */
export function defenseFor(state: ChessState) {
  return chessAdvisor.decide(viewOf(state, 1), { seed: 7 });
}

/** `defenseFor`와 같은 수를 웹 워커에서 센다(문제 화면이 멈추지 않게) */
export function defenseOffThread(state: ChessState): Promise<Action> {
  return adviseWith<Action>(
    { game: "chess", name: "advisor" },
    viewOf(state, 1),
    7,
    // 워커가 실패하면 같은 수를 화면 스레드에서 센다(문제 화면이 「받는 중」에 멈추지 않게)
    () => defenseFor(state),
  );
}

/** 이 칸을 노리는 백 기물 종류 */
function attackers(board: Board, at: number): Kind[] {
  const kinds = new Set<Kind>();
  board.forEach((cell, from) => {
    if (!cell.startsWith("w")) return;
    // 그 기물 하나만 남긴 판에서 노리는지 본다(가린 기물 없이 그 기물이 닿나).
    const alone = board.map((c, i) =>
      i === from || c === "" || c[0] === "b" ? c : "",
    );
    if (attacked(alone, at, "w")) kinds.add(cell[1] as Kind);
  });
  return [...kinds];
}

const names = (kinds: Kind[]) => kinds.map((k) => KIND_NAMES[k]).join("·");

/**
 * 메이트가 된 판을 말로 풀어 준다: 어느 기물이 체크했고, 킹이 갈 칸을 누가 막나.
 * 장면에서 엔진으로 만들어 문제 데이터와 어긋나지 않는다
 */
export function explainMate(pos: Position, move: Move): string[] {
  const after = applyMove(pos, move);
  const board = after.board;
  const king = kingOf(board, "b");
  const lines = [
    `${obj(moverName(pos, move))} ${ro(squareName(move.to))}(${moveToSan(pos, move)}): 체크!`,
  ];
  const [kx, ky] = [king % 8, Math.floor(king / 8)];
  const blocked: string[] = [];
  const guarded = new Map<string, string[]>();
  /** 킹 바로 옆의 백 기물: 킹이 잡으면 다른 백 기물이 노려서 잡을 수 없다 */
  const covered: string[] = [];
  for (const dx of [-1, 0, 1])
    for (const dy of [-1, 0, 1]) {
      if (dx === 0 && dy === 0) continue;
      const x = kx + dx;
      const y = ky + dy;
      if (x < 0 || x > 7 || y < 0 || y > 7) continue;
      const to = y * 8 + x;
      const cell = board[to] ?? "";
      if (cell.startsWith("b")) {
        blocked.push(squareName(to));
        continue;
      }
      // 킹이 그 칸으로 간 판에서 누가 노리나
      const moved = [...board];
      moved[to] = "bK";
      moved[king] = "";
      const who = names(attackers(moved, to));
      if (!who) continue;
      if (cell.startsWith("w"))
        covered.push(
          `${topic(`${KIND_NAMES[cell[1] as Kind]}(${squareName(to)})`)} ${subj(who)} 지켜 킹이 잡을 수 없어요.`,
        );
      else guarded.set(who, [...(guarded.get(who) ?? []), squareName(to)]);
    }
  if (blocked.length > 0)
    lines.push(`킹 둘레 ${topic(blocked.join("·"))} 흑 기물이 막고 있어요.`);
  for (const [who, squares] of guarded)
    lines.push(`킹이 피할 ${topic(squares.join("·"))} ${subj(who)} 노려요.`);
  lines.push(...covered);
  lines.push(...pinnedDefenders(board, king));
  lines.push("막거나 잡을 수도 없어 체크메이트예요.");
  return lines;
}

/**
 * 메이트 판에서 체크를 막거나 체크한 기물을 잡을 수 있는 자리인데, 킹과 한 줄에 묶여 움직이지 못하는 흑 기물.
 * 메이트 판이라 그런 수는 모두 둘 수 없는 수다(킹이 잡히게 되는 수). 체크가 둘이면 막아도 소용없어 보지 않는다
 */
function pinnedDefenders(board: Board, king: number): string[] {
  const checkers = board.flatMap((c, i) =>
    c.startsWith("w") && attacksFrom(board, i).includes(king) ? [i] : [],
  );
  if (checkers.length !== 1) return [];
  const checker = checkers[0] as number;
  const [kx, ky] = [king & 7, king >> 3];
  const [cx, cy] = [checker & 7, checker >> 3];
  const dx = Math.sign(cx - kx);
  const dy = Math.sign(cy - ky);
  const line =
    (cx - kx) * dy === (cy - ky) * dx &&
    "QRB".includes((board[checker] as string)[1] as string);
  const between: number[] = [];
  if (line)
    for (let x = kx + dx, y = ky + dy; x !== cx || y !== cy; x += dx, y += dy)
      between.push(y * 8 + x);
  const out: string[] = [];
  board.forEach((cell, at) => {
    if (!cell.startsWith("b") || cell === "bK") return;
    const hits = attacksFrom(board, at);
    const block =
      cell === "bP"
        ? between.find((t) => t === at + 8 && board[t] === "")
        : between.find((t) => hits.includes(t));
    const take = hits.includes(checker);
    if (block === undefined && !take) return;
    // 킹에서 이 기물 쪽으로 가며 이 기물 너머 처음 만나는 기물이 묶는 백 기물
    const [px, py] = [at & 7, at >> 3];
    const sx = Math.sign(px - kx);
    const sy = Math.sign(py - ky);
    if ((px - kx) * sy !== (py - ky) * sx) return;
    let pinner = -1;
    for (
      let x = px + sx, y = py + sy;
      x >= 0 && x < 8 && y >= 0 && y < 8;
      x += sx, y += sy
    ) {
      const c = board[y * 8 + x] ?? "";
      if (c === "") continue;
      if (c.startsWith("w") && attacksFrom(board, y * 8 + x).includes(at))
        pinner = y * 8 + x;
      break;
    }
    if (pinner < 0) return;
    const name = (i: number) =>
      `${KIND_NAMES[(board[i] as string)[1] as Kind]}(${squareName(i)})`;
    const can = take
      ? `체크한 ${obj(name(checker))} 잡을 수 있지만`
      : `${squareName(block as number)}에서 체크를 막을 수 있지만`;
    out.push(
      `흑 ${topic(name(at))} ${can}, ${wa(name(pinner))} 킹 사이에 묶여 움직이면 킹이 잡혀요.`,
    );
  });
  return out;
}

/** 뒷줄 메이트인가: 메이트 뒤 흑 킹이 8번째 가로줄에 있고, 룩·퀸이 8번째 가로줄에서 체크하며, 킹 앞 7번째 가로줄 칸은 모두 흑 기물이 막았다 */
export function isBackRankMate(pos: Position, move: Move): boolean {
  const after = applyMove(pos, move);
  if (!isCheckmate(after)) return false;
  const king = kingOf(after.board, "b");
  const mover = after.board[move.to] ?? "";
  if (king >> 3 !== 0 || move.to >> 3 !== 0) return false;
  if (mover !== "wR" && mover !== "wQ") return false;
  const kx = king & 7;
  for (const x of [kx - 1, kx, kx + 1]) {
    if (x < 0 || x > 7) continue;
    if (!(after.board[8 + x] ?? "").startsWith("b")) return false;
  }
  return true;
}

/**
 * 두 수 메이트에서 흑의 받는 수로 자리를 옮긴 흑 기물(처음 칸·옮긴 칸). 백의 첫 수 뒤 판과 흑이 받은 뒤 판을 견준다
 */
function blackMoved(
  afterFirst: Position,
  afterReply: Position,
): { from: number; to: number } | null {
  const from = afterFirst.board.findIndex(
    (c, i) => c.startsWith("b") && afterReply.board[i] !== c,
  );
  if (from < 0) return null;
  const piece = afterFirst.board[from] as string;
  const to = afterReply.board.findIndex(
    (c, i) => c === piece && afterFirst.board[i] !== piece,
  );
  return to < 0 ? null : { from, to };
}

/**
 * 메이트 문제 해설: 주제가 있으면 그 줄을 먼저(장면에서 만든다), 그다음 메이트 판 풀이(`explainMate`).
 * - 뒷줄 메이트: 마지막 수가 정말 뒷줄 메이트일 때만
 * - 이중 체크: 정답 첫 수 뒤 흑 킹을 체크하는 백 기물이 둘일 때만(`checkersAfter`). 한 수 문제는 그 수가 메이트,
 *   두 수 문제는 첫 수가 이중 체크였다고 말한다
 * - 빗나가게 하기: 흑이 받으며 옮긴 기물이 첫 수 뒤 판에서 메이트 칸을 지켰고, 옮긴 칸에서는 지키지 못할 때만
 */
export function explainMatePuzzle(
  puzzle: ChessPuzzle,
  before: Position,
  move: Move,
): string[] {
  const lines: string[] = [];
  if (puzzle.kind === "mate" && puzzle.theme === "back-rank") {
    if (isBackRankMate(before, move))
      lines.push(
        "흑 킹이 자기 기물에 막혀 8번째 가로줄을 벗어나지 못하는 뒷줄 메이트예요.",
      );
  }
  if (puzzle.kind === "mate" && puzzle.theme === "double-check") {
    const start = puzzleState(puzzle).position;
    const first = solutionMove(puzzle);
    const board = applyMove(start, first).board;
    const checkers = checkersAfter(start, first);
    if (checkers.length >= 2) {
      const who = checkers
        .map(
          (at) =>
            `${KIND_NAMES[(board[at] as string)[1] as Kind]}(${squareName(at)})`,
        )
        .join("·");
      lines.push(
        puzzle.mateIn === 1
          ? `${subj(who)} 한꺼번에 체크하는 이중 체크예요. 한 수로 두 체크를 함께 막거나 잡을 수 없어 킹이 피해야 하는데, 갈 칸이 없어요.`
          : `첫 수 ${puzzle.solution}에 ${subj(who)} 한꺼번에 체크했어요(이중 체크). 한 수로 두 체크를 함께 막거나 잡을 수 없어 흑은 킹을 옮길 수밖에 없었어요.`,
      );
    }
  }
  if (puzzle.kind === "mate" && puzzle.theme === "deflection") {
    const afterFirst = applyMove(
      puzzleState(puzzle).position,
      solutionMove(puzzle),
    );
    const moved = blackMoved(afterFirst, before);
    if (moved) {
      const piece =
        KIND_NAMES[(afterFirst.board[moved.from] as string)[1] as Kind];
      const guarded = attacksFrom(afterFirst.board, moved.from).includes(
        move.to,
      );
      const still = attacksFrom(before.board, moved.to).includes(move.to);
      if (guarded && !still && moved.to !== move.to)
        lines.push(
          `흑 ${topic(`${piece}(${squareName(moved.from)})`)} ${obj(squareName(move.to))} 지키고 있었는데, ${ro(squareName(moved.to))} 끌려가 더는 지키지 못해요.`,
        );
    }
  }
  return [...lines, ...explainMate(before, move)];
}

/**
 * 킹과 폰 끝내기 해설: 왜 이 킹 수만 이기고 폰부터 밀면 비기나.
 * 승패표(`@game/chess-ai`의 `kpk.ts`)로 판단해 문제 데이터와 어긋나지 않는다
 */
export function explainEndgame(pos: Position, move: Move): string[] {
  const pawn = pos.board.indexOf("wP");
  const way = kingWay(pos, move);
  const lines = [
    `킹을 ${ro(squareName(move.to))}(${moveToSan(pos, move)}): 이 수만 이겨요.`,
  ];
  if (way === "facing")
    lines.push(
      "킹끼리 한 칸 띄우고 마주 섰어요(마주 보기). 흑 차례라 흑 킹이 비켜야 하고, 그 틈으로 백 킹이 나아가요.",
    );
  else if (way === "farFacing")
    lines.push(
      "킹끼리 세 칸 띄우고 마주 섰어요(먼 마주 보기). 흑 킹이 다가오면 백 킹도 마주 보며 다가가요. 그러면 한 칸 띄우고 마주 서게 되고, 흑 킹이 비켜야 해요.",
    );
  else if (way === "ahead")
    lines.push(
      "백 킹이 폰보다 앞 칸을 먼저 차지해요. 흑 킹은 폰 앞을 막지 못하고 밀려나요.",
    );
  else
    lines.push(
      "흑 킹이 막는 쪽을 피해 옆으로 돌아 나가요. 흑이 어떻게 받아도 다음 수에 폰보다 앞 가로줄로 나가 이겨요.",
    );
  const push = sanToMove(pos, squareName(pawn - 8));
  if (push) {
    const taken = canTake(applyMove(pos, push), push.to);
    lines.push(
      `폰부터 밀면(${moveToSan(pos, push)}) 흑 킹이 ${taken ? "바로 폰을 잡아" : "폰 앞을 막아"} 비겨요. 킹이 앞서고 폰은 뒤따라가요.`,
    );
  }
  return lines;
}

/** 둘 차례인 쪽이 `at`의 기물을 바로 잡을 수 있나 */
export const canTake = (pos: Position, at: number): boolean =>
  legalMoves(pos).some((m) => m.to === at);

/** `pawn`의 백 폰을 한 칸 밀면 흑이 바로 잡을 수 있나(밀 수 없으면 아니다) */
const pushTaken = (pos: Position, pawn: number): boolean => {
  const push = sanToMove(pos, squareName(pawn - 8));
  return push !== null && canTake(applyMove(pos, push), push.to);
};

/**
 * 킹과 폰 문제에서 킹이 가는 방법: 한 칸 띄운 마주 보기, 세 칸 띄운 마주 보기, 폰보다 앞 가로줄로 나서기,
 * 옆으로 돌아 나가기. 해설과 도움말이 함께 쓴다
 */
export type KingWay = "facing" | "farFacing" | "ahead" | "around";

export function kingWay(pos: Position, move: Move): KingWay {
  const { board } = applyMove(pos, move);
  const wk = kingOf(board, "w");
  const bk = kingOf(board, "b");
  const dx = Math.abs((wk % 8) - (bk % 8));
  const dy = Math.abs((wk >> 3) - (bk >> 3));
  const gap = dx === 0 ? dy : dy === 0 ? dx : 0;
  if (gap === 2) return "facing";
  if (gap === 4) return "farFacing";
  return wk >> 3 < board.indexOf("wP") >> 3 ? "ahead" : "around";
}

/** 킹과 폰 문제의 틀린 뒤 도움말. 정답이 가는 방법만 말하고 칸은 말하지 않는다 */
export const KING_WAY_HINT: Record<KingWay, string> = {
  facing:
    "폰보다 킹이 먼저예요. 흑 킹과 같은 가로줄이나 세로줄에서 한 칸을 띄우고 마주 서면 흑 킹이 비켜야 해요.",
  farFacing:
    "폰보다 킹이 먼저예요. 흑 킹과 같은 가로줄이나 세로줄에서 세 칸을 띄우고 마주 서요. 흑 킹이 다가오면 한 칸만 띄우고 마주 설 수 있어요.",
  ahead:
    "폰보다 킹이 먼저예요. 흑 킹이 폰 앞을 막지 못하게, 내 킹이 폰 바로 옆 세로줄에서 폰보다 앞 칸에 서요.",
  around:
    "폰보다 킹이 먼저예요. 흑 킹이 막는 쪽을 피해 옆으로 돌아, 다음 수에 폰보다 앞 가로줄로 나갈 수 있는 자리로 가요.",
};

/** 바깥 패스 폰 문제의 틀린 뒤 도움말 */
export const OUTSIDE_HINT =
  "바깥 패스 폰이 흑 킹을 붙잡아 두는 사이 내 킹이 반대쪽 흑 폰을 잡으러 가요. 흑 킹이 바깥 패스 폰을 바로 잡을 수 있으면, 한 칸 밀어 피할 수 있는지 먼저 봐요.";

/** 백의 바깥 패스 폰: 앞쪽 같은·옆 세로줄에 흑 폰이 없는 백 폰 가운데 흑 폰들에서 가장 먼 것 */
export function outsidePawnOf(board: Board): number | null {
  const black: number[] = [];
  const white: number[] = [];
  board.forEach((c, i) => {
    if (c === "bP") black.push(i);
    else if (c === "wP") white.push(i);
  });
  const passed = white.filter((p) =>
    black.every((b) => Math.abs((b % 8) - (p % 8)) > 1 || b >> 3 >= p >> 3),
  );
  const far = (p: number) =>
    Math.min(...black.map((b) => Math.abs((b % 8) - (p % 8))));
  return passed.sort((a, b) => far(b) - far(a))[0] ?? null;
}

/**
 * 바깥 패스 폰 해설: 흑 킹이 먼 패스 폰에 붙잡힌 사이 백 킹이 반대쪽 흑 폰으로 간다.
 * 판에서 만든다(어느 폰이 바깥 패스 폰인지, 흑 킹이 그 폰 바로 옆인지, 반대쪽 흑 폰은 어디인지).
 * 정답만 이기고 다른 수는 이기지 못한다는 것은 outside.test.ts가 끝까지 읽기로 확인한다
 */
export function explainOutside(pos: Position, move: Move): string[] {
  const outside = outsidePawnOf(pos.board);
  const bk = kingOf(pos.board, "b");
  const lines = [
    `${obj(moverName(pos, move))} ${ro(squareName(move.to))}(${moveToSan(pos, move)}): 이 수만 이겨요.`,
  ];
  if (outside === null) return lines;
  const file = `${squareName(outside)[0]}폰`;
  // 흑 폰은 세로줄 차례로(f5·h7)
  const blackPawns = pos.board
    .map((c, i) => (c === "bP" ? squareName(i) : null))
    .filter((s): s is string => s !== null)
    .sort()
    .join("·");
  const beside =
    Math.max(
      Math.abs((bk % 8) - (outside % 8)),
      Math.abs((bk >> 3) - (outside >> 3)),
    ) <= 1;
  if (move.from === outside)
    lines.push(
      `흑 킹이 ${file} 바로 옆에 왔어요. 폰을 한 칸 더 밀면 흑 킹은 폰을 잡으러 한 걸음 더 가야 해요. 그만큼 백 킹이 반대쪽 흑 폰(${blackPawns})에 먼저 닿아요.`,
    );
  else if (beside)
    lines.push(
      `${pushTaken(pos, outside) ? `${topic(file)} 한 칸 밀어도 흑 킹에게 바로 잡혀요. 그래서 ` : ""}${obj(file)} 흑 킹에게 내줘요. 흑 킹이 판 가장자리 쪽에서 ${obj(file)} 잡는 사이, 백 킹은 반대쪽 흑 폰(${blackPawns})을 잡으러 가요.`,
    );
  else
    lines.push(
      `흑 킹은 ${subj(file)} 퀸이 되지 않게 막으러 판 가장자리 쪽으로 가야 해요. 그사이 백 킹은 반대쪽 흑 폰(${blackPawns})을 잡으러 가요.`,
    );
  // 퀸이 된 뒤까지 끝까지 읽어 확인한 사실(docs/26 6절, outside-suite.ts)
  lines.push("흑이 어떻게 받아도 백이 체크메이트까지 갈 수 있어요.");
  lines.push("다른 수는 모두 비기거나 져요.");
  return lines;
}
