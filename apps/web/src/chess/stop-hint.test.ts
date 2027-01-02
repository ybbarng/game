/**
 * 「퀸 대 폰」·「룩 대 폰」 연습이 비겼을 때의 도움말을 두 방향으로 본다: 수순의 수가 글의 조건에 맞는지, 거꾸로 글의 조건에
 * 맞는 수가 비기지 않는지. 판과 이어지는 수는 bench가 연습 표로 만든 기록에서 읽는다(stop-hint-suite.ts)
 */
import {
  qpFind,
  qpLineState,
  qpMoves,
  qpPlay,
  qpPromotionSquare,
  rpCutOff,
  rpFind,
  rpLineState,
  rpMoves,
  rpPlay,
  type StopState,
  tbInCheck,
} from "@game/chess-ai";
import { describe, expect, it } from "vitest";

import {
  DRILL_GOAL,
  ENDGAME_LIMIT,
  endgamePages,
  methodSteps,
} from "./endgame";
import { missText } from "./endgame-words";
import { qpDrillLines } from "./kqkp-drills";
import { rpDrillLines } from "./krkp-drills";
import {
  stopHintSourceCount,
  stopHintSourceHash,
} from "./stop-hint-hash-suite";
import RECORD from "./stop-hint-moves.json";
import {
  type HintMoves,
  hintState,
  pairs,
  STOP_RULES,
  type StopPiece,
  whyNot,
} from "./stop-hint-suite";

type Move = ReturnType<typeof qpMoves>[number];

const hint = (piece: StopPiece) =>
  missText("draw", ENDGAME_LIMIT[piece], DRILL_GOAL[piece], piece).hint;

const name = (i: number) => `${"abcdefgh"[i & 7]}${8 - (i >> 3)}`;

/** 킹 걸음 수 */
const steps = (from: number, to: number) =>
  Math.max(Math.abs((from & 7) - (to & 7)), Math.abs((from >> 3) - (to >> 3)));

/** 글대로 둔 수의 결과를 센다. 기물을 잃는 수는 다른 도움말이 말하니 뺀다 */
function outcomes(
  piece: StopPiece,
  boards: HintMoves[],
  follows: (st: StopState, move: Move) => boolean,
): Record<string, number> {
  const count: Record<string, number> = {};
  for (const [key, good] of boards.flatMap((b) => Object.entries(b))) {
    const st = hintState(piece, key);
    const squares = pairs(good);
    const goes = new Set(
      squares.flatMap((from, i) => (i % 2 ? [] : [from + squares[i + 1]])),
    );
    for (const move of STOP_RULES[piece].moves(st)) {
      if (!follows(st, move)) continue;
      const result = goes.has(name(move.from) + name(move.to))
        ? "next"
        : whyNot(piece, st, move);
      if (result !== "lost") count[result] = (count[result] ?? 0) + 1;
    }
  }
  return count;
}

it("기록은 지금 표·판정·수순으로 만든 것이다(다르면 bench stop-hint.strength.ts를 `-u`로 다시 돌린다)", () => {
  expect(stopHintSourceCount()).toBe(4);
  expect(RECORD.source).toBe(stopHintSourceHash());
});

