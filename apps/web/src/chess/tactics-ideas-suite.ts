// 시험 도우미(시험과 문제 고르기 도구 `tactics-select-suite.ts`가 함께 쓴다. 화면은 쓰지 않는다): 전술 더하기 가운데 기물을 얻는
// 정적 전술 여섯(끌어들이기·엑스레이·갇힌 기물·길 비우기·겹쳐 노리기·데스페라도)의 「그 개념만 모르는 풀이」와 수 겉모습 지름길.
//
// 틀린 생각(`TACTIC_MISTAKES`)은 전술마다 하나다. 그 전술 하나만 모르는 사람이 어떤 수의 쓸모를 못 보는지를, 정답과 상관없이 어느
// 판·어느 수에나 셀 수 있는 술어(`blind`)로 정한다. 그 사람은 쓸모를 못 보는 수를 두지 않고 나머지 가운데 가장 좋은 수를 둔다고
// 본다. 그래서 시험은 「정답은 제 전술의 틀린 생각에 걸리고(그 개념만 모르면 못 푼다), 다른 다섯 전술의 틀린 생각에는 걸리지 않는다
// (다른 개념만 모르면 푼다, 정답이 엔진으로 가장 좋은 수이니)」를 본다. 정답을 먼저 떼고 나머지를 나누지 않는다.
//
// 지름길(`MOVE_SHORTCUTS`)은 판을 읽지 않고 수의 겉모습만 보는 풀이다. 공용 지름길 표 틀(`tutorial/option-shortcuts.ts`
// `shortcutTable`, 빼기 두 번까지)에 수 하나의 겉모습 값을 끼운다. 고를 수가 여럿 남으면 기대값으로 센다. 겉모습 값:
// - 잡는 기물 값, 체크인지, 옮기는 기물 값, 흑 킹까지 킹 걸음, 옮긴 기물이 노리는 흑 기물(폰·킹 말고) 수,
//   옮기는 기물이 흑에게 노려지고 있었는지, 옮겨 간 칸이 흑에게 노려지는지, 앞으로 나간 가로줄 수, 옮긴 기물이 노리는 가장자리·구석
//   흑 기물 수(갇힌 기물은 가장자리·구석에 많다), 흑이 그 기물을 잡을 수밖에 없는 체크인지(받기를 하나씩 세어 보면 아는 단서,
//   2026-12-16 HQ가 정함)
// 서로 잡고 되잡기를 끝까지 세는 잡기 손익은 겉모습이 아니라 수 읽기라 넣지 않는다
import { see } from "@game/chess-ai";
import {
  applyMove,
  attacked,
  type Board,
  inCheck,
  type Kind,
  legalMoves,
  type Move,
  type Position,
  xyOf,
} from "@game/chess-engine";

import {
  type FeatureDef,
  type FeatureFacts,
  type KthDef,
  type ShortcutTable,
  shortcutTable,
  tableHits,
} from "@/tutorial/option-shortcuts";

import {
  asTurn,
  attacksFrom,
  bestCaptureSee,
  between,
  slidesToward,
  type Tactic,
} from "./tactics";

/** 기물을 얻는 정적 전술 여섯(이 파일이 다루는 묶음) */
export type StaticTactic = Extract<
  Tactic,
  "decoy" | "xray" | "trapped" | "clearance" | "battery" | "desperado"
>;

export const STATIC_TACTICS: readonly StaticTactic[] = [
  "decoy",
  "xray",
  "trapped",
  "clearance",
  "battery",
  "desperado",
];

/** 틀린 생각: 이름과, 그 생각으로는 이 수의 쓸모를 못 보는가 */
export interface TacticMistake {
  name: string;
  blind(pos: Position, move: Move): boolean;
}

const quiet = (pos: Position, m: Move) =>
  pos.board[m.to] === "" && !m.promotion;
const checks = (pos: Position, m: Move) =>
  inCheck(applyMove(pos, m).board, "b");
const blackPiece = (c: string | undefined) => c?.[0] === "b" && c[1] !== "K";

