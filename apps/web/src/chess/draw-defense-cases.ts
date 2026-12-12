/*
 * 「스테일메이트로 비기는 수비」 문제 판과 판정(docs/26 6절 「스테일메이트로 비기는 수비」). 모두 흑 차례이고 흑이 지는 쪽이다.
 * 문제마다 가르치는 개념 하나(`concept`)를 적는다. 물음은 「흑 킹(퀸)을 고리를 두른 칸 가운데 어디로 옮기면 비기나요?」이고,
 * 고를 칸(`choices`)은 비기는 칸 하나와 이름 붙은 틀린 생각이 고르는 칸뿐이다.
 * - stalemate(스테일메이트를 노리는 수비): 정답 칸으로 킹을 옮기면, 백이 둘 수 있는 수 가운데 흑을 스테일메이트로 만드는 수가
 *   생긴다(`stalemateTrap`). 퀸 대 비숍 폰은 구석으로(퀸이 폰을 잡으면 스테일메이트), 킹 대 킹+폰은 폰 앞 칸으로(백 킹이 폰을
 *   지키러 오면 스테일메이트). 틀린 생각: 폰 곁에 서기(`near`), 폰에서 떨어지기(`flee`)
 * - perpetual(무한 체크): 정답 칸으로 퀸을 옮기면 체크이고, 흑이 그 뒤 체크만 두어도 백 킹이 끝없는 체크에서 벗어나지 못해 같은 판이
 *   되풀이된다(`perpetualCheck`, 흑의 수를 체크로만 좁힌 증명 탐색). 틀린 생각: 잡히는 칸으로 체크(`hang`, 폰을 잡으며 하는
 *   체크 포함), 체크 없이 버티기(`defend`), 체크 없이 기물 잡기(`capture`, 문제 판에는 없음)
 * 「비기는 수가 하나뿐이고 다른 수는 모두 진다」는 이 판정이 아니라 증명으로 본다: 기물 넷 이하 판은 끝내기 표, 그 밖은 되풀이를 아는
 * 증명 탐색(`@game/chess-ai` `proof.ts`). 퀸 대 폰은 기물 넷 표라 bench 기록(`draw-defense-checked.json`)이 보고, 나머지는 단위
 * 시험이 바로 증명한다.
 */

import { proveMove } from "@game/chess-ai";
import {
  applyMove,
  inCheck,
  legalMoves,
  type Move,
  type Position,
  parseFen,
  squareAt,
} from "@game/chess-engine";

/** 문제가 가르치는 개념(머리 주석) */
export type DdConcept = "stalemate" | "perpetual";

/** 고를 칸을 고르는 생각: 개념 둘(정답)과 이름 붙은 틀린 생각 */
export type DdIdea =
  | "stalemate"
  | "near"
  | "flee"
  | "perpetual"
  | "capture"
  | "hang"
  | "defend";

/** 틀린 생각 */
export type DdMistake = Exclude<DdIdea, DdConcept>;

/** 틀린 생각의 이름(해설·문서·시험이 함께 쓴다) */
export const DD_MISTAKES: Readonly<Record<DdMistake, string>> = {
  near: "폰 곁에 서기",
  flee: "폰에서 떨어지기",
  capture: "기물 잡기",
  hang: "잡히는 칸으로 체크",
  defend: "체크 없이 버티기",
};

/** 개념마다 그 개념을 모르는 사람이 고르는 틀린 생각 */
export const DD_CONCEPT_MISTAKES: Readonly<
  Record<DdConcept, readonly DdMistake[]>
> = {
  stalemate: ["near", "flee"],
  perpetual: ["capture", "hang", "defend"],
};

/** 문제 판 하나 */
export interface DdCase {
  id: string;
  /** 흑 차례 판 */
  fen: string;
  concept: DdConcept;
  /** 옮길 흑 기물 자리(스테일메이트는 킹, 무한 체크는 퀸) */
  piece: string;
  /** 고를 칸(고리를 두른다). 칸 이름 차례로 적는다 */
  choices: readonly string[];
}

const fileOf = (s: string) => s.charCodeAt(0) - 97;
const rankOf = (s: string) => Number(s[1]);

/** 두 칸 사이 킹 걸음 수(칸 이름) */
export const ddKingSteps = (a: string, b: string) =>
  Math.max(Math.abs(fileOf(a) - fileOf(b)), Math.abs(rankOf(a) - rankOf(b)));

/** 판에서 기물 자리(칸 이름). 없으면 null */
function find(pos: Position, cell: string): string | null {
  const at = pos.board.indexOf(cell as Position["board"][number]);
  if (at < 0) return null;
  return `${String.fromCharCode(97 + (at & 7))}${8 - (at >> 3)}`;
}