describe("퀸 대 폰", () => {
  /** 글의 조건: 폰이 승급한 기물로 가로막을 수 없는 체크이거나, 흑 킹이 승급 칸에 있거나, 승급한 기물을 되잡히지 않고 잡는다 */
  function follows(st: StopState, move: Move): boolean {
    const after = qpPlay(st, move);
    const promotions = qpMoves(after).filter((r) => r.promotion);
    if (tbInCheck(after.m, after.s)) return promotions.length === 0;
    return (
      st.s.bk === qpPromotionSquare(st.s) ||
      promotions.every((r) => {
        const promoted = qpPlay(after, r);
        return qpMoves(promoted).some(
          (w) =>
            w.capture && !qpMoves(qpPlay(promoted, w)).some((b) => b.capture),
        );
      })
    );
  }

  it("글: 체크가 아닌 수와 킹 수의 조건이 단계 글과 같다", () => {
    expect(hint("QP")).toBe(
      "퀸으로 체크하며 다가가요. 폰이 승급한 기물로 가로막을 수 있는 체크는 피해요. 체크가 아닌 수나 내 킹을 데려오는 수는, 흑 킹이 승급 칸에 서 있거나 흑이 승급해도 그 기물을 되잡히지 않고 잡을 수 있을 때만 둬요. 스테일메이트가 되지 않는지도 봐요.",
    );
    const method = Object.fromEntries(
      methodSteps("QP").map((s) => [s.rule, s.text]),
    );
    const blocked = "폰이 승급한 기물로 가로막을 수 있는 체크는 피해요.";
    expect(hint("QP")).toContain(blocked);
    expect(method["qp-approach"]).toContain(blocked);
    const clean = "흑이 승급해도 그 기물을 되잡히지 않고 잡을 수 있";
    expect(method["qp-approach"]).toContain(`체크가 아닌 수는 ${clean}을 때만`);
    expect(method["qp-king"]).toContain(`${clean}으면 내 킹을`);
    expect(method["qp-king"]).toContain("스테일메이트가 되지 않는지도 봐요.");
  });

  it("수순의 퀸 수와 킹 수는 모두 글의 조건에 맞는다", () => {
    const bad: string[] = [];
    const count = { queen: 0, king: 0 };
    for (const line of qpDrillLines())
      for (const [i, m] of line.white.entries()) {
        if (m.stage === "finish") continue;
        const before = qpLineState(line, i);
        const move = qpFind(before, m.from, m.to);
        if (!move) throw new Error("수순의 수를 둘 수 없다");
        count[m.from === before.s.wk ? "king" : "queen"]++;
        if (!follows(before, move)) bad.push(`${i + 1}수 ${m.stage}`);
      }
    expect(bad).toEqual([]);
    expect(count.queen).toBeGreaterThan(0);
    expect(count.king).toBeGreaterThan(0);
  });

  it("글의 조건에 맞는 퀸 수와 폰 쪽으로 가는 킹 수는 까닭을 적은 몇 수를 빼면 비기지 않는다", () => {
    const boards: { line: HintMoves; later: HintMoves }[] = RECORD.QP;
    const count = outcomes(
      "QP",
      boards.flatMap((d) => [d.line, d.later]),
      (st, move) =>
        !move.capture &&
        (move.from !== st.s.wk ||
          steps(move.to, st.s.b) < steps(st.s.wk, st.s.b)) &&
        follows(st, move),
    );
    // 스테일메이트는 글의 마지막 문장이 말한다. 모두 룩 폰에서 흑 킹이 승급 칸에 갇힌 판이다.
    // 비김 여덟은 퀸이 멀리 옆에서 폰을 묶은 수다. 지금은 승급할 수 없지만 흑 킹이 비키면 승급한다(폰 곁에서 묶는 수는 수순에도
    // 있어 글로 가르지 않는다)
    expect(count).toEqual({
      next: expect.any(Number),
      stalemate: 12,
      draw: 8,
    });
  });
});