/** 수 뒤 백이 새로 잡아 이득을 보게 된 흑 기물(킹 말고) 칸들(수 앞 판에서는 잡아 이득을 볼 수 없었다) */
export function newWins(pos: Position, m: Move): number[] {
  const after = applyMove(pos, m);
  const asWhite = asTurn(after, "w");
  return after.board.flatMap((c, t) =>
    blackPiece(c) &&
    bestCaptureSee(asWhite, t) > 0 &&
    bestCaptureSee(pos, t) <= 0
      ? [t]
      : [],
  );
}

/** 그 칸까지 같은 줄에 끼인 기물이 모두 백 기물(하나 이상)인 백 룩·비숍·퀸(다른 내 기물 뒤에 겹쳐 선 기물) */
function backers(board: Board, at: number): number[] {
  return board.flatMap((c, w) => {
    if (c[0] !== "w" || !slidesToward(board, w, at)) return [];
    const mid = between(w, at).filter((s) => board[s] !== "");
    return mid.length > 0 && mid.every((s) => board[s]?.[0] === "w") ? [w] : [];
  });
}

/** 그 칸까지 같은 줄에 흑 기물 하나만 끼인 백 룩·비숍·퀸(흑 기물 너머로 그 칸을 보는 기물) */
function throughBlack(board: Board, at: number): number[] {
  return board.flatMap((c, w) => {
    if (c[0] !== "w" || !slidesToward(board, w, at)) return [];
    const mid = between(w, at).filter((s) => board[s] !== "");
    return mid.length === 1 && board[mid[0] as number]?.[0] === "b" ? [w] : [];
  });
}

const emptied = (board: Board, squares: readonly number[]) =>
  board.map((c, i) => (squares.includes(i) ? "" : c));

/** 그 개념 하나만 모르는 사람의 틀린 생각(전술마다 하나) */
export const TACTIC_MISTAKES: Record<StaticTactic, TacticMistake> = {
  decoy: {
    name: "기물을 공짜로 내주는 수는 두지 않는다",
    // 빈칸으로 가는데 그 칸에서 서로 잡고 되잡으면 백이 잃는 수
    blind: (pos, m) => quiet(pos, m) && see(pos.board, m) < 0,
  },
  xray: {
    name: "흑 기물 너머 같은 줄의 내 기물은 지킴으로 세지 않는다",
    // 흑 기물 너머 백 기물까지 세면 손해가 아닌데, 빼고 세면 손해로 보이는 수
    blind: (pos, m) => {
      if (see(pos.board, m) < 0) return false;
      const hidden = throughBlack(applyMove(pos, m).board, m.to);
      return hidden.length > 0 && see(emptied(pos.board, hidden), m) < 0;
    },
  },
  trapped: {
    name: "갈 칸이 있는 기물은 노려도 도망친다고 본다",
    // 잡지도 체크하지도 않고 흑 기물을 새로 노리는데, 그 기물이 모두 갈 칸이 있는 폰 아닌 기물인 수
    blind: (pos, m) => {
      if (!quiet(pos, m) || checks(pos, m)) return false;
      const wins = newWins(pos, m);
      if (wins.length === 0) return false;
      const after = applyMove(pos, m);
      const replies = legalMoves(after);
      return wins.every(
        (t) => after.board[t]?.[1] !== "P" && replies.some((r) => r.from === t),
      );
    },
  },
  clearance: {
    name: "수는 옮긴 기물이 하는 일로만 재고, 비운 칸을 다른 내 기물이 쓰는 것은 보지 않는다",
    // 옮긴 기물이 잡아 이득을 보는 수가 아닌데, 수 뒤 다른 백 기물이 비운 칸으로 가거나 그 칸을 지나가며 잡아 이득을 보거나
    // 그 기물 자신이 흑 킹을 노리는(체크하는) 수가 새로 생기는 수(흑이 한 수 쉬었다고 보고 센다). 옮긴 기물이 한 체크는 그 수
    // 뒤에도 남아 있으니 치지 않는다
    blind: (pos, m) => {
      if (blackPiece(pos.board[m.to]) && see(pos.board, m) > 0) return false;
      const after = asTurn(applyMove(pos, m), "w");
      const king = after.board.indexOf("bK");
      return legalMoves(after).some(
        (f) =>
          f.from !== m.to &&
          (f.to === m.from || between(f.from, f.to).includes(m.from)) &&
          ((blackPiece(after.board[f.to]) && see(after.board, f) > 0) ||
            attacksFrom(applyMove(after, f).board, f.to).includes(king)),
      );
    },
  },
  battery: {
    name: "다른 내 기물 뒤에 선 룩·비숍·퀸은 그 줄 앞을 노리는 데 세지 않는다",
    // 잡지도 체크하지도 않고 흑 기물을 새로 노리는데, 겹쳐 선 뒤 기물을 빼고 세면 어느 기물도 잡아 이득을 볼 수 없는 수
    blind: (pos, m) => {
      if (!quiet(pos, m) || checks(pos, m)) return false;
      const wins = newWins(pos, m);
      if (wins.length === 0) return false;
      const after = applyMove(pos, m);
      return wins.every((t) => {
        const board = emptied(after.board, backers(after.board, t));
        return bestCaptureSee(asTurn({ ...after, board }, "w"), t) <= 0;
      });
    },
  },
  desperado: {
    name: "잡힐 기물로는 잡지 않는다",
    // 흑이 잡아 이득을 보는 백 기물로 흑 기물을 잡는데, 잡은 칸에서도 흑이 그 기물을 잡을 수 있는 수
    blind: (pos, m) =>
      blackPiece(pos.board[m.to]) &&
      bestCaptureSee(asTurn(pos, "b"), m.from) > 0 &&
      legalMoves(applyMove(pos, m)).some((r) => r.to === m.to),
  },
};