/** 판의 폰 자리(스테일메이트 문제는 판에 폰이 하나뿐이다) */
export function ddPawnOf(c: Pick<DdCase, "fen">): string {
  const pos = parseFen(c.fen);
  const p = find(pos, "bP") ?? find(pos, "wP");
  if (!p) throw new Error(`폰이 없는 판: ${c.fen}`);
  return p;
}

/** 옮길 기물을 그 칸으로 옮기는 수(둘 수 없으면 오류) */
export function ddMove(c: Pick<DdCase, "fen" | "piece">, sq: string): Move {
  const pos = parseFen(c.fen);
  const m = legalMoves(pos).find(
    (x) => x.from === squareAt(c.piece) && x.to === squareAt(sq),
  );
  if (!m) throw new Error(`둘 수 없는 수: ${c.piece}→${sq} (${c.fen})`);
  return m;
}

/** 수가 상대를 체크하나 */
const givesCheck = (pos: Position, m: Move) => {
  const next = applyMove(pos, m);
  return inCheck(next.board, next.turn);
};

/** 둘 차례 편이 스테일메이트인가(둘 수가 없고 체크도 아님) */
export const isStalemate = (pos: Position) =>
  legalMoves(pos).length === 0 && !inCheck(pos.board, pos.turn);

/** 그 수를 두면 백이 흑을 스테일메이트로 만드는 수가 생기나(그 수들) */
export function stalemateReplies(pos: Position, m: Move): Move[] {
  const after = applyMove(pos, m);
  return legalMoves(after).filter((r) => isStalemate(applyMove(after, r)));
}

/** 스테일메이트를 노리는 수: 두고 나면 백의 어떤 수가 흑을 스테일메이트로 만든다 */
export const stalemateTrap = (pos: Position, m: Move) =>
  stalemateReplies(pos, m).length > 0;

/** 무한 체크 증명의 깊이 상한(플라이)과 판 수 상한. 문제 판은 모두 이 안에서 같은 판이 되풀이된다(시험이 본다) */
export const PERPETUAL_DEPTH = 10;
export const PERPETUAL_BUDGET = 50_000;

/**
 * 무한 체크: 체크이고, 흑이 그 뒤로 체크만 두어도(흑의 수를 체크로 좁힌 증명 탐색) 백 킹이 벗어나지 못해 지지 않는다.
 * 체크가 끊기면 그 판은 흑이 지는 것으로 센다. 백의 수는 좁히지 않는다
 */
export function perpetualCheck(pos: Position, m: Move): boolean {
  if (!givesCheck(pos, m)) return false;
  const me = pos.turn;
  const r = proveMove(pos, m, {
    maxDepth: PERPETUAL_DEPTH,
    budget: PERPETUAL_BUDGET,
    goal: "hold",
    movesOf: (p, ms) =>
      p.turn === me ? ms.filter((x) => givesCheck(p, x)) : ms,
  });
  return r.value.lo >= 0;
}

/**
 * 고를 칸이 어느 생각에 맞나(맞는 것 모두). 문제의 고를 칸은 저마다 하나에만 맞는다(시험이 본다).
 * - stalemate: `stalemateTrap`
 * - near(폰 곁에 서기): 킹이 폰 바로 둘레 여덟 칸에 서고 폰 앞 칸은 아니며, 스테일메이트를 노리지 않는다
 * - flee(폰에서 떨어지기): 킹이 폰 둘레 밖으로 가고, 스테일메이트를 노리지 않는다
 * - perpetual: `perpetualCheck`
 * - capture(기물 잡기): 체크 없이 백 기물을 잡는다(문제 판에는 이런 칸이 없어 고를 칸에 들지 않는다)
 * - hang(잡히는 칸으로 체크): 체크이지만(폰을 잡으며 하는 체크도) 무한 체크가 아니고, 백이 그 칸의 퀸을 바로 잡을 수 있다
 * - defend(체크 없이 버티기): 체크도 잡기도 아니다
 */
export function ddIdeas(c: DdCase, sq: string): DdIdea[] {
  const key = `${c.fen} ${c.piece} ${c.concept} ${sq}`;
  const known = IDEAS.get(key);
  if (known) return known;
  const out = ideasOf(c, sq);
  IDEAS.set(key, out);
  return out;
}

/** 판정 결과를 판·칸마다 한 번만 센다(무한 체크 판정은 증명 탐색이라 무겁다) */
const IDEAS = new Map<string, DdIdea[]>();

function ideasOf(c: DdCase, sq: string): DdIdea[] {
  const pos = parseFen(c.fen);
  const m = ddMove(c, sq);
  const out: DdIdea[] = [];
  if (c.concept === "stalemate") {
    const trap = stalemateTrap(pos, m);
    if (trap) out.push("stalemate");
    const p = ddPawnOf(c);
    const front = `${p[0]}${rankOf(p) + (pos.board[squareAt(p)] === "wP" ? 1 : -1)}`;
    const near = ddKingSteps(sq, p) === 1 && sq !== front;
    if (!trap && near) out.push("near");
    if (!trap && ddKingSteps(sq, p) > 1) out.push("flee");
    return out;
  }
  const perp = perpetualCheck(pos, m);
  if (perp) out.push("perpetual");
  const capture = pos.board[m.to] !== "";
  const check = givesCheck(pos, m);
  const after = applyMove(pos, m);
  const taken = legalMoves(after).some((r) => r.to === m.to);
  if (!perp && capture && !check) out.push("capture");
  if (!perp && check && taken) out.push("hang");
  if (!check && !capture) out.push("defend");
  return out;
}

