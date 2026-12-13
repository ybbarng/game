// 시험 도우미(bench·시험에서만 불러 쓴다): 「스테일메이트로 비기는 수비」 문제 판 고르기.
// 1. 후보(`ddCandidates`): 끝내기 표를 훑어 흑 차례에 비기는 흑 수가 하나뿐이고(다른 수는 모두 백이 이김) 그 수가 킹 수이며,
//    흑 킹이 갈 수 있는 칸 가운데 스테일메이트를 노리는 칸(`ddAnswer`)이 그 수 하나이고, 그 칸이 개념 규칙(`conceptPick`)으로만
//    풀리는 판. 갈래는 둘이다
//    - 구석(corner): 킹+퀸 대 킹+폰, 흑 비숍 폰(c·f)이 2번째 가로줄이고 흑이 체크를 받지 않았는데 퀸에게 묶여 흑의 수가 모두
//      킹 수인 판
//    - 승급 칸(promo): 킹+폰 대 킹, 백 폰이 7번째 가로줄(b~g 세로줄)
// 2. 고르기(`selectDdCases`): 후보에서 n개를 골라, 판 칸 지름길(빼기 두 번까지)과 같은 칸 이름 고르기 가운데 가장 많이 맞히는 것을
//    줄인다(시험과 같은 셈 `draw-defense-shortcut-suite.ts`). 개념마다 둘 이상이고, `noMirror`면 좌우 거울인 판을 함께 고르지 않는다.
//    씨앗을 정한 다시 시작 + 한 판 바꾸기 내려가기라 늘 같은 결과다
// 구석 갈래는 기물 넷 표(승급 뒤 짜임까지)를 만들어 몇 분 걸려 bench(`draw-defense-select.strength.ts`)가 돌린다.
import {
  type TbBoard,
  type TbMaterial,
  tbBoard,
  tbInCheck,
  tbMoves,
  tbOutcome,
  tbSize,
  tbValid,
} from "@game/chess-ai";
import { legalMoves, parseFen, toFen } from "@game/chess-engine";

import type { DdCase, DdConcept } from "./draw-defense-cases";
import { conceptPick, ddAnswer, otherConcept } from "./draw-defense-judge";
import { DD_SHORTCUTS, ddProblem } from "./draw-defense-shortcut-suite";

const name = (i: number) =>
  `${String.fromCharCode(97 + (i & 7))}${8 - (i >> 3)}`;
const flip = (i: number) => (7 - (i >> 3)) * 8 + (i & 7);

/** 흑 차례 판 FEN에서 문제 판(고를 칸 = 흑 킹이 갈 수 있는 모든 칸) */
export function ddCaseOf(fen: string, concept: DdConcept, id = fen): DdCase {
  const pos = parseFen(fen);
  const k = pos.board.indexOf("bK");
  const choices = legalMoves(pos)
    .filter((m) => m.from === k)
    .map((m) => name(m.to))
    .sort();
  return { id, fen, concept, piece: name(k), choices };
}

/** 표 판 하나를 엔진 판 FEN으로(`flipped`면 표의 백이 판의 흑, 표의 흑 폰이 판의 백 폰) */
function fenOf(m: TbMaterial, s: TbBoard, flipped: boolean): string {
  const board = Array(64).fill("");
  if (!flipped) {
    board[s.wk] = "wK";
    board[s.bk] = "bK";
    if (s.a >= 0) board[s.a] = `w${m.white}`;
    if (s.b >= 0) board[s.b] = `b${m.black}`;
  } else {
    board[flip(s.wk)] = "bK";
    board[flip(s.bk)] = "wK";
    if (s.b >= 0) board[flip(s.b)] = "wP";
  }
  return toFen({
    board,
    turn: "b",
    castling: "",
    ep: null,
    halfmove: 0,
    fullmove: 1,
  });
}

/** 표에서 지는 편 차례에 비기는 수가 하나뿐이고 그 수가 킹 수이며 다른 수는 모두 지는 판들(FEN) */
function scan(
  m: TbMaterial,
  defender: "w" | "b",
  pawnY: number,
  files: string,
  notInCheck: boolean,
): string[] {
  const out: string[] = [];
  const flipped = defender === "w";
  for (let i = 0; i < tbSize(m); i++) {
    const s = tbBoard(m, i);
    if (s.stm !== defender || s.b < 0 || s.b >> 3 !== pawnY) continue;
    if (!files.includes("abcdefgh"[s.b & 7] as string)) continue;
    if (!tbValid(m, s) || (notInCheck && tbInCheck(m, s))) continue;
    const king = defender === "w" ? s.wk : s.bk;
    const moves = tbMoves(m, s);
    if (moves.length < 3) continue;
    // 흑 수가 모두 킹 수인 판(구석 갈래는 퀸이 폰을 묶어 승급도 못 함), 비기는 수 하나·나머지는 모두 짐
    if (moves.some((mv) => mv.from !== king)) continue;
    const results = moves.map((mv) => {
      const o = tbOutcome(mv.material, mv.after);
      return o === "draw" ? "D" : o.winner === defender ? "W" : "L";
    });
    if (results.filter((r) => r === "D").length !== 1) continue;
    if (results.includes("W")) continue;
    const draw = moves[results.indexOf("D")];
    if (!draw || draw.from !== king) continue;
    out.push(fenOf(m, s, flipped));
  }
  return out;
}