/**
 * 전술 말고 다른 까닭으로도 풀리는 수(다른 해석). 정답이 여기에 걸리면 그 전술을 몰라도 다른 까닭으로 풀 수 있어 문제로 쓰지 않는다.
 * - 승급: 수 뒤 7번째 가로줄에 백 폰이 있다(폰을 7번째 줄로 밀어 승급을 노리는 수, 7번째 줄 폰의 승급을 돕는 수. 2026-12-12 HQ
 *   리뷰에서 갇힌 기물 b7·Kb6이 승급 위협만 알아도 풀렸다)
 */
export const OTHER_READINGS: Record<"promotion", TacticMistake> = {
  promotion: {
    name: "7번째 가로줄 폰의 승급(승급 위협·승급 준비)으로 푼다",
    blind: (pos, m) =>
      applyMove(pos, m).board.some((c, at) => c === "wP" && at >> 3 === 1),
  },
};

/* ───────────────────────── 수 겉모습 지름길 ───────────────────────── */

type Key =
  | "capture"
  | "check"
  | "mover"
  | "knight"
  | "distBk"
  | "hits"
  | "fromAttacked"
  | "toAttacked"
  | "forward"
  | "edgeHits"
  | "cornerHits"
  | "forcedTake";

interface Facts extends FeatureFacts<Key> {
  /** 흑 킹이나 퀸이 잡을 수 있는 칸에 가서 하는 체크인가(표에 넣지 않고 따로 잰다, `royalCheckHits`) */
  royalCheck: boolean;
}

/** 지름길이 보는 기물 값(폰 1·나이트 3·비숍 3·룩 5·퀸 9, 킹은 가장 크게) */
const POINTS: Record<Kind, number> = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 100 };

const kingSteps = (a: number, b: number) => {
  const [ax, ay] = xyOf(a);
  const [bx, by] = xyOf(b);
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
};