/** 그 생각으로 푼 칸(고를 칸 가운데 그 생각에 맞는 칸이 하나면 그 칸, 아니면 null) */
export function ddPick(c: DdCase, idea: DdIdea): string | null {
  const hits = c.choices.filter((sq) => ddIdeas(c, sq).includes(idea));
  return hits.length === 1 ? (hits[0] as string) : null;
}

/** 정답 칸 */
export const ddAnswer = (c: DdCase) => ddPick(c, c.concept);

const stalemate = (
  n: number,
  fen: string,
  piece: string,
  choices: readonly string[],
): DdCase => ({
  id: `draw-defense-${n}`,
  fen,
  concept: "stalemate",
  piece,
  choices: [...choices].sort(),
});

const perpetual = (
  n: number,
  fen: string,
  piece: string,
  choices: readonly string[],
): DdCase => ({
  id: `draw-defense-${n}`,
  fen,
  concept: "perpetual",
  piece,
  choices: [...choices].sort(),
});

/**
 * 문제 판(묶음 차례). 개념마다 여섯이고 개념이 섞이게 늘어놓는다.
 * - stalemate: 퀸 대 비숍 폰 둘(c폰 구석 a1, f폰 구석 h1, 퀸이 폰을 묶어 둔 판)과 킹 대 킹+폰 넷(7번째 가로줄 폰 앞 칸).
 *   고를 칸은 정답과 「폰 곁에 서기」·「폰에서 떨어지기」 하나씩
 * - perpetual: 백 폰 f6과 퀸 h6이 Qg7# 메이트를 노리는 판(흑의 체크 아닌 수는 모두 한 수에 메이트당함)에서 흑 퀸이 체크로
 *   버틴다. 백 킹은 h2에 폰 g3·h3(f2)을 두어 h1·h2만 오가고, 흑 퀸은 e2·f2에서 체크해 Kh1 뒤 e1·f1에서 다시 체크한다. 판을
 *   좌우로 뒤집은 판(백 킹 a2)과 흑 룩 f8이 있는 판·없는 판을 섞었다. 판은 짜임을 정해 흑 퀸을 모든 칸에 놓아 증명 탐색으로
 *   골랐다(docs/26). 고를 칸은 정답과 틀린 생각 둘이나 셋
 */
export const DD_CASES: readonly DdCase[] = [
  stalemate(1, "8/8/8/3K4/8/8/1kp1Q3/8 b - - 0 1", "b2", ["a1", "b1", "a3"]),
  perpetual(2, "5rk1/5p1p/5PpQ/8/6q1/6PP/7K/8 b - - 0 1", "g4", [
    "e2",
    "g3",
    "h4",
  ]),
  stalemate(3, "8/4kP2/6K1/8/8/8/8/8 b - - 0 1", "e7", ["f8", "e6", "d8"]),
  perpetual(4, "1k6/p1p5/QpP5/8/8/PP6/K1P5/3q4 b - - 0 1", "d1", [
    "c2",
    "b1",
    "c1",
  ]),
  stalemate(5, "8/8/8/8/4K3/8/3Q1p1k/8 b - - 0 1", "h2", ["h1", "g3", "h3"]),
  perpetual(6, "6k1/5p1p/5PpQ/8/8/6PP/5P1K/5q2 b - - 0 1", "f1", [
    "f2",
    "h3",
    "c4",
  ]),
  stalemate(7, "8/2kP4/4K3/8/8/8/8/8 b - - 0 1", "c7", ["d8", "c6", "b8"]),
  perpetual(8, "1k6/p1p5/QpP5/8/1q6/PP6/K7/8 b - - 0 1", "b4", [
    "d2",
    "b3",
    "c4",
  ]),
  stalemate(9, "8/1Pk5/K7/8/8/8/8/8 b - - 0 1", "c7", ["b8", "c6", "d8"]),
  perpetual(10, "5rk1/5p1p/5PpQ/8/8/6PP/5P1K/4q3 b - - 0 1", "e1", [
    "f2",
    "h1",
    "e7",
  ]),
  stalemate(11, "8/5Pk1/4K3/8/8/8/8/8 b - - 0 1", "g7", ["f8", "g6", "h8"]),
  perpetual(12, "1kr5/p1p5/QpP5/8/8/PP6/K1P5/2q5 b - - 0 1", "c1", [
    "c2",
    "b2",
    "f4",
  ]),
];
