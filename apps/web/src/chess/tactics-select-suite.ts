// 문제 고르기 도구(bench `tactics-select.strength.ts`가 부른다. 화면·단위 시험은 쓰지 않는다): 전술 더하기 정적 전술 여섯의 판을
// 씨앗을 정한 무작위 판에서 찾고, 묶음마다 문제를 고른다(docs/26 6절 「전술 더하기 둘째 묶음」).
//
// 후보 판은 단위 시험(`tactics-more-c.test.ts`·`-d.test.ts`·`tactics-ideas.test.ts`)이 보는 조건을 모두 지난다.
// - 판: 규칙에 맞고(`setupProblems`), 두 편 모두 체크가 아니며, 기물 수는 승급 없이 처음 판에서 나올 수 있는 만큼, 비숍 둘은
//   서로 다른 색 칸, 처음부터 공짜로 노려진 흑 기물이 없다(`hangingAtStart`)
// - 정답: 그 전술 모양 수가 하나뿐이고 그 전술 판정에만 걸리며(다른 전술 판정과 열린 길 없음), 해설에 쓴 사실이 판과 맞는다
//   (`explainFacts`). 정답 뒤 흑이 잡아 이득을 보는 백 기물이 없다(`exposedAfter`)
// - 개념 짝: 정답은 제 전술의 틀린 생각에 걸리고 다른 다섯 전술의 틀린 생각과 다른 해석(승급, `OTHER_READINGS`)에는 걸리지 않는다
// - 엔진: 세 수 앞과 잡기 끝까지 읽어 정답이 처음 판보다 폰 둘 이상 낫고, 메이트가 아니며, 다른 모든 수는 정답보다 폰 둘 이상 못하다.
//   기물 값만 센 탐색(`material-line.ts`)으로도 넉 수 앞까지 흑의 모든 받기에서 기물을 폰 둘 이상 얻고 메이트로 끝나지 않으며, 그
//   흑이 어떻게 받아도 전술이 말하는 백 수(갇힌 기물을 잡음, 비운 칸을 쓰는 그 기물이 얻음 등)가 폰 둘 이상에 닿는다
//   (`tacticLine`·`lineProblems`). 다시 고르는 판은 깔끔한 판 기준(`cleanProblems`)도 지킨다
// 묶음 고르기는 수 겉모습 지름길(빼기 두 번까지) 가운데 가장 많이 맞히는 것의 기대값이 가장 작은 판들을 고른다. 사실상 같은 판
// (폰이 없으면 돌리기·뒤집기 여덟 대칭, 폰이 있으면 좌우 뒤집기로 같은 놓임이나 같은 정답 수)은 한 묶음에 함께 넣지 않고, 한 갈래
// (`branchOf`, 예: 킹이 나이트를 가둠)가 묶음 절반을 넘지 않는다.
//
// 기존 전술 여덟(포크·핀·스큐어·발견 공격과 전술 더하기 넷)도 같은 도구로 판을 다시 고른다(`candidateOf`, bench
// `tactics-reselect.strength.ts`). 이 여덟에는 아직 개념 짝(틀린 생각 술어)이 없어 그 단계만 건너뛰고(docs/26 6절 「기존 전술
// 묶음 다시 고르기」), 기존 시험(`tactics-suite.ts`)이 보는 조건을 더 본다: 잡지 않는 전술은 빈칸으로 가는 수, 전술 더하기 넷은
// 그 전술 판정에만 걸리고 열린 길이 없으며 이득이 판정 대상에서 나오고(`gainProblems`), 사이에 끼우기는 끼워 넣은 기물 자신만 체크한다.
import { evaluate, MATE } from "@game/chess-ai";
import {
  type Cell,
  inCheck,
  type Kind,
  legalMoves,
  type Move,
  moveToSan,
  type Position,
  parseFen,
  setupProblems,
  toFen,
} from "@game/chess-engine";

import { MATERIAL_MATE, materialGain } from "./material-line";
import {
  atMost,
  cleanProblems,
  cleanStartProblems,
  explainFacts,
  exposedAfter,
  gainProblems,
  hangingAtStart,
  lineProblems,
  lureGainProblems,
  promotionGuardProblems,
  scoreAfter,
  stalemateReplies,
  tacticLine,
} from "./tactic-gain";
import {
  checkersAfter,
  type MainLine,
  openedLines,
  shapesOf,
  type Tactic,
  tacticsOf,
} from "./tactics";
import {
  MOVE_SHORTCUTS,
  moveProblem,
  OTHER_READINGS,
  STATIC_TACTICS,
  type StaticTactic,
  TACTIC_MISTAKES,
  worstMoveShortcut,
} from "./tactics-ideas-suite";

/** 씨앗을 정한 난수(mulberry32) */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 처음 판에서 나올 수 있는 기물 수(승급 없이, 모양부터 짓는 판 `shaped-boards.ts`도 쓴다) */
export const START: Record<Exclude<Kind, "K">, number> = {
  Q: 1,
  R: 2,
  B: 2,
  N: 2,
  P: 8,
};
const KINDS = ["Q", "R", "R", "B", "B", "N", "N", "P", "P", "P"] as const;

