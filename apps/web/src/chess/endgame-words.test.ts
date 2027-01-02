/**
 * 기본 엔드게임 연습이 실패했을 때의 글이 판에서 참인지(기물을 잃음, 스테일메이트, 방법을 가리키는 도움말).
 * 흑 폰을 막는 연습의 스테일메이트는 endgame-stop.test.ts가 본다
 */
import {
  kbnkBlackMoves,
  kbnkDrillLines,
  kbnkLineBoard,
  kbnkWhiteMoves,
  playRook,
  qpFind,
  qpLineState,
  qpMoves,
  qpPlay,
  qpPromotionSquare,
  rookMoves,
  rpCutOff,
  rpFind,
  rpLineState,
  rpMoves,
  rpPlay,
  tbInCheck,
} from "@game/chess-ai";
import { describe, expect, it } from "vitest";

import {
  blackReply,
  DRILL_GOAL,
  type DrillBoard,
  drillBoard,
  drillGuide,
  drillMoves,
  drillPlayed,
  ENDGAME_LIMIT,
  ENDGAME_SETS,
  type EndgamePiece,
  judgeDrill,
  methodSteps,
} from "./endgame";
import { missText } from "./endgame-words";
import { qpDrillLines } from "./kqkp-lesson";
import { rpDrillLines } from "./krkp-lesson";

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

/** 연습마다, 방법(수순)대로 끝까지 두며 지나는 내 차례 판들 */
function methodBoards(piece: EndgamePiece): DrillBoard[][] {
  const set = ENDGAME_SETS.find((s) => s.piece === piece);
  if (!set) throw new Error(`${piece} 연습이 없다`);
  return set.drills.map((drill) => {
    const boards: DrillBoard[] = [];
    let board = drillBoard(piece, drill.fen);
    for (let step = 0; ; step++) {
      boards.push(board);
      const move = drillGuide(piece, board);
      if (!move) throw new Error(`${drill.id} ${step + 1}수: 방법이 없다`);
      const { verdict } = judgeDrill(piece, board, move, step, drill.limit);
      if (verdict === "solved") return boards;
      const reply = blackReply(piece, drillPlayed(piece, board, move));
      if (verdict === "wrong" || !reply)
        throw new Error(`${drill.id} ${step + 1}수: 방법대로 뒀는데 실패`);
      board = reply.board;
    }
  });
}

/** 방법대로 둔 판과, 거기서 한 번 다른 수를 둔 뒤 다시 내 차례가 된 판 */
function nearbyBoards(piece: EndgamePiece): DrillBoard[] {
  const line = methodBoards(piece).flat();
  const later = line.flatMap((board) =>
    drillMoves(piece, board).flatMap((move) => {
      if (judgeDrill(piece, board, move, 0).verdict !== "next") return [];
      const reply = blackReply(piece, drillPlayed(piece, board, move));
      return reply ? [reply.board] : [];
    }),
  );
  return [...line, ...later];
}

/** 비숍 `from`이 `to`를 지키나(사이에 백 킹이 없다) */
function bishopGuards(from: number, to: number, wk: number): boolean {
  const dx = Math.sign((to & 7) - (from & 7));
  const dy = Math.sign((to >> 3) - (from >> 3));
  if (Math.abs((to & 7) - (from & 7)) !== Math.abs((to >> 3) - (from >> 3)))
    return false;
  for (let at = from + dx + dy * 8; at !== to; at += dx + dy * 8)
    if (at === wk) return false;
  return true;
}

const knightGuards = (from: number, to: number) =>
  Math.abs((to & 7) - (from & 7)) * Math.abs((to >> 3) - (from >> 3)) === 2;