describe("룩 대 폰", () => {
  const sameFile = (a: number, b: number) => (a & 7) === (b & 7);

  it("자른 연습은 룩을 두고 킹만 다가가고, 자르지 못한 연습은 킹을 데려오다 폰 앞을 막거나 룩을 폰 뒤로 옮긴다", () => {
    expect(hint("RP")).toBe(
      "룩이 흑 킹을 폰에서 잘랐으면 내 킹만 폰 쪽으로 데려가요. 자르지 못했으면 내 킹을 승급 칸 쪽으로 데려와 폰 앞을 막아요. 막기 전에 폰이 승급 칸 바로 앞까지 오면, 룩을 폰 뒤로 옮겨 승급한 기물을 잡아요. 막은 뒤에는 룩으로 흑 킹을 밀어내고, 룩이 잡히지 않는지 보고 폰을 잡아요.",
    );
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

  it("폰 앞을 막은 뒤 할 일은 강의의 「내 킹이 폰 앞으로」 쪽과 같은 말이다", () => {
    const said =
      "룩으로 흑 킹을 밀어내고, 룩이 잡히지 않는지 보고 폰을 잡아요.";
    expect(hint("RP")).toContain(said);
    const page = endgamePages("RP").find((p) =>
      p.title.includes("내 킹이 폰 앞으로"),
    );
    expect(page?.body.join(" ")).toContain(said);
  });

  /** 글대로 둔 수인가 */
  const follows = (st: StopState, move: Move) => {
    const { s } = st;
    const king = move.from === s.wk;
    const front = (at: number) => sameFile(at, s.b) && at > s.b;
    const behind = (at: number) => sameFile(at, s.b) && at < s.b;
    // 폰 앞을 막았으면 룩을 움직이고(잃는 수는 `outcomes`가 뺀다), 폰은 룩이 되잡히지 않을 때 잡는다
    if (!rpCutOff(s) && front(s.wk))
      return move.capture
        ? !rpMoves(rpPlay(st, move)).some((r) => r.capture)
        : !king;
    if (move.capture) return false;
    if (rpCutOff(s)) return king && steps(move.to, s.b) < steps(s.wk, s.b);
    // 폰이 승급 칸 바로 앞이면 룩부터 폰 뒤로. 이미 뒤에 있으면 다시 킹
    if (s.b >> 3 === 6 && !behind(s.a)) return !king && behind(move.to);
    const promo = 56 + (s.b & 7);
    return (
      king && (steps(move.to, promo) < steps(s.wk, promo) || front(move.to))
    );
  };

  it("글대로 둔 수는 수순의 판에서 비기지 않는다. 벗어난 판에서는 셋째 연습에서만 비긴다", () => {
    const all = (part: "line" | "later") =>
      RECORD.RP.map((d) => outcomes("RP", [d[part] as HintMoves], follows));
    const next = expect.any(Number);
    expect(all("line")).toEqual([{ next }, { next }, { next }]);
    // 셋째 연습의 28개: 룩부터 옮겨야 하는 판 14, 흑 킹이 노린 룩으로 폰을 잡아야 하는 판 3, 다른 킹 수가 이기는 판 11
    expect(all("later")).toEqual([{ next }, { next }, { next, draw: 28 }]);
  });

  it("내 킹이 폰 앞을 막은 판에서 폰을 잡는 수가 있고, 비기는 잡기는 없다", () => {
    const boards = RECORD.RP.flatMap((d) => [d.line, d.later] as HintMoves[]);
    const takes = outcomes(
      "RP",
      boards,
      ({ s }, move) =>
        move.capture && !rpCutOff(s) && sameFile(s.wk, s.b) && s.wk > s.b,
    );
    expect(takes).toEqual({ next: 13 });
  });

  it("막은 뒤에도 흑 킹이 지키는 폰을 룩으로 잡으면 룩이 잡혀 비긴다. 글대로 둔 수에는 들지 않는다", () => {
    // 기록의 판에는 되잡히는 잡기가 없어 판을 직접 놓는다: 내 킹 e2, 룩 e7, 흑 킹 d5, 흑 폰 e4(표로 백이 이기는 판)
    const st = hintState("RP", "e2e7d5e4");
    const take = rpMoves(st).find((m) => m.capture);
    if (!take) throw new Error("폰을 잡을 수 없다");
    expect(name(take.from) + name(take.to)).toBe("e7e4");
    expect(whyNot("RP", st, take)).toBe("draw");
    expect(follows(st, take)).toBe(false);
  });
});