/**
 * 전술마다 판에 꼭 놓는 기물(편마다, 그 밖의 기물은 무작위로 더한다). 무작위 판만으로는 끌어들이기·엑스레이·길 비우기·겹쳐
 * 노리기가 판 수십만에 하나 꼴이라 모양에 드는 기물을 먼저 놓는다
 */
export const KITS: Record<
  StaticTactic,
  { w: readonly Exclude<Kind, "K">[]; b: readonly Exclude<Kind, "K">[] }
> = {
  decoy: { w: ["N", "R"], b: ["Q", "R"] },
  xray: { w: ["R", "Q"], b: ["R", "N"] },
  trapped: { w: [], b: [] },
  clearance: { w: ["Q", "R", "N"], b: ["R", "Q"] },
  battery: { w: ["Q", "R", "B"], b: ["N", "B"] },
  desperado: { w: [], b: [] },
};

/**
 * 기존 전술 가운데 무작위 판에서 드문 다섯에 먼저 놓는 기물(다시 고르기, 판 3,000개에 모양 단계를 지나는 판이 열 안쪽이었다).
 * 지키는 줄·길을 만드는 룩·비숍·퀸과 노릴 흑 기물을 먼저 놓는다
 */
const OLD_KITS: Partial<Record<Tactic, (typeof KITS)[StaticTactic]>> = {
  discovered: { w: ["R", "B", "N"], b: ["Q", "R"] },
  undermining: { w: ["R", "B"], b: ["N", "B", "R"] },
  overload: { w: ["R", "Q"], b: ["R", "N", "B"] },
  interference: { w: ["N", "B"], b: ["R", "B", "Q"] },
  intermezzo: { w: ["B", "R", "N"], b: ["Q", "N"] },
};

/** 무작위 판 하나(백 차례). `kit`의 기물을 먼저 놓는다. 규칙에 맞지 않거나 흑이 체크면 null */
export function randomBoard(
  rand: () => number,
  kit: (typeof KITS)[StaticTactic] = { w: [], b: [] },
): Position | null {
  const board: Cell[] = Array(64).fill("");
  const free = () => {
    for (;;) {
      const at = Math.floor(rand() * 64);
      if (board[at] === "") return at;
    }
  };
  board[free()] = "wK";
  board[free()] = "bK";
  for (const side of ["w", "b"] as const) {
    const forced = kit[side];
    const count =
      forced.length + 1 + Math.floor(rand() * (forced.length > 0 ? 3 : 5));
    const used: Record<string, number> = {};
    for (let i = 0; i < count; i++) {
      const kind = (forced[i] ??
        KINDS[Math.floor(rand() * KINDS.length)]) as Exclude<Kind, "K">;
      if ((used[kind] ?? 0) >= START[kind]) continue;
      let at = free();
      if (kind === "P")
        for (let tries = 0; at < 8 || at >= 56; tries++) {
          if (tries > 20) break;
          at = free();
        }
      if (kind === "P" && (at < 8 || at >= 56)) continue;
      board[at] = `${side}${kind}` as Cell;
      used[kind] = (used[kind] ?? 0) + 1;
    }
    // 흰 편에서 멈추면 흑 기물 난수를 뽑지 않는다(씨앗마다 같은 판을 다시 내려고 차례를 그대로 둔다)
    const bishops = board.flatMap((c, i) =>
      c === `${side}B` ? [((i & 7) + (i >> 3)) % 2] : [],
    );
    if (bishops.length === 2 && bishops[0] === bishops[1]) return null;
  }
  return positionOf(board);
}

/**
 * 칸 64개를 문제 판(백 차례)으로. 편마다 기물 수가 승급 없이 처음 판에서 나올 수 있는 만큼이 아니거나, 같은 편 비숍 둘이 같은 색
 * 칸이거나, 규칙에 맞지 않거나, 어느 편이 체크면 null(무작위 판과 모양부터 짓는 판 `shaped-boards.ts`가 함께 쓴다)
 */
export function positionOf(board: readonly Cell[]): Position | null {
  for (const side of ["w", "b"] as const) {
    for (const kind of Object.keys(START) as Exclude<Kind, "K">[])
      if (board.filter((c) => c === `${side}${kind}`).length > START[kind])
        return null;
    const bishops = board.flatMap((c, i) =>
      c === `${side}B` ? [((i & 7) + (i >> 3)) % 2] : [],
    );
    if (bishops.length === 2 && bishops[0] === bishops[1]) return null;
  }
  const fen = `${toFen({ board: [...board], turn: "w", castling: "", ep: null, halfmove: 0, fullmove: 30 } as Position).split(" ")[0]} w - - 0 30`;
  const pos = parseFen(fen);
  // 문제는 어느 편도 체크가 아닌 판에서 시작한다(study.test.ts). 백이 체크면 체크를 푸는 수만 남아 전술 문제가 아니다
  if (
    setupProblems(pos).length > 0 ||
    inCheck(pos.board, "b") ||
    inCheck(pos.board, "w")
  )
    return null;
  return pos;
}

/**
 * 알려진 판 하나를 조금 바꾼 판: 킹 말고 기물 하나를 빼거나 옮기고, 하나나 둘을 더한다(폰을 자주). 모양이 드문 전술에서 깊은 읽기
 * (`tactic-deep-suite.ts`)를 지키는 판을 찾을 때 쓴다(2026-12-27). 전술이 되는지는 고르기 도구가 다시 본다
 */