describe("흑 킹이 내 기물을 잡을 수 있을 때", () => {
  it("글: 기물을 옮겼을 때와 킹이 떠났을 때 모두에 맞게 「지켜야 안전해요」라고 한다", () => {
    expect(
      (["Q", "R", "P", "BN"] as const).map((p) => text(p, "lost")),
    ).toEqual([
      {
        status: "흑 킹이 퀸을 잡을 수 있어요.",
        hint: "흑 킹 바로 옆의 퀸은 내 킹이 지켜야 안전해요. 킹 둘만 남으면 비겨요.",
      },
      {
        status: "흑 킹이 룩을 잡을 수 있어요.",
        hint: "흑 킹 바로 옆의 룩은 내 킹이 지켜야 안전해요. 킹 둘만 남으면 비겨요.",
      },
      {
        status: "흑 킹이 폰을 잡을 수 있어요.",
        hint: "흑 킹 바로 옆의 폰은 내 킹이 지켜야 안전해요. 퀸이 된 뒤에도 같아요. 킹 둘만 남으면 비겨요.",
      },
      {
        status: "흑 킹이 비숍이나 나이트를 잡을 수 있어요.",
        hint: "흑 킹 바로 옆의 비숍이나 나이트는 내 킹이나 다른 기물이 지켜야 안전해요. 하나를 잃으면 남은 기물로는 메이트할 수 없어 비겨요.",
      },
    ]);
  });

  it.each(["Q", "R", "P"] as const)(
    "%s: 지키지 않은 기물이 흑 킹 바로 옆에 있을 때만 이 까닭이 나온다",
    (piece) => {
      const bad: string[] = [];
      const count = { moved: 0, left: 0 };
      const boards = piece === "P" ? nearbyBoards("P") : methodBoards(piece);
      for (const board of boards.flat())
        for (const move of drillMoves(piece, board)) {
          const verdict = judgeDrill(piece, board, move, 0);
          const left = move.from === board.wk;
          const wk = left ? move.to : board.wk;
          const at = left ? board.p : move.to;
          const lost = verdict.verdict === "wrong" && verdict.miss === "lost";
          if (lost !== (near(at, board.bk) && !near(at, wk)))
            bad.push(JSON.stringify({ board, move, verdict }));
          if (lost) count[left ? "left" : "moved"]++;
        }
      expect(bad).toEqual([]);
      expect(count.moved).toBeGreaterThan(0);
      // 퀸은 방법대로 두면 흑 킹 바로 옆에 내 킹만 믿고 서는 일이 없어, 킹이 떠나 잃지도 않는다
      if (piece !== "Q") expect(count.left).toBeGreaterThan(0);
    },
  );

  // 판정(`judgeDrill`)은 표를 만들어 2초가 걸려, 판정이 쓰는 흑의 잡는 수를 바로 본다
  it("비숍과 나이트: 흑 킹은 내 킹도 다른 기물도 지키지 않는 바로 옆 기물만 잡는다", () => {
    const bad: string[] = [];
    const count = { moved: 0, left: 0, byOther: 0 };
    for (const line of kbnkDrillLines())
      for (const [i] of line.white.entries()) {
        const board = kbnkLineBoard(line, i);
        for (const { from, after } of kbnkWhiteMoves(board)) {
          const { wk, bk, b, n } = after;
          const other = (sq: number) =>
            sq === b ? knightGuards(n, b) : bishopGuards(b, n, wk);
          const close = [b, n].filter((sq) => near(sq, bk));
          const loose = close.filter((sq) => !near(sq, wk) && !other(sq));
          const taken = kbnkBlackMoves(after).some((m) => m.capture);
          if (taken !== loose.length > 0) bad.push(JSON.stringify(after));
          if (taken) count[from === board.wk ? "left" : "moved"]++;
          else if (close.some((sq) => !near(sq, wk))) count.byOther++;
        }
      }
    expect(bad).toEqual([]);
    expect(Object.values(count).every((c) => c > 0)).toBe(true);
  });
});

describe("비숍과 나이트: 수순을 가리키는 도움말", () => {
  it("다시 시작하는 판은 연습 다섯 모두 수순의 판이고, 시작하는 단계는 1단계일 때도 아닐 때도 있다", () => {
    const hint = "시작 판이 수순의 몇 단계인지 찾고, 거기서부터 차례대로 둬요.";
    expect(text("BN", "limit").hint).toBe(hint);
    expect(text("BN", "draw").hint).toBe(
      `흑이 바르게 받으면 비숍이나 나이트를 잃거나 메이트할 수 없게 돼요. ${hint}`,
    );
    const names = methodSteps("BN");
    const set = ENDGAME_SETS.find((s) => s.piece === "BN");
    const first = set?.drills.map((drill) => {
      const rule = drillGuide("BN", drillBoard("BN", drill.fen))?.rule;
      return names[names.findIndex((s) => s.rule === rule)]?.name;
    });
    expect(first).toEqual([
      "바른 구석 둘레에 가두기",
      "흑 킹을 가장자리를 따라 몰기",
      "흑 킹을 가장자리를 따라 몰기",
      "벽 세우기",
      "벽 세우기",
    ]);
  });
});

