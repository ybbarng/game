/**
 * 기본 엔드게임 연습에서 기물을 잃을 때와 스테일메이트일 때의 글이 판에서 참인지.
 * 흑 폰을 막는 연습의 스테일메이트는 endgame-stop.test.ts가 본다
 */
import { describe, expect, it } from "vitest";

import {
  blackReply,
  DRILL_GOAL,
  type DrillBoard,
  drillBoard,
  drillMoves,
  drillPlayed,
  ENDGAME_LIMIT,
  ENDGAME_SETS,
  type EndgamePiece,
  judgeDrill,
} from "./endgame";
import { missText } from "./endgame-words";

const text = (piece: EndgamePiece, miss: Parameters<typeof missText>[0]) =>
  missText(miss, ENDGAME_LIMIT[piece], DRILL_GOAL[piece], piece);

/** 킹이 한 걸음에 가는 칸인가 */
const near = (a: number, b: number) =>
  a !== b &&
  Math.abs((a & 7) - (b & 7)) <= 1 &&
  Math.abs((a >> 3) - (b >> 3)) <= 1;

/** 룩 `from`이 `to`를 지키나(사이에 백 킹이 없다. 흑 킹은 `to`를 잡으러 가며 비킨다) */
function rookGuards(from: number, to: number, wk: number): boolean {
  const dx = Math.sign((to & 7) - (from & 7));
  const dy = Math.sign((to >> 3) - (from >> 3));
  if (from === to || (dx !== 0 && dy !== 0)) return false;
  for (let at = from + dx + dy * 8; at !== to; at += dx + dy * 8)
    if (at === wk) return false;
  return true;
}

/** 연습의 시작 판과 거기서 한 번씩 더 둔 판, 내 킹이나 다른 룩이 흑 킹 옆 룩을 지킬 수 있게 직접 놓은 판 둘 */
function rookBoards(): DrillBoard[] {
  const set = ENDGAME_SETS.find((s) => s.piece === "RR");
  if (!set) throw new Error("룩 둘 연습이 없다");
  const starts = set.drills.map((d) => drillBoard("RR", d.fen));
  const later = starts.flatMap((start) =>
    drillMoves("RR", start).flatMap((m) => {
      if (judgeDrill("RR", start, m, 0).verdict !== "next") return [];
      const reply = blackReply("RR", drillPlayed("RR", start, m));
      return reply ? [reply.board] : [];
    }),
  );
  const placed = [
    "3k4/8/3K4/8/8/8/8/2R4R w - - 0 1",
    "3k4/R7/8/8/8/8/6K1/2R5 w - - 0 1",
  ].map((fen) => drillBoard("RR", fen));
  return [...starts, ...later, ...placed];
}

describe("룩 둘 연습", () => {
  it("흑 킹 바로 옆 룩은 내 킹이나 다른 룩이 지킬 때만 안전하고, 잃어도 룩 하나가 남는다", () => {
    expect(text("RR", "lost")).toEqual({
      status: "흑 킹이 룩을 잡을 수 있어요.",
      hint: "흑 킹 바로 옆의 룩은 내 킹이나 다른 룩이 지켜야 안전해요.",
    });
    const count = { lost: 0, byKing: 0, byRook: 0 };
    for (const board of rookBoards())
      for (const move of drillMoves("RR", board)) {
        const verdict = judgeDrill("RR", board, move, 0);
        if (verdict.verdict === "solved") continue;
        if (verdict.verdict === "wrong" && verdict.miss === "stalemate")
          continue;
        const { wk, bk, p, q = -1 } = drillPlayed("RR", board, move);
        expect(Math.min(p, q)).toBeGreaterThanOrEqual(0);
        const close = [p, q].filter((r) => near(r, bk));
        const king = (r: number) => near(r, wk);
        const rook = (r: number) => rookGuards(r === p ? q : p, r, wk);
        const safe = close.every((r) => king(r) || rook(r));
        expect(verdict, JSON.stringify({ wk, bk, p, q })).toEqual(
          safe ? { verdict: "next" } : { verdict: "wrong", miss: "lost" },
        );
        if (!safe) count.lost++;
        else if (close.some((r) => !king(r))) count.byRook++;
        else if (close.length > 0) count.byKing++;
      }
    expect(count).toEqual({ lost: 100, byKing: 1, byRook: 2 });
  });
});

describe("스테일메이트", () => {
  it("연습마다 같은 글이고, 메이트 문제와도 같다", () => {
    for (const { piece } of ENDGAME_SETS)
      expect(text(piece, "stalemate"), piece).toEqual({
        status: "스테일메이트예요. 비겼어요.",
        hint: "흑이 체크가 아닌데 둘 수 있는 수가 하나도 없으면 비겨요. 체크가 아닌 수를 두기 전에는, 흑이 둘 수 있는 수가 하나라도 남는지 찾아봐요.",
      });
  });
});