export function variantBoard(
  rand: () => number,
  bases: readonly Position[],
): Position | null {
  const pick = <T>(from: readonly T[]) =>
    from[Math.floor(rand() * from.length)] as T;
  const board = [...pick(bases).board];
  const put = (cell: Cell) => {
    const at = Math.floor(rand() * 64);
    if (board[at] !== "" || (cell[1] === "P" && (at < 8 || at >= 56))) return;
    board[at] = cell;
  };
  if (rand() < 0.6) {
    const at = pick(
      board.flatMap((c, i) => (c !== "" && c[1] !== "K" ? [i] : [])),
    );
    const cell = board[at] as Cell;
    board[at] = "";
    if (rand() < 0.5) put(cell);
  }
  put(pick(["wP", "wP", "wP", "wN", "wB"] as const));
  if (rand() < 0.5) put(pick(["wP", "wP", "bP", "bP", "bN", "bB"] as const));
  return positionOf(board);
}

/** 칸 (x, y)를 옮기는 대칭 하나 */
type Symmetry = (x: number, y: number) => [number, number];

/** 판의 대칭 여덟(돌리기·뒤집기). 앞의 둘(그대로·좌우 뒤집기)은 폰이 있어도 같은 판이다(폰은 위아래로만 간다) */
const SYMMETRIES: readonly Symmetry[] = [
  (x, y) => [x, y],
  (x, y) => [7 - x, y],
  (x, y) => [x, 7 - y],
  (x, y) => [7 - x, 7 - y],
  (x, y) => [y, x],
  (x, y) => [7 - y, x],
  (x, y) => [y, 7 - x],
  (x, y) => [7 - y, 7 - x],
];

/** 이 판이 같은 판으로 치는 대칭들: 폰이 없으면 여덟, 있으면 그대로·좌우 뒤집기 둘 */
const symmetriesOf = (fen: string) =>
  /p/i.test(fen.split(" ")[0] as string) ? SYMMETRIES.slice(0, 2) : SYMMETRIES;