describe("흑 폰을 막는 연습", () => {
  const UNITS = [
    {
      piece: "QP" as const,
      states: () =>
        qpDrillLines().map((l) => l.white.map((_, i) => qpLineState(l, i))),
      moves: qpMoves,
      play: qpPlay,
    },
    {
      piece: "RP" as const,
      states: () =>
        rpDrillLines().map((l) => l.white.map((_, i) => rpLineState(l, i))),
      moves: rpMoves,
      play: rpPlay,
    },
  ];

  it("글: 잡힐 때, 비길 때, 정해진 수를 넘겼을 때", () => {
    expect(text("QP", "lost")).toEqual({
      status: "흑이 퀸을 잡을 수 있어요.",
      hint: "흑 킹 바로 옆의 퀸은 내 킹이 지켜야 안전해요. 흑 폰이나 승급한 기물이 노리는 퀸은 내 킹이 지켜도 잡혀요. 퀸을 잃으면 이길 수 없어요.",
    });
    expect(text("RP", "lost")).toEqual({
      status: "흑이 룩을 잡을 수 있어요.",
      hint: "흑 킹 바로 옆의 룩은 내 킹이 지켜야 안전해요. 흑 폰이나 승급한 기물이 노리는 룩은 내 킹이 지켜도 잡혀요. 룩을 잃으면 이길 수 없어요.",
    });
    for (const { piece } of UNITS) {
      expect(text(piece, "limit").hint).toBe(text(piece, "draw").hint);
      expect(missText("limit", 9, DRILL_GOAL[piece], piece).status).toBe(
        "9수 안에 폰을 잡거나 메이트하지 못했어요.",
      );
    }
  });

  it.each(UNITS)(
    "$piece: 흑 킹은 지키지 않은 바로 옆 기물만 잡고, 흑 폰이나 승급한 기물은 지킨 기물도 잡는다",
    ({ states, moves, play }) => {
      const bad: string[] = [];
      const count = { byKing: 0, guardedSafe: 0, guardedTaken: 0 };
      // 수순의 판과, 가장 짧은 수순에서 백과 흑이 한 번씩 아무 수나 둔 판
      const line = states();
      const short = line.reduce((a, b) => (b.length < a.length ? b : a));
      const later = short.flatMap((st) =>
        moves(st).flatMap((m) => {
          const after = play(st, m);
          return moves(after)
            .filter((r) => !r.capture)
            .map((r) => play(after, r));
        }),
      );
      for (const st of [...line.flat(), ...later])
        for (const move of moves(st)) {
          const after = play(st, move);
          if (!after.m.black) continue;
          const { wk, bk, a } = after.s;
          const takes = moves(after).filter((m) => m.capture && m.to === a);
          const byKing = takes.some((m) => m.from === bk);
          if (byKing !== (near(a, bk) && !near(a, wk)))
            bad.push(JSON.stringify({ wk, bk, a }));
          if (byKing) count.byKing++;
          if (near(a, wk) && near(a, bk) && takes.length === 0)
            count.guardedSafe++;
          if (near(a, wk) && takes.length > 0) count.guardedTaken++;
        }
      expect(bad).toEqual([]);
      expect(Object.values(count).every((n) => n > 0)).toBe(true);
    },
  );

  it("퀸 대 폰: 수순의 퀸 수는 체크하거나 폰·승급 칸을 노리고, 킹 수는 흑 킹이 승급 칸에 있거나 승급한 기물을 바로 잡을 수 있을 때다", () => {
    expect(text("QP", "draw").hint).toBe(
      "퀸으로 체크하거나 폰이나 승급 칸을 노려요. 흑 킹이 승급 칸에 서 있거나, 흑이 승급해도 그 기물을 바로 잡을 수 있을 때 내 킹을 데려와요.",
    );
    const bad: string[] = [];
    const count = { queen: 0, king: 0 };
    for (const line of qpDrillLines())
      for (const [i, m] of line.white.entries()) {
        if (m.stage === "finish") continue;
        const before = qpLineState(line, i);
        const move = qpFind(before, m.from, m.to);
        if (!move) throw new Error("수순의 수를 둘 수 없다");
        const after = qpPlay(before, move);
        const promo = qpPromotionSquare(before.s);
        const king = m.from === before.s.wk;
        count[king ? "king" : "queen"]++;
        const ok = king
          ? before.s.bk === promo ||
            qpMoves(after)
              .filter((r) => r.promotion)
              .every((r) => qpMoves(qpPlay(after, r)).some((w) => w.capture))
          : tbInCheck(after.m, after.s) ||
            qpMoves({ ...after, s: { ...after.s, stm: "w" } }).some(
              (w) =>
                w.from === after.s.a && (w.to === after.s.b || w.to === promo),
            );
        if (!ok) bad.push(`${i + 1}수 ${m.stage}`);
      }
    expect(bad).toEqual([]);
    expect(count.queen).toBeGreaterThan(0);
    expect(count.king).toBeGreaterThan(0);
  });

  it("룩 대 폰: 자른 연습은 룩을 두고 킹만 다가가고, 자르지 못한 연습은 킹을 데려오다 폰 앞을 막거나 룩을 폰 뒤로 옮긴다", () => {
    expect(text("RP", "draw").hint).toBe(
      "룩이 흑 킹을 폰에서 잘랐으면 룩은 두고 내 킹을 폰 쪽으로 데려가요. 자르지 못했으면 내 킹을 승급 칸 쪽으로 데려와 폰 앞을 막거나, 룩을 폰 뒤로 옮겨 승급한 기물을 잡아요.",
    );
    const sameFile = (a: number, b: number) => (a & 7) === (b & 7);
    const seen = rpDrillLines().map((line) => {
      const stages = line.white.map((m) => m.stage);
      if (rpCutOff(line.start.s))
        return stages.slice(0, -1).every((s) => s === "king")
          ? "자름: 킹만"
          : "자름: 룩도";
      const after = line.white.map((m, i) => {
        const st = rpLineState(line, i);
        const move = rpFind(st, m.from, m.to);
        if (!move) throw new Error("수순의 수를 둘 수 없다");
        return rpPlay(st, move).s;
      });
      if (stages[0] !== "king") return "킹부터가 아님";
      if (after.some((s) => s.b >= 0 && sameFile(s.wk, s.b) && s.wk > s.b))
        return "폰 앞을 막음";
      return after.some((s) => s.b >= 0 && sameFile(s.a, s.b) && s.a < s.b)
        ? "룩을 폰 뒤로"
        : "그 밖";
    });
    expect(seen).toEqual(["폰 앞을 막음", "룩을 폰 뒤로", "자름: 킹만"]);
  });
});