/** 수 하나의 겉모습 값 */
export function moveFacts(pos: Position, m: Move): Facts {
  const after = applyMove(pos, m).board;
  const taken = pos.board[m.to] ?? "";
  const mover = pos.board[m.from] ?? "";
  const hit = attacksFrom(after, m.to).filter(
    (t) => blackPiece(after[t]) && after[t]?.[1] !== "P",
  );
  const edge = (t: number) => {
    const [x, y] = xyOf(t);
    return x === 0 || x === 7 || y === 0 || y === 7;
  };
  const corner = (t: number) => {
    const [x, y] = xyOf(t);
    return (x === 0 || x === 7) && (y === 0 || y === 7);
  };
  return {
    capture: taken === "" ? 0 : POINTS[taken[1] as Kind],
    check: inCheck(after, "b") ? 1 : 0,
    mover: POINTS[mover[1] as Kind],
    // 나이트와 비숍은 점수가 같아 `mover`로 갈리지 않는다. 끌어들이기 소개가 「내 나이트가 노린다」고 알려 주어, 나이트가 아닌
    // 기물의 체크만 봐도 거의 다 맞혔다(2026-12-27 HQ 리뷰)
    knight: mover[1] === "N" ? 1 : 0,
    distBk: kingSteps(m.to, after.indexOf("bK")),
    hits: hit.length,
    fromAttacked: attacked(pos.board, m.from, "b") ? 1 : 0,
    toAttacked: attacked(after, m.to, "b") ? 1 : 0,
    forward: xyOf(m.from)[1] - xyOf(m.to)[1],
    edgeHits: hit.filter(edge).length,
    cornerHits: hit.filter(corner).length,
    forcedTake: forcedTake(pos, m) ? 1 : 0,
    royalCheck: royalCheck(pos, m),
  };
}

/** 흑 킹이나 퀸이 잡을 수 있는 칸에 가서 하는 체크인가 */
function royalCheck(pos: Position, m: Move): boolean {
  const after = applyMove(pos, m);
  return (
    inCheck(after.board, "b") &&
    legalMoves(after).some(
      (r) =>
        r.to === m.to &&
        (after.board[r.from] === "bK" || after.board[r.from] === "bQ"),
    )
  );
}

/**
 * 체크인데 흑의 받기가 모두 옮긴 기물을 잡는 수인가(받기를 하나씩 세어 보면 알 수 있는 겉모습, 2026-12-16 HQ가 지름길로 정함).
 * 끌어들이기 묶음의 정답이 모두 이 꼴이고 묶음 소개가 이것을 알려 주어, 포크를 몰라도 이 단서로 맞힐 수 있었다
 */
export function forcedTake(pos: Position, m: Move): boolean {
  const after = applyMove(pos, m);
  if (!inCheck(after.board, "b")) return false;
  const replies = legalMoves(after);
  return replies.length > 0 && replies.every((r) => r.to === m.to);
}

const FEATURES: FeatureDef<Key>[] = [
  {
    key: "capture",
    min: "잡지 않거나 가장 싼 기물을 잡는 수",
    max: "가장 비싼 기물을 잡는 수",
  },
  { key: "check", min: "체크가 아닌 수", max: "체크하는 수" },
  {
    key: "mover",
    min: "가장 싼 기물을 옮기는 수",
    max: "가장 비싼 기물을 옮기는 수",
  },
  {
    key: "knight",
    min: "나이트가 아닌 기물을 옮기는 수",
    max: "나이트를 옮기는 수",
  },
  {
    key: "distBk",
    min: "흑 킹에 가장 가까이 가는 수",
    max: "흑 킹에서 가장 멀리 가는 수",
  },
  {
    key: "hits",
    min: "흑 기물을 가장 적게 노리는 수",
    max: "흑 기물을 가장 많이 노리는 수",
  },
  {
    key: "fromAttacked",
    min: "노려지지 않은 기물을 옮기는 수",
    max: "노려진 기물을 옮기는 수",
  },
  {
    key: "toAttacked",
    min: "노려지지 않는 칸으로 가는 수",
    max: "노려지는 칸으로 가는 수",
  },
  { key: "forward", min: "가장 뒤로 가는 수", max: "가장 앞으로 나가는 수" },
  {
    key: "edgeHits",
    min: "가장자리 흑 기물을 가장 적게 노리는 수",
    max: "가장자리 흑 기물을 가장 많이 노리는 수",
  },
  {
    key: "cornerHits",
    min: "구석 흑 기물을 노리지 않는 수",
    max: "구석 흑 기물을 노리는 수",
  },
  {
    key: "forcedTake",
    min: "흑이 잡을 수밖에 없는 체크가 아닌 수",
    max: "흑이 그 기물을 잡을 수밖에 없는 체크",
  },
];