/** FEN 앞부분을 칸 64개로 편 것 */
const cellsOf = (fen: string) =>
  [...(fen.split(" ")[0] as string).replace(/\//g, "")].flatMap((ch) =>
    /\d/.test(ch) ? Array(Number(ch)).fill(".") : [ch],
  );

/**
 * 판 열쇠들: 이 판과 그 대칭 판의 기물 놓임(같은 판을 두 번 세지 않으려고). 폰이 없는 판은 돌리거나 위아래로 뒤집어도 같은 문제다
 * (2026-12-12 HQ 리뷰: 킹이 h1 나이트를 가두는 판과 a8 나이트를 가두는 판이 180° 돌린 같은 수였다)
 */
export function boardKeys(fen: string): string[] {
  const cells = cellsOf(fen);
  return symmetriesOf(fen).map((t) => {
    const out: string[] = Array(64).fill(".");
    cells.forEach((c, i) => {
      const [x, y] = t(i & 7, i >> 3);
      out[y * 8 + x] = c;
    });
    return `판 ${out.join("")}`;
  });
}

/**
 * 정답 수 열쇠들: 옮기는 기물·잡는지·도착 칸을 그 판의 대칭으로 옮긴 것(체크 표시와 출발 칸 구별은 뺀다). 기물 놓임이 조금 달라도
 * 같은 수로 같은 자리의 기물을 가두는 판은 사실상 같은 문제라 한 묶음에 함께 넣지 않는다
 */
export function answerKeys(fen: string, solution: string): string[] {
  const clean = solution.replace(/[+#]/g, "").replace(/=[QRBN]$/, "");
  const piece = /^[KQRBN]/.test(clean) ? clean[0] : "";
  const takes = clean.includes("x") ? "x" : "";
  const dest = clean.slice(-2);
  const x = dest.charCodeAt(0) - 97;
  const y = 8 - Number(dest[1]);
  return symmetriesOf(fen).map((t) => {
    const [nx, ny] = t(x, y);
    return `수 ${piece}${takes}${String.fromCharCode(97 + nx)}${8 - ny}`;
  });
}

export interface TacticCandidate {
  tactic: Tactic;
  fen: string;
  solution: string;
  /** 주된 수순 첫 두 수(기물 값만 센 탐색) */
  line: MainLine;
  /** 갈래(한 묶음에서 절반을 넘지 않게) */
  branch: string;
}

/**
 * 문제의 갈래: 갇힌 기물은 「옮기는 기물 → 갇힌 기물(가장자리면 표시)」, 길 비우기는 「비키는 기물 → 비운 칸을 쓰는 기물」.
 * 같은 갈래(예: 킹이 가장자리 나이트에 다가가 가둠)가 묶음 절반을 넘으면 한 꼴만 되풀이해 익히게 된다
 */
export function branchOf(tactic: Tactic, pos: Position, move: Move): string {
  const shape = shapesOf(tactic, pos, move)[0];
  const mover = pos.board[move.from]?.[1] ?? "";
  if (!shape) return mover;
  if (tactic === "clearance")
    return `${mover}→${pos.board[shape.helper as number]?.[1] ?? ""}`;
  const t = shape.targets[0] as number;
  const [x, y] = [t & 7, t >> 3];
  const edge = x === 0 || x === 7 || y === 0 || y === 7;
  return `${mover}→${pos.board[t]?.[1] ?? ""}${edge ? " 가장자리" : ""}`;
}

/** 전술 더하기 넷: 한 판에 한 전술(그 전술 판정에만 걸리고 열린 길이 없음)을 지킨다(`tactics-suite.ts` `only`) */
const MORE_TACTICS: readonly Tactic[] = [
  "undermining",
  "overload",
  "interference",
  "intermezzo",
];

/** 정의상 정답이 잡는 수인 정적 전술(시험 `tactics-suite.ts` `TAKING`과 같다). 나머지 정적 전술은 빈칸으로 가는 수다 */
const TAKING_STATIC: readonly Tactic[] = ["xray", "desperado"];

/** 정답이 잡는 수인 기존 전술(잡기 손익 조건은 모양 판정이 본다). 나머지 기존 전술은 빈칸으로 가는 수다 */
const CAPTURING_OLD: readonly Tactic[] = ["undermining", "overload"];

/**
 * 고르기 선택: `clean`이면 깔끔한 판 기준(`cleanProblems`)도 본다(다시 고르기 bench `tactics-reselect.strength.ts`). 둘째 묶음을 처음
 * 고른 bench(`tactics-select.strength.ts`)는 이 기준 없이 고른 판이라 끈 채로 둔다. `allow`는 깔끔한 판 기준 가운데 봐주는 흠
 * (깔끔한 판을 못 찾은 문제의 예외, 예: 처음부터 공짜로 잡히는 백 기물)
 */
export interface SelectOptions {
  clean?: boolean;
  allow?: (problem: string) => boolean;
}

/** 깔끔한 판 기준에 걸리는가(선택이 꺼졌으면 늘 아니다) */
const unclean = (problems: readonly string[], opts: SelectOptions) =>
  !!opts.clean && problems.some((p) => !opts.allow?.(p));

/**
 * 기존 전술 여덟의 판에서 그 전술 문제가 되는 수(정답 하나). 조건은 머리 주석. 개념 짝 단계가 없는 것 말고는 정적 전술과 같은
 * 엔진·기물 셈·주된 수순 조건을 본다
 */
function olderCandidateOf(
  tactic: Tactic,
  pos: Position,
  stage: (name: string) => void,
  opts: SelectOptions,
): TacticCandidate | null {
  const moves = legalMoves(pos);
  // 승급하는 수는 전술이 아니라 승급으로도 풀려(다른 해석) 뺀다
  const shaped = moves.filter(
    (m) =>
      !m.promotion &&
      (CAPTURING_OLD.includes(tactic) || pos.board[m.to] === "") &&
      shapesOf(tactic, pos, m).length > 0,
  );
  if (shaped.length === 0) return null;
  stage("1 모양");
  for (const move of shaped) {
    if (MORE_TACTICS.includes(tactic)) {
      const found = [...new Set(tacticsOf(pos, move).map((s) => s.tactic))];
      if (found.length !== 1 || openedLines(pos, move).length > 0) continue;
      // 사이에 끼우기 묶음은 끼워 넣은 기물 자신이 체크한다(묶음 소개, `tactics-more-b.test.ts`)
      if (tactic === "interference") {
        const checkers = checkersAfter(pos, move);
        if (checkers.length !== 1 || checkers[0] !== move.to) continue;
      }
    }
    stage("2 한 전술");
    if (OTHER_READINGS.promotion.blind(pos, move)) {
      stage("4x 승급으로 풀림");
      continue;
    }
    // 시험과 같이 중간 수는 공짜 기물 조건을 보지 않는다(지금 잡으면 이득인 기물을 두고 체크부터 하는 전술)
    if (tactic !== "intermezzo" && hangingAtStart(pos).length > 0) return null;
    if (explainFacts(pos, move, tactic).length > 0) continue;
    if (stalemateReplies(pos, move).length > 0) continue;
    // 깔끔한 판 기준 가운데 가벼운 것은 탐색 앞에서 거른다
    if (unclean(cleanStartProblems(pos, move, tactic), opts)) {
      stage("5x 깔끔하지 않은 판");
      continue;
    }
    stage("5 공짜 기물·해설");
    const best = scoreAfter(pos, move);
    if (Math.abs(best) >= MATE / 2) continue;
    if (best - evaluate(pos.board, "w") < 200) continue;
    stage("6 폰 둘 얻음");
    if (moves.some((m) => m !== move && !atMost(pos, m, best - 200))) continue;
    stage("7 하나뿐");
    if (
      CAPTURING_OLD.includes(tactic) &&
      gainProblems(pos, move, tactic).length > 0
    )
      continue;
    const gain = materialGain(pos, move);
    if (gain < 200 || gain >= MATERIAL_MATE / 2) continue;
    stage("8 기물로 얻음");
    const found = tacticLine(pos, move, tactic);
    const line = found.line;
    if (!line || lineProblems(pos, move, tactic, line, found).length > 0)
      continue;
    if (promotionGuardProblems(pos, move, line).length > 0) {
      stage("9x 승급 길이 열림");
      continue;
    }
    if (unclean(cleanProblems(pos, move, tactic, line), opts)) {
      stage("9x 깔끔하지 않은 판");
      continue;
    }
    stage("9 주된 수순");
    return {
      tactic,
      fen: toFen(pos),
      solution: moveToSan(pos, move),
      line,
      branch: branchOf(tactic, pos, move),
    };
  }
  return null;
}

/** 이 판에서 그 전술 문제가 되는 수(정답 하나). 조건은 머리 주석 */
export function candidateOf(
  tactic: Tactic,
  pos: Position,
  stats?: Record<string, number>,
  opts: SelectOptions = {},
): TacticCandidate | null {
  const stage = (name: string) => {
    if (stats)
      stats[`${tactic} ${name}`] = (stats[`${tactic} ${name}`] ?? 0) + 1;
  };
  if (inCheck(pos.board, "w") || inCheck(pos.board, "b")) return null;
  if (!(STATIC_TACTICS as readonly Tactic[]).includes(tactic))
    return olderCandidateOf(tactic, pos, stage, opts);
  const moves = legalMoves(pos);
  const shaped = moves.filter((m) => shapesOf(tactic, pos, m).length > 0);
  if (shaped.length === 0) return null;
  stage("1 모양");
  if (shaped.length !== 1) return null;
  const move = shaped[0] as Move;
  // 시험(`tactics-suite.ts`)과 같이, 정의상 잡는 수인 엑스레이·데스페라도 말고는 정답이 빈칸으로 가는 수다
  if (!TAKING_STATIC.includes(tactic) && pos.board[move.to] !== "") {
    stage("1x 잡는 수");
    return null;
  }
  const found = [...new Set(tacticsOf(pos, move).map((s) => s.tactic))];
  if (found.length !== 1 || found[0] !== tactic) return null;
  if (openedLines(pos, move).length > 0) return null;
  stage("2 한 전술");
  if (stats && (stats[`${tactic} 2 한 전술`] ?? 0) <= 12)
    stats[`${tactic} 2 보기 ${toFen(pos)} ${moveToSan(pos, move)}`] = 1;
  if (!TACTIC_MISTAKES[tactic as StaticTactic].blind(pos, move)) return null;
  stage("3 제 틀린 생각");
  for (const other of STATIC_TACTICS)
    if (other !== tactic && TACTIC_MISTAKES[other].blind(pos, move)) {
      stage(`4x ${other}에 걸림`);
      return null;
    }
  if (OTHER_READINGS.promotion.blind(pos, move)) {
    stage("4x 승급으로 풀림");
    return null;
  }
  stage("4 다른 틀린 생각");
  if (hangingAtStart(pos).length > 0) return null;
  if (unclean(cleanStartProblems(pos, move, tactic), opts)) return null;
  if (explainFacts(pos, move, tactic).length > 0) return null;
  // 갇힌 기물은 정답 뒤 흑이 다른 백 기물을 잡아 이득을 보는 판을 쓰지 않는다(갇힌 기물을 두고 그 기물을 잡는 수순이 생긴다)
  if (tactic === "trapped" && exposedAfter(pos, move).length > 0) return null;
  stage("5 공짜 기물·해설");
  const best = scoreAfter(pos, move);
  if (Math.abs(best) >= MATE / 2) return null;
  if (best - evaluate(pos.board, "w") < 200) return null;
  stage("6 폰 둘 얻음");
  for (const m of moves)
    if (m !== move && !atMost(pos, m, best - 200)) return null;
  stage("7 하나뿐");
  // 이득이 전술이 노린 기물에서 나는지(묶음 시험 `tactics-suite.ts`와 같은 조건): 엑스레이는 지키는 기물 없애기·과부하처럼
  // `gainProblems`, 끌어들이기는 끌려온 기물을 노리는 수의 대상을 잡아 나는지(`lureGainProblems`)
  if (
    (tactic === "xray" && gainProblems(pos, move, tactic).length > 0) ||
    (tactic === "decoy" && lureGainProblems(pos, move).length > 0)
  ) {
    stage("7x 이득이 노린 기물 밖");
    return null;
  }
  // 자리 값이 아니라 기물로 얻는다: 기물 값만 센 탐색에서도 흑이 어떻게 받든 폰 둘 이상이고, 메이트로 끝나지 않는다
  const gain = materialGain(pos, move);
  if (gain < 200 || gain >= MATERIAL_MATE / 2) return null;
  stage("8 기물로 얻음");
  // 흑의 모든 받기에서 전술이 말하는 이득이 폰 둘 이상에 닿고(갇힌 기물을 잡음, 비운 칸을 쓰는 그 기물이 얻음), 해설이 그 수순을 말한다
  const main = tacticLine(pos, move, tactic);
  const line = main.line;
  if (!line || lineProblems(pos, move, tactic, line, main).length > 0)
    return null;
  stage("9 주된 수순");
  if (promotionGuardProblems(pos, move, line).length > 0) return null;
  // 깔끔한 판(2026-12-13 HQ 리뷰, 다시 고르는 판에만 켠다)
  if (unclean(cleanProblems(pos, move, tactic, line), opts)) return null;
  stage("10 깔끔한 판");
  return {
    tactic,
    fen: toFen(pos),
    solution: moveToSan(pos, move),
    line,
    branch: branchOf(tactic, pos, move),
  };
}

/**
 * 씨앗에서 판 `boards`개를 만들어 전술마다 후보를 모은다. `deadline`(Date.now() 값)을 넘기면 거기서 멈춘다(다시 고르기 bench의
 * 시간 상한). 멈추면 끝까지 읽지 못해 같은 씨앗으로 다시 돌려도 같은 판을 고른다는 보장이 없다. `make`를 주면 무작위 판 대신 그
 * 함수가 판을 만든다(모양부터 짓는 판 `shaped-boards.ts`)
 */
export function findCandidates(
  tactic: Tactic,
  seed: number,
  boards: number,
  stats?: Record<string, number>,
  deadline = Number.POSITIVE_INFINITY,
  opts: SelectOptions = {},
  make?: (rand: () => number) => Position | null,
): TacticCandidate[] {
  const rand = seeded(seed);
  const out: TacticCandidate[] = [];
  const kit =
    (KITS as Partial<Record<Tactic, (typeof KITS)[StaticTactic]>>)[tactic] ??
    OLD_KITS[tactic];
  for (let i = 0; i < boards; i++) {
    if ((i & 1023) === 0 && Date.now() > deadline) {
      if (stats) stats[`${tactic} 시간 상한에 멈춤`] = i;
      break;
    }
    const pos = make ? make(rand) : randomBoard(rand, kit);
    if (!pos) continue;
    const c = candidateOf(tactic, pos, stats, opts);
    if (c) out.push(c);
  }
  return out;
}

/** 후보 하나의 지름길 문제 */
const problemOf = (c: TacticCandidate) => {
  const pos = parseFen(c.fen);
  const move = legalMoves(pos).find(
    (m) => moveToSan(pos, m) === c.solution,
  ) as Move;
  return moveProblem(pos, move);
};

/**
 * 후보에서 `n`문제를 고른다: 대칭으로 같은 놓임(`boardKeys`)·같은 정답 수(`answerKeys`)를 빼고, 한 갈래가 절반을 넘지 않게 하며, 지름길 가운데 가장 많이 맞히는 것의 기대값이 가장 작아지게 하나씩 더한다.
 * 기준(n × 2/3 미만)을 지키는지는 `ok`. 후보가 모자라면 null.
 * `start`가 있으면 첫 문제는 그 조건을 지키는 후보에서 고른다(예: 틀린 생각이 정답 아닌 수에도 걸리는 후보. 하나씩 더하는 고르기는
 * 같은 값이면 먼저 본 후보를 골라, 그런 후보가 드물면 후보 차례에 따라 그 조건을 못 지키는 묶음을 고를 수 있다, 2026-12-16 엑스레이)
 */
export function selectSet(
  cands: readonly TacticCandidate[],
  n: number,
  start?: (c: TacticCandidate) => boolean,
): {
  cases: TacticCandidate[];
  worst: { name: string; hits: number };
  ok: boolean;
} | null {
  const problems = new Map(cands.map((c) => [c.fen, problemOf(c)]));
  const chosen: TacticCandidate[] = [];
  const keys = new Set<string>();
  const branches = new Map<string, number>();
  while (chosen.length < n) {
    let pick: TacticCandidate | null = null;
    let pickWorst = Number.POSITIVE_INFINITY;
    for (const c of cands) {
      if (chosen.length === 0 && start && !start(c)) continue;
      if (
        boardKeys(c.fen).some((k) => keys.has(k)) ||
        answerKeys(c.fen, c.solution).some((k) => keys.has(k)) ||
        (branches.get(c.branch) ?? 0) + 1 > n / 2
      )
        continue;
      const worst = worstMoveShortcut(
        [...chosen, c].map(
          (x) => problems.get(x.fen) as ReturnType<typeof problemOf>,
        ),
      ).hits;
      if (worst < pickWorst) {
        pickWorst = worst;
        pick = c;
      }
    }
    if (!pick) return null;
    chosen.push(pick);
    for (const k of boardKeys(pick.fen)) keys.add(k);
    for (const k of answerKeys(pick.fen, pick.solution)) keys.add(k);
    branches.set(pick.branch, (branches.get(pick.branch) ?? 0) + 1);
  }
  const worst = worstMoveShortcut(
    chosen.map((x) => problems.get(x.fen) as ReturnType<typeof problemOf>),
  );
  return { cases: chosen, worst, ok: worst.hits < (n * 2) / 3 };
}

/**
 * 후보에서 `n`문제 묶음을 모든 조합으로 찾는다(`selectSet`은 하나씩 더하는 고르기라 기준을 지키는 묶음이 있어도 못 찾을 수 있다).
 * 조건은 `selectSet`과 같다(대칭으로 같은 놓임·정답 수 없음, 한 갈래 절반 이하, 가장 센 지름길 기대값 n × 2/3 미만). 묶음에 문제를
 * 더하면 지름길이 맞히는 수는 줄지 않으므로, 기준에 닿았거나 지금까지 찾은 것보다 나쁜 부분 묶음은 더 넓히지 않는다. 가장 센 지름길
 * 기대값이 가장 작은 묶음(같으면 후보 차례로 먼저 찾은 것)을 돌려주고, 기준을 지키는 묶음이 없으면 null.
 * `need`는 묶음 전체가 지켜야 하는 다른 조건(예: 틀린 생각이 묶음 판들의 정답 아닌 수에도 걸림, `tactics-ideas.test.ts`)
 */
export function searchSet(
  cands: readonly TacticCandidate[],
  n: number,
  need: (cases: readonly TacticCandidate[]) => boolean = () => true,
): { cases: TacticCandidate[]; worst: { name: string; hits: number } } | null {
  const problems = cands.map(problemOf);
  const keysOf = cands.map((c) => [
    ...boardKeys(c.fen),
    ...answerKeys(c.fen, c.solution),
  ]);
  const found: {
    best: { idx: number[]; worst: { name: string; hits: number } } | null;
  } = { best: null };
  const walk = (
    start: number,
    idx: number[],
    keys: ReadonlySet<string>,
    branches: ReadonlyMap<string, number>,
  ) => {
    const worst =
      idx.length > 0
        ? worstMoveShortcut(
            idx.map((i) => problems[i] as ReturnType<typeof problemOf>),
          )
        : { name: "", hits: 0 };
    const best = found.best;
    if (worst.hits >= (n * 2) / 3 || (best && worst.hits >= best.worst.hits))
      return;
    if (idx.length === n) {
      if (need(idx.map((i) => cands[i] as TacticCandidate)))
        found.best = { idx, worst };
      return;
    }
    for (let i = start; i < cands.length; i++) {
      const c = cands[i] as TacticCandidate;
      const ks = keysOf[i] as string[];
      if (ks.some((k) => keys.has(k))) continue;
      const count = (branches.get(c.branch) ?? 0) + 1;
      if (count > n / 2) continue;
      walk(
        i + 1,
        [...idx, i],
        new Set([...keys, ...ks]),
        new Map(branches).set(c.branch, count),
      );
    }
  };
  walk(0, [], new Set(), new Map());
  const best = found.best;
  return best
    ? {
        cases: best.idx.map((i) => cands[i] as TacticCandidate),
        worst: best.worst,
      }
    : null;
}

/**
 * 후보에서 `n`문제 묶음을 바꿔 넣기로 찾는다(2026-12-16, docs/26 6절 「끌어들이기 묶음 고르기」). 하나씩 더하는 고르기(`selectSet`)는
 * 첫 판을 고를 때 어느 판이든 그 판만 보면 다 맞히는 지름길이 있어 판을 가리지 못하고, 모든 조합(`searchSet`)은 후보가 마흔을
 * 넘으면 끝나지 않는다. 지름길이 맞히는 수의 기대값은 문제마다 더해지므로(`tableHits`) 후보마다 지름길별 값을 미리 셈해 두고, 씨앗을
 * 정한 무작위 묶음에서 시작해 한 문제를 다른 후보로 바꿔 본다. 가장 센 지름길 값이 줄면(같으면 그 값에 닿은 지름길 수가 줄면)
 * 받아들이고, 더 줄지 않을 때까지 되풀이한다. 이것을 `restarts`번 다시 시작해 가장 좋은 묶음을 고른다(견주는 차례는 같다). 조건은
 * `searchSet`과 같다(대칭으로 같은 놓임·정답 수 없음, 한 갈래 절반 이하, `need`). `need`는 채울 때부터 지킨다: 첫 문제는 혼자서
 * `need`를 지키는 후보로 시작하고, 바꿈도 `need`를 지키는 것만 받는다(그런 후보가 드문 전술에서 다시 시작 대부분이 버려지지
 * 않게). 찾은 것 가운데 가장 좋은 묶음과 기준(n × 2/3 미만)을 지키는지(`ok`)를 돌려준다(조건에 맞는 묶음이 없으면 null). 모든
 * 조합이 아니라 기준을 못 지켰다고 그런 묶음이 없는 것은 아니다
 */
export function climbSet(
  cands: readonly TacticCandidate[],
  n: number,
  need: (cases: readonly TacticCandidate[]) => boolean = () => true,
  restarts = 200,
  seed = 1,
): {
  cases: TacticCandidate[];
  worst: { name: string; hits: number };
  ok: boolean;
} | null {
  if (cands.length < n) return null;
  const rand = seeded(seed);
  const table = MOVE_SHORTCUTS;
  const vectors = cands.map((c) => {
    const p = problemOf(c);
    return table.chances(p.facts, p.answer);
  });
  const keysOf = cands.map(
    (c) => new Set([...boardKeys(c.fen), ...answerKeys(c.fen, c.solution)]),
  );
  const clash = (i: number, j: number) =>
    [...(keysOf[i] as Set<string>)].some((k) => keysOf[j]?.has(k));
  /** 묶음의 가장 센 지름길 값과 그 값에 닿은 지름길 수(같은 값이면 적을수록 낫다) */
  const score = (idx: readonly number[]) => {
    let top = -1;
    let ties = 0;
    for (let s = 0; s < table.names.length; s++) {
      let sum = 0;
      for (const i of idx)
        sum += (vectors[i] as ArrayLike<number>)[s] as number;
      if (sum > top + 1e-9) {
        top = sum;
        ties = 1;
      } else if (Math.abs(sum - top) <= 1e-9) ties++;
    }
    return { top, ties };
  };
  const fits = (idx: readonly number[], add: number) => {
    if (idx.some((i) => clash(i, add))) return false;
    const branch = cands[add]?.branch;
    return idx.filter((i) => cands[i]?.branch === branch).length + 1 <= n / 2;
  };
  /**
   * 가장 센 지름길 값이 작으면 낫고, 같으면 그 값에 닿은 지름길 수가 적을수록 낫다(값을 한 수로 합치면 지름길이 1000개를 넘을 때
   * 차례가 깨진다)
   */
  const better = (
    a: { top: number; ties: number },
    b: { top: number; ties: number },
  ) =>
    a.top < b.top - 1e-9 ||
    (Math.abs(a.top - b.top) <= 1e-9 && a.ties < b.ties);
  const needs = (idx: readonly number[]) =>
    need(idx.map((i) => cands[i] as TacticCandidate));
  let best: { idx: number[]; top: number; ties: number } | null = null;
  for (let r = 0; r < restarts; r++) {
    // 무작위 차례로 조건에 맞게 채운다. 첫 문제는 혼자서 `need`를 지키는 후보다
    const order = cands.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [order[i], order[j]] = [order[j] as number, order[i] as number];
    }
    const first = order.find((i) => needs([i]));
    if (first === undefined) return null;
    const idx: number[] = [first];
    for (const i of order) if (idx.length < n && fits(idx, i)) idx.push(i);
    if (idx.length < n || !needs(idx)) continue;
    let cur = score(idx);
    for (let improved = true; improved; ) {
      improved = false;
      for (let k = 0; k < n && !improved; k++) {
        const rest = idx.filter((_, x) => x !== k);
        for (const i of order) {
          if (idx.includes(i) || !fits(rest, i)) continue;
          const next = [...rest, i];
          if (!needs(next)) continue;
          const sc = score(next);
          if (better(sc, cur)) {
            idx.splice(0, idx.length, ...next);
            cur = sc;
            improved = true;
            break;
          }
        }
      }
    }
    if (!best || better(cur, best)) best = { idx: [...idx], ...cur };
  }
  if (!best) return null;
  const cases = best.idx.map((i) => cands[i] as TacticCandidate);
  const worst = worstMoveShortcut(cases.map(problemOf));
  return { cases, worst, ok: worst.hits < (n * 2) / 3 };
}

/**
 * 묶음의 문제 몇을 후보로 바꾼다(기존 전술 다시 고르기): 남기는 문제(`kept`)와 대칭으로 같은 놓임(`avoidBoards`, 다른 묶음 판까지)
 * ·같은 정답 수를 빼고, 한 갈래가 묶음(`kept` + 바꿀 수) 절반을 넘지 않게 하며, 묶음 전체의 가장 센 지름길 기대값이 가장 작아지게
 * 하나씩 고른다. 후보가 모자라면 고른 데까지만 돌려준다
 */
export function replaceSome(
  kept: readonly TacticCandidate[],
  cands: readonly TacticCandidate[],
  count: number,
  avoidBoards: readonly string[] = [],
): { cases: TacticCandidate[]; worst: { name: string; hits: number } } {
  const problems = new Map(
    [...kept, ...cands].map((c) => [c.fen, problemOf(c)]),
  );
  const size = kept.length + count;
  const chosen: TacticCandidate[] = [];
  const keys = new Set<string>(avoidBoards.flatMap((f) => boardKeys(f)));
  const branches = new Map<string, number>();
  for (const c of kept) {
    for (const k of boardKeys(c.fen)) keys.add(k);
    for (const k of answerKeys(c.fen, c.solution)) keys.add(k);
    branches.set(c.branch, (branches.get(c.branch) ?? 0) + 1);
  }
  const set = (extra: readonly TacticCandidate[]) =>
    [...kept, ...extra].map(
      (x) => problems.get(x.fen) as ReturnType<typeof problemOf>,
    );
  while (chosen.length < count) {
    let pick: TacticCandidate | null = null;
    let pickWorst = Number.POSITIVE_INFINITY;
    for (const c of cands) {
      if (
        boardKeys(c.fen).some((k) => keys.has(k)) ||
        answerKeys(c.fen, c.solution).some((k) => keys.has(k)) ||
        (branches.get(c.branch) ?? 0) + 1 > size / 2
      )
        continue;
      const worst = worstMoveShortcut(set([...chosen, c])).hits;
      if (worst < pickWorst) {
        pickWorst = worst;
        pick = c;
      }
    }
    if (!pick) break;
    chosen.push(pick);
    for (const k of boardKeys(pick.fen)) keys.add(k);
    for (const k of answerKeys(pick.fen, pick.solution)) keys.add(k);
    branches.set(pick.branch, (branches.get(pick.branch) ?? 0) + 1);
  }
  return { cases: chosen, worst: worstMoveShortcut(set(chosen)) };
}