/** 후보 판(구석·승급 칸), 개념 규칙으로만 풀리는 판만 */
export function ddCandidates(): { corner: DdCase[]; promo: DdCase[] } {
  const keep = (c: DdCase) => {
    const answer = ddAnswer(c);
    return (
      answer !== null &&
      conceptPick(c, c.concept) === answer &&
      conceptPick(c, otherConcept(c.concept)) !== answer
    );
  };
  const corner = scan({ white: "Q", black: "P" }, "b", 6, "cf", true)
    .map((fen) => ddCaseOf(fen, "corner"))
    .filter(keep);
  const promo = scan({ white: null, black: "P" }, "w", 6, "bcdefg", false)
    .map((fen) => ddCaseOf(fen, "promo"))
    .filter(keep);
  return { corner, promo };
}

/** 판을 좌우로 뒤집은 FEN(거울 판인지 볼 때) */
export function mirrorFen(fen: string): string {
  const [placement, ...rest] = fen.split(" ");
  const rows = (placement as string).split("/").map((row) => {
    const cells: string[] = [];
    for (const ch of row)
      if (/\d/.test(ch)) for (let k = 0; k < Number(ch); k++) cells.push("");
      else cells.push(ch);
    let out = "";
    let empty = 0;
    for (const c of cells.reverse()) {
      if (!c) empty++;
      else {
        if (empty) out += empty;
        empty = 0;
        out += c;
      }
    }
    return empty ? out + empty : out;
  });
  return [rows.join("/"), ...rest].join(" ");
}

/** 고른 판 묶음에서 가장 많이 맞히는 지름길의 기대값(시험과 같은 셈: 판 칸 겉모습 표 + 같은 칸 이름) */
function scoreOf(
  idx: readonly number[],
  cands: readonly DdCase[],
  chances: readonly Float64Array[],
  answers: readonly (string | null)[],
): number {
  const size = DD_SHORTCUTS.names.length;
  let worst = 0;
  for (let s = 0; s < size; s++) {
    let h = 0;
    for (const i of idx) h += (chances[i] as Float64Array)[s] as number;
    if (h > worst) worst = h;
  }
  // 같은 칸 이름 고르기(`ddSameNameHits`와 같은 셈, 정답은 미리 센 것)
  const names = new Set(idx.flatMap((i) => [...(cands[i] as DdCase).choices]));
  for (const sq of names) {
    let h = 0;
    for (const i of idx) {
      const c = cands[i] as DdCase;
      h += c.choices.includes(sq)
        ? answers[i] === sq
          ? 1
          : 0
        : 1 / c.choices.length;
    }
    if (h > worst) worst = h;
  }
  return worst;
}

/**
 * 후보에서 n개를 골라 가장 많이 맞히는 지름길을 줄인다. 개념마다 둘 이상, `noMirror`면 거울 판을 함께 고르지 않는다.
 * 고른 판(후보 차례)과 그 기대값을 돌려준다(조건을 채울 수 없으면 null)
 */
export function selectDdCases(
  cands: readonly DdCase[],
  n: number,
  options: {
    noMirror: boolean;
    restarts?: number;
    seed?: number;
    /** 무작위 시작에 더해 먼저 해 볼 시작 묶음(판 FEN) */
    starts?: readonly (readonly string[])[];
  },
): { cases: DdCase[]; worst: number } | null {
  const chances = cands.map((c) => {
    const p = ddProblem(c);
    return DD_SHORTCUTS.chances(p.facts, p.answer);
  });
  const answers = cands.map(ddAnswer);
  const mirrorOf = cands.map((c) =>
    cands.findIndex((d) => d.fen === mirrorFen(c.fen)),
  );
  const valid = (idx: readonly number[]) => {
    const corner = idx.filter(
      (i) => (cands[i] as DdCase).concept === "corner",
    ).length;
    if (corner < 2 || n - corner < 2) return false;
    if (options.noMirror)
      for (const i of idx)
        if (idx.includes(mirrorOf[i] as number)) return false;
    return true;
  };
  let seed = options.seed ?? 7;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  let best: { idx: number[]; worst: number } | null = null;
  const given = (options.starts ?? [])
    .map((fens) => fens.map((f) => cands.findIndex((c) => c.fen === f)))
    .filter((idx) => idx.length === n && idx.every((i) => i >= 0));
  const restarts = options.restarts ?? 300;
  for (let r = 0; r < given.length + restarts; r++) {
    let idx: number[] = [];
    if (r < given.length) idx = [...(given[r] as number[])];
    else {
      const pool = cands.map((_, i) => i);
      while (idx.length < n && pool.length > 0)
        idx.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0] as number);
    }
    let cur = valid(idx) ? scoreOf(idx, cands, chances, answers) : Infinity;
    let improved = true;
    while (improved) {
      improved = false;
      for (let k = 0; k < n; k++)
        for (let j = 0; j < cands.length; j++) {
          if (idx.includes(j)) continue;
          const t = idx.map((x, q) => (q === k ? j : x));
          if (!valid(t)) continue;
          const s = scoreOf(t, cands, chances, answers);
          if (s < cur - 1e-9) {
            idx = t;
            cur = s;
            improved = true;
          }
        }
    }
    if (cur < Infinity && (!best || cur < best.worst - 1e-9))
      best = { idx: [...idx].sort((a, b) => a - b), worst: cur };
  }
  if (!best) return null;
  return {
    cases: best.idx.map((i) => cands[i] as DdCase),
    worst: best.worst,
  };
}