/** 둘째·셋째로 큰 값 고르기(잡는 기물 값·노리는 흑 기물 수). 이름은 보고·시험 글에 그대로 찍혀 사람이 읽는 말로 둔다 */
const KTH_NAMES: Record<"capture" | "hits", (nth: string) => string> = {
  capture: (nth) => `${nth}로 비싼 기물을 잡는 수`,
  hits: (nth) => `흑 기물을 ${nth}로 많이 노리는 수`,
};
const KTHS: KthDef<Key>[] = (["capture", "hits"] as const).flatMap((key) =>
  [2, 3].map((k) => ({
    name: KTH_NAMES[key](k === 2 ? "두 번째" : "세 번째"),
    key,
    k,
    want: "large" as const,
  })),
);

/** 지름길 표(공용 틀, 빼기 두 번까지) */
export const MOVE_SHORTCUTS: ShortcutTable<Facts> = shortcutTable<Key, Facts>({
  features: FEATURES,
  kths: KTHS,
});

/** 문제 하나: 둘 수 있는 모든 수의 겉모습 값과 정답 자리 */
export function moveProblem(
  pos: Position,
  answer: Move,
): { facts: Facts[]; answer: number } {
  const moves = legalMoves(pos);
  return {
    facts: moves.map((m) => moveFacts(pos, m)),
    answer: moves.findIndex(
      (m) =>
        m.from === answer.from &&
        m.to === answer.to &&
        m.promotion === answer.promotion,
    ),
  };
}

/**
 * 겉모습 풀이 「값이 같은 기물끼리 바꾸는 잡기를 고른다」가 맞힌 수의 기대값(그런 잡기가 없으면 모든 수에서 고른다). 표의 값 둘(잡는
 * 기물·옮기는 기물)을 견주는 단서라 표에는 넣지 않고 따로 재며, 다른 단서와 조합하지 않는다(2026-12-29 HQ가 정함)
 */
export function evenTradeHits(
  problems: readonly { facts: Facts[]; answer: number }[],
): number {
  return aloneHits(problems, (f) => f.capture === f.mover);
}

/**
 * 끌어들이기 도움말(「흑 킹이나 퀸이 잡으러 올 칸에 내 기물을 내줘요」)만 읽고 고르는 풀이 둘이 맞힌 수의 기대값: 흑 킹이나 퀸이 잡을 수
 * 있는 칸에서 하는 체크(`any`), 나이트가 노릴 차례이니 나이트가 아닌 기물로 좁힌 것(`notKnight`). 누가 잡으러 오는지는 겉모습이
 * 아니라 개념의 절반이고 이미 조건 셋을 묶은 단서라, 표에 넣어 다른 단서와 조합하지 않고 홀로만 잰다(2026-12-30 HQ가 정함, 조합하면
 * 나오는 값은 docs/26 6절 「다른 체크가 있는 끌어들이기」)
 */
export function royalCheckHits(
  problems: readonly { facts: Facts[]; answer: number }[],
): { any: number; notKnight: number } {
  return {
    any: aloneHits(problems, (f) => f.royalCheck),
    notKnight: aloneHits(problems, (f) => f.royalCheck && f.knight === 0),
  };
}

/** 단서 하나만으로 고를 때 맞힌 수의 기대값. 단서에 맞는 수가 없으면 모든 수에서 고른다 */
function aloneHits(
  problems: readonly { facts: Facts[]; answer: number }[],
  fits: (f: Facts) => boolean,
): number {
  let sum = 0;
  for (const p of problems) {
    const picks = p.facts.flatMap((f, i) => (fits(f) ? [i] : []));
    if (picks.length === 0) sum += 1 / p.facts.length;
    else if (picks.includes(p.answer)) sum += 1 / picks.length;
  }
  return sum;
}

/** 묶음에서 지름길마다 맞힌 수의 기대값 가운데 가장 큰 것 */
export function worstMoveShortcut(
  problems: readonly { facts: Facts[]; answer: number }[],
): { name: string; hits: number } {
  let worst = { name: "", hits: -1 };
  for (const [name, hits] of tableHits(MOVE_SHORTCUTS, problems))
    if (hits > worst.hits) worst = { name, hits };
  return worst;
}