describe("룩 끝내기", () => {
  it("방법을 1번부터 보라고 하고, 룩을 잃을 때는 킹을 옮길 때도 보라고 한다", () => {
    const method = "방법을 1번부터 차례로 보고, 처음 맞는 단계의 수를 둬요.";
    expect(text("PH", "beaten")).toEqual({
      status: "흑이 이기는 수가 생겼어요.",
      hint: method,
    });
    expect(text("LU", "rook")).toEqual({
      status: "흑이 내 룩을 잡을 수 있어요.",
      hint: `흑 킹이나 흑 룩이 노리는 내 룩은 내 킹이나 폰이 지켜야 안전해요. 룩을 옮길 때도, 킹을 옮길 때도 봐요. ${method}`,
    });
  });

  it("루세나: 이 까닭은 흑이 노리는 룩을 킹도 폰도 지키지 않을 때만 나오고, 킹을 옮겨 생기기도 한다", () => {
    const bad: string[] = [];
    const count = { rook: 0, king: 0 };
    const line = methodBoards("LU");
    // 첫 연습의 시작 판에서는 내가 아무 수나 두고 흑이 아무 수나 받은 판도 본다(가장 오래 버티는 수를 찾지 않아 빠르다)
    const start = line[0]?.[0] as DrillBoard;
    const later = drillMoves("LU", start).flatMap((move) => {
      if (judgeDrill("LU", start, move, 0).verdict !== "next") return [];
      const after = drillPlayed("LU", start, move).rook;
      if (!after) throw new Error("룩 끝내기 판이 아니다");
      return rookMoves(after).map((reply): DrillBoard => {
        const rook = playRook(after, reply);
        return { wk: rook.wk, bk: rook.bk, p: -1, rook };
      });
    });
    for (const board of [...line.flat(), ...later])
      for (const move of drillMoves("LU", board)) {
        const verdict = judgeDrill("LU", board, move, 0);
        if (verdict.verdict !== "wrong" || verdict.miss !== "rook") continue;
        const after = drillPlayed("LU", board, move).rook;
        if (!after) throw new Error("룩 끝내기 판이 아니다");
        const pawnGuards =
          after.p >= 0 &&
          after.wr >> 3 === (after.p >> 3) - 1 &&
          Math.abs((after.wr & 7) - (after.p & 7)) === 1;
        if (near(after.wr, after.wk) || pawnGuards)
          bad.push(JSON.stringify({ after, move }));
        count[move.from === board.wk ? "king" : "rook"]++;
      }
    expect(bad).toEqual([]);
    expect(count.rook).toBeGreaterThan(0);
    expect(count.king).toBeGreaterThan(0);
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
